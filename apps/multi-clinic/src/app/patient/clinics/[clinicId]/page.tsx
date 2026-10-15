import { isUuid } from "@/lib/http";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import { appointments, clinics, clinicPractitioners } from "@/db/schema";
import { patientSessionCookieName, resolvePatientSession } from "@/lib/patients/session";
import { ClinicAssistantLauncher } from "@/components/dental/assistant-launcher";
import { PatientDentalChart } from "@/components/dental/patient-chart";
import { SpecialtyRecordsPanel } from "@/components/specialty-records-panel";
import Link from "next/link";
import styles from "@/components/supplementary-design.module.css";
import { UiIcon } from "@/components/ui-icon";
export const dynamic = "force-dynamic";
export default async function PatientClinicPage({ params }: { params: Promise<{ clinicId: string }> }) {
  const { clinicId } = await params, token = (await cookies()).get(patientSessionCookieName())?.value, patient = token ? await resolvePatientSession(token) : null; if (!patient) redirect("/patient"); if (!isUuid(clinicId)) notFound();
  const visits = await db.select({ appointmentId: appointments.id, startsAt: appointments.startsAt, referenceCode: appointments.referenceCode, specialty: clinicPractitioners.specialty, doctor: clinicPractitioners.displayName, clinicName: clinics.name }).from(appointments).innerJoin(clinics, eq(clinics.id, appointments.clinicId)).innerJoin(clinicPractitioners, and(eq(clinicPractitioners.id, appointments.practitionerId), eq(clinicPractitioners.clinicId, appointments.clinicId))).where(and(eq(appointments.clinicId, clinicId), eq(appointments.patientId, patient.id), inArray(appointments.status, ["confirmed", "arrived", "completed", "no_show"]))).orderBy(desc(appointments.startsAt)).limit(100);
  if (!visits.length) notFound(); const latest = visits[0];
  return <section className={styles.page}><ClinicAssistantLauncher clinicId={clinicId} role="patient" /><Link href="/patient">← فضای بیمار</Link><div className={styles.welcome}><p className="eyebrow">پروندهٔ شخصی من</p><h1>{latest.clinicName}</h1><p>نوبت‌ها، چارت و سوابق خودتان را در این مطب مشاهده کنید.</p></div><Link className="button" href={`/patient/clinics/${clinicId}/calendar`}>تقویم هفتگی و رزرو نوبت</Link><section className={styles.panel}><h2 className={styles.infoTitle}><UiIcon name="calendar"/> نوبت‌های من در این مطب</h2><div className={styles.visits}>{visits.map((visit) => <article className={styles.visit} key={visit.appointmentId}><div><strong>{visit.doctor}</strong><p>{visit.startsAt.toLocaleString("fa-IR", { timeZone: "Asia/Tehran" })}</p></div><span className={styles.tag}>کد پیگیری: <b dir="ltr">{visit.referenceCode}</b></span></article>)}</div></section>{latest.specialty === "دندان‌پزشکی" && <PatientDentalChart clinicId={clinicId} appointmentId={latest.appointmentId} />}{["غربالگری", "فیزیوتراپی", "داخلی"].includes(latest.specialty) && <SpecialtyRecordsPanel clinicId={clinicId} specialty={latest.specialty as "غربالگری" | "فیزیوتراپی" | "داخلی"} readOnly />}</section>;
}
