import test from 'node:test';
import assert from 'node:assert/strict';
import { testDatabase,withRequest } from './helpers.mjs';
test('platform management requires current MFA, protects sole admin, audits building and clinic actions', async()=>{
 const d=await testDatabase();
 try {
 const admin=(await d.query("INSERT INTO users(email,display_name,platform_role) VALUES('admin@platform.test','Admin','platform_admin') RETURNING id")).rows[0].id;
 const staff=(await d.query("INSERT INTO users(email,display_name) VALUES('staff@platform.test','Staff') RETURNING id")).rows[0].id;
 await d.query("INSERT INTO admin_mfa(user_id,secret_ciphertext,enabled_at) VALUES($1,'test-only',now())",[admin]);
 const sessions=await import('../src/lib/auth/session.ts');const session=await sessions.createSession(admin,true);
 const auth=await import('../src/lib/auth/authorization.ts');
 const request=new Request('http://localhost:3100',{headers:{cookie:`${sessions.sessionCookieName()}=${session.token}`}});
 const actor=await withRequest(request,()=>auth.requirePlatformAdmin());
 const m=await import('../src/lib/platform/management.ts');
 const building=await m.saveBuilding(actor,{name:'ساختمان سلامت',city:'تهران',address:'خیابان آزمایشی'});
 assert.ok(building);
 const clinic=(await d.query("INSERT INTO clinics(slug,name,treatment_category,status) VALUES('platform-test','Test','داخلی','active') RETURNING id")).rows[0].id;
 const branch=(await d.query("INSERT INTO clinic_branches(clinic_id,name,city,address) VALUES($1,'Main','تهران','خیابان آزمایشی') RETURNING id",[clinic])).rows[0].id;
 await m.linkBranchBuilding(actor,branch,building);
 assert.equal((await d.query('SELECT building_id FROM clinic_branches WHERE id=$1',[branch])).rows[0].building_id,building);
 await m.updateClinicStatus(actor,clinic,'suspended');
 assert.equal((await d.query('SELECT status FROM clinics WHERE id=$1',[clinic])).rows[0].status,'suspended');
 await assert.rejects(m.updateUserStatus(actor,admin,true));
 await m.updateUserStatus(actor,staff,true);
 assert.ok((await d.query('SELECT disabled_at FROM users WHERE id=$1',[staff])).rows[0].disabled_at);
 assert.ok(Number((await d.query('SELECT count(*) AS count FROM audit_events')).rows[0].count)>=4);
 await sessions.revokeSession(session.token);
 await assert.rejects(m.saveBuilding(actor,{name:'Rejected',city:'City',address:'Address'}));
 }finally{await d.close();}
});
test('building migration preserves distinct buildings and backfills equal branch identities',async()=>{
 const {PGlite}=await import('@electric-sql/pglite');const {readFile,readdir}=await import('node:fs/promises');const d=new PGlite();
 try {
 const base=new URL('../src/db/migrations/',import.meta.url);
 const files=(await readdir(base)).filter(f=>f.endsWith('.sql')).sort();
 for(const file of files.filter(f=>!f.startsWith('0015')))await d.exec(await readFile(new URL(file,base),'utf8'));
 const clinic=(await d.query("INSERT INTO clinics(slug,name,treatment_category) VALUES('building-test','Test','داخلی') RETURNING id")).rows[0].id;
 await d.query("INSERT INTO clinic_branches(clinic_id,name,building_name,city,address) VALUES($1,'First',' سلامت ','تهران',' یک '),($1,'Second','سلامت','تهران','یک'),($1,'Other','سلامت','شیراز','یک')",[clinic]);
 await d.exec(await readFile(new URL('0015_medical_buildings.sql',base),'utf8'));
 assert.equal(Number((await d.query('SELECT count(*) AS count FROM medical_buildings')).rows[0].count),2);
 assert.equal(Number((await d.query('SELECT count(*) AS count FROM clinic_branches WHERE building_id IS NOT NULL')).rows[0].count),3);
 await assert.rejects(d.query('DELETE FROM medical_buildings'));
 }finally{await d.close();}
});
