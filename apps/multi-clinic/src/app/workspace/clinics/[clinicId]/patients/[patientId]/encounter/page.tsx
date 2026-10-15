import { notFound } from "next/navigation";
import { requireClinicMembership } from "@/lib/auth/authorization";
import { listDoctorClinicalAppointments } from "@/lib/clinical/records";
import { ClinicalEncounterPanel } from "@/components/clinical-encounter-panel";
import { SpecialtyRecordsPanel } from "@/components/specialty-records-panel";
import { isSupportedSpecialty } from "@/lib/clinical/specialty-model";

export const dynamic = "force-dynamic";
export default async function EncounterPage({ params, searchParams }: {
  params: Promise<{ clinicId: string; patientId: string }>;
  searchParams: Promise<{ appointment?: string }>;
}) {
  const { clinicId, patientId } = await params;
  const query = await searchParams;
  const scope = await requireClinicMembership(clinicId, ["doctor"]);
  const visits = await listDoctorClinicalAppointments(scope, { patientId, appointmentId: query.appointment });
  const visit = visits.find(row => row.patientId === patientId && row.appointmentId === query.appointment);
  if (!visit) notFound();
  return <section className="wrap page-section">
    <h1>پروندهٔ مراجعه</h1>
    <p>{visit.startsAt.toLocaleString("fa-IR", { timeZone: "Asia/Tehran" })} · {visit.specialty}</p>
    {isSupportedSpecialty(visit.specialty) && <SpecialtyRecordsPanel clinicId={clinicId} patientId={patientId} appointmentId={visit.appointmentId} specialty={visit.specialty} />}
    <ClinicalEncounterPanel clinicId={clinicId} patientId={patientId} appointmentId={visit.appointmentId} specialty={visit.specialty} />
  </section>;
}
