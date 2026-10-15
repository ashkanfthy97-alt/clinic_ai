import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { clinicMemberships, clinics, users } from "@/db/schema";
import {
  assertClinicScope,
  type AuthorizedClinicScope,
} from "@/lib/auth/authorization";

export async function getClinicForMember(scope: AuthorizedClinicScope) {
  await assertClinicScope(scope, [
    "owner",
    "manager",
    "doctor",
    "receptionist",
    "patient",
  ]);
  const [clinic] = await db
    .select({
      id: clinics.id,
      slug: clinics.slug,
      name: clinics.name,
      treatmentCategory: clinics.treatmentCategory,
      description: clinics.description,
      publicPhone: clinics.publicPhone,
      publicAddress: clinics.publicAddress,
      status: clinics.status,
    })
    .from(clinics)
    .innerJoin(
      clinicMemberships,
      and(
        eq(clinicMemberships.clinicId, clinics.id),
        eq(clinicMemberships.userId, scope.userId),
        eq(clinicMemberships.active, true),
      ),
    )
    .where(and(eq(clinics.id, scope.clinicId), eq(clinics.status, "active")))
    .limit(1);
  return clinic ?? null;
}

export async function listClinicMembers(scope: AuthorizedClinicScope) {
  await assertClinicScope(scope, ["owner", "manager", "doctor"]);
  return db
    .select({
      userId: users.id,
      displayName: users.displayName,
      email: users.email,
      role: clinicMemberships.role,
      active: clinicMemberships.active,
    })
    .from(clinicMemberships)
    .innerJoin(users, eq(users.id, clinicMemberships.userId))
    .where(eq(clinicMemberships.clinicId, scope.clinicId));
}
