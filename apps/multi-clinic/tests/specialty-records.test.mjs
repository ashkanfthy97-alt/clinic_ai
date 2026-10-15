import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./operations-fixture.mjs";
test("three specialty reports persist encrypted, revise safely and enforce encounter, role and specialty",async()=>{
 const f=await fixture(); await f.d.query("UPDATE clinics SET treatment_category='غربالگری' WHERE id=$1", [f.a]);process.env.CLINICAL_RECORD_ENCRYPTION_KEY="ab".repeat(32);process.env.PATIENT_SESSION_SECRET="patient-session-secret-with-more-than-32-characters";
 try{
  const [practitioner]=(await f.d.query("INSERT INTO clinic_practitioners(clinic_id,user_id,display_name,specialty,credential_verified) VALUES ($1,$2,'Doctor','غربالگری',true) RETURNING id",[f.a,f.doctor.id])).rows;
  const [service]=(await f.d.query("INSERT INTO services(clinic_id,name,duration_minutes,booking_policy,cancellation_policy,status) VALUES ($1,'Visit',30,'Manual','Policy','published') RETURNING id",[f.a])).rows;
  const [patient]=(await f.d.query("INSERT INTO patient_identities(phone_ciphertext,phone_lookup_hash) VALUES ('private','specialty-patient') RETURNING id")).rows;
  const modules=await import("../src/lib/clinical/specialty-records.ts"),records=await import("../src/lib/clinical/records.ts");
  const examples=[{specialty:"غربالگری",values:{screeningType:"فشار خون",findings:"نتیجه محرمانه",result:"followup",followupAction:"تماس",followupDate:"2026-10-20",followupStatus:"pending"}},{specialty:"فیزیوتراپی",values:{sessionNumber:"1",goal:"بهبود حرکت",painScore:"5",exercises:"تمرین محرمانه",progress:"بهبود",homePlan:"تمرین منزل"}},{specialty:"داخلی",values:{complaint:"علائم محرمانه",observations:"یافته معاینه",medicationHistory:"داروی اعلام‌شده",history:"سوابق",plan:"پیگیری پزشک"}}];
  for(let i=0;i<examples.length;i++){
   const example=examples[i];await f.d.query("UPDATE clinics SET treatment_category=$1 WHERE id=$2",[example.specialty,f.a]);await f.d.query("UPDATE clinic_practitioners SET specialty=$1 WHERE id=$2",[example.specialty,practitioner.id]);
   const [appointment]=(await f.d.query("INSERT INTO appointments(clinic_id,branch_id,practitioner_id,service_id,patient_id,patient_lookup_hash,tehran_date,starts_at,ends_at,time_zone,status,idempotency_hash,booking_policy_snapshot,cancellation_policy_snapshot,consent_version,reference_code) VALUES ($1,$2,$3,$4,$5,'specialty-patient',$6,now(),now()+interval '30 minutes','Asia/Tehran','confirmed',$7,'manual','policy','v1',$8) RETURNING id",[f.a,f.branchA,practitioner.id,service.id,patient.id,`2026-10-${13+i}`,`specialty-${i}`,`specialty-ref-${i}`])).rows;
   const input={clinicId:f.a,patientId:patient.id,appointmentId:appointment.id,...example};
   const saved=await modules.saveSpecialtyRecord(f.doctor.scope,input);assert.equal(saved.revision,1);
   const data=await modules.listSpecialtyRecords(f.doctor.scope,input);assert.equal(data.length,1);assert.deepEqual(data[0].values,example.values);
   await modules.saveSpecialtyRecord(f.doctor.scope,{...input,noteId:saved.id});assert.equal((await modules.listSpecialtyRecords(f.doctor.scope,input))[0].revision,2);
   await assert.rejects(()=>modules.saveSpecialtyRecord(f.receptionist.scope,input));
   await assert.rejects(()=>modules.saveSpecialtyRecord(f.owner.scope,input));
   await assert.rejects(()=>modules.saveSpecialtyRecord(f.doctor.scope,{...input,clinicId:f.b}));
   await assert.rejects(()=>modules.saveSpecialtyRecord(f.doctor.scope,{...input,specialty:"دندان‌پزشکی"}));
   await assert.rejects(()=>records.saveDentalChart(f.doctor.scope,{...input,tooth:{tooth:11,surface:"occlusal",condition:"caries"}}));
   await f.d.query("UPDATE appointments SET status='cancelled_by_patient' WHERE id=$1",[appointment.id]);await assert.rejects(()=>modules.saveSpecialtyRecord(f.doctor.scope,input));await assert.rejects(()=>modules.saveSpecialtyRecord(f.doctor.scope,{...input,noteId:saved.id}));await f.d.query("UPDATE appointments SET status='confirmed' WHERE id=$1",[appointment.id]);
  }
  const sessions=await import("../src/lib/patients/session.ts");const session=await sessions.createPatientSession(patient.id);
  assert.equal((await modules.listSpecialtyRecords({kind:"patient",token:session.token},{clinicId:f.a,patientId:patient.id,specialty:"داخلی"})).length,1);
  await assert.rejects(()=>modules.listSpecialtyRecords({kind:"patient",token:session.token},{clinicId:f.a,patientId:f.doctor.id,specialty:"داخلی"}));
  assert.equal(JSON.stringify((await f.d.query("SELECT content_ciphertext FROM clinical_note_revisions")).rows).includes("محرمانه"),false);
  assert.equal(JSON.stringify((await f.d.query("SELECT metadata FROM audit_events")).rows).includes("محرمانه"),false);
 }finally{await f.d.close();}
});
