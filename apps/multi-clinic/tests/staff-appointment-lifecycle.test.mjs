import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./operations-fixture.mjs";

test("staff day list and locked lifecycle enforce clinic/assigned doctor scope and preserve history/quota", async () => {
  const f = await fixture();
  process.env.PATIENT_PHONE_ENCRYPTION_KEY = "11".repeat(32);
  process.env.PATIENT_PHONE_LOOKUP_SECRET = "lookup-secret-at-least-32-characters";
  try {
    const route = await import("../src/app/api/clinics/[clinicId]/appointments/route.ts").catch(() => null);
    assert.ok(route, "staff appointment handler must exist");
    const [{ id: practitioner }] = (await f.d.query("INSERT INTO clinic_practitioners(clinic_id,user_id,display_name,specialty,credential_verified) VALUES ($1,$2,'پزشک','عمومی',true) RETURNING id", [f.a, f.doctor.id])).rows;
    const [{ id: otherPractitioner }] = (await f.d.query("INSERT INTO clinic_practitioners(clinic_id,display_name,specialty) VALUES ($1,'دیگر','عمومی') RETURNING id", [f.a])).rows;
    const [{ id: foreignPractitioner }] = (await f.d.query("INSERT INTO clinic_practitioners(clinic_id,display_name,specialty) VALUES ($1,'بیگانه','عمومی') RETURNING id", [f.b])).rows;
    const service = async (clinic) => (await f.d.query("INSERT INTO services(clinic_id,name,duration_minutes,booking_policy,cancellation_policy) VALUES ($1,'ویزیت',30,'رزرو','لغو') RETURNING id", [clinic])).rows[0].id;
    const serviceA = await service(f.a), serviceB = await service(f.b);
    const patient = await (await import("../src/lib/patients/phone.ts")).getOrCreatePatient("09123456789");
    let serial = 0;
    const insert = async (practitionerId, start, clinicId = f.a, branchId = f.branchA, serviceId = serviceA) => {
      const n = ++serial;
      return (await f.d.query("INSERT INTO appointments(clinic_id,branch_id,practitioner_id,service_id,patient_id,patient_lookup_hash,tehran_date,starts_at,ends_at,time_zone,status,idempotency_hash,booking_policy_snapshot,cancellation_policy_snapshot,consent_version,reference_code) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$8::timestamptz+interval '30 minutes','Asia/Tehran','pending_confirmation',$9,'manual','policy','v1',$9) RETURNING id", [clinicId, branchId, practitionerId, serviceId, patient.id, patient.phoneLookupHash, `2030-01-${String(n).padStart(2,"0")}`, start, `lifecycle-${n}`])).rows[0].id;
    };
    const own = await insert(practitioner, "2030-01-06T20:30:00Z"); // Tehran Jan 7 midnight
    const another = await insert(otherPractitioner, "2030-01-07T06:00:00Z");
    const outsideDay = await insert(practitioner, "2030-01-06T20:29:00Z");
    const foreign = await insert(foreignPractitioner, "2030-01-07T06:00:00Z", f.b, f.branchB, serviceB);
    const call = async (method, actor, body = {}, clinicId = f.a, params = "date=2030-01-07") => {
      const url = `/api/clinics/${clinicId}/appointments?${params}`;
      const request = method === "GET" ? new Request(`http://localhost:3100${url}`, { headers: { cookie: actor.cookie } }) : f.mutation(url, body, actor.cookie);
      return f.withRequest(request, () => route[method](request, { params: Promise.resolve({ clinicId }) }));
    };
    assert.deepEqual((await (await call("GET", f.doctor)).json()).appointments.map((a) => a.id), [own]);
    assert.deepEqual(new Set((await (await call("GET", f.receptionist)).json()).appointments.map((a) => a.id)), new Set([own, another]));
    assert.equal((await call("GET", f.owner, {}, f.b)).status, 403);
    assert.equal((await call("GET", f.owner, {}, f.a, `date=2030-01-07&branchId=${f.branchB}`)).status, 403);
    assert.equal((await call("GET", f.owner, {}, f.a, "date=2030-02-30")).status, 400);
    assert.equal((await call("POST", f.doctor, { appointmentId: another, status: "confirmed", expectedStatus: "pending_confirmation" })).status, 403);
    assert.equal((await call("POST", f.manager, { appointmentId: foreign, status: "confirmed", expectedStatus: "pending_confirmation" })).status, 403);
    assert.equal((await call("POST", f.receptionist, { appointmentId: own, status: "confirmed", expectedStatus: "pending_confirmation" })).status, 200);
    const clinical = await import("../src/lib/clinical/records.ts");
    assert.ok((await clinical.listDoctorClinicalAppointments(f.doctor.scope)).some((a) => a.appointmentId === own), "manual booking becomes clinically accessible after confirmation");
    assert.equal((await call("POST", f.owner, { appointmentId: own, status: "completed", expectedStatus: "confirmed" })).status, 403);
    assert.equal((await call("POST", f.doctor, { appointmentId: own, status: "arrived", expectedStatus: "confirmed" })).status, 200);
    assert.equal((await call("POST", f.doctor, { appointmentId: own, status: "completed", expectedStatus: "arrived" })).status, 200);
    assert.equal((await call("POST", f.manager, { appointmentId: own, status: "confirmed", expectedStatus: "completed" })).status, 409);
    assert.equal((await call("POST", f.manager, { appointmentId: another, status: "cancelled_by_clinic", expectedStatus: "pending_confirmation", reason: "clinic_unavailable" })).status, 200);
    const history = (await f.d.query("SELECT from_status,to_status,actor_user_id FROM appointment_status_history WHERE appointment_id=$1 ORDER BY created_at,id", [own])).rows;
    assert.deepEqual(history.map((h) => [h.from_status,h.to_status]), [["pending_confirmation","confirmed"],["confirmed","arrived"],["arrived","completed"]]);
    assert.equal(history[0].actor_user_id, f.receptionist.id); assert.equal(history[2].actor_user_id, f.doctor.id);
    const audit = (await f.d.query("SELECT metadata FROM audit_events WHERE action='appointment.status_changed'")).rows;
    assert.equal(audit.length, 4); assert.ok(audit.every((a) => !JSON.stringify(a.metadata).includes("09123456789")));
    assert.equal((await f.d.query("SELECT count(*)::int AS n FROM appointments")).rows[0].n, 4, "lifecycle preserves quota rows");
    await f.d.query("UPDATE clinic_memberships SET active=false WHERE user_id=$1", [f.doctor.id]);
    assert.equal((await call("POST", f.doctor, { appointmentId: outsideDay, status: "confirmed", expectedStatus: "pending_confirmation" })).status, 403);
  } finally { await f.d.close(); }
});
