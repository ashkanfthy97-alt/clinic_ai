import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";

import { AppointmentStatusBadge } from "@/components/domain/appointment-status-badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { longDate, timeRange } from "@/lib/format";
import { clinicWeekDays, clinicWeekRange, parseClinicDateTimeLocal, shiftClinicDate, toClinicDateTimeLocal } from "@/lib/clinic-time";
import { t } from "@/lib/i18n";
import { createAppointmentQueries } from "@/lib/queries/appointments";
import { getAvailableSlotsForDoctor } from "@/lib/queries/availability";
import { getCalendarDentists } from "@/lib/queries/dashboard";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: t.nav.appointments };

type SearchParams = Promise<{ week?: string | string[]; dentist?: string | string[] }>;

export default async function AppointmentsPage({ searchParams }: { searchParams: SearchParams }) {
  const session = await getSession();
  if (!session) redirect("/login");

  const params = await searchParams;
  const requestedWeek = first(params.week);
  const requestedDate = requestedWeek && /^\d{4}-\d{2}-\d{2}$/.test(requestedWeek)
    ? parseClinicDateTimeLocal(`${requestedWeek}T12:00`)
    : null;
  const { start, end } = clinicWeekRange(requestedDate ?? new Date());
  const days = clinicWeekDays(start);
  const weekKey = toClinicDateTimeLocal(start).slice(0, 10);
  const todayKey = toClinicDateTimeLocal(new Date()).slice(0, 10);

  const dentists = session.role === "receptionist" ? await getCalendarDentists() : [];
  const requestedDentistId = parseId(first(params.dentist));
  const selectedDentist = dentists.find(({ id }) => id === requestedDentistId);
  const dentistScope = session.role === "doctor" ? session.userId : selectedDentist?.id;
  const appointments = await createAppointmentQueries().calendarWeek(start, end, dentistScope);
  const availableDentists = session.role === "doctor"
    ? [{ id: session.userId, fullName: session.fullName, calendarColor: null }]
    : selectedDentist ? [selectedDentist] : dentists;
  const availability = await Promise.all(availableDentists.map(async (dentist) => ({
    dentist,
    slots: await getAvailableSlotsForDoctor(dentist.id, start, end, session.clinicId),
  })));
  const slotsByDay = new Map(days.map((date) => [toClinicDateTimeLocal(date).slice(0, 10), [] as { startAt: Date; endAt: Date; dentistName: string }[]]));
  for (const item of availability) {
    for (const slot of item.slots) {
      slotsByDay.get(toClinicDateTimeLocal(slot.startAt).slice(0, 10))?.push({ ...slot, dentistName: item.dentist.fullName });
    }
  }

  const grouped = new Map(days.map((date) => [
    toClinicDateTimeLocal(date).slice(0, 10),
    [] as typeof appointments,
  ]));
  for (const appointment of appointments) {
    const key = toClinicDateTimeLocal(appointment.startAt).slice(0, 10);
    grouped.get(key)?.push(appointment);
  }

  function hrefFor(date: Date) {
    const query = new URLSearchParams({ week: toClinicDateTimeLocal(date).slice(0, 10) });
    if (selectedDentist) query.set("dentist", String(selectedDentist.id));
    return `/appointments?${query.toString()}`;
  }

  const weekEnd = shiftClinicDate(start, 6);

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-meta font-medium text-primary">{longDate(days[0])} — {longDate(weekEnd)}</p>
          <h1 className="mt-1 text-h1 text-ink">{t.calendar.title}</h1>
          <p className="mt-1 text-[15px] leading-7 text-muted">{t.calendar.description}</p>
        </div>
        {session.role === "receptionist" ? (
          <form method="get" action="/appointments" className="flex w-full flex-wrap items-end gap-2 sm:w-auto">
            <input type="hidden" name="week" value={weekKey} />
            <div className="min-w-52 flex-1 sm:flex-none">
              <label htmlFor="calendar-dentist" className="mb-1.5 block text-meta font-medium text-muted">{t.calendar.dentistFilter}</label>
              <Select id="calendar-dentist" name="dentist" defaultValue={selectedDentist ? String(selectedDentist.id) : ""}>
                <option value="">{t.calendar.allDentists}</option>
                {dentists.map((dentist) => <option key={dentist.id} value={dentist.id}>{dentist.fullName}</option>)}
              </Select>
            </div>
            <Button type="submit" variant="secondary">{t.calendar.applyFilter}</Button>
          </form>
        ) : null}
      </header>

      <nav aria-label={t.calendar.title} className="flex flex-wrap items-center gap-2">
        <ButtonLink href={hrefFor(shiftClinicDate(start, -7))} variant="secondary" size="sm">‹ {t.calendar.previousWeek}</ButtonLink>
        <ButtonLink href={hrefFor(new Date())} variant="secondary" size="sm">{t.calendar.thisWeek}</ButtonLink>
        <ButtonLink href={hrefFor(shiftClinicDate(start, 7))} variant="secondary" size="sm">{t.calendar.nextWeek} ›</ButtonLink>
      </nav>

      <section aria-label={t.calendar.title} className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-7">
        {days.map((date) => {
          const key = toClinicDateTimeLocal(date).slice(0, 10);
          const dayAppointments = grouped.get(key) ?? [];
          const daySlots = slotsByDay.get(key) ?? [];
          const isToday = key === todayKey;
          const weekday = date.toLocaleDateString("fa-IR", { weekday: "long", timeZone: "Asia/Tehran" });
          const dayLabel = date.toLocaleDateString("fa-IR", {
            day: "numeric",
            month: "long",
            calendar: "persian",
            numberingSystem: "arabext",
            timeZone: "Asia/Tehran",
          });

          return (
            <Card key={key} aria-labelledby={`calendar-day-${key}`} className={isToday ? "border-primary/35 bg-primary-tint/20" : ""}>
              <CardHeader className="items-start px-4 pb-2 pt-4">
                <div className="min-w-0">
                  <p className="text-meta font-medium text-muted">{weekday}</p>
                  <CardTitle id={`calendar-day-${key}`} className="mt-0.5 text-body-lg">{dayLabel}</CardTitle>
                </div>
                <div className="flex flex-col items-end gap-1">
                  {isToday ? <span className="rounded-full bg-primary-tint px-2 py-0.5 text-caption font-medium text-primary">{t.calendar.today}</span> : null}
                  <span className="nums text-caption text-faint">{t.calendar.appointmentCount(dayAppointments.length)}</span>
                </div>
              </CardHeader>
              <CardBody className="space-y-2 px-3 pb-3 pt-1">
                {dayAppointments.length ? dayAppointments.map((appointment) => {
                    const patientName = `${appointment.patient.firstName} ${appointment.patient.lastName}`;
                    const details = [patientName, appointment.patient.code, appointment.reason, appointment.dentist.fullName]
                      .filter(Boolean)
                      .join(" · ");

                    return (
                      <Link
                        key={appointment.id}
                        href={`/patients/${appointment.patientId}`}
                        aria-label={`${t.calendar.openPatient}: ${patientName}`}
                        title={details}
                        className="block rounded-xl border border-hairline bg-surface p-3 transition-colors hover:border-primary/30 hover:bg-primary-tint/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:p-2.5 2xl:p-2"
                      >
                        <div className="flex min-w-0 flex-wrap items-center justify-between gap-1.5 2xl:flex-nowrap">
                          <time dir="ltr" dateTime={appointment.startAt.toISOString()} className="nums min-w-0 whitespace-nowrap text-meta font-semibold text-ink lg:text-caption 2xl:text-[11px]">
                            {timeRange(appointment.startAt, appointment.endAt)}
                          </time>
                          <span className="lg:hidden">
                            <AppointmentStatusBadge status={appointment.status} className="px-2 lg:px-1.5 lg:text-[11px]" />
                          </span>
                          <span className="hidden lg:inline-flex">
                            <AppointmentStatusBadge status={appointment.status} compact />
                          </span>
                        </div>

                        <div className="mt-1 flex min-w-0 items-baseline gap-1.5">
                          <p className="min-w-0 flex-1 truncate text-body font-semibold text-ink lg:text-meta 2xl:text-[12px]" title={patientName}>
                            <bdi dir="auto">{patientName}</bdi>
                          </p>
                          <span dir="ltr" className="nums shrink-0 text-[10px] text-faint 2xl:text-[9px]">
                            {appointment.patient.code}
                          </span>
                        </div>

                        {(appointment.reason || session.role === "receptionist") ? (
                          <div className="mt-1 flex min-w-0 items-center gap-2 text-caption text-muted 2xl:gap-1">
                            {appointment.reason ? (
                              <span dir="auto" className="min-w-0 flex-1 truncate" title={appointment.reason}>
                                {appointment.reason}
                              </span>
                            ) : null}
                            {session.role === "receptionist" ? (
                              <span className="flex min-w-0 shrink items-center gap-1 text-faint" title={appointment.dentist.fullName}>
                                {appointment.dentist.calendarColor ? (
                                  <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: appointment.dentist.calendarColor }} />
                                ) : null}
                                <span className="truncate">{appointment.dentist.fullName}</span>
                              </span>
                            ) : null}
                          </div>
                        ) : null}
                      </Link>
                    );
                  }) : daySlots.length === 0 ? (
                  <p className="rounded-xl bg-sunken/60 px-3 py-4 text-center text-meta text-muted">{t.calendar.noAppointments}</p>
                ) : null}
                {daySlots.length ? (
                  <div className="space-y-2 border-t border-hairline pt-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-meta font-semibold text-primary">{t.calendar.availableTimes}</p>
                      <span className="text-caption text-muted">{t.calendar.availableSlotCount(daySlots.length)}</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {daySlots.map((slot) => (
                        <span key={`${slot.dentistName}-${slot.startAt.toISOString()}`} className="inline-flex items-center gap-1 rounded-lg border border-primary/20 bg-primary-tint/30 px-2 py-1 text-caption text-ink">
                          <time dir="ltr" className="nums font-medium">{timeRange(slot.startAt, slot.endAt)}</time>
                          {session.role === "receptionist" && selectedDentist === undefined ? <span className="text-faint">· {slot.dentistName}</span> : null}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}
              </CardBody>
            </Card>
          );
        })}
      </section>
    </div>
  );
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function parseId(value: string | undefined): number | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}
