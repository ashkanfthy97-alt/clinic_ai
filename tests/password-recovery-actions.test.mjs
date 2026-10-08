import assert from "node:assert/strict";
import test from "node:test";
import { loadModule } from "./auth-module-harness.mjs";

const names = ["auditLog", "clinicMemberships", "clinics", "patientAccounts", "patientSessions", "patients", "passwordResetChallenges", "platformSessions", "staffSessions", "users"];
function schema() {
  return Object.fromEntries(names.map((name) => [name, new Proxy({ name }, { get: (target, key) => key === "name" ? target.name : ({ table: target.name, column: key }) })]));
}
const orm = Object.fromEntries(["and", "eq", "isNull", "sql"].map((name) => [name, (...args) => ({ name, args })]));
const dictionary = { passwordRecovery: { invalid: "invalid", mismatch: "mismatch", complete: "complete" } };

function setup({ users = [], patientRows = [] } = {}) {
  let browserCookie;
  let issuedCode;
  let challenge;
  let hashCalls = 0;
  let smsCalls = 0;
  let emailCalls = 0;
  let resetPassword;
  let revoked = false;
  const user = users[0];
  function query() {
    let tableName = "";
    const builder = new Proxy({}, { get: (_, key) => {
      if (key === "from") return (table) => { tableName = table.name; return builder; };
      if (key === "innerJoin") return (table) => { if (table.name === "patients") tableName = "patients"; return builder; };
      if (key === "then") return (resolve, reject) => Promise.resolve(tableName === "patients" ? patientRows : users).then(resolve, reject);
      return () => builder;
    } });
    return builder;
  }
  function updateBuilder(table, values) {
    const builder = {
      where() {
        if (table.name === "passwordResetChallenges" && challenge) Object.assign(challenge, values);
        if (table.name === "users" || table.name === "patientAccounts") resetPassword = values.passwordHash;
        if (table.name === "staffSessions" || table.name === "patientSessions" || table.name === "platformSessions") revoked = true;
        return builder;
      },
      returning() { return Promise.resolve(table.name === "users" && user ? [{ id: user.id }] : table.name === "patientAccounts" && patientRows.length === 1 ? [{ id: patientRows[0].accountId }] : []); },
      then(resolve, reject) { return Promise.resolve().then(resolve, reject); },
    };
    return builder;
  }
  function txObject() {
    return {
      select: () => {
        let tableName = "";
        const builder = new Proxy({}, { get: (_, key) => {
          if (key === "from") return (table) => { tableName = table.name; return builder; };
          if (key === "then") return (resolve, reject) => Promise.resolve(tableName === "passwordResetChallenges" ? (challenge ? [challenge] : []) : tableName === "patients" ? patientRows : tableName === "clinics" ? [{ id: 7 }] : []).then(resolve, reject);
          return () => builder;
        } });
        return builder;
      },
      update: (table) => ({ set: (values) => updateBuilder(table, values) }),
      insert: (table) => ({ values: (values) => {
        if (table.name === "passwordResetChallenges") challenge = { ...values, attempts: 0, delivered: false, consumedAt: null };
        return Promise.resolve();
      } }),
    };
  }
  const db = {
    select: () => query(),
    transaction: async (fn) => fn(txObject()),
    update: (table) => ({ set: (values) => updateBuilder(table, values) }),
  };
  const cookieStore = {
    get: () => browserCookie ? { value: browserCookie } : undefined,
    set: (_name, value) => { browserCookie = value; },
    delete: () => { browserCookie = undefined; },
  };
  const api = loadModule("../src/app/actions/password-recovery.ts", {
    "node:crypto": awaitImportCrypto,
    "drizzle-orm": orm,
    "next/headers": { cookies: async () => cookieStore },
    "@/db": { db },
    "@/db/schema": schema(),
    "@/lib/auth-rate-limit": { consumeAuthRateLimit: async () => true },
    "@/lib/booking/sms": { deliverPatientPasswordResetSms: async (_phone, code) => { smsCalls++; issuedCode = code; return true; } },
    "@/lib/password-recovery-email": { deliverStaffPasswordResetEmail: async (_email, code) => { emailCalls++; issuedCode = code; return true; } },
    "@/lib/password-recovery-rules": awaitImportRules,
    "@/lib/password": { hashPasswordAsync: async () => { hashCalls++; return "new-password-hash"; } },
    "@/lib/i18n": { t: dictionary },
  }, { process: { env: { SESSION_SECRET: "synthetic-recovery-secret", NODE_ENV: "test" } } });
  return { api, cookie: () => browserCookie, code: () => issuedCode, challenge: () => challenge, stats: () => ({ hashCalls, smsCalls, emailCalls, resetPassword, revoked }) };
}

