import test from 'node:test';
import assert from 'node:assert/strict';
import {testDatabase,mutation} from './helpers.mjs';
test('password reset or disabling between password verification and issuance cannot create a session',async()=>{
 const d=await testDatabase();const {db}=await import('../src/db/client.ts');const original=db.transaction;
 try{
  const {hashPassword}=await import('../src/lib/auth/password.ts');const hash=await hashPassword('long-test-password');const id=(await d.query("INSERT INTO users(email,display_name,password_hash) VALUES('login@test.local','Test',$1) RETURNING id",[hash])).rows[0].id;const route=await import('../src/app/api/auth/login/route.ts');
  for(const change of ["UPDATE users SET password_hash='reset-during-login' WHERE id=$1","UPDATE users SET disabled_at=now() WHERE id=$1"]){
   db.transaction=async(...args)=>{await d.query(change,[id]);return original.apply(db,args)};
   assert.equal((await route.POST(mutation('/api/auth/login',{email:'login@test.local',password:'long-test-password'}))).status,401);assert.equal((await d.query('SELECT count(*)::int AS n FROM sessions')).rows[0].n,0);await d.query('UPDATE users SET disabled_at=NULL,password_hash=$1 WHERE id=$2',[hash,id]);
  }
  db.transaction=original;let statements=[];const pool=globalThis.networkHealthPool,query=pool.query;const observed=async(...args)=>{statements.push(typeof args[0]==='string'?args[0]:args[0].text);return query(...args)};pool.query=observed;pool.connect=async()=>({query:observed,release(){}});
  assert.equal((await route.POST(mutation('/api/auth/login',{email:'login@test.local',password:'long-test-password'}))).status,200);
  assert.ok(statements.findIndex(s=>/insert into "sessions"/i.test(s))>statements.findIndex(s=>/^begin/i.test(s)));assert.ok(statements.findIndex(s=>/^commit/i.test(s))>statements.findIndex(s=>/insert into "sessions"/i.test(s)));
 }finally{db.transaction=original;await d.close();}
});
