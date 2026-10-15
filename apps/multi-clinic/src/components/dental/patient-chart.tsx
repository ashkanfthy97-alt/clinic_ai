"use client";
import { useEffect, useState } from "react";
import { DentalOdontogram } from "./odontogram";
import { DentalTreatmentsPanel, type TreatmentItem } from "./treatments-panel";
import { normalizeDentalChart, type DentalChartModel } from "@/lib/dental/chart-model";
export function PatientDentalChart(props: { clinicId: string; appointmentId: string }) { return <PatientDentalChartContent key={`${props.clinicId}:${props.appointmentId}`} {...props} />; }
function PatientDentalChartContent({ clinicId, appointmentId }: { clinicId: string; appointmentId: string }) {
  const [data, setData] = useState<{ chart: DentalChartModel; treatments: TreatmentItem[] } | null>(null), [error, setError] = useState("");
  useEffect(() => { let active = true;  void fetch(`/api/patient/clinical/dental-chart?${new URLSearchParams({ clinicId, appointmentId })}`, { cache: "no-store" }).then(async (response) => { if (!response.ok) throw new Error(); return response.json(); }).then((result) => { if (active) setData({ chart: normalizeDentalChart(result.chart ?? { teeth: [] }), treatments: result.treatments }); }).catch(() => { if (active) setError("دریافت چارت شخصی ممکن نشد."); }); return () => { active = false; }; }, [clinicId, appointmentId]);
  return error ? <p role="alert">{error}</p> : data ? <><DentalOdontogram chart={data.chart} treatments={data.treatments} readOnly /><DentalTreatmentsPanel clinicId={clinicId} appointmentId={appointmentId} initialTreatments={data.treatments} readOnly /></> : <p>در حال دریافت چارت شخصی…</p>;
}
