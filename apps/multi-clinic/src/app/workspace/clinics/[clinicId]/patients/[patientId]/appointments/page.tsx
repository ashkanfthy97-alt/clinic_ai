import { getPublicBookingCatalog } from "@/lib/tenancy/public";
import { StaffBooking } from "@/components/dental/staff-booking";
import Link from "next/link";
import { requireClinicMembership } from "@/lib/auth/authorization";
import { clinicDentalDashboard } from "@/lib/dental/patients";
const labels: Record<string, string> = { pending_confirmation: "در انتظار تأیید", confirmed: "تأییدشده", arrived: "مراجعه کرده", completed: "انجام‌شده", cancelled_by_patient: "لغو بیمار", cancelled_by_clinic: "لغو مطب", expired: "منقضی", no_show: "عدم حضور" };
export const dynamic = "force-dynamic";
export default async function PatientAppointmentsPage({ params }: { params: Promise<{ clinicId: string; patientId: string }> }) {
  const { clinicId, patientId } = await params, scope = await requireClinicMembership(clinicId, ["doctor", "receptionist"]), visits = await clinicDentalDashboard(scope, { patientId });
  const catalog = await getPublicBookingCatalog(clinicId);
  return <><StaffBooking clinicId={clinicId} patientId={patientId} combinations={catalog.combinations} /><section className="entry-card"><h2>نوبت‌های بیمار</h2><Link className="button secondary" href={`/workspace/clinics/${clinicId}/appointments`}>ثبت و مدیریت نوبت</Link>{visits.map((visit) => <article className="entry-card" key={visit.appointmentId}><p>{new Date(visit.startsAt).toLocaleString("fa-IR", { timeZone: "Asia/Tehran" })} · {visit.dentistName}</p><p>{labels[visit.status]} · {visit.referenceCode}</p></article>)}{!visits.length && <p>نوبتی ثبت نشده است.</p>}</section></>;
}
