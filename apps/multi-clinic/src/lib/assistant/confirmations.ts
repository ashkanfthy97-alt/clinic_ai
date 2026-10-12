import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { assistantConfirmations } from "@/db/schema";
import { assertClinicScope, AuthorizationError, type AuthorizedClinicScope } from "@/lib/auth/authorization";
import type { ClinicalTx } from "@/lib/clinical/records";

function stable(value: unknown, depth = 0): string {
  if (depth > 8) throw new Error("Invalid confirmation payload");
  if (value === null || typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number" && Number.isFinite(value)) return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((item) => stable(item, depth + 1)).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b));
    if (entries.length > 100) throw new Error("Invalid confirmation payload");
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${stable(item, depth + 1)}`).join(",")}}`;
  }
  throw new Error("Invalid confirmation payload");
}
function payloadHash(payload: unknown) {
  const serialized = stable(payload);
  if (serialized.length > 20000) throw new Error("Invalid confirmation payload");
  return createHash("sha256").update(serialized).digest("hex");
}
function tokenHash(token: string) { return createHash("sha256").update(token).digest("hex"); }

export async function issueAssistantConfirmation(scope: AuthorizedClinicScope, payload: unknown): Promise<string> {
  if (scope.role !== "doctor") throw new AuthorizationError();
  await assertClinicScope(scope, ["doctor"]);
  const token = randomBytes(32).toString("base64url");
  await db.insert(assistantConfirmations).values({
    tokenHash: tokenHash(token), actorUserId: scope.userId, clinicId: scope.clinicId,
    role: scope.role, payloadHash: payloadHash(payload), expiresAt: new Date(Date.now() + 5 * 60_000),
  });
  return token;
}

export async function consumeAssistantConfirmation<T>(
  scope: AuthorizedClinicScope,
  token: string,
  payload: unknown,
  execute: (connection: ClinicalTx) => Promise<T>,
): Promise<T> {
  if (scope.role !== "doctor" || typeof token !== "string" || token.length < 32 || token.length > 128) throw new AuthorizationError();
  return db.transaction(async (tx) => {
    await assertClinicScope(scope, ["doctor"], tx, true);
    const now = new Date();
    const [row] = await tx.select().from(assistantConfirmations).where(and(
      eq(assistantConfirmations.tokenHash, tokenHash(token)),
      eq(assistantConfirmations.actorUserId, scope.userId),
      eq(assistantConfirmations.clinicId, scope.clinicId),
      eq(assistantConfirmations.role, scope.role),
      eq(assistantConfirmations.payloadHash, payloadHash(payload)),
      gt(assistantConfirmations.expiresAt, now), isNull(assistantConfirmations.consumedAt),
    )).for("update").limit(1);
    if (!row) throw new AuthorizationError();
    const [consumed] = await tx.update(assistantConfirmations).set({ consumedAt: now }).where(and(
      eq(assistantConfirmations.id, row.id), isNull(assistantConfirmations.consumedAt), gt(assistantConfirmations.expiresAt, now),
    )).returning({ id: assistantConfirmations.id });
    if (!consumed) throw new AuthorizationError();
    return execute(tx);
  });
}
