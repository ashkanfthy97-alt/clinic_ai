import { requireClinicMembership, AuthorizationError } from "@/lib/auth/authorization";
import { genericFailure, isSameOriginMutation, isUuid, readJsonObject } from "@/lib/http";
import { isSupportedSpecialty } from "@/lib/clinical/specialty-model";
import { saveSpecialtyRecord, listSpecialtyRecords } from "@/lib/clinical/specialty-records";
import { consumeAuthRateLimit } from "@/lib/auth/rate-limit";
export const runtime="nodejs";
type Context={params:Promise<{clinicId:string}>};
export async function GET(request:Request,context:Context){
 try{const {clinicId}=await context.params,scope=await requireClinicMembership(clinicId,["doctor"]),params=new URL(request.url).searchParams;
 const patientId=params.get("patientId"),appointmentId=params.get("appointmentId"),specialty=params.get("specialty");
 if(!patientId||!isUuid(patientId)||!appointmentId||!isUuid(appointmentId)||!isSupportedSpecialty(specialty))return genericFailure();
 return Response.json({records:await listSpecialtyRecords(scope,{clinicId,patientId,appointmentId,specialty})},{headers:{"Cache-Control":"no-store"}});
 }catch(error){return genericFailure(error instanceof AuthorizationError?403:400);}
}
export async function POST(request:Request,context:Context){
 if(!isSameOriginMutation(request))return genericFailure(403);
 try{const {clinicId}=await context.params,scope=await requireClinicMembership(clinicId,["doctor"]),body=await readJsonObject(request,16000);
 if(!body||typeof body.patientId!=="string"||!isUuid(body.patientId)||typeof body.appointmentId!=="string"||!isUuid(body.appointmentId)||!isSupportedSpecialty(body.specialty)||(body.noteId!==undefined&&(typeof body.noteId!=="string"||!isUuid(body.noteId))))return genericFailure();
 if(!(await consumeAuthRateLimit({scope:"specialty_record_write",identifier:scope.userId,maximum:40,windowMs:900000})))return genericFailure(429);
 return Response.json(await saveSpecialtyRecord(scope,{clinicId,patientId:body.patientId,appointmentId:body.appointmentId,specialty:body.specialty,values:body.values,noteId:body.noteId as string|undefined}),{status:201,headers:{"Cache-Control":"no-store"}});
 }catch(error){return genericFailure(error instanceof AuthorizationError?403:400);}
}
