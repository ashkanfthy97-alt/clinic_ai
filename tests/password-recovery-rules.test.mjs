import assert from "node:assert/strict";
import test from "node:test";
import { createPasswordRecoveryCodeHash, normalizeRecoveryCode, normalizeRecoveryEmail, normalizeRecoveryPhone, recoveryPasswordIsValid, recoveryCodeMatches } from "../src/lib/password-recovery-rules.ts";

test("normalizes staff email and patient phone for reset lookup", () => {
  assert.equal(normalizeRecoveryEmail("  DOCTOR@Clinic.IR "), "doctor@clinic.ir");
  assert.equal(normalizeRecoveryEmail("bad"), null);
  assert.equal(normalizeRecoveryPhone("۰۹۱۲۳۴۵۶۷۸۹"), "9123456789");
  assert.equal(normalizeRecoveryPhone("+98 912 345 6789"), "9123456789");
  assert.equal(normalizeRecoveryPhone("123"), null);
});

test("normalizes Persian one-time codes and accepts only six digits", () => {
  assert.equal(normalizeRecoveryCode("۱۲۳۴۵۶"), "123456");
  assert.equal(normalizeRecoveryCode("١٢٣٤٥٦"), "123456");
  assert.equal(normalizeRecoveryCode("12345"), null);
  assert.equal(normalizeRecoveryCode("12 3456"), null);
});

test("recovery codes are bound to the challenge and actor type", () => {
  const options = { secret: "synthetic-test-secret", challengeId: "a".repeat(48), actorType: "staff", code: "123456" };
  const digest = createPasswordRecoveryCodeHash(options);
  assert.equal(recoveryCodeMatches(digest, options), true);
  assert.equal(recoveryCodeMatches(digest, { ...options, challengeId: "b".repeat(48) }), false);
  assert.equal(recoveryCodeMatches(digest, { ...options, actorType: "patient" }), false);
  assert.equal(recoveryCodeMatches("bad", options), false);
});

test("password reset applies the channel-specific minimum without accepting oversized values", () => {
  assert.equal(recoveryPasswordIsValid("a-long-staff-password", "staff"), true);
  assert.equal(recoveryPasswordIsValid("short", "staff"), false);
  assert.equal(recoveryPasswordIsValid("patient123", "patient"), true);
  assert.equal(recoveryPasswordIsValid("short", "patient"), false);
  assert.equal(recoveryPasswordIsValid("p".repeat(129), "patient"), false);
});
