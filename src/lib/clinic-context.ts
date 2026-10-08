export type ClinicRole = "owner" | "doctor" | "receptionist";
export type ActiveClinicMembership = {
  clinicId: number;
  role: ClinicRole;
  membershipStatus: "active" | "suspended";
  clinicStatus: "pending" | "active" | "suspended" | "closed";
};

/**
 * Select only among memberships already loaded for the authenticated user.
 * A requested clinic id is a selector, never evidence of membership.
 */
export function selectActiveClinicMembership(
  memberships: readonly ActiveClinicMembership[],
  requestedClinicId?: number,
): ActiveClinicMembership | null {
  const eligible = memberships
    .filter((membership) => membership.membershipStatus === "active" && membership.clinicStatus === "active")
    .sort((left, right) => left.clinicId - right.clinicId);

  if (requestedClinicId !== undefined) {
    if (!Number.isSafeInteger(requestedClinicId) || requestedClinicId < 1) return null;
    return eligible.find((membership) => membership.clinicId === requestedClinicId) ?? null;
  }

  return eligible[0] ?? null;
}
