import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./operations-fixture.mjs";

test("verified patient books once per Tehran date; contact requests never consume capacity", { concurrency: false }, async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-10-17T00:00:00Z") });
  const f = await fixture();
  t.after(async () => { await f.d.close(); });
  process.env.PATIENT_PHONE_ENCRYPTION_KEY = "11".repeat(32);
  process.env.PATIENT_PHONE_LOOKUP_SECRET = "lookup-secret-at-least-32-characters";
  process.env.PATIENT_SESSION_SECRET = "patient-session-secret-at-least-32-chars";
  const [{ id: practitionerId }] = (await f.d.query("INSERT INTO clinic_practitioners(clinic_id,user_id,display_name,specialty,credential_verified) VALUES ($1,NULL,'پزشک','عمومی',true) RETURNING id", [f.a])).rows;
  await f.d.query("INSERT INTO practitioner_branches(clinic_id,practitioner_id,branch_id) VALUES ($1,$2,$3)", [f.a,practitionerId,f.branchA]);
  const [{ id: serviceId }] = (await f.d.query("INSERT INTO services(clinic_id,name,duration_minutes,booking_policy,cancellation_policy,status) VALUES ($1,'ویزیت',30,'confirmed','۲۴ ساعت','published') RETURNING id", [f.a])).rows;
  await f.d.query("INSERT INTO service_branches(clinic_id,service_id,branch_id) VALUES ($1,$2,$3)", [f.a,serviceId,f.branchA]);
  await f.d.query("INSERT INTO service_practitioners(clinic_id,service_id,practitioner_id) VALUES ($1,$2,$3)", [f.a,serviceId,practitionerId]);
  await f.d.query("INSERT INTO weekly_schedules(clinic_id,branch_id,practitioner_id,weekday,start_minute,end_minute) VALUES ($1,$2,$3,0,540,720),($1,$2,NULL,0,540,720)", [f.a,f.branchA,practitionerId]);
  const phone = await import("../src/lib/patients/phone.ts");
  const booking = await import("../src/lib/appointments/booking.ts");
  assert.equal(booking.tehranDate(new Date("2026-10-18T20:29:00Z")), "2026-10-18");
  assert.equal(booking.tehranDate(new Date("2026-10-18T20:30:00Z")), "2026-10-19");
  const patient = await phone.getOrCreatePatient("09123456789");
  const slot = { clinicId:f.a, branchId:f.branchA, practitionerId, serviceId, start:"2026-10-18T06:00:00.000Z" };
  for (const field of ["clinicId", "branchId", "practitionerId", "serviceId"]) {
    await assert.rejects(
      () => booking.createOnlineBooking({ ...slot, [field]: "-".repeat(36) }, patient, "invalid-id-1234567890", { now:new Date("2026-10-17T00:00:00Z"), consentVersion:"privacy-2026-01" }),
      booking.BookingError,
      `${field} must fail as client input before reaching a database UUID cast`,
    );
  }
  await assert.rejects(() => booking.acceptAppointmentProposal("-".repeat(36), patient, "a".repeat(64)), booking.BookingError);
  const contactRequest = { clinicId:f.a, branchId:f.branchA, mobile:"09123456789", preferredTimes:["شنبه صبح"], privacyConsent:true, consentVersion:"privacy-2026-01" };
  for (const field of ["clinicId", "branchId", "serviceId"]) {
    await assert.rejects(() => booking.createAppointmentRequest({ ...contactRequest, [field]: "-".repeat(36) }), booking.BookingError);
  }
  await assert.rejects(() => booking.createAppointmentRequest({ ...contactRequest, serviceId: "" }), booking.BookingError);
  const one = await booking.createOnlineBooking(slot, patient, "key-1234567890123456", { now:new Date("2026-10-17T00:00:00Z"), consentVersion:"privacy-2026-01" });
  assert.equal(one.status, "pending_confirmation");
  const again = await booking.createOnlineBooking(slot, patient, "key-1234567890123456", { now:new Date("2026-10-17T00:00:00Z"), consentVersion:"privacy-2026-01" });
  assert.equal(one.id, again.id);
  assert.equal((await f.d.query("SELECT count(*)::int AS n FROM appointments")).rows[0].n, 1);
  const otherPatient = await phone.getOrCreatePatient("09123456780");
  await assert.rejects(() => booking.createOnlineBooking(slot, otherPatient, "key-0000000000000001", { now:new Date("2026-10-17T00:00:00Z"), consentVersion:"privacy-2026-01" }), /زمان|در دسترس/);
  const patientSession = await (await import("../src/lib/patients/session.ts")).createPatientSession(patient.id);
  const ownResponse = await (await import("../src/app/api/appointments/route.ts")).GET(new Request("http://localhost:3100/api/appointments", { headers: { cookie: `network_health_patient=${patientSession.token}` } }));
  assert.equal((await ownResponse.json()).appointments.length, 1);
  const otherSession = await (await import("../src/lib/patients/session.ts")).createPatientSession(otherPatient.id);
  const privateResponse = await (await import("../src/app/api/appointments/route.ts")).GET(new Request("http://localhost:3100/api/appointments", { headers: { cookie: `network_health_patient=${otherSession.token}` } }));
  assert.equal((await privateResponse.json()).appointments.length, 0);
  await assert.rejects(() => booking.createOnlineBooking({ ...slot, start:"2026-10-18T06:30:00.000Z" }, patient, "key-abcdef1234567890", { now:new Date("2026-10-17T00:00:00Z"), consentVersion:"privacy-2026-01" }), /daily|روز/);
  await booking.cancelPatientBooking(one.id, patient, new Date("2026-10-17T00:00:00Z"));
  assert.equal((await f.d.query("SELECT status FROM appointments WHERE id=$1", [one.id])).rows[0].status, "cancelled_by_patient");
  await assert.rejects(() => booking.createOnlineBooking({ ...slot, start:"2026-10-18T07:00:00.000Z" }, patient, "key-zyxwvuts98765432", { now:new Date("2026-10-17T00:00:00Z"), consentVersion:"privacy-2026-01" }), /daily|روز/);
  const result = await booking.createAppointmentRequest({ clinicId:f.a, branchId:f.branchA, mobile:"09123456789", preferredTimes:["شنبه صبح"], privacyConsent:true, consentVersion:"privacy-2026-01" });
  assert.equal(result.status, "new");
  assert.equal(result.confirmed, false);
  assert.equal((await f.d.query("SELECT count(*)::int AS n FROM appointments")).rows[0].n, 1);
  const identity = await phone.getOrCreatePatient("09123456786");
  const proposal = await booking.createAppointmentRequest({ clinicId:f.a, branchId:f.branchA, serviceId, mobile:"09123456786", preferredTimes:["یکشنبه صبح"], privacyConsent:true, consentVersion:"privacy-2026-01" });
  const proposedStartsAt = new Date("2026-10-18T07:00:00.000Z");
  await f.d.query("UPDATE appointment_requests SET status='slot_proposed', proposed_practitioner_id=$1, proposed_starts_at=$2 WHERE id=$3", [practitionerId,proposedStartsAt,proposal.id]);
  const proposalSession = await (await import("../src/lib/patients/session.ts")).createPatientSession(identity.id);
  const appointmentsRoute = await import("../src/app/api/appointments/route.ts");
  const visible = async () => (await (await appointmentsRoute.GET(new Request("http://localhost:3100/api/appointments", { headers: { cookie: `network_health_patient=${proposalSession.token}` } }))).json()).requests.find((request) => request.id === proposal.id);
  const staleProposal = await visible();
  assert.match(staleProposal.proposalFingerprint, /^[a-f0-9]{64}$/);
  await f.d.query("UPDATE appointment_requests SET proposed_starts_at=$1 WHERE id=$2", [new Date("2026-10-18T07:30:00.000Z"),proposal.id]);
  const accept = await import("../src/app/api/patient/appointment-requests/[requestId]/accept/route.ts");
  const staleResponse = await accept.POST(f.mutation(`/api/patient/appointment-requests/${proposal.id}/accept`, { proposalFingerprint:staleProposal.proposalFingerprint }, `network_health_patient=${proposalSession.token}`), { params: Promise.resolve({ requestId:proposal.id }) });
  assert.equal(staleResponse.status, 409);
  assert.equal((await f.d.query("SELECT count(*)::int AS n FROM appointments")).rows[0].n, 1);
  const currentProposal = await visible();
  await f.d.exec(`
    CREATE FUNCTION close_proposal_on_booking() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      UPDATE appointment_requests SET status='closed' WHERE id='${proposal.id}' AND status='slot_proposed';
      RETURN NEW;
    END $$;
    CREATE TRIGGER close_proposal_before_booking BEFORE INSERT ON appointments FOR EACH ROW EXECUTE FUNCTION close_proposal_on_booking();
  `);
  const response = await accept.POST(f.mutation(`/api/patient/appointment-requests/${proposal.id}/accept`, { proposalFingerprint:currentProposal.proposalFingerprint }, `network_health_patient=${proposalSession.token}`), { params: Promise.resolve({ requestId:proposal.id }) });
  assert.equal(response.status, 409);
  assert.equal((await f.d.query("SELECT count(*)::int AS n FROM appointments")).rows[0].n, 1);
  assert.equal((await f.d.query("SELECT status FROM appointment_requests WHERE id=$1", [proposal.id])).rows[0].status, "slot_proposed");
  await f.d.exec("DROP TRIGGER close_proposal_before_booking ON appointments; DROP FUNCTION close_proposal_on_booking();");
  const accepted = await accept.POST(f.mutation(`/api/patient/appointment-requests/${proposal.id}/accept`, { proposalFingerprint:currentProposal.proposalFingerprint }, `network_health_patient=${proposalSession.token}`), { params: Promise.resolve({ requestId:proposal.id }) });
  assert.equal(accepted.status, 201);
  assert.equal((await f.d.query("SELECT status FROM appointment_requests WHERE id=$1", [proposal.id])).rows[0].status, "converted");
  assert.equal((await f.d.query("SELECT count(*)::int AS n FROM appointments")).rows[0].n, 2);
});
