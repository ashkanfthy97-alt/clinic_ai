import assert from "node:assert/strict";
import test from "node:test";
import { localBookingDemoOtp } from "../src/lib/booking/demo-otp.ts";

test("local booking demo OTP is enabled only by an explicit development flag", () => {
  assert.deepEqual(localBookingDemoOtp({ NODE_ENV: "development", LOCAL_BOOKING_DEMO_OTP: "true" }), {
    phone: "09120000000",
    code: "000000",
  });
  assert.equal(localBookingDemoOtp({ NODE_ENV: "development" }), null);
  assert.equal(localBookingDemoOtp({ NODE_ENV: "production", LOCAL_BOOKING_DEMO_OTP: "true" }), null);
  assert.equal(localBookingDemoOtp({ NODE_ENV: "test", LOCAL_BOOKING_DEMO_OTP: "true" }), null);
});
