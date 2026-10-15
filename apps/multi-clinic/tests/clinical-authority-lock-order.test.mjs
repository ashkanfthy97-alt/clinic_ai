import test from 'node:test';import assert from 'node:assert/strict';import {fixture} from './operations-fixture.mjs';
test('clinical authority locks account then session then clinic then membership and permits FK key-share',async()=>{
 const f=await fixture();const pool=globalThis.networkHealthPool;const original=pool.query;const statements=[];
 const observed=async(config,...args)=>{statements.push(typeof config==='string'?config:config.text);return original(config,...args);};pool.query=observed;pool.connect=async()=>({query:observed,release(){}});
 try{const {db}=await import('../src/db/client.ts');const auth=await import('../src/lib/auth/authorization.ts');await db.transaction(tx=>auth.assertClinicScope(f.doctor.scope,['doctor'],tx,true));const locks=statements.filter(q=>q.includes('for no key update'));assert.deepEqual(locks.map(q=>q.match(/from "([^"]+)"/)[1]),['users','sessions','clinics','clinic_memberships']);assert.equal(statements.filter(q=>q.includes('inner join')&&q.includes('"sessions"')).at(-1).includes('for '),false,'final authority read uses a fresh snapshot after separate locks');}finally{await f.d.close();}
});
