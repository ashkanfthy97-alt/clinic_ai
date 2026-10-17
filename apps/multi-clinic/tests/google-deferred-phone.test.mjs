import test from 'node:test';
import assert from 'node:assert/strict';
import {testDatabase} from './helpers.mjs';
test('Google direct login issues account sessions without phone or medical access, consumes pending once and rejects email linking',async()=>{
 const d=await testDatabase();process.env.GOOGLE_CLIENT_ID='client';process.env.GOOGLE_CLIENT_SECRET='secret';process.env.PATIENT_SESSION_SECRET='patient-session-secret-with-at-least-32-characters';
 const g=await import('../src/lib/auth/google.ts');const origin='http://localhost:3100';let serial=0;
 async function pending(role,identity={}){const start=await g.startGoogle(origin,role,null);const attempt=await g.consumeGoogleAttempt(origin,new URL(start.url).searchParams.get('state'),start.browser);return g.createGooglePending(attempt,{subject:'direct-'+(++serial),email:'direct-'+serial+'@test.local',displayName:'کاربر نمونه',...identity})}
 try{
  const doctor=await pending('doctor');await assert.rejects(()=>g.completeGoogleLogin(doctor,origin,{consentAccepted:'no'}));
  const signed=await g.completeGoogleLogin(doctor,origin,{consentAccepted:'yes',role:'platform_admin'});assert.equal(signed.kind,'staff');assert.equal(signed.redirect,'/workspace');
  const user=(await d.query("select * from users where email='direct-1@test.local'")).rows[0];assert.equal(user.account_kind,'doctor');assert.equal(user.medical_license_number,null);assert.equal(user.platform_role,'member');
  assert.equal((await d.query('select count(*)::int n from clinic_memberships')).rows[0].n,0);assert.equal((await d.query('select count(*)::int n from staff_verified_phones')).rows[0].n,0);
  await assert.rejects(()=>g.completeGoogleLogin(doctor,origin,{consentAccepted:'yes'}));
  const sameEmail=await pending('doctor',{email:user.email});await assert.rejects(()=>g.completeGoogleLogin(sameEmail,origin,{consentAccepted:'yes'}),/GOOGLE_LINK_REQUIRED/);
  const patient=await pending('patient');const login=await g.completeGoogleLogin(patient,origin,{consentAccepted:'yes'});assert.equal(login.kind,'patient');
  const {resolvePatientSession}=await import('../src/lib/patients/session.ts');const resolved=await resolvePatientSession(login.token);assert.equal(resolved.phoneVerified,false);assert.equal(resolved.phoneLookupHash,'');
  const appointmentsRoute=await import('../src/app/api/appointments/route.ts');const {patientSessionCookieName}=await import('../src/lib/patients/session.ts');const deniedRequest=new Request(origin+'/api/appointments',{method:'POST',headers:{origin,'content-type':'application/json',cookie:patientSessionCookieName()+'='+login.token},body:JSON.stringify({expectedPatientId:resolved.id,insurance:{base:'none',supplementary:'none',otherBase:'',otherSupplementary:''}})});assert.equal((await appointmentsRoute.POST(deniedRequest)).status,403);
  const saved=(await d.query('select * from patient_identities where id=$1',[resolved.id])).rows[0];assert.equal(saved.phone_lookup_hash,null);assert.equal(saved.phone_ciphertext,null);
  const {linkGooglePatientPhone}=await import('../src/lib/patients/google-phone-link.ts');
  const target=(await d.query("insert into patient_identities(phone_lookup_hash,phone_ciphertext) values('phone-proof','encrypted') returning id")).rows[0].id;
  await linkGooglePatientPhone(resolved.id,target,resolved.sessionId);assert.equal(await resolvePatientSession(login.token),null);assert.equal((await d.query("select patient_id from google_accounts where subject='direct-3'")).rows[0].patient_id,target);
  const other=await pending('patient');const otherSession=await g.completeGoogleLogin(other,origin,{consentAccepted:'yes'});const otherResolved=await resolvePatientSession(otherSession.token);await assert.rejects(()=>linkGooglePatientPhone(otherResolved.id,target,otherResolved.sessionId));
  await d.query("insert into users(email,display_name,platform_role) values('admin@test.local','Admin','platform_admin')");
  const admin=await pending('doctor',{email:'admin@test.local'});await assert.rejects(()=>g.completeGoogleLogin(admin,origin,{consentAccepted:'yes'}),/GOOGLE_ADMIN_PASSWORD_REQUIRED/);
 }finally{await d.close()}
});
