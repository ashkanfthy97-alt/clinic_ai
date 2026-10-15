import "server-only";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import {
  adminMfa,
  clinicMemberships,
  clinics,
  sessions,
  users,
} from "@/db/schema";
import type { ClinicMembershipRole } from "@/db/schema";
import { getCurrentUser } from "./session";

export class AuthorizationError extends Error {
  constructor() {
    super("Not authorized");
    this.name = "AuthorizationError";
  }
}

const scopeBrand: unique symbol = Symbol("authorized-clinic-scope");
const adminBrand: unique symbol = Symbol("platform-admin-context");

export type AuthorizedClinicScope = {
  readonly clinicId: string;
  readonly userId: string;
  readonly role: ClinicMembershipRole;
  readonly sessionId: string;
  readonly [scopeBrand]: true;
};

export type PlatformAdminContext = {
  readonly userId: string;
  readonly sessionId: string;
  readonly [adminBrand]: true;
};

export async function requirePlatformAdmin(): Promise<PlatformAdminContext> {
  const user = await getCurrentUser();
  if (!user || user.platformRole !== "platform_admin")
    throw new AuthorizationError();
  const actor = {
    userId: user.id,
    sessionId: user.sessionId,
    [adminBrand]: true as const,
  };
  await assertPlatformAdmin(actor);
  return actor;
}

export async function requireClinicMembership(
  clinicId: string,
  allowedRoles: readonly ClinicMembershipRole[],
): Promise<AuthorizedClinicScope> {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      clinicId,
    )
  ) {
    throw new AuthorizationError();
  }
  const user = await getCurrentUser();
  if (!user) throw new AuthorizationError();
  const [membership] = await db
    .select({
      clinicId: clinicMemberships.clinicId,
      role: clinicMemberships.role,
    })
    .from(clinicMemberships)
    .innerJoin(clinics, eq(clinics.id, clinicMemberships.clinicId))
    .where(
      and(
        eq(clinicMemberships.userId, user.id),
        eq(clinicMemberships.clinicId, clinicId),
        eq(clinicMemberships.active, true),
        eq(clinics.status, "active"),
      ),
    )
    .limit(1);
  if (!membership || !allowedRoles.includes(membership.role))
    throw new AuthorizationError();
  return {
    clinicId: membership.clinicId,
    userId: user.id,
    role: membership.role,
    sessionId: user.sessionId,
    [scopeBrand]: true,
  };
}

// Scopes are capabilities, but never cache membership/session authority across operations.
export async function assertClinicScope(
  scope: AuthorizedClinicScope,
  allowedRoles: readonly ClinicMembershipRole[],
  connection: Pick<typeof db, "select"> = db,
  lock = false,
) {
  if (scope[scopeBrand] !== true || !allowedRoles.includes(scope.role))
    throw new AuthorizationError();
  if (lock) {
    // Acquire authority rows separately, in a fixed order. Password reset,
    // account disabling and MFA already lock users before touching sessions.
    // A joined SELECT locking only membership can retain a stale session/user/
    // clinic snapshot after waiting. Re-read the complete authority below only
    // after these locks are held, and keep them through the protected mutation.
    // NO KEY UPDATE blocks revocation/status changes but remains compatible
    // with FK KEY SHARE checks (notably audit inserts in profile transactions).
    const [account] = await connection.select({ id: users.id }).from(users)
      .where(eq(users.id, scope.userId)).for("no key update").limit(1);
    const [session] = await connection.select({ id: sessions.id }).from(sessions)
      .where(and(eq(sessions.id, scope.sessionId), eq(sessions.userId, scope.userId)))
      .for("no key update").limit(1);
    const [clinic] = await connection.select({ id: clinics.id }).from(clinics)
      .where(eq(clinics.id, scope.clinicId)).for("no key update").limit(1);
    const [member] = await connection.select({ id: clinicMemberships.id }).from(clinicMemberships)
      .where(and(eq(clinicMemberships.clinicId, scope.clinicId), eq(clinicMemberships.userId, scope.userId)))
      .for("no key update").limit(1);
    if (!account || !session || !clinic || !member) throw new AuthorizationError();
  }
  const query = connection
    .select({ role: clinicMemberships.role })
    .from(clinicMemberships)
    .innerJoin(clinics, eq(clinics.id, clinicMemberships.clinicId))
    .innerJoin(users, eq(users.id, clinicMemberships.userId))
    .innerJoin(
      sessions,
      and(eq(sessions.userId, users.id), eq(sessions.id, scope.sessionId)),
    )
    .where(
      and(
        eq(clinicMemberships.clinicId, scope.clinicId),
        eq(clinicMemberships.userId, scope.userId),
        eq(clinicMemberships.active, true),
        eq(clinics.status, "active"),
        isNull(users.disabledAt),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, new Date()),
      ),
    )
    .limit(1);
  const [membership] = await query;
  if (
    !membership ||
    membership.role !== scope.role ||
    !allowedRoles.includes(membership.role)
  )
    throw new AuthorizationError();
}

export async function assertPlatformAdmin(actor: PlatformAdminContext) {
  const [allowed] = await db
    .select({ id: users.id })
    .from(users)
    .innerJoin(
      sessions,
      and(eq(sessions.userId, users.id), eq(sessions.id, actor.sessionId)),
    )
    .innerJoin(adminMfa, eq(adminMfa.userId, users.id))
    .where(
      and(
        eq(users.id, actor.userId),
        eq(users.platformRole, "platform_admin"),
        isNull(users.disabledAt),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, new Date()),
        gt(sessions.mfaVerifiedAt, new Date(Date.now() - 12 * 60 * 60 * 1000)),
        gt(adminMfa.enabledAt, new Date(0)),
      ),
    )
    .limit(1);
  if (!allowed) throw new AuthorizationError();
}
