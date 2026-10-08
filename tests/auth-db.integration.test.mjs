import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { loadModule } from './auth-module-harness.mjs';
const testUrl = process.env.CLINICAI_TEST_DATABASE_URL;
if(testUrl) {
 const parsed=new URL(testUrl);
 if(!['127.0.0.1','localhost'].includes(parsed.hostname)||!parsed.pathname.endsWith('_test'))throw new Error('Auth integration requires an isolated local *_test database');
}
test('PostgreSQL staff session revocation and atomic auth attempt windows',{skip:!testUrl},async t=>{
 const {Pool}=await import('pg');const {drizzle}=await import('drizzle-orm/node-postgres');const orm=await import('drizzle-orm');const schema=await import('../src/db/schema.ts');
 const pool=new Pool({connectionString:testUrl,max:4,connectionTimeoutMillis:3000,statement_timeout:5000});const db=drizzle(pool,{schema});
 const [clinic]=await db.insert(schema.clinics).values({slug:`auth-test-${randomUUID().slice(0,8)}`,name:'Synthetic auth clinic',status:'active'}).returning();
 const [user]=await db.insert(schema.users).values({email:`${randomUUID()}@auth.invalid`,fullName:'Synthetic auth staff',passwordHash:'synthetic-hash',role:'doctor'}).returning();
 await db.insert(schema.clinicMemberships).values({clinicId:clinic.id,userId:user.id,role:'doctor',status:'active'});
 let cookie;const dependencies={'drizzle-orm':orm,'@/db':{db},'@/db/schema':schema,'@/lib/session-cookie':{SESSION_COOKIE:'clinic_session'},'@/lib/i18n':{t:{a11y:{unauthorized:'Unauthorized',forbidden:'Forbidden'}}},react:{cache:fn=>fn},'next/headers':{cookies:async()=>({get:()=>cookie?{value:cookie}:undefined,set:(_,value)=>{cookie=value;},delete:()=>{cookie=undefined;}})}};
 const api=loadModule('../src/lib/session.ts',dependencies,{process:{env:{SESSION_SECRET:'isolated-auth-regression-secret'}}});
 const rate=loadModule('../src/lib/patient-rate-limit.ts',{'drizzle-orm':orm,'@/db':{db},'@/db/schema':schema});
 const key=`isolated-regression:${randomUUID()}`;const keyHash=createHash('sha256').update(key).digest('hex');
 try{
 await t.test('issued token persists only hash; logout invalidates copied cookie',async()=>{
  await api.createSession({userId:user.id,clinicId:clinic.id});const raw=cookie;
  const [persisted]=await db.select().from(schema.staffSessions).where(orm.eq(schema.staffSessions.userId,user.id));
  assert.equal(persisted.tokenHash.length,64);assert.equal((await api.getSession()).userId,user.id);
  assert.equal(raw.includes(user.email),false);await api.destroySession();cookie=raw;assert.equal(await api.getSession(),null);
 });
 await t.test('database expiry, inactive account and password change reject old cookie',async()=>{
  await api.createSession({userId:user.id,clinicId:clinic.id});await db.update(schema.staffSessions).set({expiresAt:new Date(0)}).where(orm.eq(schema.staffSessions.userId,user.id));assert.equal(await api.getSession(),null);
  await api.createSession({userId:user.id,clinicId:clinic.id});await db.update(schema.users).set({isActive:false}).where(orm.eq(schema.users.id,user.id));assert.equal(await api.getSession(),null);
  await db.update(schema.users).set({isActive:true,passwordHash:'new-synthetic-hash'}).where(orm.eq(schema.users.id,user.id));assert.equal(await api.getSession(),null);
 });
 await t.test('parallel attempts share five-attempt cap and expired window resets atomically',async()=>{
  const outcomes=await Promise.all(Array.from({length:10},()=>rate.consumePatientRateLimit(key)));
  assert.equal(outcomes.filter(Boolean).length,5);
  await db.update(schema.patientAuthRateLimits).set({windowStartedAt:new Date(Date.now()-16*60000)}).where(orm.eq(schema.patientAuthRateLimits.keyHash,keyHash));
  assert.equal(await rate.consumePatientRateLimit(key),true);
 });
 await t.test('activation validates expiry/use/active patient before hashing and hashes only once under concurrency',async()=>{
  const rules=await import('../src/lib/patient-access-token-rules.ts');
  const tokens=loadModule('../src/lib/patient-access-token.ts',{'drizzle-orm':orm,'@/db':{db},'@/db/schema':schema,'@/lib/patient-access-token-rules':rules});
  const [patient]=await db.insert(schema.patients).values({clinicId:clinic.id,code:'AT-'+randomUUID().slice(0,12),firstName:'Synthetic',lastName:'Auth',phone:'09120000000'}).returning();
  const [account]=await db.insert(schema.patientAccounts).values({clinicId:clinic.id,patientId:patient.id}).returning();
  const raw=randomBytes(32).toString('base64url');let hashes=0;const hasher=async()=>{hashes++;return 'synthetic-activation-hash';};
  try {
   const [token]=await db.insert(schema.patientAccessTokens).values({clinicId:clinic.id,patientId:patient.id,tokenHash:rules.hashPatientToken(raw),purpose:'activation',expiresAt:new Date(0)}).returning();
   assert.equal(await tokens.activatePatientWithToken(raw,hasher),null);assert.equal(hashes,0);
   await db.update(schema.patientAccessTokens).set({expiresAt:new Date(Date.now()+60000)}).where(orm.eq(schema.patientAccessTokens.id,token.id));
   await db.update(schema.patients).set({status:'inactive'}).where(orm.eq(schema.patients.id,patient.id));
   assert.equal(await tokens.activatePatientWithToken(raw,hasher),null);assert.equal(hashes,0);
   await db.update(schema.patients).set({status:'active'}).where(orm.eq(schema.patients.id,patient.id));
   const outcomes=await Promise.all([tokens.activatePatientWithToken(raw,hasher),tokens.activatePatientWithToken(raw,hasher)]);
   assert.equal(outcomes.filter(Boolean).length,1);assert.equal(hashes,1);
   assert.equal(await tokens.activatePatientWithToken(raw,hasher),null);assert.equal(hashes,1);
  }finally{await db.delete(schema.auditLog).where(orm.eq(schema.auditLog.patientAccountId,account.id));await db.delete(schema.patients).where(orm.eq(schema.patients.id,patient.id));}
 });
 await t.test('deleting staff account invalidates cookie through cascading session deletion',async()=>{
  await api.createSession({userId:user.id,clinicId:clinic.id});await db.delete(schema.users).where(orm.eq(schema.users.id,user.id));assert.equal(await api.getSession(),null);
 });
 }finally{await db.delete(schema.patientAuthRateLimits).where(orm.eq(schema.patientAuthRateLimits.keyHash,keyHash));await db.delete(schema.clinics).where(orm.eq(schema.clinics.id,clinic.id));await db.delete(schema.users).where(orm.eq(schema.users.id,user.id));await pool.end();}
});
