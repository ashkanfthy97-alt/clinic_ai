import assert from "node:assert/strict";
import test from "node:test";

import { toPatientBusySlots } from "../src/lib/patient-calendar.ts";

test("projects other patients' appointments without identity, reason, or row IDs", () => {
  const result = toPatientBusySlots([{
    id: 8, patientId: 17, firstName: "سارا", phone: "09120000000", reason: "درد دندان", dentistId: 3,
    startAt: new Date("2026-10-03T06:30:00Z"), endAt: new Date("2026-10-03T08:00:00Z"), status: "confirmed",
  }]);
  assert.deepEqual(result, [{ startAt: new Date("2026-10-03T06:30:00Z"), endAt: new Date("2026-10-03T08:00:00Z"), state: "reserved" }]);
  assert.deepEqual(Object.keys(result[0]).sort(), ["endAt", "startAt", "state"]);
});
