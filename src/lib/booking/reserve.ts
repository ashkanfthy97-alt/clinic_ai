import "server-only";
import {and,eq,isNull,sql} from "drizzle-orm";
import {db} from "@/db";
import {appointments,auditLog,patientAccounts,patientBookingQuotas,patients,users} from "@/db/schema";
import {getAvailableSlotsForDoctor} from "@/lib/queries/availability";
import {clinicDayRange} from "@/lib/clinic-time";
import {findExactAvailableSlot} from "@/lib/availability";
import {bookingHash} from "./identity";
import {bookingDay,normalizeBookingPhone} from "./rules";
export type BookingTx=Parameters<Parameters<typeof db.transaction>[0]>[0];
export type ReservationInput={clinicId:number;patientId:number;patientAccountId:number;phone:string;device:string;dentistId:number;startAt:Date;requestId:string;reason?:string};
export type ReservationResult={ok:true;appointmentId:number;startAt:string;endAt:string}|{ok:false;code:"invalid_input"|"daily_limit"|"slot_unavailable"|"unavailable"};
function databaseCode(error:unknown):string|undefined {
 if(!error||typeof error!=="object")return;
 const value=error as {code?:string;cause?:unknown};return value.code??databaseCode(value.cause);
}
export async function reservePatientBooking(input:ReservationInput,transaction?:BookingTx,now=new Date()):Promise<ReservationResult> {
 const phone=normalizeBookingPhone(input.phone);
 if(!phone||!input.device||input.device.length>100||!Number.isSafeInteger(input.patientId)||!Number.isSafeInteger(input.dentistId)||!Number.isFinite(input.startAt.getTime())||input.startAt<=now||!/^[A-Za-z0-9_-]{1,64}$/.test(input.requestId))return {ok:false,code:"invalid_input"};
 const phoneHash=bookingHash("phone:"+phone),deviceHash=bookingHash("device:"+input.device),day=bookingDay(now);
 const commit=async(tx:BookingTx):Promise<ReservationResult>=>{
  for(const key of ["quota-phone:"+phoneHash,"quota-patient:"+input.patientId,"quota-device:"+deviceHash].sort())await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${key})::bigint)`);
  const [patient]=await tx.select({id:patients.id,phone:patients.phone}).from(patients).where(and(eq(patients.id,input.patientId),eq(patients.clinicId,input.clinicId),eq(patients.status,"active"),isNull(patients.deletedAt))).for("update").limit(1);
  const [account]=await tx.select({id:patientAccounts.id}).from(patientAccounts).where(and(eq(patientAccounts.id,input.patientAccountId),eq(patientAccounts.patientId,input.patientId),eq(patientAccounts.clinicId,input.clinicId))).limit(1);
  if(!patient||!account||normalizeBookingPhone(patient.phone)!==phone)return {ok:false,code:"invalid_input"};
  const [existing]=await tx.select().from(patientBookingQuotas).where(and(eq(patientBookingQuotas.deviceHash,deviceHash),eq(patientBookingQuotas.requestId,input.requestId))).limit(1);
  if(existing){
   const [appointment]=await tx.select().from(appointments).where(and(eq(appointments.id,existing.appointmentId),eq(appointments.clinicId,input.clinicId))).limit(1);
   if(!appointment||appointment.patientId!==input.patientId||appointment.dentistId!==input.dentistId||appointment.startAt.getTime()!==input.startAt.getTime())return {ok:false,code:"invalid_input"};
   return {ok:true,appointmentId:appointment.id,startAt:appointment.startAt.toISOString(),endAt:appointment.endAt.toISOString()};
  }
  const [doctor]=await tx.select({id:users.id}).from(users).where(and(eq(users.id,input.dentistId),eq(users.role,"doctor"),eq(users.isActive,true))).for("update").limit(1);
  if(!doctor)return {ok:false,code:"slot_unavailable"};
  const range=clinicDayRange(input.startAt);
  const slot=findExactAvailableSlot(await getAvailableSlotsForDoctor(input.dentistId,range.start,range.end,input.clinicId,tx),input.startAt);
  if(!slot)return {ok:false,code:"slot_unavailable"};
  const quota=await tx.select({id:patientBookingQuotas.id}).from(patientBookingQuotas).where(sql`${patientBookingQuotas.day} = ${day} AND (${patientBookingQuotas.patientId} = ${input.patientId} OR ${patientBookingQuotas.phoneHash} = ${phoneHash} OR ${patientBookingQuotas.deviceHash} = ${deviceHash})`).limit(1);
  if(quota.length)return {ok:false,code:"daily_limit"};
  const [created]=await tx.insert(appointments).values({clinicId:input.clinicId,patientId:input.patientId,dentistId:input.dentistId,startAt:slot.startAt,endAt:slot.endAt,status:"scheduled",reason:input.reason?.slice(0,255)}).returning({id:appointments.id});
  await tx.insert(patientBookingQuotas).values({clinicId:input.clinicId,day,patientId:input.patientId,phoneHash,deviceHash,requestId:input.requestId,appointmentId:created.id,createdAt:now});
  await tx.insert(auditLog).values({clinicId:input.clinicId,patientAccountId:input.patientAccountId,action:"patient.appointment.create",entity:"appointments",entityId:String(created.id),diff:JSON.stringify({dentistId:input.dentistId,startAt:slot.startAt,endAt:slot.endAt,source:"self_service"})});
  return {ok:true,appointmentId:created.id,startAt:slot.startAt.toISOString(),endAt:slot.endAt.toISOString()};
 };
 if(transaction)return commit(transaction);
 for(let attempt=0;attempt<3;attempt++){
  try{return await db.transaction(commit);}catch(error){
   const code=databaseCode(error);
   if(code==="23505")return {ok:false,code:"daily_limit"};
   if((code==="40001"||code==="40P01")&&attempt<2)continue;
   return {ok:false,code:"unavailable"};
  }
 }
 return {ok:false,code:"unavailable"};
}
