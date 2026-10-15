import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./operations-fixture.mjs";
test("editing approved internal practitioner to dentistry withdraws all clinical authority even on an existing encounter", { concurrency: false }, async () => {
  const f = await fixture(); process.env.CLINICAL_RECORD_ENCRYPTION_KEY = "ef".repeat(32);
  try {
    await f.d.query("UPDATE clinics SET treatment_category='داخلی' WHERE id=$1", [f.a]);
    const practitionerId = (await f.d.query("INSERT INTO clinic_practitioners(clinic_id,user_id,display_name,specialty,credential_verified) VALUES($1,$2,'پزشک','داخلی',true) RETURNING id", [f.a, f.doctor.id])).rows[0].id;
    const serviceId = (await f.d.query("INSERT INTO services(clinic_id,name,duration_minutes,booking_policy,cancellation_policy,status) VALUES($1,'ویزیت',30,'رزرو','لغو','published') RETURNING id", [f.a])).rows[0].id;
    const patientId = (await f.d.query("INSERT INTO patient_identities(phone_ciphertext,phone_lookup_hash) VALUES('encrypted','credential-patient') RETURNING id")).rows[0].id;
    const appointmentId = (await f.d.query("INSERT INTO appointments(clinic_id,branch_id,practitioner_id,service_id,patient_id,patient_lookup_hash,tehran_date,starts_at,ends_at,time_zone,status,idempotency_hash,booking_policy_snapshot,cancellation_policy_snapshot,consent_version,reference_code) VALUES($1,$2,$3,$4,$5,'credential-patient','2026-10-13',now(),now()+interval '30 minutes','Asia/Tehran','confirmed','credential-visit','رزرو','لغو','v1','credential-ref') RETURNING id", [f.a, f.branchA, practitionerId, serviceId, patientId])).rows[0].id;
    const records = await import("../src/lib/clinical/records.ts"), operations = await import("../src/lib/clinics/operations.ts");
    const otherPatientId = (await f.d.query("INSERT INTO patient_identities(phone_ciphertext,phone_lookup_hash) VALUES('encrypted','other-credential-patient') RETURNING id")).rows[0].id;
    await f.d.query(`INSERT INTO appointments(clinic_id,branch_id,practitioner_id,service_id,patient_id,patient_lookup_hash,tehran_date,starts_at,ends_at,time_zone,status,idempotency_hash,booking_policy_snapshot,cancellation_policy_snapshot,consent_version,reference_code)
      SELECT $1,$2,$3,$4,$5,'other-credential-patient',(now()+i*interval '1 day')::date,now()+i*interval '1 day',now()+i*interval '1 day'+interval '30 minutes','Asia/Tehran','confirmed','newer-'||i,'رزرو','لغو','v1','newer-ref-'||i FROM generate_series(1,102) AS i`, [f.a,f.branchA,practitionerId,serviceId,otherPatientId]);
    assert.equal((await records.listDoctorClinicalAppointments(f.doctor.scope)).length,100);
    assert.deepEqual((await records.listDoctorClinicalAppointments(f.doctor.scope,{patientId})).map(row=>row.appointmentId),[appointmentId]);
    assert.deepEqual((await records.listDoctorClinicalAppointments(f.doctor.scope,{patientId,appointmentId})).map(row=>row.appointmentId),[appointmentId]);
    assert.equal((await records.listDoctorClinicalAppointments(f.doctor.scope,{patientId:otherPatientId,appointmentId})).length,0);
    await records.createClinicalNote(f.doctor.scope, { patientId, clinicId: f.a, appointmentId, specialty: "داخلی", body: "سابقهٔ تأییدشده" });
    await operations.savePractitioner(f.doctor.scope, { id: practitionerId, userId: f.doctor.id, displayName: "پزشک", specialty: "دندان‌پزشکی", branchIds: [f.branchA], active: true });
    assert.equal((await f.d.query("SELECT credential_verified FROM clinic_practitioners WHERE id=$1", [practitionerId])).rows[0].credential_verified, false);
    await assert.rejects(() => records.getClinicalNotes(f.doctor.scope, patientId, f.a, appointmentId));
    await assert.rejects(() => records.getDentalChart(f.doctor.scope, patientId, f.a, appointmentId));
    await assert.rejects(() => records.saveDentalChart(f.doctor.scope, { clinicId: f.a, patientId, appointmentId, tooth: { tooth: 18, surface: "occlusal", condition: "caries" } }));
    assert.equal((await records.listDoctorClinicalAppointments(f.doctor.scope)).length, 0);
    await f.d.query("UPDATE clinic_practitioners SET credential_verified=true WHERE id=$1", [practitionerId]);
    await assert.rejects(() => records.getClinicalNotes(f.doctor.scope, patientId, f.a, appointmentId), "specialty mismatch blocks even an accidental verification flag");
  } finally { await f.d.close(); }
});
