import test from 'node:test';
import assert from 'node:assert/strict';
import {testDatabase,mutation,withRequest} from './helpers.mjs';
test('doctor can enter onboarding before license/phone; verification is session-bound and required for application',async()=>{
 const d=await testDatabase();process.env.PATIENT_OTP_PROVIDER='mock';process.env.PATIENT_PHONE_LOOKUP_SECRET='test-lookup-secret-longer-than-32chars';process.env.PATIENT_PHONE_ENCRYPTION_KEY='ab'.repeat(32);
 try{
 const [doctor]=(await d.query("INSERT INTO users(email,display_name,account_kind) VALUES('new-google@local.test','Doctor','doctor') RETURNING id")).rows;
 const sessions=await import('../src/lib/auth/session.ts'),onboarding=await import('../src/lib/platform/doctor-onboarding.ts'),phone=await import('../src/lib/auth/staff-phone.ts');
 const s=await sessions.createSession(doctor.id),cookie=sessions.sessionCookieName()+'='+s.token,request=mutation('/api/auth/staff-phone',{},cookie);
 assert.equal((await withRequest(request,()=>onboarding.getDoctorApplication())).user.medicalLicenseNumber,null);
 const body={clinicName:'Test',legalName:'Test',treatmentCategory:'داخلی',contactPhone:'02100000000',publicAddress:'Tehran',medicalLicenseNumber:'۱۲۳۴۵',consentAccepted:'yes',consentVersion:'2026-10-12'};
 await assert.rejects(withRequest(request,()=>onboarding.saveDoctorApplication(body)));
 await assert.rejects(withRequest(request,()=>onboarding.saveDoctorApplication({...body,medicalLicenseNumber:'invalid'})));
 const result=await withRequest(request,()=>phone.verifyStaffPhone({action:'request',mobile:'09121234567'}));assert.match(result.developmentCode,/^\d{6}$/);
 const second=await sessions.createSession(doctor.id),other=mutation('/api/auth/staff-phone',{},sessions.sessionCookieName()+'='+second.token);
 await assert.rejects(withRequest(other,()=>phone.verifyStaffPhone({action:'verify',mobile:'09121234567',code:result.developmentCode})));
 await assert.rejects(withRequest(request,()=>phone.verifyStaffPhone({action:'verify',mobile:'09129999999',code:result.developmentCode})));
 await d.query('UPDATE sessions SET revoked_at=now() WHERE user_id=$1',[doctor.id]);
 await assert.rejects(withRequest(request,()=>phone.verifyStaffPhone({action:'verify',mobile:'09121234567',code:result.developmentCode})));
 await d.query('UPDATE sessions SET revoked_at=NULL WHERE user_id=$1',[doctor.id]);
 await withRequest(request,()=>phone.verifyStaffPhone({action:'verify',mobile:'09121234567',code:result.developmentCode}));
 await assert.rejects(withRequest(request,()=>phone.verifyStaffPhone({action:'verify',mobile:'09121234567',code:result.developmentCode})));
 await withRequest(request,()=>onboarding.saveDoctorApplication(body));
 assert.equal((await d.query('SELECT medical_license_number FROM users WHERE id=$1',[doctor.id])).rows[0].medical_license_number,'12345');
 assert.equal((await d.query('SELECT count(*)::int n FROM clinic_memberships')).rows[0].n,0);
 }finally{delete process.env.PATIENT_OTP_PROVIDER;await d.close();}
});
