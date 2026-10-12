import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { clinicMemberships, clinics } from "@/db/schema";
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
  readonly [scopeBrand]: true;
};

export type PlatformAdminContext = {
  readonly userId: string;
  readonly [adminBrand]: true;
};

export async function requirePlatformAdmin(): Promise<PlatformAdminContext> {
  const user = await getCurrentUser();
  if (!user || user.platformRole !== "platform_admin") throw new AuthorizationError();
  return { userId: user.id, [adminBrand]: true };
}

export async function requireClinicMembership(
  clinicId: string,
  allowedRoles: readonly ClinicMembershipRole[],
): Promise<AuthorizedClinicScope> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(clinicId)) {
    throw new AuthorizationError();
  }
  const user = await getCurrentUser();
  if (!user) throw new AuthorizationError();
  const [membership] = await db
    .select({ clinicId: clinicMemberships.clinicId, role: clinicMemberships.role })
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
  if (!membership || !allowedRoles.includes(membership.role)) throw new AuthorizationError();
  return { clinicId: membership.clinicId, userId: user.id, role: membership.role, [scopeBrand]: true };
}