import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { createPasswordRecoveryCodeHash, normalizeRecoveryCode, normalizeRecoveryEmail, normalizeRecoveryPhone, recoveryCodeMatches, recoveryPasswordIsValid } from "../src/lib/password-recovery-rules.ts";
const awaitImportCrypto = { createHash, createHmac, randomBytes, randomInt, timingSafeEqual };
const awaitImportRules = { createPasswordRecoveryCodeHash, normalizeRecoveryCode, normalizeRecoveryEmail, normalizeRecoveryPhone, recoveryCodeMatches, recoveryPasswordIsValid };

test("staff recovery delivers only to the registered email, then changes password and revokes sessions once", async () => {
  const h = setup({ users: [{ id: 19, email: "doctor@example.test" }] });
  const requested = new FormData(); requested.set("email", " DOCTOR@example.test ");
  const state = await h.api.requestStaffPasswordReset({}, requested);
  assert.equal(state.stage, "verify");
  assert.ok(state.message);
  assert.equal(h.stats().emailCalls, 1);
  assert.equal(h.stats().smsCalls, 0);
  assert.ok(h.cookie());

  const complete = new FormData(); complete.set("code", h.code()); complete.set("password", "new-secure-staff-password"); complete.set("confirmation", "new-secure-staff-password");
  const completed = await h.api.completeStaffPasswordReset({}, complete);
  assert.equal(completed.stage, "complete");
  assert.equal(completed.message, "complete");
  assert.equal(h.stats().hashCalls, 1);
  assert.equal(h.stats().resetPassword, "new-password-hash");
  assert.equal(h.stats().revoked, true);
  assert.equal(h.cookie(), undefined);
  assert.equal((await h.api.completeStaffPasswordReset({}, complete)).stage, "verify");
  assert.equal(h.stats().hashCalls, 1);
});

test("ambiguous phone matches do not send a patient reset code", async () => {
  const h = setup({ patientRows: [{ accountId: 1, clinicId: 1 }, { accountId: 2, clinicId: 2 }] });
  const requested = new FormData(); requested.set("phone", "۰۹۱۲۳۴۵۶۷۸۹");
  const state = await h.api.requestPatientPasswordReset({}, requested);
  assert.equal(state.stage, "verify");
  assert.equal(h.stats().smsCalls, 0);
  assert.equal(h.stats().emailCalls, 0);
  assert.equal(h.cookie(), undefined);
});

test("patient reset rejects malformed or mismatched passwords before hashing", async () => {
  const h = setup();
  const form = new FormData(); form.set("code", "123456"); form.set("password", "short"); form.set("confirmation", "different");
  assert.equal((await h.api.completePatientPasswordReset({}, form)).error, "mismatch");
  assert.equal(h.stats().hashCalls, 0);
});

test("patient recovery sends an SMS code, sets a clinic-scoped password and revokes patient sessions", async () => {
  const h = setup({ patientRows: [{ accountId: 31, patientId: 41, clinicId: 7, phone: "09123456789" }] });
  const requested = new FormData(); requested.set("phone", "+98 912 345 6789");
  const state = await h.api.requestPatientPasswordReset({}, requested);
  assert.equal(state.stage, "verify");
  assert.equal(h.stats().smsCalls, 1);
  assert.equal(h.stats().emailCalls, 0);
  assert.ok(h.cookie());

  const complete = new FormData(); complete.set("code", h.code()); complete.set("password", "patient-password"); complete.set("confirmation", "patient-password");
  const result = await h.api.completePatientPasswordReset({}, complete);
  assert.equal(result.stage, "complete");
  assert.equal(h.stats().hashCalls, 1);
  assert.equal(h.stats().resetPassword, "new-password-hash");
  assert.equal(h.stats().revoked, true);
  assert.equal(h.cookie(), undefined);
});
