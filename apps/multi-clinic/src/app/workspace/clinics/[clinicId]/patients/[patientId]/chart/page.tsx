import { requireClinicMembership } from "@/lib/auth/authorization";
import { listDoctorClinicalAppointments } from "@/lib/clinical/records";
import { StaffDentalChart } from "@/components/dental/staff-chart";
export const dynamic = "force-dynamic";
export default async function PatientChartPage({ params, searchParams }: { params: Promise<{ clinicId: string; patientId: string }>; searchParams: Promise<{ appointment?: string }> }) {
  const { clinicId, patientId } = await params, query = await searchParams, scope = await requireClinicMembership(clinicId, ["doctor"]), visits = (await listDoctorClinicalAppointments(scope, { patientId, appointmentId: query.appointment })).filter((visit) => visit.patientId === patientId && visit.specialty === "دندان‌پزشکی"), selected = query.appointment ? visits.find((visit) => visit.appointmentId === query.appointment) : visits[0];
  return <section><h2>چارت دندان‌پزشکی</h2>{selected ? <><form><label>نوبت هدف<select name="appointment" defaultValue={selected.appointmentId}>{visits.map((visit) => <option key={visit.appointmentId} value={visit.appointmentId}>{visit.startsAt.toLocaleString("fa-IR", { timeZone: "Asia/Tehran" })} · {visit.referenceCode}</option>)}</select></label><button className="button secondary">انتخاب مراجعه</button></form><StaffDentalChart key={selected.appointmentId} clinicId={clinicId} patientId={patientId} appointmentId={selected.appointmentId} /></> : <p>چارت فقط برای نوبت مجاز دندان‌پزشکی در دسترس است.</p>}</section>;
}
