import {randomUUID} from "node:crypto";
import {and,eq} from "drizzle-orm";
import {db} from "@/db";
import {users,clinicMemberships} from "@/db/schema";
import {readBookingDevice,bookingHash} from "@/lib/booking/identity";
import {suggestPublicBooking,type PublicSlot} from "@/lib/booking/assistant-draft";
import {normalizeDigits} from "@/lib/booking/rules";
import {createOpenAIResponsesProvider} from "@/lib/assistant/providers/openai-responses";
import {acquireProviderLease,providerLimitResponse} from "@/lib/assistant/provider-limits";
import {isSameOriginPost} from "@/lib/assistant/request-context";
import {getAvailableSlotsForDoctor} from "@/lib/queries/availability";
import {clinicDayRange,shiftClinicDate,toClinicDateTimeLocal} from "@/lib/clinic-time";
import {publicCopy as c} from "@/lib/i18n";
import {resolvePublicClinicId} from "@/lib/booking/public-clinic";
export const runtime="nodejs";
const response=(error:string,status:number)=>Response.json({ok:false,error},{status,headers:{"Cache-Control":"no-store"}});
export async function POST(request:Request){
 if(!isSameOriginPost(request))return response(c.failed,403);
 let data:unknown;
 try{
  const reader=request.body?.getReader();if(!reader)return response(c.failed,400);
  let raw="",size=0;const decoder=new TextDecoder();
  while(true){const chunk=await reader.read();if(chunk.done)break;size+=chunk.value.byteLength;if(size>8192){await reader.cancel();return response(c.failed,413);}raw+=decoder.decode(chunk.value,{stream:true});}
  raw+=decoder.decode();data=JSON.parse(raw);
 }catch{return response(c.failed,400);}
 if(!data||typeof data!=="object"||Array.isArray(data))return response(c.failed,400);
 const input=data as Record<string,unknown>;
 if(Object.keys(input).some(key=>key!=="message")||typeof input.message!=="string"||!input.message.trim()||input.message.length>1000)return response(c.failed,400);
 // Keep phone numbers, OTPs and email out of the public model context.
 if(/[0-9]{5,}|@/.test(normalizeDigits(input.message).replace(/[\s()-]/g,"")))return response(c.assistantPrivacy,400);
 if(!process.env.OPENAI_API_KEY||!process.env.ASSISTANT_OPENAI_MODEL)return response(c.assistantUnavailable,503);
 const device=await readBookingDevice();if(!device)return response(c.failed,403);
 const clinicId=await resolvePublicClinicId(new URL(request.url).searchParams.get("clinic")??"meshgin-clinic");if(!clinicId)return response(c.failed,404);
 const requestId=randomUUID();
 const lease=await acquireProviderLease({actor:{kind:"guest",deviceId:bookingHash(device)},operation:"public-booking-assistant",requestId,payload:input.message,signal:request.signal});
 if(!lease.ok)return providerLimitResponse(lease);
 try{
  const doctors=await db.select({id:users.id,name:users.fullName}).from(users).innerJoin(clinicMemberships,and(eq(clinicMemberships.userId,users.id),eq(clinicMemberships.clinicId,clinicId),eq(clinicMemberships.status,"active"))).where(and(eq(users.role,"doctor"),eq(users.isActive,true))).orderBy(users.id).limit(12);
  const {start}=clinicDayRange(),end=shiftClinicDate(start,7);const slots:PublicSlot[]=[];
  for(const doctor of doctors){const available=await getAvailableSlotsForDoctor(doctor.id,start,end,clinicId);for(const slot of available.slice(0,24))slots.push({dentistId:doctor.id,dentistName:doctor.name,start:toClinicDateTimeLocal(slot.startAt),end:toClinicDateTimeLocal(slot.endAt)});}
  if(!slots.length)return Response.json({ok:true,text:c.noSlots},{headers:{"Cache-Control":"no-store"}});
  const provider=createOpenAIResponsesProvider({apiKey:process.env.OPENAI_API_KEY,model:process.env.ASSISTANT_OPENAI_MODEL});
  const suggestion=await suggestPublicBooking(provider,input.message,slots,requestId,lease.signal);
  // Never echo an unvalidated model statement that a booking was completed.
  return Response.json({ok:true,text:suggestion.draft?c.assistantReview:c.assistantNoProposal,draft:suggestion.draft},{headers:{"Cache-Control":"no-store"}});
 }catch{return response(c.failed,503);}finally{await lease.release();}
}
