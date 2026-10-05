import assert from "node:assert/strict";
import test from "node:test";

import { getAssistantToolsForRole, isAssistantToolAllowed } from "../src/lib/assistant/policy.ts";

const staffTools = [
  "staff.getDailyReport",
  "staff.searchPatients",
  "staff.getPatientRecord",
  "staff.getDentalChart",
  "staff.getTreatmentProgress",
  "staff.getSchedule",
  "staff.findAvailableSlots",
  "staff.updatePatientProfile",
  "staff.updateMedicalHistory",
  "staff.updatePatientNote",
  "staff.updateDentalChart",
  "staff.createTreatment",
  "staff.updateTreatment",
  "staff.completeTreatment",
  "staff.createAppointment",
  "staff.updateAppointment",
  "staff.cancelAppointment",
  "staff.updateDoctorAvailability",
];

test("patient assistant has only its three approved services", () => {
  assert.deepEqual(getAssistantToolsForRole("patient"), [
    "patient.getTreatmentProgress",
    "patient.getDentalChart",
    "patient.findAvailableSlots",
    "patient.bookAppointment",
  ]);
});

test("doctor and receptionist share the operational and clinical tool allowlist", () => {
  assert.deepEqual(getAssistantToolsForRole("doctor"), staffTools);
  assert.deepEqual(getAssistantToolsForRole("receptionist"), staffTools);
});

test("patient is denied all staff tools and staff are denied patient tools", () => {
  for (const tool of staffTools) assert.equal(isAssistantToolAllowed("patient", tool), false);
  for (const tool of getAssistantToolsForRole("patient")) {
    assert.equal(isAssistantToolAllowed("doctor", tool), false);
    assert.equal(isAssistantToolAllowed("receptionist", tool), false);
  }
});

test("unknown roles and tools deny by default", () => {
  assert.deepEqual(getAssistantToolsForRole("unknown"), []);
  assert.equal(isAssistantToolAllowed("unknown", "staff.getPatientRecord"), false);
  assert.equal(isAssistantToolAllowed("doctor", "unknown.tool"), false);
});
