import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./operations-fixture.mjs";

test("booking retry stays bound to the patient verified in its tab when another login replaces the shared cookie", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-10-17T00:00:00Z") });
  const f = await fixture();
  process.env.PATIENT_PHONE_ENCRYPTION_KEY = "11".repeat(32);
  process.env.PATIENT_PHONE_LOOKUP_SECRET = "lookup-secret-at-least-32-characters";
  process.env.PATIENT_OTP_HASH_SECRET = "otp-secret-at-least-32-characters-long";
  process.env.PATIENT_SESSION_SECRET = "patient-session-secret-at-least-32-chars";
  process.env.PATIENT_OTP_PROVIDER = "mock";
  try {
    const [{ id: practitionerId }] = (await f.d.query("INSERT INTO clinic_practitioners(clinic_id,display_name,specialty,credential_verified) VALUES ($1,'پزشک','عمومی',true) RETURNING id", [f.a])).rows;
    const [{ id: serviceId }] = (await f.d.query("INSERT INTO services(clinic_id,name,duration_minutes,booking_policy,cancellation_policy,status) VALUES ($1,'ویزیت',30,'رزرو','لغو','published') RETURNING id", [f.a])).rows;
    await f.d.query("INSERT INTO practitioner_branches(clinic_id,practitioner_id,branch_id) VALUES ($1,$2,$3)", [f.a,practitionerId,f.branchA]);
    await f.d.query("INSERT INTO service_branches(clinic_id,service_id,branch_id) VALUES ($1,$2,$3)", [f.a,serviceId,f.branchA]);
    await f.d.query("INSERT INTO service_practitioners(clinic_id,service_id,practitioner_id) VALUES ($1,$2,$3)", [f.a,serviceId,practitionerId]);
    await f.d.query("INSERT INTO weekly_schedules(clinic_id,branch_id,practitioner_id,weekday,start_minute,end_minute) VALUES ($1,$2,$3,0,540,720),($1,$2,NULL,0,540,720)", [f.a,f.branchA,practitionerId]);
    const requestOtp = await import("../src/app/api/patient/otp/request/route.ts"), verifyOtp = await import("../src/app/api/patient/otp/verify/route.ts"), appointments = await import("../src/app/api/appointments/route.ts"), { BookingClient } = await import("../src/lib/patients/booking-client.ts");
    let cookie = "", firstBooking = true; const submitted = [];
    const codeFor = async (mobile, purpose) => (await (await requestOtp.POST(f.mutation("/api/patient/otp/request", { mobile, purpose }))).json()).developmentCode;
    const fetcher = async (url, init) => {
      const body = JSON.parse(init.body);
      if (url.endsWith("/verify")) {
        const response = await verifyOtp.POST(f.mutation(url, body)); cookie = response.headers.get("set-cookie").split(";")[0]; return response;
      }
      submitted.push({ body, key: init.headers["idempotency-key"] });
      if (firstBooking) { firstBooking = false; return Response.json({}, { status: 409 }); }
      const request = f.mutation(url, body, cookie); request.headers.set("idempotency-key", init.headers["idempotency-key"]); return appointments.POST(request);
    };
    const mobileA = "09123456789", mobileB = "09123456780", client = new BookingClient(fetcher);
    const intent = { clinicId: f.a, branchId: f.branchA, practitionerId, serviceId, start: "2026-10-18T06:00:00Z", consentVersion: "privacy-2026-01", insurance: {base:"none",supplementary:"none",otherBase:"",otherSupplementary:""} };
    const codeA = await codeFor(mobileA, "booking");
    await assert.rejects(() => client.book(intent, { mobile: mobileA, code: codeA }), /زمان|سهمیه/);
    const patientA = (await f.d.query("SELECT id FROM patient_identities")).rows[0].id;
    const loginB = await verifyOtp.POST(f.mutation("/api/patient/otp/verify", { mobile: mobileB, purpose: "login", code: await codeFor(mobileB, "login") }));
    const patientB = (await loginB.clone().json()).patient.id; cookie = loginB.headers.get("set-cookie").split(";")[0];
    await assert.rejects(() => client.book(intent, { mobile: mobileA, code: "" }), /نشست|دوباره/);
    assert.equal(client.isVerified(mobileA), false, "cookie mismatch invalidates tab A verification");
    assert.equal(submitted[1].body.expectedPatientId, patientA); assert.equal(submitted[0].key, submitted[1].key);
    assert.equal((await f.d.query("SELECT count(*)::int AS n FROM appointments")).rows[0].n, 0, "B receives neither booking nor quota after A retry");
    const post = async (expectedPatientId) => {
      const request = f.mutation("/api/appointments", { ...intent, ...(expectedPatientId !== undefined ? { expectedPatientId } : {}) }, cookie); request.headers.set("idempotency-key", "identity-direct-1234567890"); return appointments.POST(request);
    };
    assert.equal((await post(undefined)).status, 400); assert.equal((await post("not-a-uuid")).status, 400); assert.equal((await post(patientA)).status, 401);
    assert.equal((await f.d.query("SELECT count(*)::int AS n FROM appointments")).rows[0].n, 0);
    assert.equal((await post(patientB)).status, 201, "matching endpoint client can book");
    assert.equal((await f.d.query("SELECT patient_id FROM appointments")).rows[0].patient_id, patientB);
    await assert.rejects(() => client.book(intent, { mobile: mobileA, code: "" }), /کد/);
    const recoveryCodeA = await codeFor(mobileA, "booking");
    await assert.rejects(() => client.book(intent, { mobile: mobileA, code: recoveryCodeA }), /زمان|سهمیه/);
    assert.equal(client.isVerified(mobileA), true, "A can explicitly verify again after cookie replacement");
    assert.equal((await f.d.query("SELECT count(*)::int AS n FROM appointments WHERE patient_id=$1", [patientA])).rows[0].n, 0);
  } finally { await f.d.close(); }
});
