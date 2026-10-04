import assert from "node:assert/strict";
import test from "node:test";

import { validateDoctorSchedule } from "../src/lib/availability-validation.ts";

const valid = {
  slotDurationMinutes: 90,
  workingDays: [{ dayOfWeek: 0, startTime: "10:00", endTime: "18:00" }],
  weeklyAbsences: [{ dayOfWeek: 0, startTime: "13:00", endTime: "14:00" }],
  timeOff: [],
};

test("accepts valid weekly work hours and absences inside the day", () => {
  assert.equal(validateDoctorSchedule(valid).ok, true);
});

test("rejects invalid duration, duplicate days, invalid hours, and out-of-hours absence", () => {
  assert.equal(validateDoctorSchedule({ ...valid, slotDurationMinutes: 10 }).ok, false);
  assert.equal(validateDoctorSchedule({ ...valid, workingDays: [...valid.workingDays, valid.workingDays[0]] }).ok, false);
  assert.equal(validateDoctorSchedule({ ...valid, workingDays: [{ ...valid.workingDays[0], endTime: "09:00" }] }).ok, false);
  assert.equal(validateDoctorSchedule({ ...valid, weeklyAbsences: [{ ...valid.weeklyAbsences[0], endTime: "19:00" }] }).ok, false);
});

test("rejects date-off intervals that overlap an active appointment", () => {
  const result = validateDoctorSchedule({
    ...valid,
    timeOff: [{ startsAt: "2026-10-03T10:00", endsAt: "2026-10-03T12:00" }],
    activeAppointments: [{ startAt: "2026-10-03T07:30:00.000Z", endAt: "2026-10-03T09:00:00.000Z" }],
  });
  assert.equal(result.ok, false);
});

test("rejects a working-day change that strands an active appointment", () => {
  const result = validateDoctorSchedule({
    ...valid,
    workingDays: [],
    weeklyAbsences: [],
    activeAppointments: [{ startAt: "2026-10-03T07:30:00.000Z", endAt: "2026-10-03T09:00:00.000Z" }],
  });
  assert.equal(result.ok, false);
});
