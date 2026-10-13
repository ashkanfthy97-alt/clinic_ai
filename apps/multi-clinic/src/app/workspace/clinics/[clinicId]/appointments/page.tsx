import { redirect } from "next/navigation";
import { requireClinicMembership, AuthorizationError } from "@/lib/auth/authorization";
import { staffAppointmentRoles } from "@/lib/appointments/staff";
import { tehranDate } from "@/lib/appointments/booking";
import { StaffAppointments } from "@/components/staff-appointments";
import { getPageUser } from "@/lib/auth/page-user";
export const dynamic = "force-dynamic";
export default async function StaffAppointmentsPage({ params }: { params: Promise<{ clinicId: string }> }) {
  if (!(await getPageUser())) redirect("/login");
  const { clinicId } = await params;
  let scope;
  try { scope = await requireClinicMembership(clinicId, staffAppointmentRoles); } catch (error) { if (error instanceof AuthorizationError) redirect("/access-denied"); throw new Error("Appointments unavailable"); }
  return <section className="wrap page-section"><h1>برنامهٔ روزانه و وضعیت نوبت‌ها</h1><p>نوبت در انتظار را تأیید کنید، حضور یا عدم مراجعه را ثبت کنید و در صورت نیاز لغو کنید. تکمیل درمان فقط برای پزشک همان نوبت مجاز است.</p><StaffAppointments clinicId={clinicId} initialDate={tehranDate(new Date())} role={scope.role} /></section>;
}
