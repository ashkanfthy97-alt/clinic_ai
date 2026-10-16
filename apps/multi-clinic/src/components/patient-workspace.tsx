"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {GoogleSignIn} from "./google-sign-in";
import styles from "./supplementary-design.module.css";
import { insuranceSummary } from "@/lib/insurance";
import { UiIcon } from "./ui-icon";
import { emptyPatientWorkspace, PatientWorkspaceClient, type PatientAppointment, type PatientRequest } from "@/lib/patients/workspace-client";
const statusLabels: Record<string, string> = { pending_confirmation: "در انتظار تأیید کلینیک", confirmed: "تأییدشده", arrived: "ثبت حضور", completed: "انجام‌شده", cancelled_by_patient: "لغوشده توسط شما", cancelled_by_clinic: "لغوشده توسط کلینیک", no_show: "عدم مراجعه", expired: "منقضی‌شده", new: "درخواست ثبت‌شده", contacted: "در انتظار هماهنگی", slot_proposed: "زمان پیشنهادی", converted: "تبدیل‌شده به نوبت", closed: "بسته‌شده" };
export function PatientHistoryNavigation({ label, hasPrevious, hasNext, busy, previous, next, latest }: { label: string; hasPrevious: boolean; hasNext: boolean; busy: boolean; previous: () => void; next: () => void; latest: () => void }) {
  return <nav aria-label={`صفحه‌های ${label}`}><button className="button secondary" disabled={busy || !hasPrevious} onClick={previous}>صفحهٔ قبلی</button><button className="button secondary" disabled={busy || !hasNext} onClick={next}>موارد قدیمی‌تر</button><button className="button secondary" disabled={busy} onClick={latest}>تازه‌ترین {label}</button></nav>;
}
export function PatientWorkspace() {
  const [view, setView] = useState(emptyPatientWorkspace);
  const [client] = useState(() => new PatientWorkspaceClient(fetch, setView));
  const [mobile, setMobile] = useState(""), [code, setCode] = useState(""), [sent, setSent] = useState(false), [message, setMessage] = useState(""), [busy, setBusy] = useState(false);
  const [appointmentPages, setAppointmentPages] = useState<Array<string | null>>([]), [requestPages, setRequestPages] = useState<Array<string | null>>([]);
  useEffect(() => {
    void client.load().catch((error) => setMessage(error.message));
    return () => client.cancelReads();
  }, [client]);
  async function perform(action: () => Promise<void>) {
    setBusy(true); setMessage("");
    try { await action(); } catch (error) { setMessage(error instanceof Error ? error.message : "درخواست انجام نشد."); } finally { setBusy(false); }
  }
  function sendCode() { void perform(async () => { const data = await client.requestCode(mobile); setSent(true); setCode(""); setMessage(data.developmentCode ? `کد آزمایشی: ${data.developmentCode}` : data.message); }); }
  function verify() { void perform(async () => { await client.verify(mobile, code); setCode(""); setMobile(""); setSent(false); setAppointmentPages([]); setRequestPages([]); setMessage("ورود انجام شد."); }); }
  function logout() { void perform(async () => { await client.logout(); setMobile(""); setCode(""); setSent(false); setAppointmentPages([]); setRequestPages([]); setMessage("از حساب بیمار خارج شدید."); }); }
  function navigate(kind: "appointments" | "requests", direction: "next" | "previous" | "latest") {
    void perform(async () => {
      const pages = kind === "appointments" ? appointmentPages : requestPages;
      const current = kind === "appointments" ? view.appointmentsCursor : view.requestsCursor;
      const next = kind === "appointments" ? view.nextAppointmentsCursor : view.nextRequestsCursor;
      const target = direction === "latest" ? null : direction === "next" ? next : pages.at(-1) ?? null;
      const cursors = kind === "appointments" ? { appointmentsCursor: target, requestsCursor: view.requestsCursor } : { appointmentsCursor: view.appointmentsCursor, requestsCursor: target };
      if (await client.load(cursors)) {
        const updated = direction === "latest" ? [] : direction === "next" ? [...pages, current] : pages.slice(0, -1);
        if (kind === "appointments") setAppointmentPages(updated); else setRequestPages(updated);
      }
    });
  }
  function accept(item: PatientRequest) { void perform(async () => {
    const response = await fetch(`/api/patient/appointment-requests/${item.id}/accept`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ proposalFingerprint: item.proposalFingerprint }), cache: "no-store" });
    if (!response.ok) throw new Error("این زمان تغییر کرده یا دیگر قابل رزرو نیست. صفحه را تازه کنید یا با کلینیک هماهنگ کنید.");
    await client.load(); setAppointmentPages([]); setRequestPages([]); setMessage("زمان پیشنهادی به نوبت تبدیل شد.");
  }); }
  function cancel(item: PatientAppointment) { void perform(async () => {
    const response = await fetch(`/api/patient/appointments/${item.id}/cancel`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}", cache: "no-store" });
    if (!response.ok) throw new Error("لغو آنلاین انجام نشد؛ برای هماهنگی با کلینیک تماس بگیرید.");
    await client.load({ appointmentsCursor: view.appointmentsCursor, requestsCursor: view.requestsCursor }); setMessage("نوبت لغو شد. سهمیه رزرو روزانه بازنمی‌گردد.");
  }); }
  if (!view.authorized) return <div className={styles.patientLogin}><aside className={styles.loginArt}><UiIcon name="tooth" size={64}/><h2>Clinic AI</h2><p>سلامت، لبخند، اعتماد همیشگی</p><p>نوبت‌ها و پرونده‌های درمانی شما، در یک فضای امن</p></aside><div className={styles.loginForm}><section className="entry-card patient-login"><p className="eyebrow">پیگیری خصوصی</p><h2>ورود با شماره همراه</h2><GoogleSignIn roles={["patient"]}/><p>برای دیدن نوبت‌ها و درخواست‌های خود کد یک‌بارمصرف بگیرید. حساب کاربری و گذرواژه لازم نیست.</p><div className="form-field"><label htmlFor="patient-mobile">شماره همراه</label><input id="patient-mobile" type="tel" inputMode="tel" autoComplete="tel" value={mobile} onChange={(event) => { setMobile(event.target.value); setSent(false); setCode(""); }} maxLength={32} /></div>{sent && <><div className="form-field"><label htmlFor="patient-code">کد یک‌بارمصرف</label><input id="patient-code" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(event) => setCode(event.target.value)} maxLength={6} /></div><button className="button secondary" disabled={busy} onClick={sendCode}>ارسال دوبارهٔ کد</button><button className="button secondary" disabled={busy} onClick={() => { setSent(false); setCode(""); setMobile(""); setMessage(""); }}>تغییر شماره همراه</button></>}<button className="button" disabled={busy || !mobile || (sent && !code)} onClick={sent ? verify : sendCode}>{busy ? "در حال بررسی…" : sent ? "ورود و مشاهده" : "دریافت کد"}</button><p role="status" aria-live="polite">{message}</p></section></div></div>;
  return <div className={styles.patient}>
    <div className={styles.welcome}><h2>سلام، به پنل سلامت خود خوش آمدید</h2><p>نوبت‌ها، پرونده‌ها و ارتباط شما با مطب‌ها در یک نگاه</p></div><div className={styles.facts}><div className={styles.fact}><UiIcon name="calendar"/><strong>{view.appointments.filter(item=>["confirmed","pending_confirmation"].includes(item.status)&&new Date(item.startsAt)>new Date()).length.toLocaleString("fa-IR")}</strong>نوبت آینده در این صفحه</div><div className={styles.fact}><UiIcon name="folder"/><strong>{view.records.length.toLocaleString("fa-IR")}</strong>یادداشت درمانی بارگیری‌شده</div><div className={styles.fact}><UiIcon name="phone"/><strong>{view.requests.length.toLocaleString("fa-IR")}</strong>درخواست تماس در این صفحه</div></div>
    <nav aria-label="اقدام‌های بیمار"><Link className="button" href="/clinics"><UiIcon name="calendar"/> رزرو نوبت جدید</Link><Link className="button secondary" href="/appointment-assistant">با دستیار وقت پیدا کن</Link></nav>{view.phoneVerified === false && <p className="entry-card">با گوگل وارد شده‌اید؛ شماره همراه را هنگام اولین رزرو تأیید می‌کنید. پیش از آن نیازی به تکمیل شماره نیست.</p>}<button className="button secondary" disabled={busy} onClick={logout}>خروج از حساب بیمار</button>
    <section><h2>نوبت‌های شما</h2><p>تازه‌ترین ثبت‌ها ابتدا نمایش داده می‌شوند.</p>{view.appointments.length ? <div className="card-grid">{view.appointments.map((item) => <article className="entry-card" key={item.id}><p className="eyebrow">{statusLabels[item.status] ?? item.status}</p><h3>{item.clinicName} · {item.branchName}</h3><p>{item.serviceName} · {item.practitionerName}</p><p>{new Intl.DateTimeFormat("fa-IR", { timeZone: item.timeZone, dateStyle: "full", timeStyle: "short" }).format(new Date(item.startsAt))}</p><p>{insuranceSummary(item.insurance)}</p><p>کد پیگیری: <strong dir="ltr">{item.referenceCode}</strong></p>{["confirmed", "arrived", "completed", "no_show"].includes(item.status)&&<Link className="button secondary" href={`/patient/clinics/${item.clinicId}`}>پرونده و داشبورد این مطب</Link>}{item.canCancel && <button className="button secondary" disabled={busy} onClick={() => cancel(item)}>لغو نوبت</button>}</article>)}</div> : <p className="empty-state">نوبتی در این صفحه نیست.</p>}<PatientHistoryNavigation label="نوبت‌ها" busy={busy} hasPrevious={appointmentPages.length > 0} hasNext={Boolean(view.nextAppointmentsCursor)} previous={() => navigate("appointments", "previous")} next={() => navigate("appointments", "next")} latest={() => navigate("appointments", "latest")} /></section>
    <section><h2>درخواست‌های تماس</h2>{view.requests.length ? <div className="card-grid">{view.requests.map((item) => <article className="entry-card" key={item.id}><p className="eyebrow">{statusLabels[item.status] ?? item.status}</p><h3>{item.clinicName} · {item.branchName}</h3><p>{insuranceSummary(item.insurance)}</p><p>زمان پیشنهادی شما: {item.preferredTimes.join("، ")}</p>{item.status === "slot_proposed" && item.proposedStartsAt ? <><p>زمان پیشنهادی کلینیک: {new Intl.DateTimeFormat("fa-IR", { timeZone: "Asia/Tehran", dateStyle: "full", timeStyle: "short" }).format(new Date(item.proposedStartsAt))}</p><button className="button" disabled={busy || !item.proposalFingerprint} onClick={() => accept(item)}>پذیرش زمان پیشنهادی</button></> : <p>این درخواست نوبت قطعی نیست.</p>}</article>)}</div> : <p className="empty-state">درخواست تماسی در این صفحه نیست.</p>}<PatientHistoryNavigation label="درخواست‌ها" busy={busy} hasPrevious={requestPages.length > 0} hasNext={Boolean(view.nextRequestsCursor)} previous={() => navigate("requests", "previous")} next={() => navigate("requests", "next")} latest={() => navigate("requests", "latest")} /></section>
    <section><h2>یادداشت‌های درمانی کلینیک‌های این صفحه</h2><p>این یادداشت‌ها فقط برای حساب مجاز شما بارگیری می‌شوند.</p>{view.records.length ? view.records.map((note) => <article className="entry-card" key={note.id}><h3>{note.specialty}</h3>{note.revisions.map((revision) => <p key={revision.revision}>{revision.body}</p>)}</article>) : <p className="empty-state">یادداشت درمانی قابل‌نمایشی ثبت نشده است.</p>}</section>
    <p role="status" aria-live="polite">{message}</p>
  </div>;
}
