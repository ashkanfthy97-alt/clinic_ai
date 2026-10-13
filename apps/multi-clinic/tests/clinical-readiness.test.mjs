import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./operations-fixture.mjs";

test("booking readiness follows a complete eligible booking path across branches and requires both schedule layers", { concurrency: false }, async () => {
  const f = await fixture();
  try {
    const readiness = await import("../src/lib/clinical/readiness.ts");
    const availability = await import("../src/lib/availability/generate.ts");
    const secondBranch = (await f.d.query("INSERT INTO clinic_branches(clinic_id,name,city,address,is_published,is_profile_branch) VALUES ($1,'شعبه دوم','تهران','نشانی دوم',true,false) RETURNING id", [f.a])).rows[0].id;
    const service = (await f.d.query("INSERT INTO services(clinic_id,name,duration_minutes,booking_policy,cancellation_policy,status) VALUES ($1,'ویزیت',30,'رزرو','لغو','published') RETURNING id", [f.a])).rows[0].id;
    const practitioner = (await f.d.query("INSERT INTO clinic_practitioners(clinic_id,user_id,display_name,specialty,credential_verified) VALUES ($1,$2,'پزشک','عمومی',true) RETURNING id", [f.a, f.doctor.id])).rows[0].id;
    await f.d.query("INSERT INTO service_branches(clinic_id,service_id,branch_id) VALUES ($1,$2,$3)", [f.a, service, secondBranch]);
    await f.d.query("INSERT INTO service_practitioners(clinic_id,service_id,practitioner_id) VALUES ($1,$2,$3)", [f.a, service, practitioner]);
    await f.d.query("INSERT INTO practitioner_branches(clinic_id,practitioner_id,branch_id) VALUES ($1,$2,$3)", [f.a, practitioner, secondBranch]);
    const doctorSchedule = (await f.d.query("INSERT INTO weekly_schedules(clinic_id,branch_id,practitioner_id,weekday,start_minute,end_minute,active) VALUES ($1,$2,$3,1,780,900,true) RETURNING id", [f.a, secondBranch, practitioner])).rows[0].id;

    assert.equal((await readiness.getClinicReadiness(f.owner.scope)).bookingReady, false, "practitioner hours alone are not bookable without branch opening hours");
    await f.d.query("INSERT INTO weekly_schedules(clinic_id,branch_id,practitioner_id,weekday,start_minute,end_minute,active) VALUES ($1,$2,NULL,1,480,720,true)", [f.a, secondBranch]);
    assert.equal((await readiness.getClinicReadiness(f.owner.scope)).bookingReady, false, "non-overlapping branch and practitioner hours do not make a bookable slot");
    await f.d.query("UPDATE weekly_schedules SET weekday=2,start_minute=0,end_minute=120 WHERE id=$1", [doctorSchedule]);
    assert.equal((await readiness.getClinicReadiness(f.owner.scope)).bookingReady, false, "overnight branch hours do not overlap a Tuesday practitioner schedule until the branch is open overnight");
    await f.d.query("UPDATE weekly_schedules SET start_minute=1320,end_minute=1560 WHERE clinic_id=$1 AND branch_id=$2 AND practitioner_id IS NULL", [f.a, secondBranch]);
    const ready = await readiness.getClinicReadiness(f.owner.scope);
    assert.equal(ready.bookingReady, true, "a complete path on the second branch qualifies even when the first branch has no service");
    const availabilityDate = new Date("2026-10-19T00:00:00.000Z");
    const slots = await availability.generateBookableSlots({ branchId: secondBranch, practitionerId: practitioner, serviceId: service, from: availabilityDate, through: new Date("2026-10-21T00:00:00.000Z"), now: new Date("2026-10-18T00:00:00.000Z") });
    assert.ok(slots.length > 0, "the booking generator accepts the same branch/service/practitioner/schedule path");

    const unlinkedPractitioner = (await f.d.query("INSERT INTO clinic_practitioners(clinic_id,user_id,display_name,specialty,credential_verified) VALUES ($1,NULL,'پزشک مستقل','عمومی',true) RETURNING id", [f.a])).rows[0].id;
    await f.d.query("INSERT INTO service_practitioners(clinic_id,service_id,practitioner_id) VALUES ($1,$2,$3)", [f.a, service, unlinkedPractitioner]);
    await f.d.query("INSERT INTO practitioner_branches(clinic_id,practitioner_id,branch_id) VALUES ($1,$2,$3)", [f.a, unlinkedPractitioner, secondBranch]);
    await f.d.query("INSERT INTO weekly_schedules(clinic_id,branch_id,practitioner_id,weekday,start_minute,end_minute,active) VALUES ($1,$2,$3,2,0,120,true)", [f.a, secondBranch, unlinkedPractitioner]);
    const unlinkedSlots = await availability.generateBookableSlots({ branchId: secondBranch, practitionerId: unlinkedPractitioner, serviceId: service, from: availabilityDate, through: new Date("2026-10-21T00:00:00.000Z"), now: new Date("2026-10-18T00:00:00.000Z") });
    assert.ok(unlinkedSlots.length > 0, "booking accepts an eligible practitioner without a linked user account");

    await assert.rejects(() => readiness.getClinicReadiness(f.receptionist.scope));
    const report = await readiness.getClinicAggregateReport(f.owner.scope, new Date("2026-10-01T00:00:00Z"), new Date("2026-10-15T00:00:00Z"));
    assert.deepEqual(report.appointments, {});
    assert.deepEqual(report.contactRequests, {});
    assert.equal(JSON.stringify(report).includes("patientId"), false);
    await assert.rejects(() => readiness.getClinicAggregateReport(f.owner.scope, new Date("2026-01-01"), new Date("2026-06-01")));

    await f.d.query("UPDATE clinic_memberships SET active=false WHERE clinic_id=$1 AND user_id=$2", [f.a, f.doctor.id]);
    assert.equal((await readiness.getClinicReadiness(f.owner.scope)).bookingReady, true, "an eligible unlinked practitioner keeps readiness true after linked membership is deactivated");
  } finally { await f.d.close(); }
});
