import "server-only";

import { and, count, desc, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  auditLog, clinicInvitations, clinicMemberships, clinics, patientSessions, platformAccessGrants,
  platformRoleGrants, staffSessions, users,
} from "@/db/schema";
import { getPlatformSession, type PlatformSession } from "@/lib/platform-session";

export async function getPlatformAdminSession(): Promise<PlatformSession | null> {
  const session = await getPlatformSession();
  if (!session) return null;
  const [grant] = await db.select({ id: platformRoleGrants.id }).from(platformRoleGrants).where(and(
    eq(platformRoleGrants.userId, session.userId), eq(platformRoleGrants.role, "super_admin"), isNull(platformRoleGrants.revokedAt),
  )).limit(1);
  return grant ? session : null;
}

export async function getPlatformDirectory(session: PlatformSession) {
  const [clinicRows, userRows, memberships, platformAdmins, events] = await Promise.all([
    db.select({ id: clinics.id, slug: clinics.slug, name: clinics.name, status: clinics.status, phoneVerified: sql<boolean>`${clinics.phoneVerifiedAt} IS NOT NULL`, createdAt: clinics.createdAt }).from(clinics).orderBy(desc(clinics.createdAt)),
    db.select({ id: users.id, email: users.email, fullName: users.fullName, role: users.role, isActive: users.isActive, createdAt: users.createdAt }).from(users).orderBy(desc(users.createdAt)).limit(500),
    db.select({ clinicId: clinicMemberships.clinicId, userId: clinicMemberships.userId, role: clinicMemberships.role, status: clinicMemberships.status }).from(clinicMemberships),
    db.select({ userId: platformRoleGrants.userId }).from(platformRoleGrants).where(and(eq(platformRoleGrants.role, "super_admin"), isNull(platformRoleGrants.revokedAt))),
    db.select({ id: auditLog.id, clinicId: auditLog.clinicId, actorId: auditLog.actorId, action: auditLog.action, entityId: auditLog.entityId, createdAt: auditLog.createdAt }).from(auditLog)
      .where(inArray(auditLog.action, ["clinic.registration.created", "clinic.registration.verified", "clinic.invitation.created", "clinic.invitation.accepted", "clinic.invitation.delivery_failed", "clinic.status.changed", "platform.admin.bootstrap"]))
      .orderBy(desc(auditLog.createdAt)).limit(50),
  ]);
  await db.insert(auditLog).values({ actorId: session.userId, action: "platform.directory.view", entity: "platform_directory", diff: JSON.stringify({ clinics: clinicRows.length, users: userRows.length }) });
  const clinicCounts = new Map<number, number>();
  const userCounts = new Map<number, number>();
  for (const membership of memberships) {
    clinicCounts.set(membership.clinicId, (clinicCounts.get(membership.clinicId) ?? 0) + 1);
    userCounts.set(membership.userId, (userCounts.get(membership.userId) ?? 0) + 1);
  }
  const adminIds = new Set(platformAdmins.map(({ userId }) => userId));
  return {
    clinics: clinicRows.map((clinic) => ({ ...clinic, memberCount: clinicCounts.get(clinic.id) ?? 0 })),
    users: userRows.map((user) => ({ ...user, clinicCount: userCounts.get(user.id) ?? 0, isPlatformAdmin: adminIds.has(user.id) })),
    events,
  };
}

export async function updateManagedClinicStatus(session: PlatformSession, clinicId: number, status: "active" | "suspended") {
  if (!Number.isSafeInteger(clinicId) || clinicId < 1) return { ok: false as const, code: "invalid_input" as const };
  if (status === "active" && process.env.CLINICAI_TENANT_ENFORCEMENT_READY !== "true") return { ok: false as const, code: "tenant_security_not_ready" as const };
  return db.transaction(async (tx) => {
    const [clinic] = await tx.select({ id: clinics.id, phoneVerifiedAt: clinics.phoneVerifiedAt, status: clinics.status }).from(clinics).where(eq(clinics.id, clinicId)).for("update").limit(1);
    if (!clinic) return { ok: false as const, code: "not_found" as const };
    if (status === "active" && !clinic.phoneVerifiedAt) return { ok: false as const, code: "phone_not_verified" as const };
    await tx.update(clinics).set({ status, updatedAt: new Date() }).where(eq(clinics.id, clinicId));
    if (status === "suspended") {
      const at = new Date();
      await tx.update(staffSessions).set({ revokedAt: at }).where(and(eq(staffSessions.clinicId, clinicId), isNull(staffSessions.revokedAt)));
      await tx.update(patientSessions).set({ revokedAt: at }).where(and(eq(patientSessions.clinicId, clinicId), isNull(patientSessions.revokedAt)));
      await tx.update(clinicInvitations).set({ revokedAt: at }).where(and(eq(clinicInvitations.clinicId, clinicId), isNull(clinicInvitations.acceptedAt), isNull(clinicInvitations.revokedAt)));
    }
    await tx.insert(auditLog).values({ clinicId, actorId: session.userId, action: "clinic.status.changed", entity: "clinics", entityId: String(clinicId), diff: JSON.stringify({ from: clinic.status, to: status }) });
    return { ok: true as const };
  });
}

