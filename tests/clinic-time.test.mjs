import assert from "node:assert/strict";
import test from "node:test";

import {
  clinicDayRange,
  clinicWeekRange,
  clinicWeekDays,
  shiftClinicDate,
  parseClinicDateTimeLocal,
  toClinicDateTimeLocal,
} from "../src/lib/clinic-time.ts";

test("interprets local clinic datetimes in Asia/Tehran", () => {
  const date = parseClinicDateTimeLocal("2026-10-03T09:00");

  assert.equal(date?.toISOString(), "2026-10-03T05:30:00.000Z");
  assert.equal(date && toClinicDateTimeLocal(date), "2026-10-03T09:00");
});

test("rejects invalid or nonexistent local datetimes", () => {
  assert.equal(parseClinicDateTimeLocal("2026-02-30T09:00"), null);
  assert.equal(parseClinicDateTimeLocal("2026-10-03T25:00"), null);
  assert.equal(parseClinicDateTimeLocal("not-a-date"), null);
});

test("returns the clinic-local day even when the server date is next UTC day", () => {
  const { start, end } = clinicDayRange(new Date("2026-10-03T22:00:00.000Z"));

  assert.equal(start.toISOString(), "2026-10-03T20:30:00.000Z");
  assert.equal(end.toISOString(), "2026-10-04T20:30:00.000Z");
});

test("returns a Saturday-to-Saturday clinic week and all seven local dates", () => {
  const reference = new Date("2026-10-04T08:00:00.000Z"); // Sunday in Tehran
  const { start, end } = clinicWeekRange(reference);

  assert.equal(toClinicDateTimeLocal(start), "2026-10-03T00:00");
  assert.equal(toClinicDateTimeLocal(end), "2026-10-10T00:00");
  assert.equal(toClinicDateTimeLocal(shiftClinicDate(start, -7)), "2026-09-26T00:00");
  assert.equal(toClinicDateTimeLocal(shiftClinicDate(start, 7)), "2026-10-10T00:00");
  assert.deepEqual(
    clinicWeekDays(reference).map(toClinicDateTimeLocal),
    [
      "2026-10-03T00:00", "2026-10-04T00:00", "2026-10-05T00:00",
      "2026-10-06T00:00", "2026-10-07T00:00", "2026-10-08T00:00",
      "2026-10-09T00:00",
    ],
  );
});
