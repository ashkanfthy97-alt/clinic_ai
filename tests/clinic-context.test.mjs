import test from "node:test";
import assert from "node:assert/strict";

import { selectActiveClinicMembership } from "../src/lib/clinic-context.ts";

const rows = [
  { clinicId: 7, role: "doctor", membershipStatus: "active", clinicStatus: "active" },
  { clinicId: 3, role: "receptionist", membershipStatus: "active", clinicStatus: "active" },
  { clinicId: 1, role: "doctor", membershipStatus: "suspended", clinicStatus: "active" },
  { clinicId: 2, role: "doctor", membershipStatus: "active", clinicStatus: "suspended" },
];

test("clinic selection only returns active memberships for active clinics", () => {
  assert.equal(selectActiveClinicMembership(rows)?.clinicId, 3);
  assert.equal(selectActiveClinicMembership(rows, 7)?.clinicId, 7);
  assert.equal(selectActiveClinicMembership(rows, 1), null);
  assert.equal(selectActiveClinicMembership(rows, 2), null);
  assert.equal(selectActiveClinicMembership(rows, 99), null);
});

test("clinic selection is stable and does not treat an untrusted requested id as membership", () => {
  const shuffled = [rows[0], rows[3], rows[1], rows[2]];
  assert.equal(selectActiveClinicMembership(shuffled)?.clinicId, 3);
  assert.equal(selectActiveClinicMembership(shuffled, 99), null);
});
