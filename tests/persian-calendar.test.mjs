import test from "node:test";
import assert from "node:assert/strict";

import { getSaturdayOfIsoWeek, getIsoWeek, formatPersianDate, formatPersianMonth } from "../src/lib/booking/persian-calendar.ts";

test("booking calendar formats selectable dates with Persian calendar labels", () => {
  assert.equal(formatPersianDate("2026-10-12"), "۲۰ مهر ۱۴۰۵");
  assert.match(formatPersianMonth("2026-10-12"), /(?:مهر.*۱۴۰۵|۱۴۰۵.*مهر)/);
});

test("booking calendar weeks start on Saturday and retain ISO dates for availability", () => {
  assert.equal(getSaturdayOfIsoWeek("2026-10-12"), "2026-10-10");
  assert.deepEqual(getIsoWeek("2026-10-10"), [
    "2026-10-10", "2026-10-11", "2026-10-12", "2026-10-13",
    "2026-10-14", "2026-10-15", "2026-10-16",
  ]);
});
