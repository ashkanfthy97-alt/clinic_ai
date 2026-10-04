import { notFound, redirect } from "next/navigation";

import { getPatientDentalChart, getPatientProfile } from "@/lib/queries/patients";
import { canEditDentalChart } from "@/lib/dental-chart-access";
import { getSession } from "@/lib/session";
import { Odontogram } from "./odontogram";

export default async function PatientChartPage({ params }: { params: Promise<{ patientId: string }> }) {
  const { patientId: rawId } = await params;
  const patientId = Number(rawId);
  if (!Number.isSafeInteger(patientId) || patientId <= 0) notFound();

  const [patient, data, session] = await Promise.all([
    getPatientProfile(patientId),
    getPatientDentalChart(patientId),
    getSession(),
  ]);
  if (!patient) notFound();
  if (!session) redirect("/login");

  return <Odontogram patientId={patientId} data={data} canEdit={canEditDentalChart(session.role)} />;
}
