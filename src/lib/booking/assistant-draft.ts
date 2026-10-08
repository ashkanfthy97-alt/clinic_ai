import type {ConversationProvider,AssistantToolDescriptor} from "@/lib/assistant/providers/contracts";
export type PublicSlot={dentistId:number;dentistName:string;start:string;end:string};
export type BookingDraft={dentistId:number;slotStart:string;serviceId:string};
const tool:AssistantToolDescriptor={name:"guest.proposeBooking",description:"Suggest one available public slot. This does not book anything.",inputSchema:{type:"object",properties:{slotIndex:{type:"integer",minimum:0},serviceId:{type:"string",enum:["checkup","cleaning","restoration","smile"]}},required:["slotIndex","serviceId"],additionalProperties:false}};
export async function suggestPublicBooking(provider:ConversationProvider,message:string,slots:PublicSlot[],requestId:string,signal:AbortSignal){
 let text="",draft:BookingDraft|undefined;
 for await(const event of provider.streamTurn({role:"guest",requestId,message:JSON.stringify({request:message,availableSlots:slots.map((s,index)=>({index,...s})),instructions:"Only propose an index present here. No patient data is available. Final booking requires form and SMS verification."}),tools:[tool],toolResults:[]},signal)){
  if(signal.aborted)throw new Error("cancelled");
  if(event.type==="text_delta")text=(text+event.text).slice(0,4000);
  if(event.type==="tool_call"&&event.name==="guest.proposeBooking"&&event.input&&typeof event.input==="object"){
   const data=event.input as Record<string,unknown>;
   if(Object.keys(data).some(key=>key!=="slotIndex"&&key!=="serviceId"))continue;
   if(typeof data.slotIndex!=="number"||!Number.isSafeInteger(data.slotIndex)||data.slotIndex<0||!slots[data.slotIndex]||typeof data.serviceId!=="string"||!["checkup","cleaning","restoration","smile"].includes(data.serviceId))continue;
   const slot=slots[data.slotIndex];draft={dentistId:slot.dentistId,slotStart:slot.start,serviceId:data.serviceId};
  }
 }
 return {text,draft};
}
