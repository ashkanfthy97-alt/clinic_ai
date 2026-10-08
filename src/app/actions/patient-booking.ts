"use server";
import {randomUUID} from "node:crypto";
import {and,eq} from "drizzle-orm";
import {revalidatePath} from "next/cache";
import {db} from "@/db";
import {patients} from "@/db/schema";
import {parseClinicDateTimeLocal} from "@/lib/clinic-time";
import {t,publicCopy as c} from "@/lib/i18n";
import {getPatientSession} from "@/lib/patient-session";
import {getOrCreateBookingDevice} from "@/lib/booking/identity";
import {reservePatientBooking} from "@/lib/booking/reserve";
export type PatientBookingState={error?:string;success?:string};
export async function bookPatientAppointment(_previous:PatientBookingState,formData:FormData):Promise<PatientBookingState>{
 const session=await getPatientSession();if(!session)return {error:t.appointment.errors.noSession};
 const startAt=parseClinicDateTimeLocal(String(formData.get("slotStart")??""));if(!startAt)return {error:t.portal.bookFailed};
 try{
  const [patient]=await db.select({phone:patients.phone}).from(patients).where(and(eq(patients.id,session.patientId),eq(patients.clinicId,session.clinicId))).limit(1);
  if(!patient?.phone)return {error:c.invalidPhone};
  const result=await reservePatientBooking({clinicId:session.clinicId,patientId:session.patientId,patientAccountId:session.patientAccountId,phone:patient.phone,device:await getOrCreateBookingDevice(),dentistId:Number(formData.get("dentistId")),startAt,requestId:String(formData.get("requestId")??randomUUID())});
  if(!result.ok)return {error:result.code==="daily_limit"?c.quota:result.code==="slot_unavailable"?c.lostSlot:t.portal.bookFailed};
  for(const path of ["/portal","/portal/calendar","/portal/appointments","/appointments"])revalidatePath(path);
  return {success:t.portal.booked};
 }catch{return {error:t.portal.bookFailed};}
}
