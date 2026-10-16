"use client";
import { PatientInsuranceFields } from "./insurance-fields";
import { parsePatientInsurance, type PatientInsurance } from "@/lib/insurance";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BookingClient } from "@/lib/patients/booking-client";

type Branch = { id: string; name: string; city: string; address: string; timeZone?: string };
type Combination = { branchId: string; practitionerId: string; practitionerName: string; serviceId: string; serviceName: string; durationMinutes: number; priceAmount: number | null; currency: string; bookingPolicy: string; cancellationPolicy: string; confirmationMode: string };
type Slot = { start: string; end: string };
function slotsOnDate(value:unknown,date:string):Slot[] {
  if(!Array.isArray(value))return [];
  return value.filter((item):item is Slot=>Boolean(item&&typeof item.start==='string'&&typeof item.end==='string'&&Number.isFinite(Date.parse(item.start))&&new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(item.start))===date));
}
export function BookingFlow({ clinicId, branches, combinations, prefill = {} }: { clinicId: string; branches: Branch[]; combinations: Combination[]; prefill?: Record<string,string> }) {
  const [insurance,setInsurance] = useState<PatientInsurance>({base:"",supplementary:"",otherBase:"",otherSupplementary:""});
  const [branchId, setBranchId] = useState(branches.some(x=>x.id===prefill.branchId)?prefill.branchId:branches[0]?.id ?? "");
  const choices = useMemo(() => combinations.filter((x) => x.branchId === branchId), [combinations, branchId]);
  const [combinationKey, setCombinationKey] = useState(`${prefill.serviceId ?? ""}:${prefill.practitionerId ?? ""}`);
  const selected = choices.find((x) => `${x.serviceId}:${x.practitionerId}` === combinationKey) ?? choices[0];
  const [date, setDate] = useState(/^\d{4}-\d{2}-\d{2}$/.test(prefill.date ?? "")?prefill.date:"");
  const [slots, setSlots] = useState<Slot[]>([]);
  const [slot, setSlot] = useState("");
  const [mobile, setMobile] = useState("");
  const [code, setCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [mode, setMode] = useState<"book" | "contact">(combinations.length ? "book" : "contact");
  const currentMode = mode === "book" && choices.length ? "book" : "contact";
  const [contactServiceId, setContactServiceId] = useState("");
  const [client] = useState(() => new BookingClient());
  const verified = client.isVerified(mobile);
  const [preferred, setPreferred] = useState("");
  const [consent, setConsent] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(()=>{let active=true;void client.restoreSession().then(value=>{if(active&&value)setMobile(current=>current||value)}).catch(()=>{});return()=>{active=false}},[client]);
  useEffect(() => {
    const {branchId:branch,practitionerId:practitioner,serviceId:service,date:day,start} = prefill;
    if (!branch || branchId!==branch || date!==day || !branches.some(item=>item.id===branch)) return;
    const combination=combinations.find(item=>item.branchId===branch&&item.practitionerId===practitioner&&item.serviceId===service);
    if(!combination||selected?.serviceId!==service||selected?.practitionerId!==practitioner)return;
    if(!day||!start||!Number.isFinite(Date.parse(start)))return;
    let active=true;
    const params=new URLSearchParams({branchId:branch,practitionerId:combination.practitionerId,serviceId:combination.serviceId,date:day});
    fetch(`/api/public/availability?${params}`,{cache:"no-store"}).then(async response=>{if(!response.ok)return;const data=await response.json();if(active&&Array.isArray(data.slots)){const matching=slotsOnDate(data.slots,day);setSlots(matching);if(matching.some(item=>item.start===start))setSlot(start);}}).catch(()=>{});
    return ()=>{active=false;};
  }, [branches, combinations, prefill, branchId, date, selected?.serviceId, selected?.practitionerId]);
  async function loadSlots() {
    if (!selected || !date) return;
    setBusy(true); setMessage("");
    try {
      const params = new URLSearchParams({ branchId, practitionerId: selected.practitionerId, serviceId: selected.serviceId, date });
      const response = await fetch(`/api/public/availability?${params}`);
      const data = await response.json();
      if (!response.ok) throw new Error("زمان‌های آزاد دریافت نشد. دوباره تلاش کنید.");
      const matching=slotsOnDate(data.slots,date);setSlots(matching);
      if (!matching.length) setMessage("برای این روز زمانی آزاد پیدا نشد؛ تاریخ دیگری را انتخاب کنید.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "دریافت زمان‌ها انجام نشد."); }
    finally { setBusy(false); }
  }
  async function requestCode() {
    setBusy(true); setMessage("");
    try {
      const data = await client.requestCode(mobile);
      setOtpSent(true);
      setCode("");
      setMessage(data.developmentCode ? `کد آزمایشی: ${data.developmentCode}` : data.message);
    } catch (error) { setMessage(error instanceof Error ? error.message : "ارسال کد انجام نشد."); }
    finally { setBusy(false); }
  }
  async function submit() {
    setBusy(true); setMessage("");
    try {
      parsePatientInsurance(insurance);
      if (!consent) throw new Error("برای ادامه، اطلاعیهٔ حریم خصوصی را بپذیرید.");
      if (currentMode === "contact") {
        const response = await fetch("/api/appointment-requests", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ insurance, clinicId, branchId, serviceId: contactServiceId || undefined, mobile, preferredTimes: [preferred], privacyConsent: true, consentVersion: "privacy-2026-01" }) });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "درخواست ثبت نشد.");
        setMessage("درخواست تماس ثبت شد. این درخواست نوبت قطعی نیست. برای پیگیری می‌توانید با کد یک‌بارمصرف وارد شوید.");
        return;
      }
      if (!selected || !slot) throw new Error("شعبه، خدمت، پزشک و زمان را انتخاب کنید.");
      if (!verified && !otpSent) { await requestCode(); return; }
      const data = await client.book({ clinicId, branchId, practitionerId: selected.practitionerId, serviceId: selected.serviceId, start: slot, insurance, consentVersion: "privacy-2026-01" }, { mobile, code });
      const status = data.appointment.status === "confirmed" ? "نوبت شما تأیید شد" : "درخواست نوبت ثبت شد و برای تأیید کلینیک منتظر بمانید";
      setMessage(`${status}. کد پیگیری: ${data.appointment.referenceCode}`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "ثبت انجام نشد."); }
    finally { setBusy(false); }
  }
  if (!branches.length) return <article className="empty-state"><h2>شعبهٔ عمومی در دسترس نیست</h2><p>برای هماهنگی مستقیم با کلینیک تماس بگیرید.</p></article>;
  return <section className="entry-card booking-card" aria-labelledby="booking-title">
    <p className="eyebrow">نوبت و هماهنگی</p><h2 id="booking-title">انتخاب خدمت و زمان</h2>
    <div className="booking-grid">
      <div className="form-field"><label htmlFor="booking-branch">شعبه</label><select disabled={busy} id="booking-branch" value={branchId} onChange={(e) => { setBranchId(e.target.value); setCombinationKey(""); setContactServiceId(""); setSlot(""); setSlots([]); }} aria-label="شعبه"><option value="">انتخاب شعبه</option>{branches.map((b) => <option key={b.id} value={b.id}>{b.name} · {b.city}</option>)}</select></div>
      {currentMode === "book" && <>
      <div className="form-field"><label htmlFor="booking-service">خدمت و پزشک</label><select disabled={busy} id="booking-service" value={selected ? `${selected.serviceId}:${selected.practitionerId}` : ""} onChange={(e) => { setCombinationKey(e.target.value); setSlot(""); setSlots([]); }}><option value="">انتخاب خدمت و پزشک</option>{choices.map((x) => <option key={`${x.serviceId}:${x.practitionerId}`} value={`${x.serviceId}:${x.practitionerId}`}>{x.serviceName} · {x.practitionerName} · {x.durationMinutes} دقیقه</option>)}</select></div>
      <div className="form-field"><label htmlFor="booking-date">تاریخ مراجعه</label><input disabled={busy} id="booking-date" type="date" value={date} onChange={(e) => { setDate(e.target.value); setSlot(""); setSlots([]); }} /></div>
      <button className="button secondary" type="button" disabled={busy || !date || !selected} onClick={loadSlots}>{busy ? "در حال بررسی…" : "دیدن زمان‌های آزاد"}</button>
      </>}
    </div>
    {currentMode === "book" && slots.length > 0 && <fieldset><legend>زمان مراجعه</legend><div className="slot-list">{slots.map((item) => <label className="slot-option" key={item.start}><input type="radio" name="booking-slot" disabled={busy} value={item.start} checked={slot === item.start} onChange={() => setSlot(item.start)} /><span>{new Intl.DateTimeFormat("fa-IR", { timeZone: branches.find((branch) => branch.id === branchId)?.timeZone ?? "Asia/Tehran", dateStyle: "medium", timeStyle: "short" }).format(new Date(item.start))}</span></label>)}</div></fieldset>}
    <div className="form-field"><label htmlFor="booking-mobile">شماره همراه</label><input disabled={busy} id="booking-mobile" type="tel" inputMode="tel" autoComplete="tel" maxLength={32} value={mobile} readOnly={verified} onChange={(e) => { client.changeMobile(e.target.value); setMobile(e.target.value); setOtpSent(false); setCode(""); }} placeholder="۰۹۱۲۳۴۵۶۷۸۹" /></div>
    {(otpSent || verified) && <button className="button secondary" type="button" disabled={busy} onClick={() => { client.changeMobile(""); setMobile(""); setCode(""); setOtpSent(false); setMessage(""); }}>تغییر شماره همراه</button>}
    <div className="booking-mode"><label><input type="radio" name="booking-mode" disabled={busy || !choices.length} checked={currentMode === "book"} onChange={() => setMode("book")} /> رزرو آنلاین</label><label><input type="radio" name="booking-mode" disabled={busy} checked={currentMode === "contact"} onChange={() => setMode("contact")} /> درخواست تماس برای هماهنگی</label></div>
    {!choices.length && <p>رزرو آنلاین این شعبه هنوز فعال نیست؛ می‌توانید درخواست تماس ثبت کنید.</p>}
    {currentMode === "contact" ? <><div className="form-field"><label htmlFor="contact-service">خدمت مورد نظر (اختیاری)</label><select disabled={busy} id="contact-service" value={contactServiceId} onChange={(event) => setContactServiceId(event.target.value)}><option value="">هماهنگی عمومی</option>{[...new Map(choices.map((choice) => [choice.serviceId, choice.serviceName])).entries()].map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></div><div className="form-field"><label htmlFor="preferred-time">زمان‌های مناسب برای تماس یا مراجعه</label><input disabled={busy} id="preferred-time" value={preferred} onChange={(e) => setPreferred(e.target.value)} maxLength={120} placeholder="مثلاً شنبه صبح یا ۲۵ مهر ساعت ۱۰" /></div></> : otpSent && !verified && <><div className="form-field"><label htmlFor="booking-code">کد یک‌بارمصرف پیامک‌شده</label><input disabled={busy} id="booking-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} /></div><button className="button secondary" type="button" disabled={busy} onClick={requestCode}>ارسال دوبارهٔ کد</button></>}
    <PatientInsuranceFields value={insurance} onChange={setInsurance} disabled={busy}/>
    <label className="privacy-consent"><input type="checkbox" disabled={busy} checked={consent} onChange={(e) => setConsent(e.target.checked)} /><span><a href="/privacy">اطلاعیهٔ حریم خصوصی</a> را خوانده‌ام و با پردازش شماره برای این درخواست موافقم.</span></label>
    {selected && currentMode === "book" && <div className="policy-note"><strong>{selected.confirmationMode === "immediate" ? "رزرو با تأیید خودکار" : "رزرو پس از تأیید کلینیک"}</strong><p>قاعده رزرو: {selected.bookingPolicy}</p><p>قاعده لغو: {selected.cancellationPolicy}</p></div>}
    {verified && currentMode === "book" && <p>شماره تأیید شده است. برای همین انتخاب می‌توانید ثبت را دوباره امتحان کنید.</p>}
    <button className="button" type="button" disabled={busy || !branchId || !mobile || (currentMode === "contact" && !preferred)} onClick={submit}>{busy ? "در حال ثبت…" : currentMode === "contact" ? "ثبت درخواست تماس" : verified ? "ثبت یا تلاش دوبارهٔ رزرو" : otpSent ? "تأیید کد و ثبت رزرو" : "ارسال کد و ادامه رزرو"}</button>
    <p role="status" aria-live="polite">{message}</p><Link className="text-link" href="/patient">پیگیری نوبت و درخواست</Link>
  </section>;
}
