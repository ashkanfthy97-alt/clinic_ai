import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPair, SignJWT, createLocalJWKSet, exportJWK} from 'jose';
import {testDatabase,withRequest} from './helpers.mjs';

test('manager Google identity requires enrolled fresh MFA and atomically links and issues a host-bound privileged session',async()=>{
 const d=await testDatabase();
 process.env.GOOGLE_CLIENT_ID='mock-client';process.env.GOOGLE_CLIENT_SECRET='mock-secret';
 const g=await import('../src/lib/auth/google.ts');
 const p=await import('../src/lib/auth/google-protocol.ts');
 const m=await import('../src/lib/auth/mfa.ts');
 const {hashInviteToken}=await import('../src/lib/auth/crypto.ts');
 const {getCurrentUser,sessionCookieName}=await import('../src/lib/auth/session.ts');
 const manager='http://manager.localhost:3100',clinic='http://my.clinic.localhost:3100';
 const pair=await generateKeyPair('RS256'),jwk=await exportJWK(pair.publicKey);jwk.kid='mock';
 const keys=createLocalJWKSet({keys:[jwk]});
 let serial=0;
 async function pending(email,subject='manager-'+(++serial),origin=manager){
  const start=await g.startGoogle(origin,'platform_admin',null),state=new URL(start.url).searchParams.get('state');
  assert.equal(new URL(start.url).searchParams.get('redirect_uri'),origin+'/api/google/callback');
  await assert.rejects(()=>g.consumeGoogleAttempt(clinic,state,start.browser));
  const attempt=await g.consumeGoogleAttempt(origin,state,start.browser);
  await assert.rejects(()=>g.consumeGoogleAttempt(origin,state,start.browser));
  const jwt=await new SignJWT({email,email_verified:true,nonce:attempt.nonce,name:'Mock admin'})
   .setProtectedHeader({alg:'RS256',kid:'mock'}).setIssuer('https://accounts.google.com').setAudience('mock-client')
   .setSubject(subject).setIssuedAt().setExpirationTime('5m').sign(pair.privateKey);
  return g.createGooglePending(attempt,await p.verifyGoogleIdToken(jwt,attempt.nonce,'mock-client',keys));
 }
 async function user(email,role='platform_admin'){
  return (await d.query('insert into users(email,display_name,platform_role) values($1,$2,$3) returning id',[email,'Mock user',role])).rows[0].id;
 }
 const proof={consentAccepted:'yes'};
 try{
  assert.equal(g.googleRoleAllowed(manager,'doctor'),false);
  assert.equal(g.googleRoleAllowed(clinic,'platform_admin'),false);
  assert.equal(g.googleRoleAllowed('http://public.localhost:3100','doctor'),false);
  await assert.rejects(()=>g.startGoogle(clinic,'platform_admin',null));
  await assert.rejects(()=>g.startGoogle(manager,'doctor',null));
  const unknown=await pending('new-admin@test.local');
  await assert.rejects(()=>g.completeGoogleLogin(unknown,manager,{...proof,code:'123456'}),/GOOGLE_ADMIN_UNAVAILABLE/);
  assert.equal((await d.query('select count(*)::int n from users')).rows[0].n,0);
  const member=await user('member@test.local','member');
  await assert.rejects(()=>pending('member@test.local').then(t=>g.completeGoogleLogin(t,manager,{...proof,code:'123456'})),/GOOGLE_ADMIN_UNAVAILABLE/);
  assert.equal((await d.query('select platform_role from users where id=$1',[member])).rows[0].platform_role,'member');
  const id=await user('admin@test.local');
  const token=await pending('admin@test.local','admin-subject');
  await assert.rejects(()=>g.completeGoogleLogin(token,manager,{...proof,code:'123456'}),/GOOGLE_MFA_INVALID/);
  assert.equal((await d.query('select count(*)::int n from sessions')).rows[0].n,0);
  const secret='GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',recovery='ab'.repeat(16);
  await d.query('insert into admin_mfa(user_id,secret_ciphertext,enabled_at,recovery_hashes) values($1,$2,now(),$3)',[id,m.encryptMfaSecret(secret),[hashInviteToken(recovery)]]);
  await assert.rejects(()=>g.completeGoogleLogin(token,clinic,{...proof,code:m.totpCode(secret)}));
  await assert.rejects(()=>g.finishGoogle(token,manager,{consentAccepted:'yes',code:'123456',mobile:'09121234567'}));
  await assert.rejects(()=>g.completeGoogleLogin(token,manager,{...proof,code:'not-a-code'}),/GOOGLE_MFA_INVALID/);
  assert.equal((await d.query('select count(*)::int n from google_accounts')).rows[0].n,0);
  // Force session insertion failure to prove that MFA and linking roll back too.
  const pool=globalThis.networkHealthPool,query=pool.query;
  pool.query=async(config,values)=>{
   if((typeof config==='string'?config:config.text).startsWith('insert into "sessions"'))throw new Error('session insertion failed');
   return query(config,values);
  };
  await assert.rejects(()=>g.completeGoogleLogin(token,manager,{...proof,code:m.totpCode(secret)}));
  pool.query=query;
  assert.equal((await d.query('select last_step from admin_mfa where user_id=$1',[id])).rows[0].last_step,-1);
  assert.equal((await d.query('select count(*)::int n from google_accounts')).rows[0].n,0);
  const signed=await g.completeGoogleLogin(token,manager,{...proof,code:m.totpCode(secret),role:'patient'});
  assert.equal(signed.redirect,'/workspace/platform');
  const session=await withRequest(new Request(manager,{headers:{cookie:sessionCookieName()+'='+signed.token}}),getCurrentUser);assert.equal(session.platformRole,'platform_admin');assert.equal(session.mfaVerified,true);
  assert.equal((await d.query('select user_id from google_accounts where subject=$1',['admin-subject'])).rows[0].user_id,id);
  await assert.rejects(()=>g.completeGoogleLogin(token,manager,{...proof,code:recovery}));
  await d.query('delete from auth_rate_limits');
  const again=await pending('admin@test.local','admin-subject');
  await assert.rejects(()=>g.completeGoogleLogin(again,manager,{...proof,code:m.totpCode(secret)}),/GOOGLE_MFA_INVALID/);
  const recovered=await g.completeGoogleLogin(again,manager,{...proof,code:recovery});assert.ok(recovered.token);
  const replay=await pending('admin@test.local','admin-subject');
  await assert.rejects(()=>g.completeGoogleLogin(replay,manager,{...proof,code:recovery}),/GOOGLE_MFA_INVALID/);
  // Subject ownership wins over email even if a different admin proves MFA.
  await d.query('insert into google_accounts(subject,user_id) values($1,$2)',['member-subject',member]);
  const conflict=await pending('admin@test.local','member-subject');
  await assert.rejects(()=>g.completeGoogleLogin(conflict,manager,{...proof,code:m.totpCode(secret)}),/GOOGLE_ADMIN_UNAVAILABLE/);
  await d.query('update users set disabled_at=now() where id=$1',[id]);
  await assert.rejects(()=>g.completeGoogleLogin(replay,manager,{...proof,code:m.totpCode(secret)}),/GOOGLE_ADMIN_UNAVAILABLE/);
  const expired=await pending('admin@test.local');
  await d.query('update google_pending set expires_at=now()-interval \'1 second\'');
  await assert.rejects(()=>g.completeGoogleLogin(expired,manager,{...proof,code:recovery}),/Identity expired/);
  await d.query('update users set disabled_at=null,email=$1 where id=$2',['budget-admin@test.local',id]);
  await d.query('update admin_mfa set last_step=-1 where user_id=$1',[id]);
  const budgetToken=await pending('budget-admin@test.local');
  for(let i=0;i<5;i++)await assert.rejects(()=>g.completeGoogleLogin(budgetToken,manager,{...proof,code:'invalid'}),/GOOGLE_MFA_INVALID/);
  await assert.rejects(()=>g.completeGoogleLogin(budgetToken,manager,{...proof,code:m.totpCode(secret)}),/GOOGLE_MFA_INVALID/);
  assert.ok(await g.pendingGoogle(budgetToken,manager),'failed proofs preserve the flow without resetting the durable attempt limit');
  await d.query('delete from auth_rate_limits');
  const finish=await import('../src/app/api/google/finish/route.ts');
  const requestFinish=new Request(manager+'/api/google/finish',{method:'POST',headers:{origin:manager,'content-type':'application/json',cookie:p.googleCookieName('pending')+'='+budgetToken},body:JSON.stringify({action:'login',...proof,code:m.totpCode(secret)})});
  const finished=await withRequest(requestFinish,()=>finish.POST(requestFinish));assert.equal(finished.status,200);assert.equal((await finished.json()).redirect,'/workspace/platform');
  assert.match(finished.headers.get('set-cookie'),/HttpOnly/i);assert.doesNotMatch(finished.headers.get('set-cookie'),/Domain=/i);
  const startRoute=await import('../src/app/api/google/start/route.ts');
  for(const [origin,role] of [[manager,'doctor'],[clinic,'platform_admin']]){
   const requestStart=new Request(origin+'/api/google/start',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({role})});
   assert.equal((await withRequest(requestStart,()=>startRoute.POST(requestStart))).status,403);
  }
  const status=await import('../src/app/api/google/status/route.ts');
  const request=new Request(manager+'/api/google/status');
  const response=await withRequest(request,()=>status.GET(request));assert.equal(response.status,200);assert.equal((await response.json()).enabled,true);
  const local='http://localhost:3100',localRecovery='cd'.repeat(16);
  await d.query('delete from auth_rate_limits');
  await d.query('update admin_mfa set recovery_hashes=$1 where user_id=$2',[[hashInviteToken(localRecovery)],id]);
  const localUnknown=await pending('unregistered@test.local','local-unknown',local);
  await assert.rejects(()=>g.completeGoogleLogin(localUnknown,local,{...proof,code:localRecovery}),/GOOGLE_ADMIN_UNAVAILABLE/);
  const localMember=await pending('member@test.local','local-member',local);
  await assert.rejects(()=>g.completeGoogleLogin(localMember,local,{...proof,code:localRecovery}),/GOOGLE_ADMIN_UNAVAILABLE/);
  const localAdmin=await pending('budget-admin@test.local','admin-subject',local);
  await assert.rejects(()=>g.completeGoogleLogin(localAdmin,manager,{...proof,code:localRecovery}),/Identity expired/);
  await assert.rejects(()=>g.completeGoogleLogin(localAdmin,local,proof),/GOOGLE_MFA_INVALID/);
  const localSigned=await g.completeGoogleLogin(localAdmin,local,{...proof,code:localRecovery});assert.equal(localSigned.redirect,'/workspace/platform');
  const localUser=await withRequest(new Request(local,{headers:{cookie:sessionCookieName()+'='+localSigned.token}}),getCurrentUser);assert.equal(localUser.mfaVerified,true);
  await assert.rejects(()=>g.completeGoogleLogin(localAdmin,local,{...proof,code:localRecovery}),/Identity expired/);
  const localRepeat=await pending('budget-admin@test.local','admin-subject',local);
  await assert.rejects(()=>g.completeGoogleLogin(localRepeat,local,{...proof,code:localRecovery}),/GOOGLE_MFA_INVALID/);
  const doctorStart=await g.startGoogle(local,'doctor',null);
  assert.equal(new URL(doctorStart.url).searchParams.get('redirect_uri'),local+'/api/google/callback');
  const doctorAttempt=await g.consumeGoogleAttempt(local,new URL(doctorStart.url).searchParams.get('state'),doctorStart.browser);
  const doctorPending=await g.createGooglePending(doctorAttempt,{subject:'local-doctor',email:'local-doctor@test.local',displayName:'Local doctor'});
  const localDoctor=await g.completeGoogleLogin(doctorPending,local,proof);assert.equal(localDoctor.redirect,'/workspace');
  const doctorUser=await withRequest(new Request(local,{headers:{cookie:sessionCookieName()+'='+localDoctor.token}}),getCurrentUser);assert.equal(doctorUser.platformRole,'member');assert.equal(doctorUser.mfaVerified,false);
  const switchRequest=new Request(local+'/api/google/start',{method:'POST',headers:{origin:local,'content-type':'application/json',cookie:sessionCookieName()+'='+localDoctor.token},body:JSON.stringify({role:'platform_admin',intent:'login'})});
  const switchResponse=await withRequest(switchRequest,()=>startRoute.POST(switchRequest));assert.equal(switchResponse.status,200);
  const switchUrl=new URL((await switchResponse.json()).url);
  const switchAttempt=(await d.query('select * from google_attempts where state_hash=$1',[p.googleHash(switchUrl.searchParams.get('state'))])).rows[0];
  assert.equal(switchAttempt.origin,local);assert.equal(switchAttempt.link_user_id,null);assert.equal(switchAttempt.link_session_id,null);
  const linkRequest=new Request(local+'/api/google/start',{method:'POST',headers:{origin:local,'content-type':'application/json',cookie:sessionCookieName()+'='+localDoctor.token},body:JSON.stringify({role:'doctor',intent:'link'})});
  const linkResponse=await withRequest(linkRequest,()=>startRoute.POST(linkRequest));assert.equal(linkResponse.status,200);
  const linkUrl=new URL((await linkResponse.json()).url);
  const linkAttempt=(await d.query('select * from google_attempts where state_hash=$1',[p.googleHash(linkUrl.searchParams.get('state'))])).rows[0];
  assert.equal(linkAttempt.link_user_id,doctorUser.id);assert.equal(linkAttempt.link_session_id,doctorUser.sessionId);
 }finally{await d.close()}
});
