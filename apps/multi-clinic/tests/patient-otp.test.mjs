import test from "node:test";
import assert from "node:assert/strict";
import { testDatabase } from "./helpers.mjs";

test("Iranian mobile normalization accepts local and country formats", { concurrency: false }, async () => {
  const phone = await import("../src/lib/patients/phone-format.ts");
  assert.equal(phone.normalizeIranianMobile("0912 345 6789"), "+989123456789");
  assert.equal(phone.normalizeIranianMobile("+98 912 345 6789"), "+989123456789");
  assert.equal(phone.normalizeIranianMobile("00989123456789"), "+989123456789");
  assert.equal(phone.normalizeIranianMobile("0912345678"), null);
  assert.equal(phone.normalizeIranianMobile("+989123456789000"), null);
});

test("OTP is one-use, expires, is non-enumerable, limits attempts, and creates a revocable patient session", { concurrency: false }, async () => {
  const d = await testDatabase();
  process.env.PATIENT_PHONE_ENCRYPTION_KEY = "11".repeat(32);
  process.env.PATIENT_PHONE_LOOKUP_SECRET = "lookup-secret-at-least-32-characters";
  process.env.PATIENT_OTP_HASH_SECRET = "otp-secret-at-least-32-characters-long";
  process.env.PATIENT_SESSION_SECRET = "patient-session-secret-at-least-32-chars";
  process.env.PATIENT_OTP_PROVIDER = "mock";
  try {
    const otp = await import("../src/lib/patients/otp.ts");
    const delivery = await import("../src/lib/notifications/sms-provider.ts");
    const requested = await otp.requestPatientOtp("09123456789", "booking", { ip: "127.0.0.1" });
    assert.equal(requested.accepted, true);
    const code = delivery.readDevelopmentOtp("+989123456789");
    assert.match(code, /^\d{6}$/);
    const first = await otp.publicOtpResponse("09123456789", "login", { ip: "127.0.0.1" });
    const second = await otp.publicOtpResponse("09123456789", "login", { ip: "127.0.0.1" });
    assert.deepEqual(first, second);
    assert.equal(first.message, "اگر شماره امکان ورود داشته باشد، کد ارسال می‌شود.");
    assert.equal((await otp.verifyPatientOtp("+989123456789", "000000", "booking")).ok, false);
    const verified = await otp.verifyPatientOtp("+989123456789", code, "booking");
    assert.equal(verified.ok, true);
    assert.equal(typeof verified.token, "string");
    assert.equal((await otp.verifyPatientOtp("+989123456789", code, "booking")).ok, false);
    const session = await import("../src/lib/patients/session.ts");
    assert.equal((await session.resolvePatientSession(verified.token)).id, verified.patient.id);
    await session.revokePatientSession(verified.token);
    assert.equal(await session.resolvePatientSession(verified.token), null);
    assert.equal((await d.query("SELECT phone_ciphertext FROM patient_identities")).rows[0].phone_ciphertext.includes("09123456789"), false);

    const { mutation } = await import("./helpers.mjs");
    const requestRoute = await import("../src/app/api/patient/otp/request/route.ts");
    const verifyRoute = await import("../src/app/api/patient/otp/verify/route.ts");
    const requestResponse = await requestRoute.POST(mutation("/api/patient/otp/request", { mobile: "09123456782", purpose: "login" }));
    const requestBody = await requestResponse.json();
    assert.equal(requestResponse.status, 200);
    assert.match(requestBody.developmentCode, /^\d{6}$/);
    const verifyResponse = await verifyRoute.POST(mutation("/api/patient/otp/verify", { mobile: "09123456782", code: requestBody.developmentCode, purpose: "login" }));
    assert.equal(verifyResponse.status, 200);
    assert.match(verifyResponse.headers.get("set-cookie"), /^network_health_patient=/);

    await otp.requestPatientOtp("09123456780", "login", { ip: "127.0.0.1" });
    const attemptsCode = delivery.readDevelopmentOtp("+989123456780");
    for (let i = 0; i < 5; i++) assert.equal((await otp.verifyPatientOtp("09123456780", "111111", "login")).ok, false);
    assert.equal((await otp.verifyPatientOtp("09123456780", attemptsCode, "login")).ok, false);

    await otp.requestPatientOtp("09123456781", "login", { ip: "127.0.0.1" });
    const phone = await import("../src/lib/patients/phone.ts");
    const expiredHash = phone.patientPhoneLookupHash("+989123456781");
    await d.query("UPDATE otp_challenges SET expires_at=now()-interval '1 second' WHERE phone_lookup_hash=$1", [expiredHash]);
    assert.equal((await otp.verifyPatientOtp("09123456781", delivery.readDevelopmentOtp("+989123456781"), "login")).ok, false);
  } finally { await d.close(); }
});

test("production OTP fails closed unless a real provider is configured", { concurrency: false }, async () => {
  const provider = await import("../src/lib/notifications/sms-provider.ts");
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  delete process.env.PATIENT_OTP_PROVIDER;
  try { assert.equal(provider.smsProvider.configured, false); }
  finally { process.env.NODE_ENV = previous; }
});
