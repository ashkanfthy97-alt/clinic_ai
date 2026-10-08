import assert from "node:assert/strict";
import test from "node:test";
import {randomBytes,randomUUID,randomInt} from "node:crypto";
const testUrl=process.env.CLINICAI_TEST_DATABASE_URL;
if(testUrl){const u=new URL(testUrl);if(!["localhost","127.0.0.1"].includes(u.hostname)||!u.pathname.endsWith("_test"))throw new Error("Isolated test database required");process.env.DATABASE_URL=testUrl;}
test("public OTP and daily reservations are atomic", {skip:!testUrl}, async t=>{
 const {db}=await import("../src/db/index.ts");
 const schema=await import("../src/db/schema.ts");
 const {sql,eq}=await import("drizzle-orm");
 const {createOtpService}=await import("../src/lib/booking/otp.ts");
 const {reservePatientBooking}=await import("../src/lib/booking/reserve.ts");
 const {clinicDayRange,shiftClinicDate,parseClinicDateTimeLocal,toClinicDateTimeLocal}=await import("../src/lib/clinic-time.ts");
 process.env.SESSION_SECRET="public-booking-test-secret-not-production";
 const suffix=randomUUID();
 const [clinic]=await db.insert(schema.clinics).values({slug:`public-booking-${suffix.slice(0,8)}`,name:"Synthetic public booking clinic",status:"active"}).returning();
 const device=randomBytes(24).toString("hex"), phone="+9899"+String(randomInt(10000000,99999999)), codeList=[];
 const clock={now:new Date()};
 const service=createOtpService({now:()=>clock.now,send:async (_phone,code)=>{codeList.push(code);return true;}});
 let first;
 await t.test("one-time OTP, cooldown, attempts and delivery errors",async()=>{
  first=await service.issue(phone,"booking",device,"test-"+randomUUID(),clinic.id);
  assert.equal(first.ok,true);
  const cooldown=await service.issue(phone,"booking",device,"another-source");
  assert.equal(cooldown.code,"cooldown");
  const results=await Promise.all([service.verify(first.challengeId,codeList[0],device),service.verify(first.challengeId,codeList[0],device)]);
  assert.equal(results.filter(r=>r.ok).length,1);
  const otherPhone="+9899"+String(randomInt(10000000,99999999));
  const bad=await service.issue(otherPhone,"booking",device,"test-"+randomUUID(),clinic.id);
  const actual=codeList.at(-1);const wrong=actual==="000000"?"000001":"000000";
  for(let i=0;i<5;i++)assert.equal((await service.verify(bad.challengeId,wrong,device)).ok,false);
  assert.equal((await service.verify(bad.challengeId,actual,device)).ok,false);
  const expiryPhone="+9899"+String(randomInt(10000000,99999999));
  const expired=await service.issue(expiryPhone,"booking",device,"test-"+randomUUID(),clinic.id);
  const expiredCode=codeList.at(-1);clock.now=new Date(clock.now.getTime()+300000);
  assert.equal((await service.verify(expired.challengeId,expiredCode,device)).ok,false);
  clock.now=new Date();
  const failing=createOtpService({send:async()=>false});
  const failed=await failing.issue("+9899"+String(randomInt(10000000,99999999)),"booking",device,"test-"+randomUUID(),clinic.id);
  assert.equal(failed.code,"sms_unavailable");
 });
 const [doctor]=await db.insert(schema.users).values({email:suffix+"@example.test",passwordHash:"test",fullName:"Test doctor",role:"doctor"}).returning();
 const [doctor2]=await db.insert(schema.users).values({email:suffix+"2@example.test",passwordHash:"test",fullName:"Test doctor 2",role:"doctor"}).returning();
 await db.insert(schema.clinicMemberships).values([{clinicId:clinic.id,userId:doctor.id,role:"doctor",status:"active"},{clinicId:clinic.id,userId:doctor2.id,role:"doctor",status:"active"}]);
 const [patient]=await db.insert(schema.patients).values({clinicId:clinic.id,code:"TEST-"+randomBytes(6).toString("hex"),firstName:"Test",lastName:"Patient",phone}).returning();
 const [account]=await db.insert(schema.patientAccounts).values({clinicId:clinic.id,patientId:patient.id,activatedAt:new Date()}).returning();
 for(const doctorId of [doctor.id,doctor2.id]){
  await db.insert(schema.doctorScheduleSettings).values({clinicId:clinic.id,doctorId,slotDurationMinutes:30});
  await db.insert(schema.doctorWorkingDays).values(Array.from({length:7},(_,dayOfWeek)=>({clinicId:clinic.id,doctorId,dayOfWeek,startTime:"10:00",endTime:"18:00"})));
 }
 const date=toClinicDateTimeLocal(shiftClinicDate(clinicDayRange().start,2)).slice(0,10);
 const startAt=parseClinicDateTimeLocal(date+"T10:00");
 const input={clinicId:clinic.id,patientId:patient.id,patientAccountId:account.id,phone,device,dentistId:doctor.id,startAt,requestId:randomUUID()};
 await t.test("simultaneous bookings across dentists commit only once and retry returns receipt",async()=>{
  const inputs=[input,{...input,dentistId:doctor2.id,requestId:randomUUID()}];
  const results=await Promise.all(inputs.map(x=>reservePatientBooking(x)));
  assert.equal(results.filter(x=>x.ok).length,1);
  assert.equal(results.filter(x=>x.code==="daily_limit").length,1);
  const winner=results.findIndex(x=>x.ok);
  const retry=await reservePatientBooking(inputs[winner]);
  assert.equal(retry.ok,true);assert.equal(retry.appointmentId,results[winner].appointmentId);
  await db.update(schema.appointments).set({status:"cancelled"}).where(eq(schema.appointments.id,retry.appointmentId));
  const again=await reservePatientBooking({...input,device:randomBytes(24).toString("hex"),requestId:randomUUID()});
  assert.equal(again.code,"daily_limit");
 });
 await t.test("failed capacity consumes no quota; day and browser limits remain independent",async()=>{
  const secondPhone="+9899"+String(randomInt(10000000,99999999));
  const [second]=await db.insert(schema.patients).values({clinicId:clinic.id,code:"TEST-"+randomBytes(6).toString("hex"),firstName:"Test2",lastName:"Patient",phone:secondPhone}).returning();
  const [secondAccount]=await db.insert(schema.patientAccounts).values({clinicId:clinic.id,patientId:second.id}).returning();
  const params={...input,patientId:second.id,patientAccountId:secondAccount.id,phone:secondPhone,requestId:randomUUID(),startAt:parseClinicDateTimeLocal(date+"T05:00")};
  assert.equal((await reservePatientBooking(params)).code,"slot_unavailable");
  assert.equal((await reservePatientBooking({...params,startAt,requestId:randomUUID()})).code,"daily_limit");
  assert.equal((await reservePatientBooking({...params,startAt,device:randomBytes(24).toString("hex"),requestId:randomUUID()})).ok,true);
  const tomorrow=new Date(Date.now()+86400000);
  assert.equal((await reservePatientBooking({...input,startAt:parseClinicDateTimeLocal(date+"T11:00"),requestId:randomUUID()},undefined,tomorrow)).ok,true);
 });
 await db.execute(sql`select 1`);
 await db.$client.end();
});
