import "server-only";
import { and, eq, inArray, isNull, gt, sql } from "drizzle-orm";
import { createHash } from "node:crypto";
import { db } from "@/db/client";
import {
  auditEvents,
  clinicBranches,
  clinicMemberships,
  clinicPractitioners,
  practitionerBranches,
  services,
  serviceBranches,
  servicePractitioners,
  weeklySchedules,
  scheduleExceptions,
  staffInvites,
} from "@/db/schema";
import {
  AuthorizationError,
  assertClinicScope,
  assertPlatformAdmin,
  requirePlatformAdmin,
  type PlatformAdminContext,
  type AuthorizedClinicScope,
} from "@/lib/auth/authorization";
import { boundedText, isUuid } from "@/lib/http";

export const operationRoles = [
  "owner",
  "manager",
  "doctor",
  "receptionist",
] as const;
const managers = ["owner", "manager"] as const;
type Connection = Pick<typeof db, "select" | "insert" | "update" | "delete">;
export class OperationInputError extends Error {
  constructor() {
    super("Invalid clinic operation");
  }
}
function fail(): never {
  throw new OperationInputError();
}
function text(value: unknown, max: number, fallback?: string): string {
  return boundedText(value ?? fallback, max) ?? fail();
}
function id(value: unknown): string {
  return typeof value === "string" && isUuid(value) ? value : fail();
}
function optionalId(value: unknown): string | null {
  return value === undefined || value === null || value === ""
    ? null
    : id(value);
}
function integer(
  value: unknown,
  min: number,
  max: number,
  fallback?: number,
): number {
  const n = Number(value ?? fallback);
  return (typeof value === "number" ||
    typeof value === "string" ||
    value === undefined) &&
    Number.isInteger(n) &&
    n >= min &&
    n <= max
    ? n
    : fail();
}
function active(value: unknown, fallback = true): boolean {
  if (value === undefined) return fallback;
  if (value === true || value === "true") return true;
  if (value === false || value === "false") return false;
  return fail();
}
function list(value: unknown): string[] {
  const values =
    typeof value === "string"
      ? value
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean)
      : value;
  if (
    !Array.isArray(values) ||
    values.length > 50 ||
    values.some((x) => typeof x !== "string" || x.length > 120)
  )
    return fail();
  return [...new Set(values)] as string[];
}
function ids(value: unknown): string[] {
  const values = list(value);
  if (!values.length) return fail();
  return values.map(id);
}
export function validTimeZone(value: unknown): string {
  const zone = text(value, 100, "Asia/Tehran");
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone }).format();
    return zone;
  } catch {
    return fail();
  }
}
async function branch(
  connection: Connection,
  scope: AuthorizedClinicScope,
  branchId: string,
  lock = false,
) {
  const query = connection
    .select()
    .from(clinicBranches)
    .where(
      and(
        eq(clinicBranches.clinicId, scope.clinicId),
        eq(clinicBranches.id, branchId),
      ),
    )
    .limit(1);
  const [row] = await (lock ? query.for("update") : query);
  if (!row) throw new AuthorizationError();
  return row;
}
async function practitioner(
  connection: Connection,
  scope: AuthorizedClinicScope,
  practitionerId: string,
  lock = false,
) {
  const query = connection
    .select()
    .from(clinicPractitioners)
    .where(
      and(
        eq(clinicPractitioners.clinicId, scope.clinicId),
        eq(clinicPractitioners.id, practitionerId),
      ),
    )
    .limit(1);
  const [row] = await (lock ? query.for("update") : query);
  if (!row || (scope.role === "doctor" && row.userId !== scope.userId))
    throw new AuthorizationError();
  return row;
}
async function scheduleTarget(
  connection: Connection,
  scope: AuthorizedClinicScope,
  branchId: string,
  practitionerId: string | null,
) {
  await branch(connection, scope, branchId);
  if (scope.role === "doctor" && !practitionerId)
    throw new AuthorizationError();
  if (practitionerId) {
    const p = await practitioner(connection, scope, practitionerId);
    if (!p.active) throw new OperationInputError();
    const [assignment] = await connection
      .select()
      .from(practitionerBranches)
      .where(
        and(
          eq(practitionerBranches.clinicId, scope.clinicId),
          eq(practitionerBranches.practitionerId, p.id),
          eq(practitionerBranches.branchId, branchId),
        ),
      )
      .limit(1);
    if (!assignment) throw new AuthorizationError();
  }
}
async function audit(
  connection: Connection,
  scope: AuthorizedClinicScope,
  action: string,
  targetType: string,
  targetId: string,
) {
  await connection.insert(auditEvents).values({
    actorUserId: scope.userId,
    clinicId: scope.clinicId,
    action,
    targetType,
    targetId,
  });
}

