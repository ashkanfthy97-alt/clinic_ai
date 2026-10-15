import { PortalInvite } from "@/components/dental/portal-invite";
import { notFound } from "next/navigation";
import { requireClinicMembership } from "@/lib/auth/authorization";
import { getClinicPatient, clinicDentalDashboard } from "@/lib/dental/patients";
import { PatientProfileForm } from "@/components/dental/patient-directory";
import { ClinicalEncounterPanel } from "@/components/clinical-encounter-panel";
export const dynamic = "force-dynamic";
export default async function PatientProfilePage({ params, searchParams }: { params: Promise<{ clinicId: string; patientId: string }>; searchParams: Promise<{ appointment?: string }> }) {
  const { clinicId, patientId } = await params, scope = await requireClinicMembership(clinicId, ["doctor", "receptionist"]), patient = await getClinicPatient(scope, patientId);
  if (!patient) notFound();
  const query = await searchParams;
  const visits = await clinicDentalDashboard(scope, { patientId }), authorized = visits.filter((row) => ["confirmed", "arrived", "completed"].includes(row.status));
  const selected = query.appointment ? authorized.find(row => row.appointmentId === query.appointment) : authorized[0];
  if (query.appointment && !selected) notFound();
  return <><PortalInvite clinicId={clinicId} patientId={patientId} /><section className="entry-card"><h2>اطلاعات شخصی و سابقه</h2><PatientProfileForm clinicId={clinicId} patientId={patientId} initial={patient.profile} appointmentId={selected?.appointmentId} doctor={scope.role === "doctor"} /></section><section className="entry-card"><h2>آخرین مراجعات</h2>{visits.slice(0, 3).map((visit) => <p key={visit.appointmentId}>{new Date(visit.startsAt).toLocaleString("fa-IR", { timeZone: "Asia/Tehran" })} · {visit.dentistName} · {visit.referenceCode}</p>)}{!visits.length && <p>هنوز نوبتی ثبت نشده است.</p>}</section>{scope.role === "doctor" && <section><h2>یادداشت‌های درمانی</h2>{authorized.map((visit) => <details className="entry-card" key={visit.appointmentId}><summary>مراجعهٔ {new Date(visit.startsAt).toLocaleString("fa-IR", { timeZone: "Asia/Tehran" })}</summary><ClinicalEncounterPanel clinicId={clinicId} patientId={patientId} appointmentId={visit.appointmentId} specialty={visit.specialty} /></details>)}</section>}</>;
}
