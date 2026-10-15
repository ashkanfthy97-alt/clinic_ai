import Link from "next/link";
import { notFound } from "next/navigation";
import { requireClinicMembership } from "@/lib/auth/authorization";
import { getClinicForMember } from "@/lib/tenancy/queries";
import { getClinicPatient } from "@/lib/dental/patients";
export default async function PatientRecordLayout({ children, params }: { children: React.ReactNode; params: Promise<{ clinicId: string; patientId: string }> }) {
  const { clinicId, patientId } = await params, scope = await requireClinicMembership(clinicId, ["doctor", "receptionist"]), patient = await getClinicPatient(scope, patientId); if (!patient) notFound();
  const clinic = await getClinicForMember(scope), dental = clinic?.treatmentCategory === "دندان‌پزشکی";
  const base = `/workspace/clinics/${clinicId}/patients/${patientId}`;
  return <section className="wrap page-section"><Link href={`/workspace/clinics/${clinicId}/patients`}>← فهرست بیماران</Link><header className="entry-card"><p className="eyebrow">{patient.code} · {patient.status === "active" ? "فعال" : "غیرفعال"}</p><h1>{patient.profile.firstName} {patient.profile.lastName}</h1><p>{patient.profile.phone} · {patient.profile.email}</p>{patient.profile.alerts && <p role="note">⚠ {patient.profile.alerts}</p>}<nav className="dashboard-toolbar" aria-label="بخش‌های پرونده بیمار"><Link href={base}>اطلاعات بیمار</Link>{scope.role === "doctor" && dental && <Link href={`${base}/chart`}>چارت دندان</Link>}<Link href={`${base}/appointments`}>نوبت‌ها</Link>{scope.role === "doctor" && dental && <Link href={`${base}/treatments`}>درمان‌ها</Link>}</nav></header>{children}</section>;
}
