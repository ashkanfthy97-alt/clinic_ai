import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFile,readdir } from 'node:fs/promises';
import { Pool } from 'pg';
import { AsyncLocalStorage } from 'node:async_hooks';
import { withRequest } from './helpers.mjs';
globalThis.AsyncLocalStorage=AsyncLocalStorage;

test('real PostgreSQL concurrent booking, revocation, AI cancellation and confirmation replay', {skip:!process.env.LOCAL_TEST_DATABASE_URL,timeout:60000},async(t)=>{
 const input=new URL(process.env.LOCAL_TEST_DATABASE_URL);
 assert.ok(['127.0.0.1','localhost'].includes(input.hostname),'Only local PostgreSQL permitted');
 assert.equal(input.pathname,'/clinicai_concurrency_test','Use the explicit isolated test database marker');
 assert.notEqual(process.env.NODE_ENV,'production');
 const adminUrl=new URL(input);adminUrl.pathname='/postgres';const admin=new Pool({connectionString:adminUrl.href,max:2});
 const name=`clinicai_concurrency_test_${randomBytes(6).toString('hex')}`;
 const connection=new URL(input);connection.pathname=`/${name}`;
 let pool;
 try{
 await admin.query(`CREATE DATABASE "${name}"`);
 pool=new Pool({connectionString:connection.href,max:12,application_name:'clinicai-concurrency-test',statement_timeout:15000});
 const migrations=new URL('../src/db/migrations/',import.meta.url);
 for(const file of (await readdir(migrations)).filter(f=>f.endsWith('.sql')).sort())await pool.query(await readFile(new URL(file,migrations),'utf8'));
 globalThis.networkHealthPool=pool;
 process.env.NODE_ENV='test';process.env.DATABASE_URL=connection.href;
 process.env.SESSION_SECRET='native-test-session-secret-over-32-chars';process.env.AUTH_RATE_LIMIT_SECRET='native-test-rate-secret-over-32-chars';process.env.CLINICAL_RECORD_ENCRYPTION_KEY='ef'.repeat(32);
 const sessions=await import('../src/lib/auth/session.ts'),auth=await import('../src/lib/auth/authorization.ts'),booking=await import('../src/lib/appointments/booking.ts'),records=await import('../src/lib/clinical/records.ts'),confirmations=await import('../src/lib/assistant/confirmations.ts');
 const clinic=(await pool.query("INSERT INTO clinics(slug,name,treatment_category,status,profile_status) VALUES('native-race','Native race','دندان‌پزشکی','active','published') RETURNING id")).rows[0].id;
 const user=(await pool.query("INSERT INTO users(email,display_name,account_kind) VALUES('race-doctor@test.local','Doctor','doctor') RETURNING id")).rows[0].id;
 await pool.query("INSERT INTO clinic_memberships(clinic_id,user_id,role) VALUES($1,$2,'doctor')",[clinic,user]);
 const session=await sessions.createSession(user);
 const cookie=`${sessions.sessionCookieName()}=${session.token}`;
 const scope=await withRequest(new Request('http://localhost:3100',{headers:{cookie}}),()=>auth.requireClinicMembership(clinic,['doctor']));
 const practitioner=(await pool.query("INSERT INTO clinic_practitioners(clinic_id,user_id,display_name,specialty,credential_verified) VALUES($1,$2,'Doctor','دندان‌پزشکی',true) RETURNING id",[clinic,user])).rows[0].id;
 const otherPractitioner=(await pool.query("INSERT INTO clinic_practitioners(clinic_id,display_name,specialty,credential_verified) VALUES($1,'Other doctor','دندان‌پزشکی',true) RETURNING id",[clinic])).rows[0].id;
 const service=(await pool.query("INSERT INTO services(clinic_id,name,duration_minutes,booking_policy,cancellation_policy,status,confirmation_mode,patient_cancellation_hours) VALUES($1,'Visit',30,'policy','cancel','published','immediate',0) RETURNING id",[clinic])).rows[0].id;
 const branches=[];
 for(let i=0;i<2;i++){
 const branch=(await pool.query("INSERT INTO clinic_branches(clinic_id,name,city,address,is_published) VALUES($1,$2,'City','Address',true) RETURNING id",[clinic,`Branch ${i}`])).rows[0].id;branches.push(branch);
 await pool.query('INSERT INTO service_branches VALUES($1,$2,$3)',[clinic,service,branch]);
 for(const p of [practitioner,otherPractitioner])await pool.query('INSERT INTO practitioner_branches VALUES($1,$2,$3)',[clinic,p,branch]);
 for(let day=0;day<7;day++)for(const p of [null,practitioner,otherPractitioner])await pool.query('INSERT INTO weekly_schedules(clinic_id,branch_id,practitioner_id,weekday,start_minute,end_minute) VALUES($1,$2,$3,$4,540,1080)',[clinic,branch,p,day]);
 }
 for(const p of [practitioner,otherPractitioner])await pool.query('INSERT INTO service_practitioners VALUES($1,$2,$3)',[clinic,service,p]);
 const patients=[];for(let i=0;i<4;i++){const lookup=`native-race-patient-${i}`;const row=(await pool.query("INSERT INTO patient_identities(phone_ciphertext,phone_lookup_hash) VALUES('fixture',$1) RETURNING id",[lookup])).rows[0];patients.push({id:row.id,phoneLookupHash:lookup});}
 const start=new Date();start.setUTCDate(start.getUTCDate()+2);start.setUTCHours(7,0,0,0);
 const inputFor=(branch,p=practitioner,time=start)=>({clinicId:clinic,branchId:branch,practitionerId:p,serviceId:service,start:time.toISOString()});
 const waitForLocks=async(minimum=1)=>{for(let i=0;i<80;i++){const count=Number((await admin.query("SELECT count(*) AS count FROM pg_stat_activity WHERE datname=$1 AND application_name='clinicai-concurrency-test' AND wait_event_type='Lock'",[name])).rows[0].count);if(count>=minimum)return;await new Promise(r=>setTimeout(r,25));}throw new Error('Expected overlapping database lock waits were not observed');};
 let encounter;
 await t.test('shared practitioner cannot be booked twice across two branches',async()=>{
 const locker=await pool.connect();await locker.query('BEGIN');await locker.query('SELECT id FROM clinic_practitioners WHERE id=$1 FOR UPDATE',[practitioner]);
 const attempts=[booking.createOnlineBooking(inputFor(branches[0]),patients[0],'native-shared-key-one',{consentVersion:'native-test'}),booking.createOnlineBooking(inputFor(branches[1]),patients[1],'native-shared-key-two',{consentVersion:'native-test'})];
 const outcomes=Promise.allSettled(attempts);try{await waitForLocks(2);}finally{await locker.query('COMMIT');locker.release();}
 const result=await outcomes;assert.equal(result.filter(r=>r.status==='fulfilled').length,1);encounter=result.find(r=>r.status==='fulfilled').value;
 assert.equal(Number((await pool.query('SELECT count(*) AS count FROM appointments WHERE practitioner_id=$1',[practitioner])).rows[0].count),1);
 });
 await t.test('same patient daily quota survives simultaneous different-practitioner bookings',async()=>{
 const locker=await pool.connect();await locker.query('BEGIN');await locker.query('SELECT id FROM clinic_practitioners WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE',[[practitioner,otherPractitioner]]);
 const outcomes=Promise.allSettled([booking.createOnlineBooking(inputFor(branches[0],practitioner,new Date(start.getTime()+3600000)),patients[2],'native-quota-key-one',{consentVersion:'native-test'}),booking.createOnlineBooking(inputFor(branches[1],otherPractitioner,new Date(start.getTime()+7200000)),patients[2],'native-quota-key-two',{consentVersion:'native-test'})]);
 try{await waitForLocks(2);}finally{await locker.query('COMMIT');locker.release();}
 const result=await outcomes;
 assert.equal(result.filter(r=>r.status==='fulfilled').length,1);assert.equal(Number((await pool.query('SELECT count(*) AS count FROM appointments WHERE patient_id=$1',[patients[2].id])).rows[0].count),1);
 });
 const payload={clinicId:clinic,patientId:encounter.patientId,appointmentId:encounter.id,specialty:'دندان‌پزشکی',body:'Native race draft'};
 await t.test('membership revocation committed while note waits blocks the write',async()=>{
 const locker=await pool.connect();await locker.query('BEGIN');await locker.query('UPDATE clinic_memberships SET active=false WHERE clinic_id=$1 AND user_id=$2',[clinic,user]);
 const pending=records.createClinicalNote(scope,payload);const outcome=Promise.allSettled([pending]);try{await waitForLocks();}finally{await locker.query('COMMIT');locker.release();}
 assert.equal((await outcome)[0].status,'rejected');assert.equal(Number((await pool.query('SELECT count(*) AS count FROM clinical_notes')).rows[0].count),0);
 await pool.query('UPDATE clinic_memberships SET active=true WHERE clinic_id=$1 AND user_id=$2',[clinic,user]);
 });
 await t.test('cancellation while AI confirmation waits invalidates the encounter and rolls back consumption',async()=>{
 const token=await confirmations.issueAssistantConfirmation(scope,payload);
 const locker=await pool.connect();await locker.query('BEGIN');await locker.query("UPDATE appointments SET status='cancelled_by_patient' WHERE id=$1",[encounter.id]);
 const outcomes=Promise.allSettled([confirmations.consumeAssistantConfirmation(scope,token,payload,tx=>records.createClinicalNoteInTransaction(scope,payload,tx))]);
 try{await waitForLocks();}finally{await locker.query('COMMIT');locker.release();}
 assert.equal((await outcomes)[0].status,'rejected');assert.equal(Number((await pool.query('SELECT count(*) AS count FROM clinical_notes')).rows[0].count),0);
 assert.equal((await pool.query('SELECT consumed_at FROM assistant_confirmations')).rows[0].consumed_at,null);
 });
 await pool.query("UPDATE appointments SET status='confirmed' WHERE id=$1",[encounter.id]);
 await t.test('same AI token concurrently executes once and note revisions remain sequential',async()=>{
 const token=await confirmations.issueAssistantConfirmation(scope,payload);
 const locker=await pool.connect();await locker.query('BEGIN');await locker.query('SELECT id FROM clinic_memberships WHERE clinic_id=$1 AND user_id=$2 FOR UPDATE',[clinic,user]);
 const outcomes=Promise.allSettled([1,2].map(()=>confirmations.consumeAssistantConfirmation(scope,token,payload,tx=>records.createClinicalNoteInTransaction(scope,payload,tx))));
 try{await waitForLocks(2);}finally{await locker.query('COMMIT');locker.release();}
 const result=await outcomes;
 assert.equal(result.filter(r=>r.status==='fulfilled').length,1);const note=result.find(r=>r.status==='fulfilled').value;
 const revisions=await Promise.all([records.appendClinicalNoteRevision(scope,{clinicId:clinic,patientId:encounter.patientId,noteId:note.id,body:'Revision A'}),records.appendClinicalNoteRevision(scope,{clinicId:clinic,patientId:encounter.patientId,noteId:note.id,body:'Revision B'})]);
 assert.deepEqual(revisions.map(r=>r.revision).sort(),[2,3]);assert.equal(Number((await pool.query('SELECT count(*) AS count FROM clinical_notes')).rows[0].count),1);
 });
 await t.test('authority locks do not deadlock a clinic-first profile audit FK check',async()=>{
 const {db}=await import('../src/db/client.ts');
 const locker=await pool.connect();await locker.query('BEGIN');await locker.query('SELECT id FROM clinics WHERE id=$1 FOR UPDATE',[clinic]);
 const pending=db.transaction(tx=>auth.assertClinicScope(scope,['doctor'],tx,true));const outcomes=Promise.allSettled([pending]);
 try{await waitForLocks();await locker.query("INSERT INTO audit_events(actor_user_id,clinic_id,action,target_type) VALUES($1,$2,'native.lock.probe','clinic')",[user,clinic]);}finally{await locker.query('COMMIT');locker.release();}
 assert.equal((await outcomes)[0].status,'fulfilled');
 });
 for(const target of ['physician','clinic'])await t.test(`${target} disabling committed while authorization waits blocks the write`,async()=>{
 const locker=await pool.connect();await locker.query('BEGIN');await locker.query('SELECT id FROM clinic_memberships WHERE clinic_id=$1 AND user_id=$2 FOR UPDATE',[clinic,user]);
 if(target==='physician')await locker.query('UPDATE users SET disabled_at=now() WHERE id=$1',[user]);else await locker.query("UPDATE clinics SET status='suspended' WHERE id=$1",[clinic]);
 const outcomes=Promise.allSettled([records.createClinicalNote(scope,{...payload,body:'Disabled authority draft'})]);
 try{await waitForLocks();}finally{await locker.query('COMMIT');locker.release();}
 assert.equal((await outcomes)[0].status,'rejected');assert.equal(Number((await pool.query('SELECT count(*) AS count FROM clinical_notes')).rows[0].count),1);
 if(target==='physician')await pool.query('UPDATE users SET disabled_at=NULL WHERE id=$1',[user]);else await pool.query("UPDATE clinics SET status='active' WHERE id=$1",[clinic]);
 });
 await t.test('session revocation committed while clinical authorization waits blocks the write',async()=>{
 const locker=await pool.connect();await locker.query('BEGIN');await locker.query('SELECT id FROM clinic_memberships WHERE clinic_id=$1 AND user_id=$2 FOR UPDATE',[clinic,user]);await locker.query('UPDATE sessions SET revoked_at=now() WHERE id=$1',[scope.sessionId]);
 const outcomes=Promise.allSettled([records.createClinicalNote(scope,{...payload,body:'Revoked session draft'})]);
 try{await waitForLocks();}finally{await locker.query('COMMIT');locker.release();}
 assert.equal((await outcomes)[0].status,'rejected');assert.equal(Number((await pool.query('SELECT count(*) AS count FROM clinical_notes')).rows[0].count),1);
 });
 }finally{
 if(pool)await pool.end();delete globalThis.networkHealthPool;delete process.env.DATABASE_URL;
 await admin.query(`DROP DATABASE IF EXISTS "${name}"`);await admin.end();
 }
});
