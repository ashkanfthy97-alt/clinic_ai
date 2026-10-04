import assert from "node:assert/strict";
import test from "node:test";

import { splitPatientAppointments } from "../src/lib/patient-record-sections.ts";

const now = new Date("2026-10-04T08:00:00.000Z");

test("keeps future active appointments upcoming and sorts them chronologically", () => {
  const result = splitPatientAppointments([
    { id: 1, startAt: new Date("2026-10-05T09:00:00.000Z"), status: "scheduled" },
    { id: 2, startAt: new Date("2026-10-04T10:00:00.000Z"), status: "confirmed" },
  ], now);

  assert.deepEqual(result.upcoming.map(({ id }) => id), [2, 1]);
  assert.deepEqual(result.history, []);
});

test("places past and cancelled appointments in reverse-chronological history", () => {
  const result = splitPatientAppointments([
    { id: 1, startAt: new Date("2026-10-05T09:00:00.000Z"), status: "cancelled" },
    { id: 2, startAt: new Date("2026-10-03T09:00:00.000Z"), status: "completed" },
    { id: 3, startAt: new Date("2026-10-02T09:00:00.000Z"), status: "no_show" },
  ], now);

  assert.deepEqual(result.upcoming, []);
  assert.deepEqual(result.history.map(({ id }) => id), [1, 2, 3]);
});
