import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { auditLog, clinicMemberships, clinics, platformRoleGrants, users } from "@/db/schema";
import { normalizeInvitationEmail } from "@/lib/clinic-invitation-rules";

export async function bootstrapFirstPlatformAdmin(database: typeof db, rawEmail: unknown): Promise<{ ok: true; userId: number } | { ok: false; code: "invalid_email" | "already_initialized" | "not_eligible" | "unavailable" }> {
  const email = normalizeInvitationEmail(rawEmail);
  if (!email) return { ok: false, code: "invalid_email" };
  try {
    return await database.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(735991248002)`);
      const existingGrant = await tx.select({ id: platformRoleGrants.id }).from(platformRoleGrants).limit(1);
      if (existingGrant.length) return { ok: false as const, code: "already_initialized" as const };
      const [candidate] = await tx.select({ id: users.id }).from(users)
        .innerJoin(clinicMemberships, eq(clinicMemberships.userId, users.id))
        .innerJoin(clinics, eq(clinics.id, clinicMemberships.clinicId))
        .where(and(sql`lower(${users.email}) = ${email}`, eq(users.isActive, true), eq(clinicMemberships.role, "owner"), eq(clinicMemberships.status, "active"), eq(clinics.status, "active"))).limit(1);
      if (!candidate) return { ok: false as const, code: "not_eligible" as const };
      await tx.insert(platformRoleGrants).values({ userId: candidate.id, role: "super_admin" });
      await tx.insert(auditLog).values({ actorId: candidate.id, action: "platform.admin.bootstrap", entity: "platform_role_grants", diff: JSON.stringify({ method: "one_time_operator_cli" }) });
      return { ok: true as const, userId: candidate.id };
    });
  } catch { return { ok: false, code: "unavailable" }; }
}
