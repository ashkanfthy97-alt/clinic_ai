import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {existsSync} from 'node:fs';

test('private media storage is ignored without excluding media source code',()=>{
  const paths=['src/lib/media/authority.ts','src/app/api/doctor/clinic-application/media/route.ts','src/app/api/doctor/clinic-application/media/[mediaId]/route.ts','src/app/api/platform/clinic-applications/[applicationId]/media/[mediaId]/route.ts'];
  for(const path of paths) assert.ok(existsSync(path),path);
  const result=spawnSync('git',['check-ignore','--no-index','--',...paths],{encoding:'utf8'});
  assert.equal(result.status,1,result.stdout+result.stderr);
  assert.equal(spawnSync('git',['check-ignore','--no-index','--','media/private.png'],{encoding:'utf8'}).status,0);
});
