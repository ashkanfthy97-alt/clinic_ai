import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPair,SignJWT,createLocalJWKSet,exportJWK} from 'jose';
test('Google identity verifies signature, issuer, audience, expiry, nonce, subject and verified email',async()=>{
 const {verifyGoogleIdToken}=await import('../src/lib/auth/google-protocol.ts');
 const pair=await generateKeyPair('RS256');const jwk=await exportJWK(pair.publicKey);jwk.kid='test';const keys=createLocalJWKSet({keys:[jwk]});
 const token=async(overrides={},options={})=>new SignJWT({email:'doctor@example.test',email_verified:true,nonce:'expected-nonce',...overrides}).setProtectedHeader({alg:'RS256',kid:'test'}).setIssuer(options.issuer??'https://accounts.google.com').setAudience(options.audience??'client').setSubject('google-subject').setIssuedAt().setExpirationTime(options.expiry??'5m').sign(pair.privateKey);
 assert.equal((await verifyGoogleIdToken(await token(),'expected-nonce','client',keys)).subject,'google-subject');
 for(const [claims,options] of [[{nonce:'wrong'},{}],[{email_verified:false},{}],[{}, {issuer:'https://attacker.test'}],[{}, {audience:'other-client'}],[{}, {expiry:'-1h'}],[{}, {audience:['client','other-client']}]])await assert.rejects(()=>token(claims,options).then(t=>verifyGoogleIdToken(t,'expected-nonce','client',keys)));
 const other=await generateKeyPair('RS256');const forged=await new SignJWT({nonce:'expected-nonce',email:'x@y.test',email_verified:true}).setProtectedHeader({alg:'RS256',kid:'test'}).setIssuer('https://accounts.google.com').setAudience('client').setSubject('subject').setIssuedAt().setExpirationTime('5m').sign(other.privateKey);await assert.rejects(()=>verifyGoogleIdToken(forged,'expected-nonce','client',keys));
});
