import Link from "next/link";
import { requireClinicMembership } from "@/lib/auth/authorization";
import { listClinicPatients } from "@/lib/dental/patients";
import { PatientDirectory } from "@/components/dental/patient-directory";
export const dynamic = "force-dynamic";
export default async function PatientsPage({ params, searchParams }: { params: Promise<{ clinicId: string }>; searchParams: Promise<{ page?: string; q?: string }> }) {
  const { clinicId } = await params, scope = await requireClinicMembership(clinicId, ["doctor", "receptionist"]);
  const query = await searchParams, page = /^\d{1,6}$/.test(query.page ?? "") ? Math.max(0, Number(query.page)) : 0, patients = await listClinicPatients(scope, { limit: 100, offset: page * 100, query: query.q });
  return <section className="wrap page-section"><p className="eyebrow">پرونده‌های این مطب</p><h1>بیماران</h1><PatientDirectory key={query.q ?? ""} clinicId={clinicId} patients={patients} doctor={scope.role === "doctor"} initialQuery={query.q ?? ""} /><nav className="dashboard-toolbar" aria-label="صفحه‌های بیماران">{page > 0 && <Link href={`?q=${encodeURIComponent(query.q ?? "")}&page=${page - 1}`}>صفحهٔ قبل</Link>}{patients.length === 100 && <Link href={`?q=${encodeURIComponent(query.q ?? "")}&page=${page + 1}`}>صفحهٔ بعد</Link>}</nav></section>;
}
