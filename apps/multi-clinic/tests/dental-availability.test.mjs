import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./operations-fixture.mjs";
test("original doctor availability editor round-trips weekly breaks and rejects booked-visit conflicts atomically", { concurrency: false }, async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-10-17T00:00:00Z") });
  const f = await fixture();
  try {
    const practitioner = (await f.d.query("INSERT INTO clinic_practitioners(clinic_id,user_id,display_name,specialty,credential_verified) VALUES($1,$2,'پزشک','دندان‌پزشکی',true) RETURNING id", [f.a, f.doctor.id])).rows[0].id;
    await f.d.query("INSERT INTO practitioner_branches(clinic_id,practitioner_id,branch_id) VALUES($1,$2,$3)", [f.a, practitioner, f.branchA]);
    const service = (await f.d.query("INSERT INTO services(clinic_id,name,duration_minutes,booking_policy,cancellation_policy,status) VALUES($1,'درمان',30,'رزرو','لغو','published') RETURNING id", [f.a])).rows[0].id;
    await f.d.query("INSERT INTO service_practitioners(clinic_id,service_id,practitioner_id) VALUES($1,$2,$3)", [f.a, service, practitioner]);
    const availability = await import("../src/lib/dental/availability.ts");
    const schedule = { slotDurationMinutes: 30, workingDays: [{ dayOfWeek: 1, startTime: "10:00", endTime: "18:00" }], weeklyAbsences: [{ dayOfWeek: 1, startTime: "13:00", endTime: "14:00" }], timeOff: [{ startsAt: "2026-10-19T10:00", endsAt: "2026-10-19T11:00" }] };
    await availability.saveDoctorSchedule(f.doctor.scope, f.branchA, practitioner, schedule);
    assert.deepEqual(await availability.getDoctorSchedule(f.doctor.scope, f.branchA, practitioner), schedule);
    const patientId = (await f.d.query("INSERT INTO patient_identities(phone_ciphertext,phone_lookup_hash) VALUES('encrypted','availability-patient') RETURNING id")).rows[0].id;
    await f.d.query("INSERT INTO appointments(clinic_id,branch_id,practitioner_id,service_id,patient_id,patient_lookup_hash,tehran_date,starts_at,ends_at,time_zone,status,idempotency_hash,booking_policy_snapshot,cancellation_policy_snapshot,consent_version,reference_code) VALUES($1,$2,$3,$4,$5,'availability-patient','2026-10-18','2026-10-18T07:00:00Z','2026-10-18T07:30:00Z','Asia/Tehran','confirmed','availability-visit','رزرو','لغو','v1','availability-ref')", [f.a, f.branchA, practitioner, service, patientId]);
    await assert.rejects(() => availability.saveDoctorSchedule(f.doctor.scope, f.branchA, practitioner, { ...schedule, workingDays: [] }));
    assert.deepEqual(await availability.getDoctorSchedule(f.doctor.scope, f.branchA, practitioner), schedule);
    await assert.rejects(() => availability.saveDoctorSchedule(f.receptionist.scope, f.branchA, practitioner, schedule));
    await assert.rejects(() => availability.saveDoctorSchedule(f.doctor.scope, f.branchB, practitioner, schedule));
  } finally { await f.d.close(); }
});
