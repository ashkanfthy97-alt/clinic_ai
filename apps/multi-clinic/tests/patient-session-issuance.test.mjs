import test from 'node:test';
import assert from 'node:assert/strict';
import {testDatabase} from './helpers.mjs';
test('patient session creation rechecks disabled state under lock and inserts only inside transaction',async()=>{
 const d=await testDatabase();process.env.PATIENT_SESSION_SECRET='patient-session-secret-at-least-32-characters';const {db}=await import('../src/db/client.ts');const original=db.transaction;
 try{const id=(await d.query("INSERT INTO patient_identities(phone_ciphertext,phone_lookup_hash) VALUES('encrypted','session-test') RETURNING id")).rows[0].id;const {createPatientSession}=await import('../src/lib/patients/session.ts');db.transaction=async(...args)=>{await d.query('UPDATE patient_identities SET disabled_at=now() WHERE id=$1',[id]);return original.apply(db,args)};await assert.rejects(()=>createPatientSession(id));assert.equal((await d.query('SELECT count(*)::int AS n FROM patient_sessions')).rows[0].n,0);db.transaction=original;await d.query('UPDATE patient_identities SET disabled_at=NULL WHERE id=$1',[id]);assert.ok((await createPatientSession(id)).token);
 }finally{db.transaction=original;await d.close();}
});
