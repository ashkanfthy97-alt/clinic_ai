import { redirect } from "next/navigation";
import { getPageUser } from "@/lib/auth/page-user";
import { AuthorizationError, requireClinicMembership } from "@/lib/auth/authorization";
import { listDoctorClinicalAppointments } from "@/lib/clinical/records";
import { ApiForm } from "@/components/api-form";
import { AssistantPanel } from "@/components/assistant-panel";

export const dynamic = "force-dynamic";
export default async function ClinicalWorkspacePage({ params }: { params: Promise<{ clinicId: string }> }) {
  const user = await getPageUser();
  if (!user) redirect("/login");
  const { clinicId } = await params;
  let encounters;
  try {
    const scope = await requireClinicMembership(clinicId, ["doctor"]);
    encounters = await listDoctorClinicalAppointments(scope);
  } catch (error) {
    if (error instanceof AuthorizationError) redirect("/access-denied");
    throw new Error("Clinical workspace unavailable");
  }
  return <section className="wrap page-section">
      <h1>پرونده‌های درمانی مجاز</h1>
      <p>فقط نوبت‌هایی که به پزشک و کلینیک شما متصل‌اند نمایش داده می‌شوند. یادداشت‌ها رمزگذاری می‌شوند و رویداد ممیزی محتوای آن‌ها را نگه نمی‌دارد.</p>
      {encounters.length ? <div className="card-grid">{encounters.map((encounter) => <article className="entry-card" key={encounter.appointmentId}>
        <h2>نوبت {encounter.referenceCode}</h2>
        <p>{encounter.startsAt.toLocaleString("fa-IR", { timeZone: "Asia/Tehran" })} · {encounter.status === "completed" ? "تکمیل‌شده" : encounter.status === "arrived" ? "مراجعه کرده" : "تأییدشده"}</p>
        <AssistantPanel clinicId={clinicId} role="doctor" patientId={encounter.patientId} />
        <ApiForm endpoint={`/api/clinics/${clinicId}/clinical/notes`} submitLabel="ثبت یادداشت درمانی" successMessage="یادداشت رمزگذاری شد و ثبت شد." fixedValues={{ patientId: encounter.patientId, appointmentId: encounter.appointmentId, specialty: encounter.specialty }} fields={[{ name: "body", label: "یادداشت درمانی", type: "textarea", required: true, minLength: 1, maxLength: 12000 }]} />
      </article>)}</div> : <div className="empty-state"><h2>نوبت مجازی برای پرونده وجود ندارد</h2><p>پرونده تنها برای مراجعهٔ ثبت‌شده در کلینیک و پزشک مربوطه در دسترس است.</p></div>}
    </section>;
}
