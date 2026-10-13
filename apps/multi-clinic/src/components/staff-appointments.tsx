"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { appointmentLabels, clinicCancellationReasons } from "@/lib/appointments/status";
type Item = { id: string; referenceCode: string; startsAt: string; timeZone: string; status: string; branchName: string; practitionerName: string; serviceName: string; phone: string; actions: string[] };
type Branch = { id: string; name: string; timeZone: string };
export function StaffAppointments({ clinicId, initialDate, role }: { clinicId: string; initialDate: string; role: string }) {
  const [date, setDate] = useState(initialDate), [branchId, setBranchId] = useState(""), [branches, setBranches] = useState<Branch[]>([]), [appointments, setAppointments] = useState<Item[]>([]), [reason, setReason] = useState("clinic_unavailable"), [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/clinics/${clinicId}/appointments?${new URLSearchParams({ date, ...(branchId ? { branchId } : {}) })}`, { cache: "no-store", signal: controller.signal }).then(async (response) => { if (!response.ok) throw new Error("دریافت برنامه انجام نشد."); const data = await response.json(); setAppointments(data.appointments); setBranches(data.branches); setMessage(""); }).catch((error) => { if (!controller.signal.aborted) { setAppointments([]); setMessage(error.message); } });
    return () => controller.abort();
  }, [clinicId, date, branchId]);
  async function transition(item: Item, status: string) {
    setBusy(true); setMessage("");
    try {
      const response = await fetch(`/api/clinics/${clinicId}/appointments`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ appointmentId: item.id, expectedStatus: item.status, status, ...(status === "cancelled_by_clinic" ? { reason } : {}) }) });
      if (!response.ok) throw new Error("وضعیت تغییر کرده یا این اقدام مجاز نیست؛ برنامه را دوباره بارگیری کنید.");
      const current = await fetch(`/api/clinics/${clinicId}/appointments?${new URLSearchParams({ date, ...(branchId ? { branchId } : {}) })}`, { cache: "no-store" });
      if (!current.ok) throw new Error("تغییر ثبت شد؛ دریافت برنامه انجام نشد.");
      setAppointments((await current.json()).appointments); setMessage("وضعیت نوبت ثبت شد.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "تغییر ثبت نشد."); } finally { setBusy(false); }
  }
  return <section><div className="booking-grid"><div className="form-field"><label htmlFor="staff-date">روز برنامه (تقویم میلادی)</label><input id="staff-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} /></div><div className="form-field"><label htmlFor="staff-branch">شعبه</label><select id="staff-branch" value={branchId} onChange={(event) => setBranchId(event.target.value)}><option value="">همهٔ شعبه‌ها</option>{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name} · {branch.timeZone}</option>)}</select></div><div className="form-field"><label htmlFor="cancel-reason">دلیل عملیاتی لغو</label><select id="cancel-reason" value={reason} onChange={(event) => setReason(event.target.value)}>{Object.entries(clinicCancellationReasons).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></div></div><p>روز هر شعبه با منطقهٔ زمانی همان شعبه محاسبه و زمان مراجعه به فارسی نمایش داده می‌شود.</p>{appointments.length ? <div className="card-grid">{appointments.map((item) => <article className="entry-card" key={item.id}><p className="eyebrow">{appointmentLabels[item.status]}</p><h2>نوبت {item.referenceCode}</h2><p>{item.branchName} · {item.serviceName} · {item.practitionerName}</p><p>{new Intl.DateTimeFormat("fa-IR", { timeZone: item.timeZone, dateStyle: "full", timeStyle: "short" }).format(new Date(item.startsAt))}</p><p>شماره برای هماهنگی: <span dir="ltr">{item.phone}</span></p>{item.actions.map((action) => <button className="button secondary" disabled={busy} key={action} onClick={() => transition(item, action)}>{appointmentLabels[action]}</button>)}{role === "doctor" && ["confirmed","arrived","completed"].includes(item.status) && <Link className="text-link" href={`/workspace/clinics/${clinicId}/clinical`}>باز کردن پرونده‌های مجاز</Link>}</article>)}</div> : <p className="empty-state">نوبتی برای این روز در محدودهٔ دسترسی شما ثبت نشده است.</p>}<p role="status" aria-live="polite">{message}</p></section>;
}
