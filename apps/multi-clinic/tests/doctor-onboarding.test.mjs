import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import test from "node:test";
import assert from "node:assert/strict";
import { testDatabase, mutation, withRequest } from "./helpers.mjs";
test("doctor signup binds reviewed application to doctor, without invitations or forged authority", async () => {
 const d=await testDatabase();
 const mediaRoot=await mkdtemp(join(tmpdir(),"clinic-onboarding-"));process.env.MEDIA_STORAGE_PATH=mediaRoot;
 try {
 const register=await import("../src/app/api/auth/register/route.ts");
 const credentials={email:"doctor@test.local",displayName:"Doctor",password:"test-password-12345",medicalLicenseNumber:"12345",consentAccepted:"yes",platformRole:"platform_admin"};
 const response=await register.POST(mutation("/api/auth/register",credentials));assert.equal(response.status,201);
 const cookie=response.headers.get("set-cookie").split(";")[0];
 const [doctor]=(await d.query("SELECT * FROM users WHERE email=$1",[credentials.email])).rows;assert.equal(doctor.platform_role,"member");assert.equal(doctor.account_kind,"doctor");
 assert.equal((await d.query("SELECT * FROM clinic_memberships")).rows.length,0);
 const route=await import("../src/app/api/doctor/clinic-application/route.ts");
 const input={clinicName:"Blue",legalName:"Legal",treatmentCategory:"دندان‌پزشکی",contactPhone:"09121234567",publicAddress:"Tehran",consentVersion:"2026-10-12",consentAccepted:"yes",contactEmail:"attacker@test.local"};
 const anonymous=mutation("/api/doctor/clinic-application",input);assert.equal((await withRequest(anonymous,()=>route.POST(anonymous))).status,403);
 const request=mutation("/api/doctor/clinic-application",input,cookie);
 const unverified=mutation("/api/doctor/clinic-application",input,cookie);assert.equal((await withRequest(unverified,()=>route.POST(unverified))).status,400);
 await d.query("INSERT INTO staff_verified_phones(user_id,phone_lookup_hash,phone_ciphertext) VALUES($1,'verified-doctor','ciphertext')",[doctor.id]);assert.equal((await withRequest(request,()=>route.POST(request))).status,202);
 const [application]=(await d.query("SELECT * FROM clinic_applications")).rows;assert.equal(application.applicant_user_id,doctor.id);assert.equal(application.contact_email,credentials.email);
 const edit=mutation("/api/doctor/clinic-application",{...input,clinicName:"Edited"},cookie);assert.equal((await withRequest(edit,()=>route.POST(edit))).status,202);assert.equal((await d.query("SELECT * FROM clinic_applications")).rows.length,1);
 const mediaRoute=await import("../src/app/api/doctor/clinic-application/media/route.ts");
 const image=await sharp({create:{width:8,height:8,channels:3,background:"blue"}}).png().toBuffer();
 const upload=mutation("/api/doctor/clinic-application/media",{base64:image.toString("base64"),contentType:"image/png",alt:"مطب"},cookie);
 const uploadResponse=await withRequest(upload,()=>mediaRoute.POST(upload));assert.equal(uploadResponse.status,201);
 const [storedImage]=(await d.query("SELECT * FROM application_media")).rows;assert.equal(storedImage.application_id,application.id);
 const { db }=await import("../src/db/client.ts");const transaction=db.transaction;
 const { LocalClinicMediaStorage }=await import("../src/lib/media/storage.ts");const storage=new LocalClinicMediaStorage(mediaRoot);
 for(const operation of ['upload','delete']) for(const [revoke,restore] of [
  ["UPDATE users SET disabled_at=now() WHERE id=$1","UPDATE users SET disabled_at=NULL WHERE id=$1"],
  ["UPDATE users SET account_kind='staff' WHERE id=$1","UPDATE users SET account_kind='doctor' WHERE id=$1"],
  ["UPDATE sessions SET revoked_at=now() WHERE user_id=$1","UPDATE sessions SET revoked_at=NULL WHERE user_id=$1"],
 ]) {
  let entered=false;db.transaction=async(...args)=>{entered=true;await d.query(revoke,[doctor.id]);return transaction.apply(db,args);};
  try {const req=mutation('/api/doctor/clinic-application/media',{},cookie);await assert.rejects(withRequest(req,()=>operation==='upload'?storage.putApplication({data:image,contentType:'image/png',alt:'مطب'}):storage.deleteApplicationMedia(storedImage.id)));assert.equal(entered,true);assert.equal((await d.query('SELECT count(*)::int AS count FROM application_media')).rows[0].count,1);}
  finally{db.transaction=transaction;await d.query(restore,[doctor.id]);}
 }
 const imageRoute=await import("../src/app/api/doctor/clinic-application/media/[mediaId]/route.ts");
 assert.equal((await withRequest(anonymous,()=>imageRoute.GET(anonymous,{params:Promise.resolve({mediaId:storedImage.id})}))).status,404);
 const [otherDoctor]=(await d.query("INSERT INTO users(email,display_name,account_kind,medical_license_number) VALUES ('other@test.local','Other','doctor','54321') RETURNING id")).rows;
 const sessions=await import("../src/lib/auth/session.ts");const otherSession=await sessions.createSession(otherDoctor.id);
 const otherRequest=mutation("/api/doctor/clinic-application/media",{action:"delete",mediaId:storedImage.id},sessions.sessionCookieName()+"="+otherSession.token);
 assert.equal((await withRequest(otherRequest,()=>mediaRoute.POST(otherRequest))).status,403);
 assert.equal((await withRequest(otherRequest,()=>imageRoute.GET(otherRequest,{params:Promise.resolve({mediaId:storedImage.id})}))).status,404);
 const [admin]=(await d.query("INSERT INTO users(email,display_name,platform_role) VALUES ('admin@test.local','Admin','platform_admin') RETURNING id")).rows;
 const mfa=await import("../src/lib/auth/mfa.ts");const setup=await mfa.beginMfaEnrollment(admin.id);await mfa.confirmMfaEnrollment(admin.id,mfa.totpCode(setup.secret));
 const [session]=(await d.query("INSERT INTO sessions(user_id,token_hash,expires_at,mfa_verified_at) VALUES ($1,'admin-session',now()+interval '1 day',now()) RETURNING id",[admin.id])).rows;
 const applications=await import("../src/lib/platform/applications.ts");const approved=await applications.reviewClinicApplication({userId:admin.id,sessionId:session.id},application.id,{decision:"approve",slug:"blue"});assert.equal(approved.invitationToken,undefined);
 assert.equal((await d.query("SELECT * FROM staff_invites")).rows.length,0);
 assert.equal((await d.query("SELECT * FROM application_media")).rows.length,0);
 const [clinicImage]=(await d.query("SELECT * FROM clinic_media")).rows;assert.equal(clinicImage.storage_key,storedImage.storage_key);assert.equal(clinicImage.status,"pending_review");
 const { reviewClinicMedia }=await import('../src/lib/platform/profiles.ts');
 for(const [revoke,restore] of [
  ["UPDATE users SET disabled_at=now() WHERE id=$1","UPDATE users SET disabled_at=NULL WHERE id=$1"],
  ["UPDATE users SET platform_role='member' WHERE id=$1","UPDATE users SET platform_role='platform_admin' WHERE id=$1"],
  ["UPDATE sessions SET revoked_at=now() WHERE user_id=$1","UPDATE sessions SET revoked_at=NULL WHERE user_id=$1"],
  ["UPDATE admin_mfa SET enabled_at=NULL WHERE user_id=$1","UPDATE admin_mfa SET enabled_at=now() WHERE user_id=$1"],
 ]) {
  let entered=false;db.transaction=async(...args)=>{entered=true;await d.query(revoke,[admin.id]);return transaction.apply(db,args);};
  try{await assert.rejects(reviewClinicMedia({userId:admin.id,sessionId:session.id},clinicImage.clinic_id,clinicImage.id,'approve'));assert.equal(entered,true);assert.equal((await d.query('SELECT status FROM clinic_media WHERE id=$1',[clinicImage.id])).rows[0].status,'pending_review');}
  finally{db.transaction=transaction;await d.query(restore,[admin.id]);}
 }
 const [member]=(await d.query("SELECT * FROM clinic_memberships")).rows;assert.equal(member.role,"doctor");assert.equal(member.user_id,doctor.id);
 const [practitioner]=(await d.query("SELECT * FROM clinic_practitioners")).rows;assert.equal(practitioner.credential_verified,false);assert.equal(practitioner.user_id,doctor.id);
 assert.equal((await withRequest(edit,()=>route.POST(edit))).status,400);
 } finally {await d.close();await rm(mediaRoot,{recursive:true,force:true});delete process.env.MEDIA_STORAGE_PATH;}
});
