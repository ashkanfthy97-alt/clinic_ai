import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {testDatabase,mutation} from './helpers.mjs';
let database;
after(async()=>{await database?.close()});

test('signup explains invalid fields and accepts Arabic license digits without SMS or Google configuration',async()=>{
 const d=database=await testDatabase();
 try{
  const register=await import('../src/app/api/auth/register/route.ts');
  const input={email:'repair@test.local',displayName:'پزشک آزمایشی',password:'test-password-12345',medicalLicenseNumber:'١٢٣٤٥',consentAccepted:'yes'};
  let response=await register.POST(mutation('/api/auth/register',{...input,medicalLicenseNumber:'abc'}));
  assert.equal((await response.json()).errorCode,'LICENSE_INVALID');
  response=await register.POST(mutation('/api/auth/register',{...input,consentAccepted:''}));
  assert.equal((await response.json()).errorCode,'CONSENT_REQUIRED');
  response=await register.POST(mutation('/api/auth/register',input));assert.equal(response.status,201);
  assert.equal((await d.query('select medical_license_number from users where email=$1',[input.email])).rows[0].medical_license_number,'12345');
 }finally{}
});

test('admin prompts for MFA only after valid credentials and accepts a formatted single-use recovery code',async()=>{
 const d=database;
 try{
  const {hashPassword}=await import('../src/lib/auth/password.ts');const {hashInviteToken}=await import('../src/lib/auth/crypto.ts');const {encryptMfaSecret}=await import('../src/lib/auth/mfa.ts');
  const code='abcdef0123456789abcdef0123456789',password='test-admin-password';
  const id=(await d.query("insert into users(email,display_name,password_hash,platform_role) values('admin-repair@test.local','Admin',$1,'platform_admin') returning id",[await hashPassword(password)])).rows[0].id;
  await d.query('insert into admin_mfa(user_id,secret_ciphertext,enabled_at,recovery_hashes) values($1,$2,now(),$3)',[id,encryptMfaSecret('JBSWY3DPEHPK3PXP'),JSON.stringify([hashInviteToken(code)])]);
  const login=await import('../src/app/api/auth/login/route.ts');const credentials={email:'admin-repair@test.local',password};
  const first=await login.POST(mutation('/api/auth/login',credentials));assert.equal(first.status,401);assert.equal((await first.json()).errorCode,'MFA_REQUIRED');assert.equal(first.headers.get('set-cookie'),null);
  assert.equal((await d.query('select count(*)::int n from sessions where user_id=$1',[id])).rows[0].n,0);
  const second=await login.POST(mutation('/api/auth/login',{...credentials,code:code.toUpperCase().match(/.{1,4}/g).join(' - ')}));assert.equal(second.status,200);
  const replay=await login.POST(mutation('/api/auth/login',{...credentials,code}));assert.equal(replay.status,401);assert.equal((await replay.json()).errorCode,'MFA_INVALID');
 }finally{}
});