export async function getBranch(
  scope: AuthorizedClinicScope,
  branchId: string,
) {
  await assertClinicScope(scope, operationRoles);
  const row = await branch(db, scope, id(branchId));
  if (scope.role === "doctor") {
    const own = await listClinicOperations(scope);
    if (!own.branches.some((x) => x.id === row.id))
      throw new AuthorizationError();
  }
  return row;
}
export async function listClinicOperations(scope: AuthorizedClinicScope) {
  await assertClinicScope(scope, operationRoles);
  const clinicId = scope.clinicId;
  const branches = await db
    .select()
    .from(clinicBranches)
    .where(eq(clinicBranches.clinicId, clinicId));
  const practitioners = await db
    .select()
    .from(clinicPractitioners)
    .where(eq(clinicPractitioners.clinicId, clinicId));
  const branchAssignments = await db
    .select()
    .from(practitionerBranches)
    .where(eq(practitionerBranches.clinicId, clinicId));
  const serviceAssignments = await db
    .select()
    .from(servicePractitioners)
    .where(eq(servicePractitioners.clinicId, clinicId));
  const serviceLocations = await db
    .select()
    .from(serviceBranches)
    .where(eq(serviceBranches.clinicId, clinicId));
  const serviceRows = await db
    .select()
    .from(services)
    .where(eq(services.clinicId, clinicId));
  const schedules = await db
    .select()
    .from(weeklySchedules)
    .where(eq(weeklySchedules.clinicId, clinicId));
  const exceptions = await db
    .select()
    .from(scheduleExceptions)
    .where(eq(scheduleExceptions.clinicId, clinicId));
  if (scope.role !== "doctor")
    return {
      branches,
      practitioners,
      services: serviceRows,
      schedules,
      exceptions,
      branchAssignments,
      serviceAssignments,
      serviceLocations,
    };
  const own = practitioners.filter(
      (p) => p.userId === scope.userId && p.active,
    ),
    pids = new Set(own.map((p) => p.id));
  const ba = branchAssignments.filter((x) => pids.has(x.practitionerId)),
    bids = new Set(ba.map((x) => x.branchId));
  const sa = serviceAssignments.filter((x) => pids.has(x.practitionerId)),
    sids = new Set(sa.map((x) => x.serviceId));
  return {
    branches: branches.filter((x) => bids.has(x.id)),
    practitioners: own,
    services: serviceRows.filter((x) => sids.has(x.id)),
    schedules: schedules.filter(
      (x) =>
        bids.has(x.branchId) &&
        (x.practitionerId === null || pids.has(x.practitionerId)),
    ),
    exceptions: exceptions.filter(
      (x) =>
        bids.has(x.branchId) &&
        (x.practitionerId === null || pids.has(x.practitionerId)),
    ),
    branchAssignments: ba,
    serviceAssignments: sa,
    serviceLocations: serviceLocations.filter(
      (x) => sids.has(x.serviceId) && bids.has(x.branchId),
    ),
  };
}
export async function saveBranch(
  scope: AuthorizedClinicScope,
  input: Record<string, unknown>,
) {
  await assertClinicScope(scope, managers);
  const branchId = optionalId(input.id);
  const values = {
    name: text(input.name, 160),
    city: text(input.city, 120),
    address: text(input.address, 600),
    ...(input.buildingName === undefined
      ? {}
      : { buildingName: boundedText(input.buildingName, 160) }),
    phone: boundedText(input.phone, 60),
    timeZone: validTimeZone(input.timeZone),
    active: active(input.active),
    accessibility:
      input.accessibility === undefined ? [] : list(input.accessibility),
  };
  return db.transaction(async (tx) => {
    await assertClinicScope(scope, managers, tx, true);
    const existing = branchId ? await branch(tx, scope, branchId, true) : null;
    const changed = existing
      ? branchReviewFingerprint(existing) !==
        branchReviewFingerprint({ ...existing, ...values })
      : true;
    const [row] = branchId
      ? await tx
          .update(clinicBranches)
          .set({
            ...values,
            isPublished: changed ? false : existing!.isPublished,
            reviewRequired: changed || existing!.reviewRequired,
            reviewRevision: sql`${clinicBranches.reviewRevision}+1`,
          })
          .where(
            and(
              eq(clinicBranches.clinicId, scope.clinicId),
              eq(clinicBranches.id, branchId),
            ),
          )
          .returning()
      : await tx
          .insert(clinicBranches)
          .values({ ...values, clinicId: scope.clinicId, reviewRequired: true })
          .returning();
    await audit(tx, scope, "branch.saved", "clinic_branch", row.id);
    if (changed)
      await audit(tx, scope, "branch.review_required", "clinic_branch", row.id);
    return row;
  });
}
export async function savePractitioner(
  scope: AuthorizedClinicScope,
  input: Record<string, unknown>,
) {
  await assertClinicScope(scope, managers);
  const practitionerId = optionalId(input.id),
    userId = optionalId(input.userId),
    branchIds = ids(input.branchIds);
  const values = {
    userId,
    displayName: text(input.displayName, 160),
    specialty: text(input.specialty, 160),
    biography: boundedText(input.biography, 2000),
    languages: input.languages === undefined ? [] : list(input.languages),
    active: active(input.active),
  };
  return db.transaction(async (tx) => {
    await assertClinicScope(scope, managers, tx, true);
    if (practitionerId) await practitioner(tx, scope, practitionerId, true);
    if (userId) {
      const [membership] = await tx
        .select()
        .from(clinicMemberships)
        .where(
          and(
            eq(clinicMemberships.clinicId, scope.clinicId),
            eq(clinicMemberships.userId, userId),
            eq(clinicMemberships.role, "doctor"),
            eq(clinicMemberships.active, true),
          ),
        )
        .limit(1);
      if (!membership) throw new AuthorizationError();
    }
    for (const bid of branchIds) await branch(tx, scope, bid);
    // Never carry a cached approval into an owner save. Review is bound to a
    // locked revision, and every save atomically withdraws that revision's approval.
    const [row] = practitionerId
      ? await tx
          .update(clinicPractitioners)
          .set({
            ...values,
            credentialVerified: false,
            identityRevision: sql`${clinicPractitioners.identityRevision}+1`,
          })
          .where(
            and(
              eq(clinicPractitioners.clinicId, scope.clinicId),
              eq(clinicPractitioners.id, practitionerId),
            ),
          )
          .returning()
      : await tx
          .insert(clinicPractitioners)
          .values({ ...values, clinicId: scope.clinicId })
          .returning();
    await tx
      .delete(practitionerBranches)
      .where(
        and(
          eq(practitionerBranches.clinicId, scope.clinicId),
          eq(practitionerBranches.practitionerId, row.id),
        ),
      );
    await tx.insert(practitionerBranches).values(
      branchIds.map((branchId) => ({
        clinicId: scope.clinicId,
        practitionerId: row.id,
        branchId,
      })),
    );
    await audit(tx, scope, "practitioner.saved", "clinic_practitioner", row.id);
    return row;
  });
}
export async function saveService(
  scope: AuthorizedClinicScope,
  input: Record<string, unknown>,
) {
  await assertClinicScope(scope, managers);
  const serviceId = optionalId(input.id),
    branchIds = ids(input.branchIds),
    practitionerIds = ids(input.practitionerIds),
    status = input.status ?? "draft";
  if (!["draft", "published", "paused", "archived"].includes(String(status)))
    fail();
  const values = {
    name: text(input.name, 160),
    category: text(input.category, 120, "عمومی"),
    description: boundedText(input.description, 2000),
    durationMinutes: integer(input.durationMinutes, 5, 480),
    priceAmount:
      input.priceAmount === undefined ||
      input.priceAmount === null ||
      input.priceAmount === ""
        ? null
        : integer(input.priceAmount, 0, 2147483647),
    currency: text(input.currency, 12, "IRR"),
    minimumNoticeMinutes: integer(input.minimumNoticeMinutes, 0, 129600, 0),
    bufferMinutes: integer(input.bufferMinutes, 0, 240, 0),
    maximumAdvanceDays: integer(input.maximumAdvanceDays, 1, 90, 90),
    bookingPolicy: text(input.bookingPolicy, 2000),
    cancellationPolicy: text(input.cancellationPolicy, 2000),
    patientCancellationHours: integer(input.patientCancellationHours, 0, 720, 24),
    confirmationMode: input.confirmationMode === "immediate" ? "immediate" : input.confirmationMode === undefined || input.confirmationMode === "manual" ? "manual" : fail(),
    status: status as "draft" | "published" | "paused" | "archived",
  };
  return db.transaction(async (tx) => {
    await assertClinicScope(scope, managers, tx, true);
    if (serviceId) {
      const [existing] = await tx
        .select()
        .from(services)
        .where(
          and(
            eq(services.clinicId, scope.clinicId),
            eq(services.id, serviceId),
          ),
        )
        .limit(1);
      if (!existing) throw new AuthorizationError();
    }
    for (const bid of branchIds) await branch(tx, scope, bid);
    for (const pid of practitionerIds) await practitioner(tx, scope, pid);
    const [row] = serviceId
      ? await tx
          .update(services)
          .set(values)
          .where(
            and(
              eq(services.clinicId, scope.clinicId),
              eq(services.id, serviceId),
            ),
          )
          .returning()
      : await tx
          .insert(services)
          .values({ ...values, clinicId: scope.clinicId })
          .returning();
    await tx
      .delete(serviceBranches)
      .where(
        and(
          eq(serviceBranches.clinicId, scope.clinicId),
          eq(serviceBranches.serviceId, row.id),
        ),
      );
    await tx
      .delete(servicePractitioners)
      .where(
        and(
          eq(servicePractitioners.clinicId, scope.clinicId),
          eq(servicePractitioners.serviceId, row.id),
        ),
      );
    await tx.insert(serviceBranches).values(
      branchIds.map((branchId) => ({
        clinicId: scope.clinicId,
        serviceId: row.id,
        branchId,
      })),
    );
    await tx.insert(servicePractitioners).values(
      practitionerIds.map((practitionerId) => ({
        clinicId: scope.clinicId,
        serviceId: row.id,
        practitionerId,
      })),
    );
    await audit(tx, scope, "service.saved", "service", row.id);
    return row;
  });
}
export async function saveWeeklySchedule(
  scope: AuthorizedClinicScope,
  input: Record<string, unknown>,
) {
  const roles = ["owner", "manager", "doctor"] as const;
  await assertClinicScope(scope, roles);
  const clock = (v: unknown) => {
    if (typeof v !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(v))
      return fail();
    const [h, m] = v.split(":").map(Number);
    return h * 60 + m;
  };
  const startValue =
    input.startTime !== undefined ? clock(input.startTime) : input.startMinute;
  let endValue =
    input.endTime !== undefined ? clock(input.endTime) : input.endMinute;
  if (input.endTime !== undefined && Number(endValue) <= Number(startValue))
    endValue = Number(endValue) + 1440;
  const scheduleId = optionalId(input.id),
    branchId = id(input.branchId),
    practitionerId = optionalId(input.practitionerId),
    weekday = integer(input.weekday, 0, 6),
    startMinute = integer(startValue, 0, 1439),
    endMinute = integer(
      endValue,
      startMinute + 1,
      Math.min(2880, startMinute + 1440),
    );
  let breaks = input.breaks ?? [];
  if (typeof breaks === "string") {
    try {
      breaks = JSON.parse(breaks);
    } catch {
      fail();
    }
  }
  if (!Array.isArray(breaks) || breaks.length > 20) fail();
  if (input.breakStart || input.breakEnd) {
    let start = clock(input.breakStart),
      end = clock(input.breakEnd);
    if (start < startMinute) start += 1440;
    end += Math.floor(start / 1440) * 1440;
    if (end <= start) end += 1440;
    breaks.push({ startMinute: start, endMinute: end });
  }
  const pauses = breaks.map((x) => {
    if (!x || typeof x !== "object") return fail();
    return {
      startMinute: integer(x.startMinute, startMinute, endMinute - 1),
      endMinute: integer(x.endMinute, Number(x.startMinute) + 1, endMinute),
    };
  });
  return db.transaction(async (tx) => {
    await assertClinicScope(scope, roles, tx, true);
    await scheduleTarget(tx, scope, branchId, practitionerId);
    if (scheduleId) {
      const [old] = await tx
        .select()
        .from(weeklySchedules)
        .where(
          and(
            eq(weeklySchedules.clinicId, scope.clinicId),
            eq(weeklySchedules.id, scheduleId),
          ),
        )
        .limit(1);
      if (!old) throw new AuthorizationError();
      await scheduleTarget(tx, scope, old.branchId, old.practitionerId);
    }
    const values = {
      branchId,
      practitionerId,
      weekday,
      startMinute,
      endMinute,
      breaks: pauses,
      active: active(input.active),
    };
    const [row] = scheduleId
      ? await tx
          .update(weeklySchedules)
          .set(values)
          .where(
            and(
              eq(weeklySchedules.clinicId, scope.clinicId),
              eq(weeklySchedules.id, scheduleId),
            ),
          )
          .returning()
      : await tx
          .insert(weeklySchedules)
          .values({ ...values, clinicId: scope.clinicId })
          .returning();
    await audit(tx, scope, "schedule.saved", "weekly_schedule", row.id);
    return row;
  });
}
export async function saveScheduleException(
  scope: AuthorizedClinicScope,
  input: Record<string, unknown>,
) {
  const roles = ["owner", "manager", "doctor"] as const;
  await assertClinicScope(scope, roles);
  const branchId = id(input.branchId),
    practitionerId = optionalId(input.practitionerId),
    kind = text(input.kind, 20),
    reason = text(input.reason, 600);
  if (
    !["closed", "leave", "block"].includes(kind) ||
    (kind === "leave" && !practitionerId) ||
    (scope.role === "doctor" && kind === "closed")
  )
    fail();
  // Require explicit offsets: never interpret a server's local timezone as a branch timezone.
  const instant = (v: unknown) => {
    if (typeof v !== "string" || !/(Z|[+-]\d{2}:\d{2})$/.test(v)) return fail();
    const d = new Date(v);
    return Number.isFinite(d.getTime()) ? d : fail();
  };
  return db.transaction(async (tx) => {
    await assertClinicScope(scope, roles, tx, true);
    await scheduleTarget(tx, scope, branchId, practitionerId);
    const location = await branch(tx, scope, branchId);
    const local = async (v: unknown) => {
      if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v))
        return fail();
      const { wallTimeToUtc } = await import("@/lib/availability/generate");
      const [date, time] = v.split("T"),
        [h, m] = time.split(":").map(Number);
      if (h > 23 || m > 59) fail();
      return wallTimeToUtc(date, h * 60 + m, location.timeZone) ?? fail();
    };
    const from =
        input.localFrom !== undefined
          ? await local(input.localFrom)
          : instant(input.from),
      through =
        input.localThrough !== undefined
          ? await local(input.localThrough)
          : instant(input.through);
    if (through <= from || through.getTime() - from.getTime() > 90 * 86400000)
      fail();
    const [row] = await tx
      .insert(scheduleExceptions)
      .values({
        clinicId: scope.clinicId,
        branchId,
        practitionerId,
        kind,
        reason,
        from,
        through,
        createdByUserId: scope.userId,
      })
      .returning();
    await audit(tx, scope, "schedule.blocked", "schedule_exception", row.id);
    return row;
  });
}
export async function revokeClinicMembership(
  scope: AuthorizedClinicScope,
  userId: string,
) {
  await assertClinicScope(scope, ["owner"]);
  id(userId);
  if (userId === scope.userId) throw new AuthorizationError();
  return db.transaction(async (tx) => {
    await assertClinicScope(scope, ["owner"], tx, true);
    const [member] = await tx
      .select()
      .from(clinicMemberships)
      .where(
        and(
          eq(clinicMemberships.clinicId, scope.clinicId),
          eq(clinicMemberships.userId, userId),
        ),
      )
      .for("update")
      .limit(1);
    if (!member || member.role === "owner" || member.role === "patient")
      throw new AuthorizationError();
    await tx
      .update(clinicMemberships)
      .set({ active: false })
      .where(eq(clinicMemberships.id, member.id));
    await tx
      .update(clinicPractitioners)
      .set({ active: false })
      .where(
        and(
          eq(clinicPractitioners.clinicId, scope.clinicId),
          eq(clinicPractitioners.userId, userId),
        ),
      );
    await audit(
      tx,
      scope,
      "membership.revoked",
      "clinic_membership",
      member.id,
    );
    return { ok: true };
  });
}
export async function revokeStaffInvitation(
  scope: AuthorizedClinicScope,
  inviteId: string,
) {
  await assertClinicScope(scope, ["owner"]);
  id(inviteId);
  return db.transaction(async (tx) => {
    await assertClinicScope(scope, ["owner"], tx, true);
    const [row] = await tx
      .update(staffInvites)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(staffInvites.clinicId, scope.clinicId),
          eq(staffInvites.id, inviteId),
          inArray(staffInvites.role, ["manager", "doctor", "receptionist"]),
        ),
      )
      .returning();
    if (!row) throw new AuthorizationError();
    await audit(tx, scope, "staff_invite.revoked", "staff_invite", row.id);
    return { ok: true };
  });
}
export async function reviewPractitionerCredential(
  actor: PlatformAdminContext,
  clinicId: string,
  practitionerId: string,
  verified: boolean,
  expectedIdentityFingerprint: string,
) {
  id(clinicId);
  id(practitionerId);
  if (typeof verified !== "boolean") fail();
  await assertPlatformAdmin(actor);
  return db.transaction(async (tx) => {
    await assertPlatformAdmin(actor);
    const [reviewed] = await tx
      .select()
      .from(clinicPractitioners)
      .where(
        and(
          eq(clinicPractitioners.clinicId, clinicId),
          eq(clinicPractitioners.id, practitionerId),
        ),
      )
      .for("update")
      .limit(1);
    if (!reviewed) throw new AuthorizationError();
    if (
      expectedIdentityFingerprint !== practitionerIdentityFingerprint(reviewed)
    )
      throw new OperationInputError();
    const [row] = await tx
      .update(clinicPractitioners)
      .set({ credentialVerified: verified })
      .where(
        and(
          eq(clinicPractitioners.clinicId, clinicId),
          eq(clinicPractitioners.id, practitionerId),
        ),
      )
      .returning();
    if (!row) throw new AuthorizationError();
    await tx.insert(auditEvents).values({
      actorUserId: actor.userId,
      clinicId,
      action: "practitioner.credential_reviewed",
      targetType: "clinic_practitioner",
      targetId: row.id,
      metadata: { verified, revision: reviewed.identityRevision },
    });
    return { ok: true };
  });
}
export async function listPractitionerReviews() {
  await requirePlatformAdmin();
  const rows = await db
    .select()
    .from(clinicPractitioners)
    .where(eq(clinicPractitioners.active, true));
  return rows.map((row) => ({
    ...row,
    identityFingerprint: practitionerIdentityFingerprint(row),
  }));
}
export function practitionerIdentityFingerprint(
  p: Pick<
    typeof clinicPractitioners.$inferSelect,
    | "clinicId"
    | "id"
    | "identityRevision"
    | "userId"
    | "displayName"
    | "specialty"
  >,
) {
  return createHash("sha256")
    .update(
      JSON.stringify([
        p.clinicId,
        p.id,
        p.identityRevision,
        p.userId,
        p.displayName,
        p.specialty,
      ]),
    )
    .digest("hex");
}
export function branchReviewFingerprint(b: typeof clinicBranches.$inferSelect) {
  return createHash("sha256")
    .update(
      JSON.stringify([
        b.clinicId,
        b.id,
        b.reviewRevision,
        b.name,
        b.buildingName,
        b.city,
        b.address,
        b.timeZone,
        b.phone,
        b.accessibility,
        b.active,
      ]),
    )
    .digest("hex");
}
export async function listBranchReviews() {
  await requirePlatformAdmin();
  const rows = await db
    .select()
    .from(clinicBranches)
    .where(eq(clinicBranches.reviewRequired, true));
  return rows.map((row) => ({
    ...row,
    reviewFingerprint: branchReviewFingerprint(row),
  }));
}
export async function reviewBranchPublication(
  actor: PlatformAdminContext,
  clinicId: string,
  branchId: string,
  expectedFingerprint: string,
) {
  id(clinicId);
  id(branchId);
  await assertPlatformAdmin(actor);
  return db.transaction(async (tx) => {
    await assertPlatformAdmin(actor);
    const [reviewed] = await tx
      .select()
      .from(clinicBranches)
      .where(
        and(
          eq(clinicBranches.clinicId, clinicId),
          eq(clinicBranches.id, branchId),
        ),
      )
      .for("update")
      .limit(1);
    if (!reviewed) throw new AuthorizationError();
    if (
      !reviewed.reviewRequired ||
      !reviewed.active ||
      expectedFingerprint !== branchReviewFingerprint(reviewed)
    )
      throw new OperationInputError();
    await tx
      .update(clinicBranches)
      .set({ isPublished: true, reviewRequired: false })
      .where(
        and(
          eq(clinicBranches.clinicId, clinicId),
          eq(clinicBranches.id, branchId),
        ),
      );
    await tx.insert(auditEvents).values({
      actorUserId: actor.userId,
      clinicId,
      action: "branch.publication_reviewed",
      targetType: "clinic_branch",
      targetId: branchId,
      metadata: { revision: reviewed.reviewRevision },
    });
    return { ok: true };
  });
}
export async function listStaffInvitations(scope: AuthorizedClinicScope) {
  await assertClinicScope(scope, ["owner"]);
  return db
    .select({
      id: staffInvites.id,
      email: staffInvites.email,
      role: staffInvites.role,
      expiresAt: staffInvites.expiresAt,
    })
    .from(staffInvites)
    .where(
      and(
        eq(staffInvites.clinicId, scope.clinicId),
        isNull(staffInvites.acceptedAt),
        isNull(staffInvites.revokedAt),
        gt(staffInvites.expiresAt, new Date()),
        inArray(staffInvites.role, ["manager", "doctor", "receptionist"]),
      ),
    );
}
