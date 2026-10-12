import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule, chain } from './auth-module-harness.mjs';
const schema = new Proxy({}, { get: (_, name) => new Proxy({}, { get: (_, column) => ({name,column}) }) });
const orm = Object.fromEntries(['eq','and','gt','isNull'].map(name=>[name,()=>({})]));
const t = {login:{invalid:'Invalid'},portal:{passwordMismatch:'Mismatch',activationFailed:'Invalid'}};
test('staff login refuses overlong passwords before lookup or password verification', async()=>{
 let reads=0,hashes=0;
 const api=loadModule('../src/app/actions/auth.ts',{'drizzle-orm':orm,'next/navigation':{redirect:()=>{}},'@/db':{db:{select:()=>{reads++;return chain([]);}}},'@/db/schema':schema,'@/lib/i18n':{t},'@/lib/password':{verifyPassword:()=>{hashes++;return false;}},'@/lib/session':{},'@/lib/auth-rate-limit':{consumeAuthRateLimit:async()=>true}});
 const data=new FormData(); data.set('email','staff@synthetic.test');data.set('password','x'.repeat(257));
 assert.equal((await api.login({},data)).error,'Invalid');assert.equal(reads,0);assert.equal(hashes,0);
});
test('staff login exhausted attempt window stops before account lookup and expensive verification',async()=>{
 let reads=0,hashes=0;
 const api=loadModule('../src/app/actions/auth.ts',{'drizzle-orm':orm,'next/navigation':{redirect:()=>{}},'@/db':{db:{select:()=>{reads++;return chain([]);}}},'@/db/schema':schema,'@/lib/i18n':{t},'@/lib/password':{verifyPassword:()=>{hashes++;return false;}},'@/lib/session':{},'@/lib/auth-rate-limit':{consumeAuthRateLimit:async()=>false}});
 const data=new FormData();data.set('email','staff@synthetic.test');data.set('password','wrong');
 assert.equal((await api.login({},data)).error,'Invalid');assert.equal(reads,0);assert.equal(hashes,0);
});
test('activation rejects nonexistent tokens before password hashing',async()=>{
 let hashes=0;
 const tx={select:()=>chain([])};
 const api=loadModule('../src/lib/patient-access-token.ts',{'drizzle-orm':orm,'@/db':{db:{transaction:fn=>fn(tx)}},'@/db/schema':schema,'@/lib/patient-access-token-rules':{hashPatientToken:()=> 'synthetic-hash'}});
 assert.equal(await api.activatePatientWithToken('a'.repeat(43),async()=>{hashes++;return 'password-hash';}),null);assert.equal(hashes,0);
});
test('activation action passes a lazy password hasher and consumes attempt window before token lookup',async()=>{
 let hashes=0,activationCalls=0;
 const api=loadModule('../src/app/actions/patient-auth.ts',{'drizzle-orm':orm,'next/navigation':{redirect:()=>{}},'@/db':{},'@/db/schema':schema,'@/lib/patient-auth-rules':{},'@/lib/patient-rate-limit':{},'@/lib/patient-session':{},'@/lib/patient-access-token':{activatePatientWithToken:async(_token,hasher)=>{activationCalls++;assert.equal(typeof hasher,'function');return null;}},'@/lib/password':{hashPassword:()=>{hashes++;return 'hash';},hashPasswordAsync:async()=>{hashes++;return 'hash';}},'@/lib/i18n':{t},'@/lib/auth-rate-limit':{consumeAuthRateLimit:async()=>true}});
 const data=new FormData();data.set('token','a'.repeat(43));data.set('password','synthetic-password');data.set('confirmation','synthetic-password');
 await api.activatePatientAccount({},data);assert.equal(activationCalls,1);assert.equal(hashes,0);
});

test('staff login uses the same expensive verification for unknown and inactive accounts',async()=>{
 for(const rows of [[],[{id:3,isActive:false,passwordHash:'stored'}]]) {
  let hashes=0;
  const api=loadModule('../src/app/actions/auth.ts',{'drizzle-orm':orm,'next/navigation':{redirect:()=>{}},'@/db':{db:{select:()=>chain(rows)}},'@/db/schema':schema,'@/lib/i18n':{t},'@/lib/password':{verifyPassword:()=>{hashes++;return false;}},'@/lib/session':{},'@/lib/auth-rate-limit':{consumeAuthRateLimit:async()=>true}});
  const data=new FormData();data.set('email','unknown@synthetic.test');data.set('password','wrong');
  assert.equal((await api.login({},data)).error,'Invalid');assert.equal(hashes,1);
 }
});
test('database auth windows stop identifier spraying at global budget and honor trusted IP configuration',async()=>{
 const counts=new Map();const dependencies={'next/headers':{headers:async()=>({get:()=> '198.51.100.9, 192.0.2.17'})},'@/lib/patient-rate-limit':{consumePatientRateLimit:async(key,max)=>{const n=(counts.get(key)??0)+1;counts.set(key,n);return n<=max;}}};
 const api=loadModule('../src/lib/auth-rate-limit.ts',dependencies,{process:{env:{}}});
 for(let n=0;n<100;n++)assert.equal(await api.consumeAuthRateLimit('staff-login',`different-${n}`),true);
 assert.equal(await api.consumeAuthRateLimit('staff-login','one-more'),false);
 const trusted=loadModule('../src/lib/auth-rate-limit.ts',dependencies,{process:{env:{AUTH_TRUST_PROXY:'true'}}});
 for(let n=0;n<30;n++)assert.equal(await trusted.consumeAuthRateLimit('patient-login',`different-${n}`),true);
 assert.equal(await trusted.consumeAuthRateLimit('patient-login','one-more'),false);
 assert.equal([...counts.keys()].some(key=>key.includes('198.51.100.9')),false,'client-controlled prefix must not select the IP bucket');
 assert([...counts.keys()].some(key=>key.includes('192.0.2.17')),'trusted proxy appended address must select the IP bucket');
 for(let n=0;n<5;n++)assert.equal(await api.consumeAuthRateLimit('patient-activation','same-token'),true);
 assert.equal(await api.consumeAuthRateLimit('patient-activation','same-token'),false);
});

test('trusted client IP extraction rejects malformed, missing, and oversized forwarding headers',async()=>{
 const api=loadModule('../src/lib/client-ip.ts');
 assert.equal(api.getTrustedClientIp('203.0.113.8, 2001:db8::1'),'2001:db8::1');
 assert.equal(api.getTrustedClientIp('spoofed, not-an-ip'),null);
 assert.equal(api.getTrustedClientIp(null),null);
 assert.equal(api.getTrustedClientIp('1'.repeat(513)),null);
});
