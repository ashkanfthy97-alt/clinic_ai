import test from 'node:test';
import assert from 'node:assert/strict';
import { getRequestSurface, getSurfaceOrigin, isPathAllowed } from '../src/lib/host-policy.ts';
import { isSameOriginMutation } from '../src/lib/http.ts';
test('surface isolation and unknown hosts', () => {
 assert.equal(getRequestSurface(new URL(getSurfaceOrigin('manager')).host), 'manager');
 assert.equal(getRequestSurface('attacker.example'), null);
 for (const surface of ['public','clinic']) assert.equal(isPathAllowed(surface,'/api/platform/clinics/id/profile-review'),false);
 assert.equal(isPathAllowed('manager','/api/clinics/id/clinical/notes'),false);
 assert.equal(isPathAllowed('clinic','/api/clinics/id/clinical/notes'),true);
 assert.equal(isPathAllowed('manager','/api/patient/clinical/notes'),false);
 assert.equal(isPathAllowed('clinic','/api/unknown'),false);
 for(const surface of ['public','manager','clinic']) assert.equal(isPathAllowed(surface,'/offline.html'),true,'static offline installation asset must be available on every surface');
});
test('sibling same-site origins cannot mutate another host', () => {
 const manager=getSurfaceOrigin('manager');
 const req=(origin,host=new URL(manager).host)=>new Request(`${manager}/api/auth/login`,{method:'POST',headers:{host,origin,'content-type':'application/json','sec-fetch-site':'same-site'},body:'{}'});
 assert.equal(isSameOriginMutation(req(manager)),true);
 assert.equal(isSameOriginMutation(req(getSurfaceOrigin('clinic'))),false);
 assert.equal(isSameOriginMutation(req(manager,'attacker.example')),false);
});

test('public appointment catalog has an exact public and clinic host allowlist', () => {
 const path = '/api/public/appointment-options';
 for (const surface of ['public', 'clinic']) assert.equal(isPathAllowed(surface, path), true);
 assert.equal(isPathAllowed('manager', path), false);
 for (const surface of ['public', 'manager', 'clinic']) {
  for (const suffix of ['/private', '-private', '/']) assert.equal(isPathAllowed(surface, path + suffix), false);
 }
});
test('production does not enable the localhost compatibility surface or trust forwarded hosts',()=>{
 const previous=process.env.NODE_ENV;process.env.NODE_ENV='production';
 try {
  assert.equal(getRequestSurface('localhost:3100'),null);
  const origin=getSurfaceOrigin('manager');
  const request=new Request(`${origin}/api/auth/login`,{method:'POST',headers:{host:'attacker.example',origin,'x-forwarded-host':new URL(origin).host,'content-type':'application/json'},body:'{}'});
  assert.equal(isSameOriginMutation(request),false);
 }finally{if(previous===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=previous;}
});