export async function createPlatformSupportGrant(session: PlatformSession, clinicId: number, purpose: string) {
  const normalizedPurpose = typeof purpose === "string" ? purpose.trim().replace(/\s+/g, " ") : "";
  if (!Number.isSafeInteger(clinicId) || clinicId < 1 || normalizedPurpose.length < 12 || normalizedPurpose.length > 280) return { ok: false as const, code: "invalid_input" as const };
  const [clinic] = await db.select({ id: clinics.id }).from(clinics).where(eq(clinics.id, clinicId)).limit(1);
  if (!clinic) return { ok: false as const, code: "not_found" as const };
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
  const [grant] = await db.insert(platformAccessGrants).values({ userId: session.userId, clinicId, scope: "read_only", purpose: normalizedPurpose, expiresAt }).returning({ id: platformAccessGrants.id });
  if (!grant) return { ok: false as const, code: "unavailable" as const };
  await db.insert(auditLog).values({ clinicId, actorId: session.userId, platformAccessGrantId: grant.id, action: "platform.support_access.granted", entity: "platform_access_grants", entityId: String(grant.id), diff: JSON.stringify({ scope: "read_only", purpose: normalizedPurpose, expiresAt: expiresAt.toISOString() }) });
  return { ok: true as const, grantId: grant.id, expiresAt };
}

export async function revokePlatformSupportGrant(session: PlatformSession, grantId: number) {
  if (!Number.isSafeInteger(grantId) || grantId < 1) return { ok: false as const };
  const [grant] = await db.update(platformAccessGrants).set({ revokedAt: new Date() }).where(and(
    eq(platformAccessGrants.id, grantId), eq(platformAccessGrants.userId, session.userId), isNull(platformAccessGrants.revokedAt), gt(platformAccessGrants.expiresAt, new Date()),
  )).returning({ id: platformAccessGrants.id, clinicId: platformAccessGrants.clinicId });
  if (!grant) return { ok: false as const };
  await db.insert(auditLog).values({ clinicId: grant.clinicId, actorId: session.userId, platformAccessGrantId: grant.id, action: "platform.support_access.revoked", entity: "platform_access_grants", entityId: String(grant.id), diff: JSON.stringify({ revoked: true }) });
  return { ok: true as const };
}

export async function getPlatformSupportSnapshot(session: PlatformSession, clinicId: number, grantId: number) {
  const [grant] = await db.select().from(platformAccessGrants).where(and(
    eq(platformAccessGrants.id, grantId), eq(platformAccessGrants.userId, session.userId), eq(platformAccessGrants.clinicId, clinicId),
    eq(platformAccessGrants.scope, "read_only"), isNull(platformAccessGrants.revokedAt), gt(platformAccessGrants.expiresAt, new Date()),
  )).limit(1);
  if (!grant) return null;
  const [[clinic], [members], [invites]] = await Promise.all([
    db.select({ name: clinics.name, slug: clinics.slug, status: clinics.status, createdAt: clinics.createdAt }).from(clinics).where(eq(clinics.id, clinicId)).limit(1),
    db.select({ count: count() }).from(clinicMemberships).where(and(eq(clinicMemberships.clinicId, clinicId), eq(clinicMemberships.status, "active"))),
    db.select({ count: count() }).from(clinicInvitations).where(and(eq(clinicInvitations.clinicId, clinicId), isNull(clinicInvitations.acceptedAt), isNull(clinicInvitations.revokedAt), gt(clinicInvitations.expiresAt, new Date()))),
  ]);
  if (!clinic) return null;
  await db.insert(auditLog).values({ clinicId, actorId: session.userId, platformAccessGrantId: grant.id, action: "platform.support_access.read", entity: "clinic_support_summary", entityId: String(clinicId), diff: JSON.stringify({ scope: "clinic_metadata_only" }) });
  return { clinic, activeMemberships: Number(members.count), activeInvitations: Number(invites.count), grantExpiresAt: grant.expiresAt };
}
