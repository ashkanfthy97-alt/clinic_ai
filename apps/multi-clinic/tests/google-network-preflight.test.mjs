import test from 'node:test';
import assert from 'node:assert/strict';
import {googleNetworkPreflight} from '../src/lib/auth/google-network-preflight.ts';

test('Google preflight validates official discovery and keys without credentials or response contents',async()=>{
 const calls=[];
 const report=await googleNetworkPreflight(async(url,options)=>{
  calls.push({url,options});
  return Response.json(url.includes('openid-configuration')?{issuer:'https://accounts.google.com',jwks_uri:'https://www.googleapis.com/oauth2/v3/certs'}:{keys:[{kty:'RSA',kid:'key',n:'public-key',e:'AQAB'}]});
 });
 assert.equal(report.ready,true);
 assert.equal(calls.length,2);
 for(const call of calls){assert.equal(call.options.redirect,'error');assert.equal(call.options.cache,'no-store');assert.equal(call.options.headers,undefined);assert.equal(call.options.body,undefined)}
 assert.equal(JSON.stringify(report).includes('public-key'),false);
 const rejected=await googleNetworkPreflight(async()=>new Response('private-provider-message',{status:403}));
 assert.equal(rejected.ready,false);assert.equal(rejected.jwks.status,403);
 assert.equal(JSON.stringify(rejected).includes('private-provider-message'),false);
 const timedOut=await googleNetworkPreflight(async()=>{throw new Error('secret-private-token')});
 assert.equal(timedOut.ready,false);assert.equal(JSON.stringify(timedOut).includes('secret'),false);
});
