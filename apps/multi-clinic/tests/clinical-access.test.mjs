import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./operations-fixture.mjs";

test("clinical records are limited to the patient, assigned doctor, and specialty", { concurrency: false }, async () => {
  const f = await fixture();
  process.env.CLINICAL_RECORD_ENCRYPTION_KEY = "ab".repeat(32);
  process.env.PATIENT_SESSION_SECRET = "patient-session-secret-with-more-than-32-characters";
  try {
    await f.d.query("UPDATE clinics SET treatment_category='دندان‌پزشکی' WHERE id=$1", [f.a]);
    const practitioner = (await f.d.query(
      "INSERT INTO clinic_practitioners(clinic_id,user_id,display_name,specialty,credential_verified) VALUES ($1,$2,'پزشک','دندان‌پزشکی',true) RETURNING id",
      [f.a, f.doctor.id],
    )).rows[0].id;
    const service = (await f.d.query(
      "INSERT INTO services(clinic_id,name,duration_minutes,booking_policy,cancellation_policy,status) VALUES ($1,'ویزیت',30,'رزرو','لغو','published') RETURNING id",
      [f.a],
    )).rows[0].id;
    const otherDoctor = (await f.d.query(
      "INSERT INTO users(email,display_name) VALUES ('other-doctor@test.local','پزشک دیگر') RETURNING id",
    )).rows[0].id;
    await f.d.query("INSERT INTO clinic_memberships(clinic_id,user_id,role) VALUES ($1,$2,'doctor')", [f.a, otherDoctor]);
    const otherPractitioner = (await f.d.query(
      "INSERT INTO clinic_practitioners(clinic_id,user_id,display_name,specialty) VALUES ($1,$2,'پزشک دیگر','عمومی') RETURNING id",
      [f.a, otherDoctor],
    )).rows[0].id;
    const patients = [];
    for (let i = 0; i < 2; i++) patients.push((await f.d.query(
      "INSERT INTO patient_identities(phone_ciphertext,phone_lookup_hash) VALUES ($1,$2) RETURNING id",
      [`encrypted-${i}`, `lookup-${i}`],
    )).rows[0].id);
    for (const patientId of patients) await f.d.query(
      "INSERT INTO appointments(clinic_id,branch_id,practitioner_id,service_id,patient_id,patient_lookup_hash,tehran_date,starts_at,ends_at,time_zone,status,idempotency_hash,booking_policy_snapshot,cancellation_policy_snapshot,consent_version,reference_code) VALUES ($1,$2,$3,$4,$5,$6,'2026-10-13',now(),now()+interval '30 minutes','Asia/Tehran','confirmed',$7,'manual','policy','v1',$8)",
      [f.a, f.branchA, patients.indexOf(patientId) === 0 ? practitioner : otherPractitioner, service, patientId, `lookup-${patients.indexOf(patientId)}`, `idem-${patientId}`, `ref-${patientId}`],
    );

    const access = await import("../src/lib/clinical/access.ts");
    const records = await import("../src/lib/clinical/records.ts");
    const note = await records.createClinicalNote(f.doctor.scope, {
      patientId: patients[0], clinicId: f.a, appointmentId: (await f.d.query("SELECT id FROM appointments WHERE patient_id=$1", [patients[0]])).rows[0].id,
      specialty: "دندان‌پزشکی", body: "یادداشت محرمانه",
    });
    const revision = await records.appendClinicalNoteRevision(f.doctor.scope, { clinicId: f.a, patientId: patients[0], noteId: note.id, body: "اصلاح محرمانه" });
    assert.equal(revision.revision, 2);
    assert.equal((await records.getClinicalNotes(f.doctor.scope, patients[0], f.a))[0].revisions.length, 2);
    const appointmentForRevision = (await f.d.query("SELECT id FROM appointments WHERE patient_id=$1", [patients[0]])).rows[0].id;
    const alternateAppointmentId = (await f.d.query(
      "INSERT INTO appointments(clinic_id,branch_id,practitioner_id,service_id,patient_id,patient_lookup_hash,tehran_date,starts_at,ends_at,time_zone,status,idempotency_hash,booking_policy_snapshot,cancellation_policy_snapshot,consent_version,reference_code) VALUES ($1,$2,$3,$4,$5,'lookup-0','2026-10-14',now(),now()+interval '30 minutes','Asia/Tehran','confirmed','idem-revision-alternate','manual','policy','v1','ref-revision-alternate') RETURNING id",
      [f.a, f.branchA, practitioner, service, patients[0]],
    )).rows[0].id;
    await f.d.query("UPDATE appointments SET status='cancelled_by_patient' WHERE id=$1", [appointmentForRevision]);
    await assert.rejects(() => records.appendClinicalNoteRevision(f.doctor.scope, { clinicId: f.a, patientId: patients[0], noteId: note.id, body: "نباید ثبت شود" }));
    await f.d.query("UPDATE appointments SET status='confirmed' WHERE id=$1", [appointmentForRevision]);
    await f.d.query("UPDATE appointments SET status='cancelled_by_patient' WHERE id=$1", [alternateAppointmentId]);
    const patientSessions = await import("../src/lib/patients/session.ts");
    const patientSession = await patientSessions.createPatientSession(patients[0]);
    assert.equal((await records.getClinicalNotes({ kind: "patient", token: patientSession.token }, patients[0], f.a)).length, 1);
    await assert.rejects(() => records.getClinicalNotes({ kind: "patient", token: patientSession.token }, patients[1], f.a));
    const storedContent = (await f.d.query("SELECT content_ciphertext FROM clinical_note_revisions")).rows[0].content_ciphertext;
    assert.equal(storedContent.includes("یادداشت محرمانه"), false);
    await assert.rejects(() => records.getClinicalNotes(f.doctor.scope, patients[1], f.a));
    await assert.rejects(() => records.getClinicalNotes(f.receptionist.scope, patients[0], f.a));
    await assert.rejects(() => access.requireClinicalAccess(f.owner.scope, patients[0], f.a, "read_records"));
    await assert.rejects(() => records.getClinicalNotes(f.doctor.scope, patients[0], f.b));

    const chart = await records.saveDentalChart(f.doctor.scope, {
      patientId: patients[0], clinicId: f.a, appointmentId: note.appointmentId,
      tooth: { tooth: 11, surface: "occlusal", condition: "caries" },
    });
    assert.equal(chart.teeth.length, 1);
    const patientTwoAppointmentId = (await f.d.query("SELECT id FROM appointments WHERE patient_id=$1", [patients[1]])).rows[0].id;
    await assert.rejects(() => records.getDentalChart(f.doctor.scope, patients[1], f.a, patientTwoAppointmentId));
    const sessionApi = await import("../src/lib/auth/session.ts");
    const otherSession = await sessionApi.createSession(otherDoctor);
    const otherScope = await f.withRequest(f.mutation("/test", {}, `${sessionApi.sessionCookieName()}=${otherSession.token}`), () => f.requireClinicMembership(f.a, ["doctor"]));
    await assert.rejects(() => records.getClinicalNotes(otherScope, patients[1], f.a));
    await assert.rejects(() => records.getDentalChart(otherScope, patients[1], f.a, patientTwoAppointmentId));
    assert.equal(JSON.stringify((await f.d.query("SELECT metadata FROM audit_events WHERE target_type='clinical_note'")).rows).includes("محرمانه"), false);
  } finally { await f.d.close(); }
});
