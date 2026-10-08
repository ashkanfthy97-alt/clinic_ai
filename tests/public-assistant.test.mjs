import test from "node:test";
import assert from "node:assert/strict";
import {suggestPublicBooking} from "../src/lib/booking/assistant-draft.ts";
import {getAssistantToolsForRole} from "../src/lib/assistant/policy.ts";
test("public assistant has no clinical tools and validates proposed slots",async()=>{
 const slots=[{dentistId:7,dentistName:"Doctor",start:"2026-10-15T10:00",end:"2026-10-15T10:30"}];
 let turn;
 const provider={async *streamTurn(input){turn=input;yield {type:"tool_call",name:"staff.getPatientRecord",input:{patientId:42}};yield {type:"tool_call",name:"guest.proposeBooking",input:{slotIndex:99,serviceId:"checkup"}};}};
 const result=await suggestPublicBooking(provider,"book",slots,"test",new AbortController().signal);
 assert.equal(result.draft,undefined);assert.deepEqual(getAssistantToolsForRole("guest"),[]);
 assert.deepEqual(turn.tools.map(t=>t.name),["guest.proposeBooking"]);assert.deepEqual(turn.toolResults,[]);
 const valid={async *streamTurn(){yield {type:"tool_call",name:"guest.proposeBooking",input:{slotIndex:0,serviceId:"checkup"}};}};
 assert.deepEqual((await suggestPublicBooking(valid,"book",slots,"test",new AbortController().signal)).draft,{dentistId:7,slotStart:slots[0].start,serviceId:"checkup"});
});
