import assert from "node:assert/strict";
import test from "node:test";
import { normalizeBookingPhone, bookingDay, normalizeOtpCode, otpAllowed } from "../src/lib/booking/rules.ts";
test("all valid Iranian mobile formats share one identity", () => {
  for (const value of ["۰۹۱۲۳۴۵۶۷۸۹", "٠٩١٢٣٤٥٦٧٨٩", "+98 912 345 6789", "00989123456789", "09123456789"]) assert.equal(normalizeBookingPhone(value), "+989123456789");
  for (const value of ["", "02112345678", "0912345678", "abc09123456789"]) assert.equal(normalizeBookingPhone(value), null);
});
test("daily quota resets at midnight Tehran, including a year boundary", () => {
  assert.equal(bookingDay(new Date("2026-10-08T20:29:59Z")), "2026-10-08");
  assert.equal(bookingDay(new Date("2026-10-08T20:30:00Z")), "2026-10-09");
  assert.equal(bookingDay(new Date("2026-12-31T20:30:00Z")), "2027-01-01");
});
test("expired, consumed, undelivered and exhausted OTP challenges cannot authorize", () => {
  const now = new Date("2026-10-08T08:00Z");
  const valid = {expiresAt:new Date(now.getTime()+300000),attempts:0,consumedAt:null,delivered:true};
  assert.equal(otpAllowed(valid, now), true);
  for (const change of [{attempts:5},{consumedAt:now},{delivered:false},{expiresAt:now}]) assert.equal(otpAllowed({...valid,...change}, now), false);
  assert.equal(normalizeOtpCode("۱۲۳۴۵۶"), "123456");
  assert.equal(normalizeOtpCode("1234567"), null);
});
