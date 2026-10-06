import assert from "node:assert/strict";
import test from "node:test";

import { hashPassword } from "../src/lib/password.ts";
import { normalizePatientIdentifier, resolvePatientCredentials } from "../src/lib/patient-auth-rules.ts";
import { loadModule } from "./auth-module-harness.mjs";

test("normalizes Persian phone digits and email case", () => {
  assert.equal(normalizePatientIdentifier("۰۹۱۲ ۳۴۵ ۶۷۸۹"), "phone:9123456789");
  assert.equal(normalizePatientIdentifier(" MARYAM@Clinic.test "), "email:maryam@clinic.test");
});

test("matches a patient account by registered phone or email and password", () => {
  const account = { patientId: 1, fullName: "مریم احمدی", phone: "+98 912 345 6789", email: "maryam@clinic.test", passwordHash: hashPassword("patient123"), active: true };
  assert.equal(resolvePatientCredentials([account], "09123456789", "patient123")?.patientId, 1);
  assert.equal(resolvePatientCredentials([account], "MARYAM@CLINIC.TEST", "patient123")?.patientId, 1);
  assert.equal(resolvePatientCredentials([account], "09123456789", "wrong"), null);
});

test("does not select an ambiguous shared-phone account", () => {
  const accounts = [1, 2].map((patientId) => ({
    patientId, fullName: "بیمار", phone: "09123456789", email: null,
    passwordHash: hashPassword("patient123"), active: true,
  }));
  assert.equal(resolvePatientCredentials(accounts, "09123456789", "patient123"), null);
});

test("unknown and inactive patient accounts still perform one password verification", () => {
  let verifications = 0;
  const rules = loadModule("../src/lib/patient-auth-rules.ts", {
    "@/lib/password": { verifyPassword: () => { verifications++; return false; } },
  });
  assert.equal(rules.resolvePatientCredentials([], "09123456789", "wrong"), null);
  assert.equal(verifications, 1);
  verifications = 0;
  assert.equal(rules.resolvePatientCredentials([
    { patientId: 2, fullName: "بیمار", phone: "09123456789", email: null, passwordHash: null, active: false },
  ], "09123456789", "wrong"), null);
  assert.equal(verifications, 1);
});
