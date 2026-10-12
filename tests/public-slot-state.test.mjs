import assert from "node:assert/strict";
import test from "node:test";
import { makeBookingRequestId, publicSlotsStatus } from "../src/lib/booking/public-slot-state.ts";

test("public slot loading error stays distinct from a day with no slots", () => {
  assert.equal(publicSlotsStatus({ ok: false }), "unavailable");
  assert.equal(publicSlotsStatus({ ok: true, slots: [] }), "empty");
});

test("public slot success reports available only when slots exist", () => {
  assert.equal(publicSlotsStatus({ ok: true, slots: [{ start: "2026-10-10T10:00", end: "2026-10-10T10:30" }] }), "available");
});

test("booking request ID is created only after device initialization succeeds", () => {
  const validId = "123e4567-e89b-12d3-a456-426614174000";
  assert.equal(makeBookingRequestId(false, () => validId), null);
  assert.equal(makeBookingRequestId(true, () => validId), validId);
  assert.equal(makeBookingRequestId(true, () => "not-a-uuid"), null);
  assert.equal(makeBookingRequestId(true, () => { throw new Error("crypto unavailable"); }), null);
});
