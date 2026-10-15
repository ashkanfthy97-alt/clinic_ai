import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./operations-fixture.mjs";
test("doctor manages clinic settings and secretary while receptionist and revoked sessions cannot manage", async () => {
 const f=await fixture();const ops=await import("../src/lib/clinics/operations.ts");
 try {
  assert.equal((await f.send("branches",{id:f.branchA,name:"Doctor clinic",city:"تهران",address:"نشانی"},f.doctor)).status,200);
  assert.equal((await f.send("branches",{id:f.branchA,name:"Denied",city:"تهران",address:"نشانی"},f.receptionist)).status,403);
  assert.equal((await f.send("branches",{id:f.branchB,name:"Other",city:"تهران",address:"نشانی"},f.doctor)).status,403);
  const ownData=await ops.listClinicOperations(f.doctor.scope);assert.ok(ownData.branches.some(x=>x.id===f.branchA));assert.ok(!ownData.branches.some(x=>x.id===f.branchB));
  await ops.saveWeeklySchedule(f.doctor.scope,{branchId:f.branchA,weekday:"1",startTime:"08:00",endTime:"16:00"});
  const route=await import("../src/app/api/clinics/[clinicId]/staff-invitations/route.ts");
  const invite=async(actor,role)=>{const request=f.mutation(`/api/clinics/${f.a}/staff-invitations`,{email:"secretary@test.local",role},actor.cookie);return f.withRequest(request,()=>route.POST(request,{params:Promise.resolve({clinicId:f.a})}));};
  assert.equal((await invite(f.doctor,"receptionist")).status,201);
  assert.equal((await invite(f.doctor,"doctor")).status,403);
  assert.equal((await invite(f.doctor,"manager")).status,403);
  assert.equal((await invite(f.receptionist,"receptionist")).status,403);
  await assert.rejects(()=>ops.revokeClinicMembership(f.doctor.scope,f.doctor.id));
  await assert.rejects(()=>ops.revokeClinicMembership(f.doctor.scope,f.owner.id));
  await assert.rejects(()=>ops.revokeClinicMembership(f.doctor.scope,f.manager.id));
  await ops.revokeClinicMembership(f.doctor.scope,f.receptionist.id);
  await assert.rejects(()=>ops.listClinicOperations(f.receptionist.scope));
  await f.d.query("UPDATE sessions SET revoked_at=now() WHERE user_id=$1",[f.doctor.id]);
  await assert.rejects(()=>ops.saveBranch(f.doctor.scope,{name:"Revoked",city:"تهران",address:"نشانی"}));
 } finally {await f.d.close();}
});
