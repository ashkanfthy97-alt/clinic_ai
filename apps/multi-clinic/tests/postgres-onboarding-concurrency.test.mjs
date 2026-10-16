import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFile,readdir } from "node:fs/promises";
import { Pool } from "pg";
import { AsyncLocalStorage } from "node:async_hooks";
import { withRequest } from "./helpers.mjs";
globalThis.AsyncLocalStorage=AsyncLocalStorage;
function deadlocked(reason){let error=reason;for(let i=0;i<5&&error;i++,error=error.cause)if(error.code==="40P01")return true;return false;}
test("native PostgreSQL doctor edits and platform approval use one lock order and retain session authority",{skip:!process.env.LOCAL_TEST_DATABASE_URL,timeout:60000},async()=>{
 const input=new URL(process.env.LOCAL_TEST_DATABASE_URL);assert.ok(["localhost","127.0.0.1"].includes(input.hostname));assert.equal(input.pathname,"/clinicai_concurrency_test");assert.notEqual(process.env.NODE_ENV,"production");
 const adminUrl=new URL(input);adminUrl.pathname="/postgres";const admin=new Pool({connectionString:adminUrl.href,max:2}),name="clinicai_onboarding_test_"+randomBytes(6).toString("hex");const connection=new URL(input);connection.pathname="/"+name;let pool;
 try{
  await admin.query(`CREATE DATABASE "${name}"`);pool=new Pool({connectionString:connection.href,max:8,application_name:"clinicai-onboarding-test",statement_timeout:15000});
  const migrations=new URL("../src/db/migrations/",import.meta.url);for(const file of (await readdir(migrations)).filter(x=>x.endsWith(".sql")).sort())await pool.query(await readFile(new URL(file,migrations),"utf8"));
  globalThis.networkHealthPool=pool;process.env.NODE_ENV="test";process.env.DATABASE_URL=connection.href;process.env.SESSION_SECRET="native-onboarding-session-secret-over32chars";process.env.AUTH_RATE_LIMIT_SECRET="native-onboarding-rate-secret-over32chars";process.env.MFA_ENCRYPTION_KEY="ab".repeat(32);
  const sessions=await import("../src/lib/auth/session.ts"),onboarding=await import("../src/lib/platform/doctor-onboarding.ts"),applications=await import("../src/lib/platform/applications.ts"),mfa=await import("../src/lib/auth/mfa.ts");
  const [doctor]=(await pool.query("INSERT INTO users(email,display_name,account_kind,medical_license_number) VALUES('doctor@native.local','Doctor','doctor','12345') RETURNING id")).rows;
  const [administrator]=(await pool.query("INSERT INTO users(email,display_name,platform_role) VALUES('admin@native.local','Admin','platform_admin') RETURNING id")).rows;
  const setup=await mfa.beginMfaEnrollment(administrator.id);await mfa.confirmMfaEnrollment(administrator.id,mfa.totpCode(setup.secret));
  const [adminSession]=(await pool.query("INSERT INTO sessions(user_id,token_hash,expires_at,mfa_verified_at) VALUES($1,'native-admin',now()+interval '1 day',now()) RETURNING id",[administrator.id])).rows;
  const session=await sessions.createSession(doctor.id),request=new Request("http://localhost:3100",{headers:{cookie:sessions.sessionCookieName()+"="+session.token}});
  const inputBody={clinicName:"Race clinic",legalName:"Legal",treatmentCategory:"داخلی",contactPhone:"09121234567",publicAddress:"Address",consentVersion:"2026-10-12",consentAccepted:"yes"};
  await pool.query("INSERT INTO staff_verified_phones(user_id,phone_lookup_hash,phone_ciphertext) VALUES($1,'native-doctor-phone','ciphertext')",[doctor.id]);
  const initial=await withRequest(request,()=>onboarding.saveDoctorApplication(inputBody));
  const locker=await pool.connect();await locker.query("BEGIN");await locker.query("SELECT id FROM clinic_applications WHERE id=$1 FOR UPDATE",[initial.applicationId]);
  const waits=async(minimum)=>{for(let i=0;i<120;i++){const count=Number((await admin.query("SELECT count(*) AS count FROM pg_stat_activity WHERE datname=$1 AND application_name='clinicai-onboarding-test' AND wait_event_type='Lock'",[name])).rows[0].count);if(count>=minimum)return;await new Promise(resolve=>setTimeout(resolve,20));}throw new Error("Overlapping application lock waits not observed");};
  const review=applications.reviewClinicApplication({userId:administrator.id,sessionId:adminSession.id},initial.applicationId,{decision:"approve",slug:"native-onboarding-clinic"});
  const reviewOutcome=Promise.allSettled([review]);await waits(1);
  const save=withRequest(request,()=>onboarding.saveDoctorApplication({...inputBody,clinicName:"Concurrent edit"}));const saveOutcome=Promise.allSettled([save]);
  try{await waits(2);}finally{await locker.query("COMMIT");locker.release();}
  const [reviewResult]=await reviewOutcome,[saveResult]=await saveOutcome;
  assert.equal(reviewResult.status,"fulfilled");assert.equal(saveResult.status,"rejected");assert.equal(deadlocked(saveResult.reason),false);
  assert.equal((await pool.query("SELECT status FROM clinic_applications WHERE id=$1",[initial.applicationId])).rows[0].status,"approved");assert.equal((await pool.query("SELECT role FROM clinic_memberships WHERE user_id=$1",[doctor.id])).rows[0].role,"doctor");
  // A doctor session revoked while an edit is waiting must not create a new application.
  const [other]=(await pool.query("INSERT INTO users(email,display_name,account_kind,medical_license_number) VALUES('other@native.local','Other','doctor','54321') RETURNING id")).rows;
  await pool.query("INSERT INTO staff_verified_phones(user_id,phone_lookup_hash,phone_ciphertext) VALUES($1,'native-other-phone','ciphertext')",[other.id]);
  const otherSession=await sessions.createSession(other.id),otherRequest=new Request("http://localhost:3100",{headers:{cookie:sessions.sessionCookieName()+"="+otherSession.token}});
  const blocker=await pool.connect();await blocker.query("BEGIN");await blocker.query("SELECT id FROM users WHERE id=$1 FOR NO KEY UPDATE",[other.id]);
  const pending=Promise.allSettled([withRequest(otherRequest,()=>onboarding.saveDoctorApplication(inputBody))]);
  try{await waits(1);await blocker.query("UPDATE sessions SET revoked_at=now() WHERE user_id=$1",[other.id]);}finally{await blocker.query("COMMIT");blocker.release();}
  assert.equal((await pending)[0].status,"rejected");assert.equal((await pool.query("SELECT count(*)::int AS count FROM clinic_applications WHERE applicant_user_id=$1",[other.id])).rows[0].count,0);
 }finally{if(pool)await pool.end();delete globalThis.networkHealthPool;delete process.env.DATABASE_URL;await admin.query(`DROP DATABASE IF EXISTS "${name}"`);await admin.end();}
});
