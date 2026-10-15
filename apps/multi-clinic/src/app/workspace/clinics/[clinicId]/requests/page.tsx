import { redirect } from "next/navigation";
import { AppointmentRequestManager } from "@/components/appointment-request-manager";
import { AuthorizationError, requireClinicMembership } from "@/lib/auth/authorization";
import { listClinicOperations } from "@/lib/clinics/operations";
export const dynamic = "force-dynamic";
export default async function RequestsPage({ params }: { params: Promise<{ clinicId: string }> }) {
  const { clinicId } = await params;
  let data;
  try {
    const scope = await requireClinicMembership(clinicId, ["owner", "manager", "doctor", "receptionist"]);
    data = await listClinicOperations(scope);
  } catch (error) { if (error instanceof AuthorizationError) redirect("/access-denied"); throw error; }
  return <section className="wrap page-section"><p className="eyebrow">فضای پذیرش</p><h1>درخواست‌های تماس</h1><p>درخواست‌ها نوبت قطعی نیستند. هر زمان پیشنهادی پس از پذیرش بیمار به نوبت تبدیل می‌شود.</p><AppointmentRequestManager clinicId={clinicId} services={data.services.filter((x) => x.status === "published").map((x) => ({ id: x.id, name: x.name }))} practitioners={data.practitioners.filter((x) => x.active && x.credentialVerified).map((x) => ({ id: x.id, name: x.displayName }))} /></section>;
}
