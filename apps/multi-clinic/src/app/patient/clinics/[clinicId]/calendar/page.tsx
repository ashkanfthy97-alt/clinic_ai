import { clinicWeekRange, clinicWeekDays } from "@/lib/dental/time";
import Link from "next/link";
import { isUuid } from "@/lib/http";
import { cookies } from "next/headers";
import { redirect, notFound } from "next/navigation";
import { and, eq, gte, lt, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import { appointments, clinics } from "@/db/schema";
import { patientSessionCookieName, resolvePatientSession } from "@/lib/patients/session";
import { getPublicBookingCatalog } from "@/lib/tenancy/public";
import { generateBookableSlots } from "@/lib/availability/generate";
import { BookingFlow } from "@/components/booking-flow";
export const dynamic = "force-dynamic";
export default async function OwnClinicCalendar({ params, searchParams }: { params: Promise<{ clinicId: string }>; searchParams: Promise<{ week?: string; combination?: string }> }) {
  const { clinicId } = await params, query = await searchParams, token = (await cookies()).get(patientSessionCookieName())?.value, patient = token ? await resolvePatientSession(token) : null; if (!patient) redirect("/patient"); if (!isUuid(clinicId)) notFound();
  const [clinic] = await db.select({ name: clinics.name }).from(clinics).where(and(eq(clinics.id, clinicId), eq(clinics.status, "active"), eq(clinics.profileStatus, "published"))).limit(1); if (!clinic) notFound();
  const catalog = await getPublicBookingCatalog(clinicId), choice = catalog.combinations.find((combo) => `${combo.branchId}:${combo.practitionerId}:${combo.serviceId}` === query.combination) ?? catalog.combinations[0];
  const parsed = query.week && /^\d{4}-\d{2}-\d{2}$/.test(query.week) ? new Date(`${query.week}T12:00:00+03:30`) : new Date(), range = clinicWeekRange(Number.isFinite(parsed.getTime()) ? parsed : new Date()), start = range.start;
  const end = range.end, days = clinicWeekDays(start), key = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran" }).format(date), time = (date: Date) => date.toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tehran" });
  const slots = choice ? await generateBookableSlots({ branchId: choice.branchId, practitionerId: choice.practitionerId, serviceId: choice.serviceId, from: start, through: end }) : [], reserved = choice ? await db.select({ startsAt: appointments.startsAt, endsAt: appointments.endsAt }).from(appointments).where(and(eq(appointments.clinicId, clinicId), eq(appointments.practitionerId, choice.practitionerId), gte(appointments.startsAt, start), lt(appointments.startsAt, end), inArray(appointments.status, ["pending_confirmation", "confirmed", "arrived"]))) : [];
  const href = (shift: number) => `?${new URLSearchParams({ week: key(new Date(start.getTime() + shift * 86400000)), ...(choice ? { combination: `${choice.branchId}:${choice.practitionerId}:${choice.serviceId}` } : {}) })}`;
  return <section className="wrap page-section"><Link href={`/patient/clinics/${clinicId}`}>← پروندهٔ من در مطب</Link><h1>تقویم نوبت‌های {clinic.name}</h1><p>زمان‌های رزرو‌شده بدون نام یا اطلاعات بیماران دیگر نمایش داده می‌شوند.</p><nav className="dashboard-toolbar"><Link className="button secondary" href={href(-7)}>هفتهٔ قبل</Link><Link className="button secondary" href={href(7)}>هفتهٔ بعد</Link></nav><form><input type="hidden" name="week" value={key(start)} /><label>پزشک و خدمت<select name="combination" defaultValue={choice ? `${choice.branchId}:${choice.practitionerId}:${choice.serviceId}` : ""}>{catalog.combinations.map((combo) => <option key={`${combo.branchId}:${combo.practitionerId}:${combo.serviceId}`} value={`${combo.branchId}:${combo.practitionerId}:${combo.serviceId}`}>{combo.practitionerName} · {combo.serviceName}</option>)}</select></label><button className="button secondary">اعمال فیلتر</button></form><div className="card-grid">{days.map((day) => <article className="entry-card" key={key(day)}><h2>{day.toLocaleDateString("fa-IR", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Tehran" })}</h2>{reserved.filter((slot) => key(slot.startsAt) === key(day)).map((slot) => <p key={slot.startsAt.toISOString()}>رزرو‌شده · {time(slot.startsAt)} — {time(slot.endsAt)}</p>)}{slots.filter((slot) => key(slot.start) === key(day)).map((slot) => <p key={slot.start.toISOString()}><a href="#booking">زمان آزاد · {time(slot.start)} — {time(slot.end)}</a></p>)}</article>)}</div><section id="booking"><h2>انتخاب زمان و رزرو</h2><BookingFlow clinicId={clinicId} branches={catalog.branches} combinations={catalog.combinations} /></section></section>;
}
