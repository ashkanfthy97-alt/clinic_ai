import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './operations-fixture.mjs';
import {normalizeDirectorySearch,matchingDirectoryPage} from '../src/lib/dental/directory-search.ts';

test('directory search normalizes Persian names/digits and paginates matches beyond first batch', async()=>{
 const rows=Array.from({length:650},(_,i)=>({id:String(i),text:i>=510?'علي كريمي ۰۹۱۲':'unrelated'}));
 const read=async(offset,limit)=>rows.slice(offset,offset+limit);
 assert.deepEqual(await matchingDirectoryPage(read,normalizeDirectorySearch('علی کریمی 0912'),100,3),['610','611','612']);
});
test('encrypted directory search scans all tenant pages and excludes foreign/private-only matches',async()=>{
 process.env.CLINICAL_RECORD_ENCRYPTION_KEY="22".repeat(32);
 const f=await fixture();
 try {
  const {encryptClinicalValue}=await import('../src/lib/clinical/records.ts');
  const {blankProfile,listClinicPatients}=await import('../src/lib/dental/patients.ts');
  const rows=Array.from({length:205},(_,i)=>({code:'CODE-'+i,cipher:encryptClinicalValue(JSON.stringify({...blankProfile,firstName:i===0?'علی':'بیمار',lastName:i===0?'کریمی':'معمولی',phone:'09120000000',conditions:'hidden-clinical-term'})),hash:'search-'+i}));
  await f.d.query(`WITH identities AS (INSERT INTO patient_identities(phone_ciphertext,phone_lookup_hash) SELECT 'fake',r.hash FROM jsonb_to_recordset($1::jsonb) AS r(hash text) RETURNING id,phone_lookup_hash) INSERT INTO clinic_patient_profiles(clinic_id,patient_id,code,profile_ciphertext,created_at) SELECT $2,i.id,r.code,r.cipher,'2030-01-01'::timestamptz + substring(r.code from 6)::integer * interval '1 second' FROM identities i JOIN jsonb_to_recordset($1::jsonb) AS r(hash text,code text,cipher text) ON r.hash=i.phone_lookup_hash`,[JSON.stringify(rows),f.a]);
  const [match]=await listClinicPatients(f.receptionist.scope,{query:'علي كريمي',limit:100});
  assert.equal(match.code,'CODE-0');
  assert.equal(match.profile.conditions,'');
  assert.equal((await listClinicPatients(f.receptionist.scope,{query:'hidden-clinical-term'})).length,0);
  await f.d.query('UPDATE clinic_patient_profiles SET clinic_id=$1 WHERE code=$2',[f.b,'CODE-0']);
  assert.equal((await listClinicPatients(f.receptionist.scope,{query:'علی کریمی'})).length,0);
  assert.equal((await listClinicPatients(f.receptionist.scope,{query:'09120000000',limit:100,offset:100})).length,100);
 }finally{await f.d.close();}
});
