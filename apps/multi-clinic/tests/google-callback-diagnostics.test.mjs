import test from 'node:test';
import assert from 'node:assert/strict';
import {googleCallbackDiagnostic} from '../src/lib/auth/google-callback-diagnostics.ts';
import {withRequest} from './helpers.mjs';

test('callback diagnostics emit only fixed stage and reason enums without exception data',()=>{
 const sensitive='PRIVATE_token_code_state_cookie_email@example.test';
 for(const stage of ['attempt','authorization_response','token_exchange','id_token_verification','pending_create']){
  for(const error of [new Error(sensitive),{code:sensitive,message:sensitive,stack:sensitive},sensitive,null]){
   assert.deepEqual(googleCallbackDiagnostic(stage,error),{event:'auth.google.callback_failed',stage,reason:'rejected'});
   assert.equal(JSON.stringify(googleCallbackDiagnostic(stage,error)).includes(sensitive),false);
  }
 }
 assert.equal(googleCallbackDiagnostic('id_token_verification',{code:'ERR_JOSE_GENERIC'}).reason,'jwks_response_invalid');
 assert.equal(googleCallbackDiagnostic('id_token_verification',{code:'ERR_JWKS_TIMEOUT'}).reason,'timeout');
 assert.equal(googleCallbackDiagnostic('id_token_verification',{code:'ERR_JWS_SIGNATURE_VERIFICATION_FAILED'}).reason,'identity_invalid');
});

test('exchange diagnostics distinguish token rejection from ID token verification and keep authentication fail closed',async()=>{
 const {exchangeGoogleCode}=await import('../src/lib/auth/google-protocol.ts');
 const originalFetch=globalThis.fetch,originalClient=process.env.GOOGLE_CLIENT_ID,originalSecret=process.env.GOOGLE_CLIENT_SECRET;
 process.env.GOOGLE_CLIENT_ID='test-client';process.env.GOOGLE_CLIENT_SECRET='test-secret';
 try{
  const stages=[];
  globalThis.fetch=async()=>new Response('{}',{status:403});
  await assert.rejects(()=>exchangeGoogleCode('http://localhost:3100','private-code','private-verifier','private-nonce',s=>stages.push(s)));
  assert.deepEqual(stages,['token_exchange']);stages.length=0;
  globalThis.fetch=async()=>Response.json({id_token:'malformed-token'});
  await assert.rejects(()=>exchangeGoogleCode('http://localhost:3100','private-code','private-verifier','private-nonce',s=>stages.push(s)));
  assert.deepEqual(stages,['token_exchange','id_token_verification']);
 }finally{
  globalThis.fetch=originalFetch;
  if(originalClient===undefined)delete process.env.GOOGLE_CLIENT_ID;else process.env.GOOGLE_CLIENT_ID=originalClient;
  if(originalSecret===undefined)delete process.env.GOOGLE_CLIENT_SECRET;else process.env.GOOGLE_CLIENT_SECRET=originalSecret;
 }
});

test('callback route reports sanitized attempt failure and returns its existing generic failure redirect',async()=>{
 const callback=await import('../src/app/api/google/callback/route.ts');
 const request=new Request('http://localhost:3100/api/google/callback?state=private-state&code=private-code');
 const messages=[],originalWarn=console.warn;console.warn=(...args)=>messages.push(args);
 try{
  const response=await withRequest(request,()=>callback.GET(request));
  assert.equal(response.status,303);assert.equal(response.headers.get('location'),'http://localhost:3100/verify-google?error=flow_expired');
  assert.deepEqual(messages,[[JSON.stringify({event:'auth.google.callback_failed',stage:'attempt',reason:'rejected'})]]);
  assert.equal(JSON.stringify(messages).includes('private-'),false);
 }finally{console.warn=originalWarn}
});

test('callback failures expose only fixed recoverable categories',async()=>{
 const {googleCallbackFailure}=await import('../src/lib/auth/google-callback-diagnostics.ts');
 assert.equal(googleCallbackFailure('attempt',new Error('secret')),'flow_expired');
 assert.equal(googleCallbackFailure('token_exchange',new Error('secret')),'provider_unavailable');
 assert.equal(googleCallbackFailure('id_token_verification',{code:'ERR_JOSE_GENERIC'}),'provider_unavailable');
 assert.equal(googleCallbackFailure('id_token_verification',{code:'ERR_JWS_SIGNATURE_VERIFICATION_FAILED'}),'identity_rejected');
 assert.equal(googleCallbackFailure('authorization_response',null,'access_denied'),'cancelled');
 assert.equal(googleCallbackFailure('authorization_response',null,'private-provider-error'),'google');
});
