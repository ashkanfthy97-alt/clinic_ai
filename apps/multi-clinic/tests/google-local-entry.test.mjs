import test from 'node:test';
import assert from 'node:assert/strict';
import {isLocalGoogleLoginHost,developmentGoogleEntryOrigin,isManagerLogin} from '../src/lib/auth/google-local-entry.ts';
import {googleRoleAllowed} from '../src/lib/auth/google.ts';

test('plain localhost Google entry is development-only and never trusts a query to select a named host surface',()=>{
 const previous=process.env.NODE_ENV;process.env.NODE_ENV='test';
 try{
  assert.equal(isLocalGoogleLoginHost('localhost:3100'),true);
  assert.equal(isLocalGoogleLoginHost('127.0.0.1:3100'),false);
  assert.equal(isManagerLogin('localhost:3100','manager'),true);
  assert.equal(isManagerLogin('localhost:3100','clinic'),false);
  assert.equal(isManagerLogin('my.clinic.localhost:3100','manager'),false);
  assert.equal(isManagerLogin('public.localhost:3100','manager'),false);
  assert.equal(isManagerLogin('attacker.test','manager'),false);
  assert.equal(isManagerLogin('manager.localhost:3100','clinic'),true);
  assert.equal(googleRoleAllowed('http://localhost:3100','platform_admin'),true);
  assert.equal(googleRoleAllowed('http://127.0.0.1:3100','platform_admin'),false);
  assert.equal(googleRoleAllowed('http://my.clinic.localhost:3100','platform_admin'),false);
  assert.equal(googleRoleAllowed('http://manager.localhost:3100','doctor'),false);
  assert.equal(googleRoleAllowed('http://public.localhost:3100','platform_admin'),false);
  for(const host of ['public.localhost:3100','manager.localhost:3100','my.clinic.localhost:3100'])assert.equal(developmentGoogleEntryOrigin(host),'http://localhost:3100');
  for(const host of ['localhost:3100','attacker.test','127.0.0.1:3100','manager.localhost:3100@attacker.test'])assert.equal(developmentGoogleEntryOrigin(host),null);
  process.env.NODE_ENV='production';
  for(const host of ['localhost:3100','127.0.0.1:3100']){
   assert.equal(isLocalGoogleLoginHost(host),false);assert.equal(isManagerLogin(host,'manager'),false);
   assert.equal(googleRoleAllowed('http://'+host,'platform_admin'),false);
  }
  assert.equal(developmentGoogleEntryOrigin('manager.localhost:3100'),null);
  assert.equal(developmentGoogleEntryOrigin('my.clinic.localhost:3100'),null);
 }finally{if(previous===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=previous}
});
