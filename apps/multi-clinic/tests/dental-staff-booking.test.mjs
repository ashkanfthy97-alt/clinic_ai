import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./operations-fixture.mjs";
test("secretary creates an isolated patient booking with shared slot rules and idempotency", { concurrency: false }, async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-10-17T00:00:00Z") });
  const f = await fixture();
  process.env.CLINICAL_RECORD_ENCRYPTION_KEY = "ef".repeat(32);
  process.env.PATIENT_PHONE_LOOKUP_SECRET = "patient-phone-lookup-secret-with-32-characters";
  process.env.PATIENT_PHONE_ENCRYPTION_KEY = "cd".repeat(32);
  process.env.PATIENT_SESSION_SECRET = "patient-session-secret-with-more-than-32-characters";
  try {
    const patients = await import("../src/lib/dental/patients.ts"), patient = await patients.saveClinicPatient(f.receptionist.scope, { ...patients.blankProfile, firstName: "بیمار", lastName: "آزمایشی", phone: "09123456789" });
    const practitionerId = (await f.d.query("INSERT INTO clinic_practitioners(clinic_id,user_id,display_name,specialty,credential_verified) VALUES($1,$2,'پزشک','دندان‌پزشکی',true) RETURNING id", [f.a, f.doctor.id])).rows[0].id;
    const serviceId = (await f.d.query("INSERT INTO services(clinic_id,name,duration_minutes,booking_policy,cancellation_policy,status) VALUES($1,'درمان',30,'رزرو','لغو','published') RETURNING id", [f.a])).rows[0].id;
    await f.d.query("INSERT INTO practitioner_branches(clinic_id,practitioner_id,branch_id) VALUES($1,$2,$3)", [f.a, practitionerId, f.branchA]);
    await f.d.query("INSERT INTO service_branches(clinic_id,service_id,branch_id) VALUES($1,$2,$3)", [f.a, serviceId, f.branchA]);
    await f.d.query("INSERT INTO service_practitioners(clinic_id,service_id,practitioner_id) VALUES($1,$2,$3)", [f.a, serviceId, practitionerId]);
    await f.d.query("INSERT INTO weekly_schedules(clinic_id,branch_id,practitioner_id,weekday,start_minute,end_minute) VALUES($1,$2,$3,0,540,720),($1,$2,NULL,0,540,720)", [f.a, f.branchA, practitionerId]);
    const input = { patientId: patient.patientId, branchId: f.branchA, practitionerId, serviceId, start: "2026-10-18T06:00:00.000Z", idempotencyKey: "staff-booking-idempotency-key" };
    const first = await patients.createStaffPatientBooking(f.receptionist.scope, input), replay = await patients.createStaffPatientBooking(f.receptionist.scope, input);
    assert.equal(first.id, replay.id);
    assert.equal((await f.d.query("SELECT count(*)::int n FROM appointments")).rows[0].n, 1);
    const history = (await f.d.query("SELECT actor_user_id,actor_patient_id FROM appointment_status_history WHERE appointment_id=$1", [first.id])).rows[0];
    assert.equal(history.actor_user_id, f.receptionist.id); assert.equal(history.actor_patient_id, null);
    await assert.rejects(() => patients.createStaffPatientBooking(f.receptionist.scope, { ...input, branchId: f.branchB, idempotencyKey: "staff-other-branch-key" }));
    await assert.rejects(() => patients.createStaffPatientBooking(f.receptionist.scope, { ...input, start: "2026-10-18T06:30:00Z", idempotencyKey: "staff-other-daily-quota-key" }));
    await f.d.query("UPDATE clinic_memberships SET active=false WHERE user_id=$1", [f.receptionist.id]);
    await assert.rejects(() => patients.createStaffPatientBooking(f.receptionist.scope, input));
  } finally { await f.d.close(); }
});
