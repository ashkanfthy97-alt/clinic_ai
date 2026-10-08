"use client";
import {useEffect,useState,useTransition} from "react";
import {Button,ButtonLink} from "@/components/ui/button";
import {publicCopy as c} from "@/lib/i18n";
import {getPublicSlots,initializePublicBooking,submitPublicBooking} from "@/app/actions/public-booking";
import {PhoneOtpForm} from "./phone-otp-form";
import {BookingAssistant} from "./booking-assistant";
type Slot={start:string;end:string};
const field="mt-2 min-h-12 w-full rounded-field border border-hairline bg-surface px-4 text-base";
const dateLabel=(value:string)=>new Intl.DateTimeFormat("fa-IR",{dateStyle:"full",timeZone:"Asia/Tehran"}).format(new Date(value+"T08:00:00+03:30"));
const timeLabel=(value:string)=>value.slice(11).replace(/\d/g,n=>"۰۱۲۳۴۵۶۷۸۹"[Number(n)]);
export function BookingForm({doctors,today,maxDate,initialService,clinicSlug="meshgin-clinic"}:{doctors:{id:number;name:string}[];today:string;maxDate:string;initialService:string;clinicSlug?:string}) {
 const [service,setService]=useState(c.serviceOptions.some(s=>s.id===initialService)?initialService:"checkup"),[doctor,setDoctor]=useState(doctors[0]?.id??0),[date,setDate]=useState(today);
 const [slots,setSlots]=useState<Slot[]>([]),[selected,setSelected]=useState(""),[loading,setLoading]=useState(true);
 const [stage,setStage]=useState(0),[firstName,setFirstName]=useState(""),[lastName,setLastName]=useState(""),[verified,setVerified]=useState(false);
 const [error,setError]=useState(""),[receipt,setReceipt]=useState<number|null>(null),[mode,setMode]=useState<"manual"|"assistant">("manual"),[requestId,setRequestId]=useState("");
 const [pending,start]=useTransition();
 const [draftSlot,setDraftSlot]=useState("");
 useEffect(()=>{initializePublicBooking().then(()=>setRequestId(crypto.randomUUID()));},[]);
 useEffect(()=>{
  let cancelled=false;
  getPublicSlots(doctor,date,clinicSlug).then(items=>{if(!cancelled){setSlots(items);if(draftSlot&&items.some(item=>item.start===draftSlot))setSelected(draftSlot);setLoading(false);}}).catch(()=>{if(!cancelled){setSlots([]);setLoading(false);}});
  return ()=>{cancelled=true;};
 },[doctor,date,draftSlot,clinicSlug]);
 const submit=()=>start(async()=>{
  setError("");
  const result=await submitPublicBooking({firstName,lastName,dentistId:doctor,slotStart:selected,serviceId:service,requestId,clinicSlug});
  if(!result.ok){setError(result.error??c.failed);if(result.error===c.invalidCode)setVerified(false);return;}
  setReceipt(result.appointmentId!);
 });
 const reset=()=>{setStage(0);setRequestId(crypto.randomUUID());setError("");};
 const summary=<div className="space-y-4"><p className="text-sm text-muted">{c.summary}</p><h3 className="text-lg font-semibold">{c.serviceOptions.find(s=>s.id===service)?.title}</h3><p>{doctors.find(d=>d.id===doctor)?.name}</p><p className="text-sm text-muted">{dateLabel(date)}</p>{selected?<p className="text-xl font-semibold text-primary" dir="ltr">{timeLabel(selected)}</p>:null}<p className="border-t border-hairline pt-4 text-xs leading-6 text-muted">{c.dailyNotice}</p></div>;
 if(receipt)return <section className="mx-auto max-w-xl rounded-card border border-hairline bg-surface p-8 text-center"><div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-primary-tint text-3xl text-primary">✓</div><h2 className="text-2xl font-semibold">{c.booked}</h2><p className="mt-4 text-muted">{c.receipt}: <span className="font-semibold text-ink">{new Intl.NumberFormat("fa-IR",{useGrouping:false}).format(receipt)}</span></p><div className="my-6 rounded-card bg-app p-5">{summary}</div><ButtonLink href="/portal/login">{c.login}</ButtonLink></section>;
 return <div className="grid items-start gap-6 lg:grid-cols-[1fr_320px]">
  <section className="rounded-card border border-hairline bg-surface p-5 sm:p-8">
   <ol className="mb-7 flex items-center gap-3 border-b border-hairline pb-6 text-sm"><li className={stage===0?"font-semibold text-primary":"text-muted"}>۱ · {c.chooseTime}</li><span aria-hidden="true">←</span><li className={stage===1?"font-semibold text-primary":"text-muted"}>۲ · {c.phone}</li></ol>
   {stage===0?<>
    <div className="mb-7 grid grid-cols-2 gap-2 rounded-field bg-sunken p-1"><button type="button" aria-pressed={mode==="manual"} onClick={()=>setMode("manual")} className={"min-h-11 rounded-lg px-2 text-sm "+(mode==="manual"?"bg-surface text-primary shadow-sm":"text-muted")}>{c.manual}</button><button type="button" aria-pressed={mode==="assistant"} onClick={()=>setMode("assistant")} className={"min-h-11 rounded-lg px-2 text-sm "+(mode==="assistant"?"bg-surface text-primary shadow-sm":"text-muted")}>{c.assistant}</button></div>
    {mode==="assistant"?<BookingAssistant clinicSlug={clinicSlug} onDraft={draft=>{setSelected("");setLoading(true);if(draft.serviceId)setService(draft.serviceId);if(draft.dentistId)setDoctor(draft.dentistId);if(draft.slotStart){setDate(draft.slotStart.slice(0,10));setDraftSlot(draft.slotStart);}setMode("manual");}}/>:null}
    <div className="grid gap-5 sm:grid-cols-2">
     <label className="block text-sm font-medium">{c.chooseService}<select value={service} onChange={e=>setService(e.target.value)} className={field}>{c.serviceOptions.map(s=><option key={s.id} value={s.id}>{s.title}</option>)}</select></label>
     <label className="block text-sm font-medium">{c.chooseDoctor}<select value={doctor} onChange={e=>{setDoctor(Number(e.target.value));setSelected("");setDraftSlot("");setLoading(true);}} className={field} disabled={!doctors.length}>{doctors.map(d=><option value={d.id} key={d.id}>{d.name}</option>)}</select></label>
    </div>
    {!doctors.length?<p role="status" className="mt-5 text-sm text-muted">{c.noDoctors}</p>:null}
    <label className="mt-6 block text-sm font-medium">{c.chooseDate}<input type="date" value={date} min={today} max={maxDate} onChange={e=>{setDate(e.target.value||today);setSelected("");setDraftSlot("");setLoading(true);}} className={field} dir="ltr"/><span className="mt-2 block text-xs text-muted">{dateLabel(date)}</span></label>
    <fieldset className="mt-7"><legend className="mb-3 text-sm font-medium">{c.chooseTime}</legend>{loading?<p role="status" className="rounded-field bg-app p-4 text-sm text-muted">{c.loading}</p>:slots.length?<div className="grid grid-cols-3 gap-3 sm:grid-cols-4">{slots.map(slot=><label key={slot.start} className={"has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary flex min-h-12 cursor-pointer items-center justify-center rounded-field border text-base "+(selected===slot.start?"border-primary bg-primary-tint text-primary":"border-hairline bg-surface")}><input type="radio" name="slot" className="sr-only" value={slot.start} checked={selected===slot.start} onChange={()=>setSelected(slot.start)}/>{timeLabel(slot.start)}</label>)}</div>:<p role="status" className="rounded-field bg-app p-4 text-sm leading-7 text-muted">{c.noSlots}</p>}</fieldset>
    <div className="mt-8 flex justify-end"><Button type="button" size="lg" disabled={!selected} onClick={()=>setStage(1)}>{c.next}<span aria-hidden="true">←</span></Button></div>
   </>:<>
    <div className="mb-6 grid gap-5 sm:grid-cols-2"><label className="block text-sm font-medium">{c.firstName}<input value={firstName} onChange={e=>setFirstName(e.target.value)} autoComplete="given-name" maxLength={80} className={field}/></label><label className="block text-sm font-medium">{c.lastName}<input value={lastName} onChange={e=>setLastName(e.target.value)} autoComplete="family-name" maxLength={80} className={field}/></label></div>
    {!verified?<PhoneOtpForm purpose="booking" clinicSlug={clinicSlug} onVerified={()=>setVerified(true)}/>:<div className="space-y-5"><p role="status" className="rounded-field bg-primary-tint p-4 text-sm text-primary">{c.verified}</p><Button type="button" size="lg" className="w-full" disabled={pending||!firstName.trim()||!lastName.trim()} onClick={submit}>{pending?c.loading:c.finalBook}</Button></div>}
    <Button type="button" variant="ghost" className="mt-5" disabled={pending} onClick={reset}>{c.back}</Button>
   </>}
   {error?<p role="alert" className="mt-5 rounded-field bg-danger-tint p-4 text-sm text-danger">{error}</p>:null}
  </section><aside className="rounded-card border border-hairline bg-surface p-6 lg:sticky lg:top-6">{summary}</aside>
 </div>;
}
