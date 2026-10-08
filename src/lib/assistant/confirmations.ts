import { createHash, randomBytes } from "node:crypto";

import { and, eq, gt, isNull } from "drizzle-orm";

import { isAssistantToolAllowed, type AssistantActor, type AssistantRole, type AssistantWriteToolName } from "@/lib/assistant/policy";

const CONFIRMATION_TTL_MS = 5 * 60 * 1000;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const WRITE_TOOLS = new Set<AssistantWriteToolName>([
  "staff.updatePatientProfile", "staff.updateMedicalHistory", "staff.updatePatientNote", "staff.updateDentalChart",
  "staff.createTreatment", "staff.updateTreatment", "staff.completeTreatment", "staff.createAppointment",
  "staff.updateAppointment", "staff.cancelAppointment", "staff.updateDoctorAvailability", "patient.bookAppointment",
]);

type ConfirmationIdentity = {
  clinicId: number;
  actorType: "staff" | "patient";
  actorId: number;
  patientAccountId: number | null;
  role: AssistantRole;
};

type ConfirmationRecord = ConfirmationIdentity & {
  tokenHash: string;
  tool: AssistantWriteToolName;
  payloadHash: string;
  expiresAt: Date;
  createdAt: Date;
};

type ConfirmationMatch = ConfirmationIdentity & {
  tokenHash: string;
  tool: AssistantWriteToolName;
  payloadHash: string;
  now: Date;
};

type ConfirmationRepository = {
  create: (record: ConfirmationRecord) => Promise<void>;
  consume: (match: ConfirmationMatch, consumedAt: Date) => Promise<boolean>;
  cancel: (match: Omit<ConfirmationMatch, "tool" | "payloadHash">, consumedAt: Date) => Promise<boolean>;
};

function identityFor(actor: AssistantActor, role: AssistantRole): ConfirmationIdentity | null {
  if (!Number.isSafeInteger(actor.clinicId) || actor.clinicId < 1) return null;
  if (actor.kind === "staff") {
    if (role !== actor.role || (role !== "doctor" && role !== "receptionist")) return null;
    return { clinicId: actor.clinicId, actorType: "staff", actorId: actor.userId, patientAccountId: null, role };
  }
  if (role !== "patient") return null;
  return { clinicId: actor.clinicId, actorType: "patient", actorId: actor.patientId, patientAccountId: actor.patientAccountId, role };
}

function canonicalJson(value: unknown, depth = 0): string {
  if (depth > 30) throw new Error("Confirmation payload is too deeply nested.");
  if (value instanceof Date && Number.isFinite(value.getTime())) return JSON.stringify(value.toISOString());
  if (value === null || typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number" && Number.isFinite(value)) return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((item) => canonicalJson(item, depth + 1)).join(",")}]`;
  if (value && typeof value === "object") {
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) throw new Error("Confirmation payload must contain plain JSON values.");
    const entries = Object.entries(value as Record<string, unknown>).sort(([left], [right]) => left.localeCompare(right));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item, depth + 1)}`).join(",")}}`;
  }
  throw new Error("Confirmation payload must contain plain JSON values.");
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function payloadDigest(payload: unknown): string {
  const canonical = canonicalJson(payload);
  if (Buffer.byteLength(canonical, "utf8") > 64_000) throw new Error("Confirmation payload is too large.");
  return sha256(canonical);
}

function isWriteAllowed(role: AssistantRole, tool: AssistantWriteToolName): boolean {
  return WRITE_TOOLS.has(tool) && isAssistantToolAllowed(role, tool);
}

