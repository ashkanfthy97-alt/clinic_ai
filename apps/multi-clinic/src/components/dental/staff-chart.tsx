"use client";
import { useEffect, useState } from "react";
import { DentalOdontogram } from "./odontogram";
import { normalizeDentalChart, type DentalChartModel, type DentalToothRecord } from "@/lib/dental/chart-model";
import type { TreatmentItem } from "./treatments-panel";
export function StaffDentalChart(props: { clinicId: string; patientId: string; appointmentId: string }) { return <StaffDentalChartContent key={`${props.clinicId}:${props.patientId}:${props.appointmentId}`} {...props} />; }
function StaffDentalChartContent({ clinicId, patientId, appointmentId }: { clinicId: string; patientId: string; appointmentId: string }) {
  const [data, setData] = useState<{ chart: DentalChartModel; treatments: TreatmentItem[] } | null>(null), [message, setMessage] = useState("");
  const endpoint = `/api/clinics/${clinicId}/clinical/dental-chart`, query = new URLSearchParams({ patientId, appointmentId }).toString();
  useEffect(() => { let active = true;  void Promise.all([fetch(`${endpoint}?${query}`, { cache: "no-store" }), fetch(`/api/clinics/${clinicId}/clinical/treatments?${query}`, { cache: "no-store" })]).then(async ([chart, treatments]) => { if (!chart.ok || !treatments.ok) throw new Error(); return { chart: normalizeDentalChart((await chart.json()).chart ?? { teeth: [] }), treatments: (await treatments.json()).treatments as TreatmentItem[] }; }).then((result) => { if (active) setData(result); }).catch(() => { if (active) setMessage("دریافت چارت ممکن نشد؛ تخصص و نوبت را بررسی کنید."); }); return () => { active = false; }; }, [clinicId, endpoint, query]);
  async function save(record: DentalToothRecord) { const response = await fetch(endpoint, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ patientId, appointmentId, record }) }); if (!response.ok) throw new Error(); const chart = normalizeDentalChart((await response.json()).chart); setData((current) => current ? { ...current, chart } : null); }
  return data ? <DentalOdontogram chart={data.chart} treatments={data.treatments} onSave={save} /> : <p role="status">{message || "در حال دریافت چارت…"}</p>;
}
