"use server";
import {randomBytes} from "node:crypto";
import {and,eq,isNull,sql} from "drizzle-orm";
import {cookies,headers} from "next/headers";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {db} from "@/db";
import {users,patients,patientAccounts,patientIdentities,publicBookingGrants,appointments,clinicMemberships} from "@/db/schema";
import {getAvailableSlotsForDoctor} from "@/lib/queries/availability";
import {parseClinicDateTimeLocal,toClinicDateTimeLocal,clinicDayRange,shiftClinicDate} from "@/lib/clinic-time";
import {createPatientSession} from "@/lib/patient-session";
import {publicCopy as c} from "@/lib/i18n";
import {getOrCreateBookingDevice,readBookingDevice,bookingHash,GRANT_COOKIE} from "@/lib/booking/identity";
import {createOtpService} from "@/lib/booking/otp";
import {reservePatientBooking} from "@/lib/booking/reserve";
import {resolvePublicClinicId} from "@/lib/booking/public-clinic";
import {getTrustedClientIp} from "@/lib/client-ip";
import type {PublicSlotsResult} from "@/lib/booking/public-slot-state";
export type PublicActionResult={ok:boolean;error?:string;challengeId?:string;appointmentId?:number;startAt?:string};
class ReservationFailure extends Error {constructor(public code:string){super(code);}}
function message(code:string):string {
 return ({invalid_phone:c.invalidPhone,invalid_code:c.invalidCode,cooldown:c.cooldown,rate_limit:c.cooldown,sms_unavailable:c.smsUnavailable,daily_limit:c.quota,slot_unavailable:c.lostSlot,identity_ambiguous:c.identityAmbiguous,invalid_input:c.inputRequired} as Record<string,string>)[code]??c.failed;
}
export async function initializePublicBooking(){try{await getOrCreateBookingDevice();return {ok:true};}catch{return {ok:false};}}
export async function getPublicDoctors(clinicSlug="meshgin-clinic"){
 try{const clinicId=await resolvePublicClinicId(clinicSlug);if(!clinicId)return [];return await db.select({id:users.id,name:users.fullName}).from(users).innerJoin(clinicMemberships,and(eq(clinicMemberships.userId,users.id),eq(clinicMemberships.clinicId,clinicId),eq(clinicMemberships.status,"active"))).where(and(eq(users.role,"doctor"),eq(users.isActive,true))).orderBy(users.fullName);}
 catch{return [];}
}
export async function getPublicSlotsResult(doctorId:number,date:string,clinicSlug="meshgin-clinic"):Promise<PublicSlotsResult>{
 if(!Number.isSafeInteger(doctorId)||doctorId<=0||typeof date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(date)||typeof clinicSlug!=="string"||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(clinicSlug)||clinicSlug.length>80)return {ok:false};
 const start=parseClinicDateTimeLocal(date+"T00:00");
 if(!start||start<clinicDayRange().start||start>shiftClinicDate(clinicDayRange().start,60))return {ok:false};
 try{const clinicId=await resolvePublicClinicId(clinicSlug);if(!clinicId)return {ok:false};const slots=await getAvailableSlotsForDoctor(doctorId,start,shiftClinicDate(start,1),clinicId);return {ok:true,slots:slots.map(slot=>({start:toClinicDateTimeLocal(slot.startAt),end:toClinicDateTimeLocal(slot.endAt)}))};}catch{return {ok:false};}
}
export async function getPublicSlots(doctorId:number,date:string,clinicSlug="meshgin-clinic"){
 const result=await getPublicSlotsResult(doctorId,date,clinicSlug);
 return result.ok?result.slots:[];
}
export async function requestPublicCode(phone:string,purpose:"booking"|"portal",clinicSlug="meshgin-clinic"):Promise<PublicActionResult>{
 if(typeof phone!=="string"||phone.length>40||!["booking","portal"].includes(purpose))return {ok:false,error:c.invalidPhone};
 try{
  const device=await getOrCreateBookingDevice();
  const clinicId=await resolvePublicClinicId(clinicSlug);if(!clinicId)return {ok:false,error:c.failed};
  const h=await headers();
  const source=process.env.AUTH_TRUST_PROXY==="true"?getTrustedClientIp(h.get("x-forwarded-for")):"unknown";
  if(!source)return {ok:false,error:c.failed};
  const result=await createOtpService().issue(phone,purpose,device,source,clinicId);
  return result.ok?{ok:true,challengeId:result.challengeId}:{ok:false,error:message(result.code)};
 }catch(error){return {ok:false,error:error instanceof ReservationFailure?message(error.code):c.failed};}
}
export async function verifyPublicCode(challengeId:string,code:string):Promise<PublicActionResult>{
 if(typeof challengeId!=="string"||typeof code!=="string"||code.length>20)return {ok:false,error:c.invalidCode};
 let portal=false;
 try{
  const device=await readBookingDevice();if(!device)return {ok:false,error:c.invalidCode};
  const result=await createOtpService().verify(challengeId,code,device);
  if(!result.ok)return {ok:false,error:message(result.code)};
  if(result.purpose==="portal"){
   if(!result.clinicId)return {ok:false,error:c.identityAmbiguous};
   const rows=await db.select({id:patients.id,status:patients.status}).from(patients).where(and(eq(patients.clinicId,result.clinicId),isNull(patients.deletedAt),sql`right(regexp_replace(translate(${patients.phone}, '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789'), '[^0-9]', '', 'g'), 10) = ${result.phone.slice(-10)}`)).limit(2);
   // OTP never reveals a list of patients who share a contact number.
   if(rows.length!==1||rows[0].status!=="active")return {ok:false,error:c.identityAmbiguous};
   await db.insert(patientAccounts).values({clinicId:result.clinicId,patientId:rows[0].id,activatedAt:new Date()}).onConflictDoNothing();
   await createPatientSession({patientId:rows[0].id,authMethod:"phone_otp"});
   await db.update(publicBookingGrants).set({consumedAt:new Date()}).where(eq(publicBookingGrants.tokenHash,bookingHash("grant:"+result.token)));
   portal=true;
  }else{
   (await cookies()).set(GRANT_COOKIE,result.token,{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax",path:"/",maxAge:600});
  }
 }catch{return {ok:false,error:c.failed};}
 if(portal)redirect("/portal");
 return {ok:true};
}
export async function submitPublicBooking(input:{firstName:string;lastName:string;dentistId:number;slotStart:string;serviceId:string;requestId:string;clinicSlug?:string}):Promise<PublicActionResult>{
 if(!input||typeof input.firstName!=="string"||typeof input.lastName!=="string"||!input.firstName.trim()||!input.lastName.trim()||input.firstName.length>80||input.lastName.length>80||!c.serviceOptions.some(service=>service.id===input.serviceId)||!/^[A-Za-z0-9_-]{1,64}$/.test(input.requestId??""))return {ok:false,error:c.inputRequired};
 const startAt=parseClinicDateTimeLocal(input.slotStart??"");if(!startAt)return {ok:false,error:c.inputRequired};
 try{
  const selectedClinicId=await resolvePublicClinicId(input.clinicSlug??"meshgin-clinic");if(!selectedClinicId)return {ok:false,error:c.failed};
  const device=await readBookingDevice(),token=(await cookies()).get(GRANT_COOKIE)?.value;
  if(!device||!token||!/^[a-f0-9]{64}$/.test(token))return {ok:false,error:c.invalidCode};
  const result=await db.transaction(async tx=>{
   const [grant]=await tx.select().from(publicBookingGrants).where(eq(publicBookingGrants.tokenHash,bookingHash("grant:"+token))).for("update").limit(1);
   if(!grant||grant.clinicId!==selectedClinicId||grant.deviceHash!==bookingHash("device:"+device)||grant.purpose!=="booking"||grant.expiresAt<=new Date())return {ok:false as const,code:"invalid_code"};
   // A replayed successful request may return its own receipt. A new request cannot use the consumed grant.
   if(grant.consumedAt){
    const {patientBookingQuotas}=await import("@/db/schema");
    const [quota]=await tx.select().from(patientBookingQuotas).where(and(eq(patientBookingQuotas.deviceHash,grant.deviceHash),eq(patientBookingQuotas.requestId,input.requestId))).limit(1);
    if(!quota)return {ok:false as const,code:"invalid_code"};
    const [appointment]=await tx.select().from(appointments).where(and(eq(appointments.id,quota.appointmentId),eq(appointments.clinicId,grant.clinicId))).limit(1);
    return appointment&&appointment.dentistId===input.dentistId&&appointment.startAt.getTime()===startAt.getTime()?{ok:true as const,appointmentId:appointment.id,startAt:appointment.startAt.toISOString()}:{ok:false as const,code:"invalid_code"};
   }
   await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"identity:"+grant.phone})::bigint)`);
   const rows=await tx.select().from(patients).where(and(eq(patients.clinicId,grant.clinicId),isNull(patients.deletedAt),sql`right(regexp_replace(translate(${patients.phone}, '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789'), '[^0-9]', '', 'g'), 10) = ${grant.phone.slice(-10)}`)).limit(2);
   if(rows.length>1)return {ok:false as const,code:"identity_ambiguous"};
   let patient=rows[0];
   if(patient&&(patient.status!=="active"||patient.firstName.trim()!==input.firstName.trim()||patient.lastName.trim()!==input.lastName.trim()))return {ok:false as const,code:"identity_ambiguous"};
   if(!patient){const [identity]=await tx.insert(patientIdentities).values({firstName:input.firstName.trim(),lastName:input.lastName.trim(),phone:grant.phone}).returning({id:patientIdentities.id});[patient]=await tx.insert(patients).values({clinicId:grant.clinicId,identityId:identity.id,code:"PAT-"+randomBytes(6).toString("hex"),firstName:input.firstName.trim(),lastName:input.lastName.trim(),phone:grant.phone}).returning();}
   await tx.insert(patientAccounts).values({clinicId:grant.clinicId,patientId:patient.id,activatedAt:new Date()}).onConflictDoNothing();
   const [account]=await tx.select({id:patientAccounts.id}).from(patientAccounts).where(eq(patientAccounts.patientId,patient.id)).limit(1);
   const outcome=await reservePatientBooking({clinicId:grant.clinicId,patientId:patient.id,patientAccountId:account.id,phone:grant.phone,device,dentistId:input.dentistId,startAt,requestId:input.requestId,reason:c.serviceOptions.find(s=>s.id===input.serviceId)?.title},tx);
   if(!outcome.ok)throw new ReservationFailure(outcome.code);
   await tx.update(publicBookingGrants).set({consumedAt:new Date()}).where(eq(publicBookingGrants.tokenHash,grant.tokenHash));
   return outcome;
  });
  if(!result.ok)return {ok:false,error:message(result.code)};
  revalidatePath("/appointments");revalidatePath("/dashboard");revalidatePath("/portal");
  return {ok:true,appointmentId:result.appointmentId,startAt:result.startAt};
 }catch(error){return {ok:false,error:error instanceof ReservationFailure?message(error.code):c.failed};}
}
