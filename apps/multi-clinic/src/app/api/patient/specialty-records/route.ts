import { cookies } from "next/headers";
import { patientSessionCookieName, resolvePatientSession } from "@/lib/patients/session";
import { genericFailure,isUuid } from "@/lib/http";
import { isSupportedSpecialty } from "@/lib/clinical/specialty-model";
import { listSpecialtyRecords } from "@/lib/clinical/specialty-records";
export const runtime="nodejs";
export async function GET(request:Request){
 try{const params=new URL(request.url).searchParams,clinicId=params.get("clinicId"),specialty=params.get("specialty"),token=(await cookies()).get(patientSessionCookieName())?.value;
 if(!clinicId||!isUuid(clinicId)||!isSupportedSpecialty(specialty))return genericFailure();
 if(!token)return genericFailure(401);const patient=await resolvePatientSession(token);if(!patient)return genericFailure(401);
 return Response.json({records:await listSpecialtyRecords({kind:"patient",token},{clinicId,patientId:patient.id,specialty})},{headers:{"Cache-Control":"no-store"}});
 }catch{return genericFailure(403);}
}
