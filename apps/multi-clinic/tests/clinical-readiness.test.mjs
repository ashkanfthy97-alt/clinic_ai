import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./operations-fixture.mjs";

test("booking readiness needs a published clinic path through branch, service, verified doctor and schedule", { concurrency: false }, async () => {
  const f = await fixture();
  try {
    const readiness = await import("../src/lib/clinical/readiness.ts");
    assert.equal((await readiness.getClinicReadiness(f.owner.scope)).bookingReady, false);
    const service = (await f.d.query("INSERT INTO services(clinic_id,name,duration_minutes,booking_policy,cancellation_policy,status) VALUES ($1,'ویزیت',30,'رزرو','لغو','published') RETURNING id", [f.a])).rows[0].id;
    const practitioner = (await f.d.query("INSERT INTO clinic_practitioners(clinic_id,user_id,display_name,specialty,credential_verified) VALUES ($1,$2,'پزشک','عمومی',true) RETURNING id", [f.a, f.doctor.id])).rows[0].id;
    await f.d.query("INSERT INTO service_branches(clinic_id,service_id,branch_id) VALUES ($1,$2,$3)", [f.a, service, f.branchA]);
    await f.d.query("INSERT INTO service_practitioners(clinic_id,service_id,practitioner_id) VALUES ($1,$2,$3)", [f.a, service, practitioner]);
    await f.d.query("INSERT INTO practitioner_branches(clinic_id,practitioner_id,branch_id) VALUES ($1,$2,$3)", [f.a, practitioner, f.branchA]);
    await f.d.query("INSERT INTO weekly_schedules(clinic_id,branch_id,practitioner_id,weekday,start_minute,end_minute) VALUES ($1,$2,$3,1,540,720)", [f.a, f.branchA, practitioner]);
    assert.equal((await readiness.getClinicReadiness(f.owner.scope)).bookingReady, true);
    await assert.rejects(() => readiness.getClinicReadiness(f.receptionist.scope));

    const report = await readiness.getClinicAggregateReport(f.owner.scope, new Date("2026-10-01T00:00:00Z"), new Date("2026-10-15T00:00:00Z"));
    assert.deepEqual(report.appointments, {});
    assert.deepEqual(report.contactRequests, {});
    assert.equal(JSON.stringify(report).includes("patientId"), false);
    await assert.rejects(() => readiness.getClinicAggregateReport(f.owner.scope, new Date("2026-01-01"), new Date("2026-06-01")));
  } finally { await f.d.close(); }
});