export function createAssistantConfirmationService(repository: ConfirmationRepository, options: { now?: () => Date } = {}) {
  const now = options.now ?? (() => new Date());

  return {
    async create(actor: AssistantActor, role: AssistantRole, tool: AssistantWriteToolName, payload: unknown) {
      const identity = identityFor(actor, role);
      if (!identity || !isWriteAllowed(role, tool)) throw new Error("Assistant confirmation is not authorized.");
      const createdAt = now();
      const confirmationId = randomBytes(32).toString("base64url");
      const expiresAt = new Date(createdAt.getTime() + CONFIRMATION_TTL_MS);
      await repository.create({
        ...identity,
        tokenHash: sha256(confirmationId),
        tool,
        payloadHash: payloadDigest(payload),
        expiresAt,
        createdAt,
      });
      return { confirmationId, expiresAt };
    },

    async consume(actor: AssistantActor, confirmationId: string, tool: AssistantWriteToolName, payload: unknown) {
      if (!TOKEN_PATTERN.test(confirmationId)) return false;
      const identity = identityFor(actor, actor.kind === "patient" ? "patient" : actor.role);
      if (!identity || !isWriteAllowed(identity.role, tool)) return false;
      return repository.consume({
        ...identity,
        tokenHash: sha256(confirmationId),
        tool,
        payloadHash: payloadDigest(payload),
        now: now(),
      }, now());
    },

    async cancel(actor: AssistantActor, confirmationId: string) {
      if (!TOKEN_PATTERN.test(confirmationId)) return false;
      const role: AssistantRole = actor.kind === "patient" ? "patient" : actor.role;
      const identity = identityFor(actor, role);
      if (!identity) return false;
      return repository.cancel({ ...identity, tokenHash: sha256(confirmationId), now: now() }, now());
    },
  };
}

export function createAssistantConfirmationRepository(executor: typeof import("@/db").db): ConfirmationRepository {
  const getTable = async () => (await import("@/db/schema")).assistantActionConfirmations;
  return {
    async create(record) {
      const assistantActionConfirmations = await getTable();
      await executor.insert(assistantActionConfirmations).values(record);
    },
    async consume(match, consumedAt) {
      const assistantActionConfirmations = await getTable();
      const rows = await executor.update(assistantActionConfirmations).set({ consumedAt }).where(and(
        eq(assistantActionConfirmations.tokenHash, match.tokenHash),
        eq(assistantActionConfirmations.clinicId, match.clinicId),
        eq(assistantActionConfirmations.actorType, match.actorType),
        eq(assistantActionConfirmations.actorId, match.actorId),
        match.patientAccountId === null ? isNull(assistantActionConfirmations.patientAccountId) : eq(assistantActionConfirmations.patientAccountId, match.patientAccountId),
        eq(assistantActionConfirmations.role, match.role),
        eq(assistantActionConfirmations.tool, match.tool),
        eq(assistantActionConfirmations.payloadHash, match.payloadHash),
        gt(assistantActionConfirmations.expiresAt, match.now),
        isNull(assistantActionConfirmations.consumedAt),
      )).returning({ id: assistantActionConfirmations.id });
      return rows.length === 1;
    },
    async cancel(match, consumedAt) {
      const assistantActionConfirmations = await getTable();
      const rows = await executor.update(assistantActionConfirmations).set({ consumedAt }).where(and(
        eq(assistantActionConfirmations.tokenHash, match.tokenHash),
        eq(assistantActionConfirmations.clinicId, match.clinicId),
        eq(assistantActionConfirmations.actorType, match.actorType),
        eq(assistantActionConfirmations.actorId, match.actorId),
        match.patientAccountId === null ? isNull(assistantActionConfirmations.patientAccountId) : eq(assistantActionConfirmations.patientAccountId, match.patientAccountId),
        eq(assistantActionConfirmations.role, match.role),
        gt(assistantActionConfirmations.expiresAt, match.now),
        isNull(assistantActionConfirmations.consumedAt),
      )).returning({ id: assistantActionConfirmations.id });
      return rows.length === 1;
    },
  };
}

async function databaseRepository(): Promise<ConfirmationRepository> {
  const { db } = await import("@/db");
  return createAssistantConfirmationRepository(db);
}

export async function createAssistantConfirmation(actor: AssistantActor, role: AssistantRole, tool: AssistantWriteToolName, payload: unknown) {
  const service = createAssistantConfirmationService(await databaseRepository());
  return service.create(actor, role, tool, payload);
}

export async function consumeAssistantConfirmation(actor: AssistantActor, confirmationId: string, tool: AssistantWriteToolName, payload: unknown) {
  const service = createAssistantConfirmationService(await databaseRepository());
  return service.consume(actor, confirmationId, tool, payload);
}

export async function cancelAssistantConfirmation(actor: AssistantActor, confirmationId: string) {
  const service = createAssistantConfirmationService(await databaseRepository());
  return service.cancel(actor, confirmationId);
}

export type { ConfirmationRecord, ConfirmationRepository };
