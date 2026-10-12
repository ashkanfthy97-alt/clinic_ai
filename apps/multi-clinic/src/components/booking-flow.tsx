"use client";
import { useMemo, useState } from "react";
import Link from "next/link";

type Branch = { id: string; name: string; city: string; address: string };
type Combination = { branchId: string; practitionerId: string; practitionerName: string; serviceId: string; serviceName: string; durationMinutes: number; priceAmount: number | null; currency: string; bookingPolicy: string; cancellationPolicy: string; confirmationMode: string };
type Slot = { start: string; end: string };
export function BookingFlow({ clinicId, branches, combinations }: { clinicId: string; branches: Branch[]; combinations: Combination[] }) {
  const [branchId, setBranchId] = useState(branches[0]?.id ?? "");
  const choices = useMemo(() => combinations.filter((x) => x.branchId === branchId), [combinations, branchId]);
  const [combinationKey, setCombinationKey] = useState("");
  const selected = choices.find((x) => `${x.serviceId}:${x.practitionerId}` === combinationKey) ?? choices[0];
  const [date, setDate] = useState("");
  const [slots, setSlots] = useState<Slot[]>([]);
  const [slot, setSlot] = useState("");
  const [mobile, setMobile] = useState("");
  const [code, setCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [mode, setMode] = useState<"book" | "contact">("book");
  const [preferred, setPreferred] = useState("");
  const [consent, setConsent] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function loadSlots() {
    if (!selected || !date) return;
    setBusy(true); setMessage("");
    try {
      const params = new URLSearchParams({ branchId, practitionerId: selected.practitionerId, serviceId: selected.serviceId, date });
      const response = await fetch(`/api/public/availability?${params}`);
      const data = await response.json();
      if (!response.ok) throw new Error("زمان‌های آزاد دریافت نشد. دوباره تلاش کنید.");
      setSlots(data.slots ?? []);
      if (!data.slots?.length) setMessage("برای این روز زمانی آزاد پیدا نشد؛ تاریخ دیگری را انتخاب کنید.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "دریافت زمان‌ها انجام نشد."); }
    finally { setBusy(false); }
  }
  async function requestCode() {
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/patient/otp/request", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mobile, purpose: "booking" }) });
      const data = await response.json();
      if (!response.ok) throw new Error("ارسال کد فعلاً در دسترس نیست.");
      setOtpSent(true);
      setMessage(data.developmentCode ? `کد آزمایشی: ${data.developmentCode}` : data.message);
    } catch (error) { setMessage(error instanceof Error ? error.message : "ارسال کد انجام نشد."); }
    finally { setBusy(false); }
  }
  async function submit() {
    setBusy(true); setMessage("");
    try {
      if (!consent) throw new Error("برای ادامه، اطلاعیهٔ حریم خصوصی را بپذیرید.");
      if (mode === "contact") {
        const response = await fetch("/api/appointment-requests", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ clinicId, branchId, serviceId: selected?.serviceId, mobile, preferredTimes: [preferred], privacyConsent: true, consentVersion: "privacy-2026-01" }) });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "درخواست ثبت نشد.");
        setMessage("درخواست تماس ثبت شد. این درخواست نوبت قطعی نیست. برای پیگیری می‌توانید با کد یک‌بارمصرف وارد شوید.");
        return;
      }
      if (!selected || !slot) throw new Error("شعبه، خدمت، پزشک و زمان را انتخاب کنید.");
      let verified = false;
      if (otpSent && code) {
        const response = await fetch("/api/patient/otp/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mobile, code, purpose: "booking" }) });
        verified = response.ok;
      }
      if (!verified) {
        if (!otpSent) { await requestCode(); return; }
        throw new Error("کد معتبر نیست یا منقضی شده؛ دوباره کد بگیرید.");
      }
      const idempotencyKey = Array.from(crypto.getRandomValues(new Uint8Array(20)), (x) => x.toString(16).padStart(2, "0")).join("");
      const response = await fetch("/api/appointments", { method: "POST", headers: { "content-type": "application/json", "idempotency-key": idempotencyKey }, body: JSON.stringify({ clinicId, branchId, practitionerId: selected.practitionerId, serviceId: selected.serviceId, start: slot, consentVersion: "privacy-2026-01" }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "این زمان دیگر آزاد نیست. زمان دیگری را انتخاب کنید.");
      const status = data.appointment.status === "confirmed" ? "نوبت شما تأیید شد" : "درخواست نوبت ثبت شد و برای تأیید کلینیک منتظر بمانید";
      setMessage(`${status}. کد پیگیری: ${data.appointment.referenceCode}`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "ثبت انجام نشد."); }
    finally { setBusy(false); }
  }
  if (!branches.length || !combinations.length) return <article className="empty-state"><h2>رزرو آنلاین هنوز فعال نیست</h2><p>این کلینیک زمان‌های آنلاین قابل رزرو منتشر نکرده است. برای هماهنگی مستقیم با کلینیک تماس بگیرید.</p></article>;
  return <section className="entry-card booking-card" aria-labelledby="booking-title">
    <p className="eyebrow">نوبت و هماهنگی</p><h2 id="booking-title">انتخاب خدمت و زمان</h2>
    <div className="booking-grid">
      <div className="form-field"><label htmlFor="booking-branch">شعبه</label><select id="booking-branch" value={branchId} onChange={(e) => { setBranchId(e.target.value); setCombinationKey(""); setSlot(""); setSlots([]); }} aria-label="شعبه"><option value="">انتخاب شعبه</option>{branches.map((b) => <option key={b.id} value={b.id}>{b.name} · {b.city}</option>)}</select></div>
      <div className="form-field"><label htmlFor="booking-service">خدمت و پزشک</label><select id="booking-service" value={selected ? `${selected.serviceId}:${selected.practitionerId}` : ""} onChange={(e) => { setCombinationKey(e.target.value); setSlot(""); setSlots([]); }}><option value="">انتخاب خدمت و پزشک</option>{choices.map((x) => <option key={`${x.serviceId}:${x.practitionerId}`} value={`${x.serviceId}:${x.practitionerId}`}>{x.serviceName} · {x.practitionerName} · {x.durationMinutes} دقیقه</option>)}</select></div>
      <div className="form-field"><label htmlFor="booking-date">تاریخ مراجعه</label><input id="booking-date" type="date" value={date} onChange={(e) => { setDate(e.target.value); setSlot(""); setSlots([]); }} /></div>
      <button className="button secondary" type="button" disabled={busy || !date || !selected} onClick={loadSlots}>{busy ? "در حال بررسی…" : "دیدن زمان‌های آزاد"}</button>
    </div>
    {slots.length > 0 && <fieldset><legend>زمان مراجعه</legend><div className="slot-list">{slots.map((item) => <label className="slot-option" key={item.start}><input type="radio" name="booking-slot" value={item.start} checked={slot === item.start} onChange={() => setSlot(item.start)} /><span>{new Intl.DateTimeFormat("fa-IR", { timeZone: "Asia/Tehran", dateStyle: "medium", timeStyle: "short" }).format(new Date(item.start))}</span></label>)}</div></fieldset>}
    <div className="form-field"><label htmlFor="booking-mobile">شماره همراه</label><input id="booking-mobile" type="tel" inputMode="tel" autoComplete="tel" maxLength={32} value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="۰۹۱۲۳۴۵۶۷۸۹" /></div>
    <div className="booking-mode"><label><input type="radio" checked={mode === "book"} onChange={() => { setMode("book"); setOtpSent(false); }} /> رزرو آنلاین</label><label><input type="radio" checked={mode === "contact"} onChange={() => setMode("contact")} /> درخواست تماس برای هماهنگی</label></div>
    {mode === "contact" ? <div className="form-field"><label htmlFor="preferred-time">زمان‌های مناسب برای تماس یا مراجعه</label><input id="preferred-time" value={preferred} onChange={(e) => setPreferred(e.target.value)} maxLength={120} placeholder="مثلاً شنبه صبح یا ۲۵ مهر ساعت ۱۰" /></div> : otpSent && <div className="form-field"><label htmlFor="booking-code">کد یک‌بارمصرف پیامک‌شده</label><input id="booking-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} /></div>}
    <label className="privacy-consent"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /><span><a href="/privacy">اطلاعیهٔ حریم خصوصی</a> را خوانده‌ام و با پردازش شماره برای این درخواست موافقم.</span></label>
    {selected && mode === "book" && <div className="policy-note"><strong>{selected.confirmationMode === "immediate" ? "رزرو با تأیید خودکار" : "رزرو پس از تأیید کلینیک"}</strong><p>قاعده رزرو: {selected.bookingPolicy}</p><p>قاعده لغو: {selected.cancellationPolicy}</p></div>}
    <button className="button" type="button" disabled={busy || !mobile || (mode === "contact" && !preferred)} onClick={submit}>{busy ? "در حال ثبت…" : mode === "contact" ? "ثبت درخواست تماس" : otpSent ? "تأیید کد و ثبت رزرو" : "ارسال کد و ادامه رزرو"}</button>
    <p role="status" aria-live="polite">{message}</p><Link className="text-link" href="/patient">پیگیری نوبت و درخواست</Link>
  </section>;
}
