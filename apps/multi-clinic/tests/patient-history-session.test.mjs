import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./operations-fixture.mjs";

test("patient histories paginate independently newest first without leaks and logout revokes all old-cookie reads", async () => {
  const f = await fixture();
  process.env.PATIENT_PHONE_ENCRYPTION_KEY = "11".repeat(32);
  process.env.PATIENT_PHONE_LOOKUP_SECRET = "lookup-secret-at-least-32-characters";
  process.env.PATIENT_SESSION_SECRET = "patient-session-secret-at-least-32-chars";
  try {
    const [{ id: practitioner }] = (await f.d.query("INSERT INTO clinic_practitioners(clinic_id,display_name,specialty) VALUES ($1,'پزشک','عمومی') RETURNING id", [f.a])).rows;
    const [{ id: service }] = (await f.d.query("INSERT INTO services(clinic_id,name,duration_minutes,booking_policy,cancellation_policy) VALUES ($1,'ویزیت',30,'رزرو','لغو') RETURNING id", [f.a])).rows;
    const phones = await import("../src/lib/patients/phone.ts"), sessions = await import("../src/lib/patients/session.ts");
    const patient = await phones.getOrCreatePatient("09123456789"), other = await phones.getOrCreatePatient("09123456780");
    const ids = [], requestIds = [];
    for (let i = 0; i < 105; i++) {
      const day = new Date(Date.UTC(2030,0,1+i)).toISOString().slice(0,10);
      const row = (await f.d.query("INSERT INTO appointments(clinic_id,branch_id,practitioner_id,service_id,patient_id,patient_lookup_hash,tehran_date,starts_at,ends_at,time_zone,status,idempotency_hash,booking_policy_snapshot,cancellation_policy_snapshot,consent_version,reference_code,created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$8::timestamptz+interval '30 minutes','Asia/Tehran','confirmed',$9,'manual','policy','v1',$9,'2026-10-01T00:00:00Z'::timestamptz + $10::int * interval '1 second') RETURNING id", [f.a,f.branchA,practitioner,service,patient.id,patient.phoneLookupHash,day,`${day}T06:00:00Z`,`history-${i}`,i])).rows[0];
      ids.push(row.id);
      const r = (await f.d.query("INSERT INTO appointment_requests(clinic_id,branch_id,service_id,patient_id,phone_ciphertext,phone_lookup_hash,preferred_times,privacy_consent,consent_version,status,proposed_practitioner_id,proposed_starts_at,created_at) VALUES ($1,$2,$3,$4,'encrypted',$5,'[" + '"صبح"' + "]',true,'v1','slot_proposed',$6,'2030-01-07T06:00:00Z','2026-10-01T00:00:00Z') RETURNING id", [f.a,f.branchA,service,patient.id,patient.phoneLookupHash,practitioner])).rows[0];
      requestIds.push(r.id);
    }
    await f.d.query("INSERT INTO appointment_requests(clinic_id,branch_id,patient_id,phone_ciphertext,phone_lookup_hash,preferred_times,privacy_consent,consent_version) VALUES ($1,$2,$3,'secret',$4,'[" + '"secret"' + "]',true,'v1')", [f.a,f.branchA,other.id,other.phoneLookupHash]);
    const session = await sessions.createPatientSession(patient.id), cookie = `${sessions.patientSessionCookieName()}=${session.token}`;
    const route = await import("../src/app/api/appointments/route.ts");
    const get = (params = "") => route.GET(new Request(`http://localhost:3100/api/appointments?${params}`, { headers: { cookie } }));
    const first = await (await get("limit=25")).json();
    assert.equal(first.appointments.length, 25, "validated page limit is respected");
    assert.equal(first.appointments[0].id, ids.at(-1), "latest appointment remains reachable after 100 old rows");
    assert.equal(first.appointments[0].canCancel, true);
    assert.ok(first.requests[0].proposalFingerprint, "new proposals have acceptance controls");
    let a = first, collected = first.appointments.map((x) => x.id);
    while (a.pagination.appointments.nextCursor) {
      a = await (await get(new URLSearchParams({ limit: "25", appointmentsCursor: a.pagination.appointments.nextCursor }).toString())).json();
      assert.equal(a.requests[0].id, first.requests[0].id, "appointment cursor does not advance requests");
      collected.push(...a.appointments.map((x) => x.id));
    }
    assert.deepEqual(collected, [...ids].reverse());
    let r = first, requests = first.requests.map((x) => x.id);
    while (r.pagination.requests.nextCursor) {
      r = await (await get(new URLSearchParams({ limit: "25", requestsCursor: r.pagination.requests.nextCursor }).toString())).json();
      assert.equal(r.appointments[0].id, ids.at(-1)); requests.push(...r.requests.map((x) => x.id));
    }
    assert.equal(new Set(requests).size, 105, "same timestamps use stable id tie breaker without skipping");
    assert.deepEqual(new Set(requests), new Set(requestIds));
    await f.d.exec("UPDATE appointment_requests SET created_at='2026-10-01T00:00:00.123456Z' WHERE preferred_times::text NOT LIKE '%secret%'");
    let precise = await (await get("limit=25")).json(), preciseIds = precise.requests.map((x) => x.id);
    while (precise.pagination.requests.nextCursor) {
      precise = await (await get(new URLSearchParams({ limit: "25", requestsCursor: precise.pagination.requests.nextCursor }).toString())).json();
      preciseIds.push(...precise.requests.map((x) => x.id));
    }
    assert.equal(new Set(preciseIds).size, 105, "PostgreSQL microseconds survive cursor serialization");
    for (const params of ["limit=0", "limit=101", "limit=1.5", "appointmentsCursor=garbage", "requestsCursor=!"]) assert.equal((await get(params)).status, 400);
    const logout = await import("../src/app/api/patient/logout/route.ts").catch(() => null);
    assert.ok(logout, "patient logout route must exist");
    const bad = f.mutation("/api/patient/logout", {}, cookie); bad.headers.set("origin", "https://elsewhere.test");
    assert.equal((await logout.POST(bad)).status, 403); assert.ok(await sessions.resolvePatientSession(session.token));
    const response = await logout.POST(f.mutation("/api/patient/logout", {}, cookie));
    assert.equal(response.status, 200); assert.match(response.headers.get("set-cookie"), /Max-Age=0|Expires=Thu, 01 Jan 1970/i);
    assert.equal(await sessions.resolvePatientSession(session.token), null); assert.equal((await get()).status, 401);
    const notes = await import("../src/app/api/patient/clinical/notes/route.ts");
    assert.equal((await notes.GET(new Request(`http://localhost:3100/api/patient/clinical/notes?clinicId=${f.a}`, { headers: { cookie } }))).status, 403);
    const expired = await sessions.createPatientSession(patient.id);
    await f.d.query("UPDATE patient_sessions SET expires_at=now()-interval '1 second' WHERE patient_id=$1", [patient.id]);
    assert.equal(await sessions.resolvePatientSession(expired.token), null);
  } finally { await f.d.close(); }
});
