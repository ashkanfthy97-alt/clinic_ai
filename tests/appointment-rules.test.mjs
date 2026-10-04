import assert from "node:assert/strict";
import test from "node:test";

import {
  canApplyAppointmentAction,
  isValidAppointmentWindow,
} from "../src/lib/appointment-rules.ts";

test("only scheduled appointments can be confirmed", () => {
  assert.equal(canApplyAppointmentAction("scheduled", "confirm"), true);
  assert.equal(canApplyAppointmentAction("confirmed", "confirm"), false);
  assert.equal(canApplyAppointmentAction("completed", "confirm"), false);
});

test("check-in and cancellation actions accept only active appointments", () => {
  assert.equal(canApplyAppointmentAction("scheduled", "check-in"), true);
  assert.equal(canApplyAppointmentAction("confirmed", "check-in"), true);
  assert.equal(canApplyAppointmentAction("cancelled", "check-in"), false);
  assert.equal(canApplyAppointmentAction("scheduled", "cancel"), true);
  assert.equal(canApplyAppointmentAction("no_show", "cancel"), false);
});

test("appointment time window must be future and positive", () => {
  const now = new Date("2026-10-03T05:00:00.000Z");
  assert.equal(
    isValidAppointmentWindow(new Date("2026-10-03T06:00:00.000Z"), new Date("2026-10-03T06:45:00.000Z"), now),
    true,
  );
  assert.equal(
    isValidAppointmentWindow(new Date("2026-10-03T04:00:00.000Z"), new Date("2026-10-03T04:45:00.000Z"), now),
    false,
  );
  assert.equal(
    isValidAppointmentWindow(new Date("2026-10-03T06:45:00.000Z"), new Date("2026-10-03T06:00:00.000Z"), now),
    false,
  );
});
