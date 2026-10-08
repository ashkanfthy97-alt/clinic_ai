"use client";
import {useState,useTransition} from "react";
import {Button} from "@/components/ui/button";
import {publicCopy as c} from "@/lib/i18n";
import type {BookingDraft} from "@/lib/booking/assistant-draft";
export function BookingAssistant({onDraft,clinicSlug="meshgin-clinic"}:{onDraft:(draft:BookingDraft)=>void;clinicSlug?:string}){
 const [message,setMessage]=useState(""),[text,setText]=useState(""),[error,setError]=useState(""),[draft,setDraft]=useState<BookingDraft|null>(null),[pending,start]=useTransition();
 const send=()=>start(async()=>{setError("");setDraft(null);setText("");try{const response=await fetch(`/api/public-assistant?clinic=${encodeURIComponent(clinicSlug)}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message})});const result=await response.json();if(!response.ok||!result.ok){setError(result.error??c.failed);return;}setText(result.text);setDraft(result.draft??null);}catch{setError(c.failed);}});
 return <section className="mb-7 space-y-4 rounded-card bg-primary-tint p-5"><p className="text-sm leading-7">{c.assistantIntro}</p><label className="block text-sm">{c.assistantPlaceholder}<textarea value={message} onChange={e=>setMessage(e.target.value)} maxLength={1000} rows={3} className="mt-2 w-full rounded-field border border-hairline bg-surface p-3" disabled={pending}/></label><Button type="button" disabled={pending||!message.trim()} onClick={send}>{pending?c.loading:c.assistantSend}</Button>{error?<p role="alert" className="text-sm text-danger">{error}</p>:null}{text?<p role="status" className="text-sm leading-7">{text}</p>:null}{draft?<><p className="text-sm" dir="ltr">{draft.slotStart.replace("T"," · ")}</p><Button type="button" onClick={()=>onDraft(draft)}>{c.assistantApply}</Button></>:null}</section>;
}
