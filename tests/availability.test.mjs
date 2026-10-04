import assert from "node:assert/strict";
import test from "node:test";

import { findExactAvailableSlot, generateAvailableSlots } from "../src/lib/availability.ts";

const date = (time) => new Date(`2026-10-01T${time}:00.000Z`);
const range = (start, end) => ({ startAt: date(start), endAt: date(end) });

test("creates ninety-minute slots from a ten oclock work window", () => {
  const slots = generateAvailableSlots({
    workWindows: [range("10:00", "13:00")], unavailable: [], booked: [], durationMinutes: 90,
    now: date("09:00"),
  });
  assert.deepEqual(slots, [range("10:00", "11:30"), range("11:30", "13:00")]);
});

test("subtracts absences before splitting and drops short remainders", () => {
  const slots = generateAvailableSlots({
    workWindows: [range("10:00", "17:00")], unavailable: [range("12:00", "13:30")], booked: [],
    durationMinutes: 90, now: date("09:00"),
  });
  assert.deepEqual(slots, [range("10:00", "11:30"), range("13:30", "15:00"), range("15:00", "16:30")]);
});

test("removes booked overlaps and past slots but allows boundary-touching slots", () => {
  const slots = generateAvailableSlots({
    workWindows: [range("10:00", "16:00")], unavailable: [], booked: [range("11:00", "12:30")],
    durationMinutes: 90, now: date("11:30"),
  });
  assert.deepEqual(slots, [range("13:00", "14:30"), range("14:30", "16:00")]);
});

test("drops windows shorter than one complete slot", () => {
  assert.deepEqual(generateAvailableSlots({
    workWindows: [range("10:00", "11:29")], unavailable: [], booked: [],
    durationMinutes: 90, now: date("09:00"),
  }), []);
});

test("accepts only an exact start from the generated slot list", () => {
  const slots = [range("10:00", "11:30")];
  assert.deepEqual(findExactAvailableSlot(slots, date("10:00")), slots[0]);
  assert.equal(findExactAvailableSlot(slots, date("10:15")), undefined);
});
