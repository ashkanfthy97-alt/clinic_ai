import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./operations-fixture.mjs";

test("shared practitioner is locked before schedules and buffered occupancy hides other branch slots", async () => {
  const f = await fixture();
  process.env.PATIENT_PHONE_ENCRYPTION_KEY = "11".repeat(32);
  process.env.PATIENT_PHONE_LOOKUP_SECRET = "lookup-secret-at-least-32-characters";
  process.env.PATIENT_SESSION_SECRET = "patient-session-secret-at-least-32-chars";
  try {
    const [{ id: branch2 }] = (await f.d.query("INSERT INTO clinic_branches(clinic_id,name,city,address,is_published) VALUES ($1,'دوم','تهران','نشانی',true) RETURNING id", [f.a])).rows;
    const [{ id: practitionerId }] = (await f.d.query("INSERT INTO clinic_practitioners(clinic_id,display_name,specialty,credential_verified) VALUES ($1,'پزشک','عمومی',true) RETURNING id", [f.a])).rows;
    const service = async (buffer) => (await f.d.query("INSERT INTO services(clinic_id,name,duration_minutes,buffer_minutes,booking_policy,cancellation_policy,status) VALUES ($1,'ویزیت',30,$2,'رزرو','لغو','published') RETURNING id", [f.a, buffer])).rows[0].id;
    const serviceId = await service(15), service2 = await service(0);
    for (const [branch, service] of [[f.branchA, serviceId], [branch2, service2]]) {
      await f.d.query("INSERT INTO practitioner_branches(clinic_id,practitioner_id,branch_id) VALUES ($1,$2,$3)", [f.a, practitionerId, branch]);
      await f.d.query("INSERT INTO service_branches(clinic_id,service_id,branch_id) VALUES ($1,$2,$3)", [f.a, service, branch]);
      await f.d.query("INSERT INTO service_practitioners(clinic_id,service_id,practitioner_id) VALUES ($1,$2,$3)", [f.a, service, practitionerId]);
      await f.d.query("INSERT INTO weekly_schedules(clinic_id,branch_id,practitioner_id,weekday,start_minute,end_minute) VALUES ($1,$2,$3,0,540,720),($1,$2,NULL,0,540,720)", [f.a, branch, practitionerId]);
    }
    const phone = await import("../src/lib/patients/phone.ts"), booking = await import("../src/lib/appointments/booking.ts"), availability = await import("../src/lib/availability/generate.ts");
    const patient = await phone.getOrCreatePatient("09123456789"), other = await phone.getOrCreatePatient("09123456780");
    const pool = globalThis.networkHealthPool, query = pool.query, statements = [];
    const observed = async (config, ...args) => { statements.push(typeof config === "string" ? config : config.text); return query(config, ...args); };
    pool.query = observed; pool.connect = async () => ({ query: observed, release() {} });
    const now = new Date("2026-10-17T00:00:00Z");
    await booking.createOnlineBooking({ clinicId: f.a, branchId: f.branchA, practitionerId, serviceId, start: "2026-10-18T05:30:00Z" }, patient, "branch-a-1234567890", { now, consentVersion: "privacy-2026-01" });
    const slots = await availability.generateBookableSlots({ branchId: branch2, practitionerId, serviceId: service2, from: new Date("2026-10-18T05:30:00Z"), through: new Date("2026-10-18T08:30:00Z"), now });
    assert.ok(!slots.some((s) => ["2026-10-18T05:30:00.000Z", "2026-10-18T06:00:00.000Z"].includes(s.start.toISOString())), "overlap and previous service buffer block another branch");
    assert.ok(slots.some((s) => s.start.toISOString() === "2026-10-18T06:30:00.000Z"));
    await assert.rejects(() => booking.createOnlineBooking({ clinicId: f.a, branchId: branch2, practitionerId, serviceId: service2, start: "2026-10-18T06:00:00Z" }, other, "branch-b-1234567890", { now, consentVersion: "privacy-2026-01" }), /زمان|دسترس/);
    const practitionerLock = statements.findIndex((s) => s.includes('from "clinic_practitioners"') && s.includes("for update"));
    const scheduleLock = statements.findIndex((s) => s.includes('from "weekly_schedules"') && s.includes("for update"));
    assert.ok(practitionerLock >= 0 && practitionerLock < scheduleLock, "one stable row serializes both branches before availability validation");
    assert.equal((await f.d.query("SELECT count(*)::int AS n FROM appointments")).rows[0].n, 1);
  } finally { await f.d.close(); }
});
