"use client";
import { insuranceSummary, type PatientInsurance } from "@/lib/insurance";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { appointmentLabels, clinicCancellationReasons } from "@/lib/appointments/status";
type Item = { insurance?: PatientInsurance | null; id: string; referenceCode: string; startsAt: string; timeZone: string; status: string; branchName: string; practitionerName: string; serviceName: string; phone: string; actions: string[] };
type Branch = { id: string; name: string; timeZone: string };
export function StaffAppointments({ clinicId, initialDate, role, patientNames = {} }: { clinicId: string; initialDate: string; role: string; patientNames?: Record<string,string> }) {
  const [date, setDate] = useState(initialDate), [branchId, setBranchId] = useState(""), [branches, setBranches] = useState<Branch[]>([]), [appointments, setAppointments] = useState<Item[]>([]), [reason, setReason] = useState("clinic_unavailable"), [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  const viewGeneration = useRef(0), mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    const generation = ++viewGeneration.current;
    const controller = new AbortController();
    fetch(`/api/clinics/${clinicId}/appointments?${new URLSearchParams({ date, ...(branchId ? { branchId } : {}) })}`, { cache: "no-store", signal: controller.signal }).then(async (response) => { if (!response.ok) throw new Error("دریافت برنامه انجام نشد."); const data = await response.json(); if (mounted.current && !controller.signal.aborted && generation === viewGeneration.current) { setAppointments(data.appointments); setBranches(data.branches); setMessage(""); } }).catch((error) => { if (mounted.current && !controller.signal.aborted && generation === viewGeneration.current) { setAppointments([]); setMessage(error.message); } });
    return () => { mounted.current = false; controller.abort(); };
  }, [clinicId, date, branchId]);
  async function transition(item: Item, status: string) {
    const generation = viewGeneration.current;
    setBusy(true); setMessage("");
    try {
      const response = await fetch(`/api/clinics/${clinicId}/appointments`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ appointmentId: item.id, expectedStatus: item.status, status, ...(status === "cancelled_by_clinic" ? { reason } : {}) }) });
      if (!response.ok) throw new Error("وضعیت تغییر کرده یا این اقدام مجاز نیست؛ برنامه را دوباره بارگیری کنید.");
      if (!mounted.current || generation !== viewGeneration.current) return;
      const current = await fetch(`/api/clinics/${clinicId}/appointments?${new URLSearchParams({ date, ...(branchId ? { branchId } : {}) })}`, { cache: "no-store" });
      if (!current.ok) throw new Error("تغییر ثبت شد؛ دریافت برنامه انجام نشد.");
      const data = await current.json();
      if (mounted.current && generation === viewGeneration.current) { setAppointments(data.appointments); setBranches(data.branches); setMessage("وضعیت نوبت ثبت شد."); }
    } catch (error) { if (mounted.current && generation === viewGeneration.current) setMessage(error instanceof Error ? error.message : "تغییر ثبت نشد."); } finally { if (mounted.current) setBusy(false); }
  }
  return <section><div className="booking-grid staff-table-filters"><div className="form-field"><label htmlFor="staff-date">روز برنامه</label><input id="staff-date" type="date" value={date} onChange={event=>{++viewGeneration.current;setAppointments([]);setDate(event.target.value)}}/></div><div className="form-field"><label htmlFor="staff-branch">شعبه</label><select id="staff-branch" value={branchId} onChange={event=>{++viewGeneration.current;setAppointments([]);setBranchId(event.target.value)}}><option value="">همه شعبه‌ها</option>{branches.map(branch=><option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></div><div className="form-field"><label htmlFor="cancel-reason">دلیل لغو</label><select id="cancel-reason" value={reason} onChange={event=>setReason(event.target.value)}>{Object.entries(clinicCancellationReasons).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></div></div>{appointments.length?<div className="table-scroll"><table className="staff-appointments-table"><thead><tr><th>ساعت</th><th>بیمار</th><th>پزشک</th><th>وضعیت</th><th>عملیات</th></tr></thead><tbody>{appointments.map(item=><tr key={item.id}><td>{new Intl.DateTimeFormat('fa-IR',{timeZone:item.timeZone,hour:'2-digit',minute:'2-digit'}).format(new Date(item.startsAt))}</td><td><b>{patientNames[item.id]||item.referenceCode}</b><small dir="ltr">{item.phone}</small></td><td><b>{item.practitionerName}</b><small>{item.serviceName}</small><small>{insuranceSummary(item.insurance)}</small></td><td><span className={'status-pill '+item.status}>{appointmentLabels[item.status]}</span></td><td><details className="row-action-menu"><summary aria-label="عملیات نوبت">•••</summary><div>{item.actions.map(action=><button className="button secondary" disabled={busy} key={action} onClick={()=>transition(item,action)}>{appointmentLabels[action]}</button>)}{role==='doctor'&&['confirmed','arrived','completed'].includes(item.status)&&<Link href={`/workspace/clinics/${clinicId}/clinical`}>باز کردن پرونده‌های مجاز</Link>}</div></details></td></tr>)}</tbody></table></div>:<p className="empty-state">نوبتی برای این روز در محدودهٔ دسترسی شما ثبت نشده است.</p>}<p role="status" aria-live="polite">{message}</p></section>;
}
