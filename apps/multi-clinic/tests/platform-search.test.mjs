import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './operations-fixture.mjs';
import {normalizeDirectorySearch} from '../src/lib/dental/directory-search.ts';
test('platform search applies before the list limit and requires administrator MFA',async()=>{
 const f=await fixture();try{
  const admin=(await f.d.query("INSERT INTO users(email,display_name,platform_role) VALUES('search-admin@test.local','Admin','platform_admin') RETURNING id")).rows[0].id;
  await f.d.query("INSERT INTO admin_mfa(user_id,secret_ciphertext,enabled_at) VALUES($1,'test-only',now())",[admin]);
  const sessions=await import('../src/lib/auth/session.ts');const session=await sessions.createSession(admin,true);
  const request=new Request('http://localhost:3100',{headers:{cookie:`${sessions.sessionCookieName()}=${session.token}`}});
  await f.d.query("INSERT INTO clinics(slug,name,treatment_category) SELECT 'scan-'||i,CASE WHEN i=260 THEN 'کلینیک کریمی' ELSE 'A clinic '||i END,'داخلی' FROM generate_series(1,260) i");
  const {platformOverview}=await import('../src/lib/platform/management.ts');
  const found=await f.withRequest(request,()=>platformOverview(normalizeDirectorySearch('كريمي')));
  assert.equal(found.clinics.length,1);assert.equal(found.clinics[0].name,'کلینیک کریمی');
  await sessions.revokeSession(session.token);
  await assert.rejects(f.withRequest(request,()=>platformOverview('کریمی')));
 }finally{await f.d.close();}
});
