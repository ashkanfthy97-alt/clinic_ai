import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { longDate, timeRange } from "@/lib/format";
import { clinicWeekDays, clinicWeekRange, parseClinicDateTimeLocal, shiftClinicDate, toClinicDateTimeLocal } from "@/lib/clinic-time";
import { getAvailableSlotsForDoctor } from "@/lib/queries/availability";
import { getCalendarDentists } from "@/lib/queries/dashboard";
import { getPatientBusySlotsForDoctor } from "@/lib/queries/patient-portal";
import { t } from "@/lib/i18n";
import { PatientBookingButton } from "../patient-booking-button";
import { requirePatientSession } from "@/lib/patient-session";

export const metadata: Metadata = { title: t.portal.calendar };
type SearchParams = Promise<{ week?: string | string[]; dentist?: string | string[] }>;

export default async function PatientCalendarPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const patientSession = await requirePatientSession();
  const requestedWeek = first(params.week);
  const requestedDate = requestedWeek && /^\d{4}-\d{2}-\d{2}$/.test(requestedWeek) ? parseClinicDateTimeLocal(`${requestedWeek}T12:00`) : null;
  const { start, end } = clinicWeekRange(requestedDate ?? new Date());
  const days = clinicWeekDays(start);
  const allDentists = await getCalendarDentists();
  const requestedDentist = Number(first(params.dentist));
  const selectedDentist = allDentists.find((dentist) => dentist.id === requestedDentist);
  const dentists = selectedDentist ? [selectedDentist] : allDentists;
  const calendars = await Promise.all(dentists.map(async (dentist) => {
    const [available, reserved] = await Promise.all([
      getAvailableSlotsForDoctor(dentist.id, start, end, patientSession.clinicId),
      getPatientBusySlotsForDoctor(dentist.id, start, end),
    ]);
    return { dentist, available, reserved };
  }));
  const weekLabel = `${longDate(start)} – ${longDate(shiftClinicDate(end, -1))}`;
  const hrefFor = (date: Date) => {
    const query = new URLSearchParams({ week: toClinicDateTimeLocal(date).slice(0, 10) });
    if (selectedDentist) query.set("dentist", String(selectedDentist.id));
    return `/portal/calendar?${query}`;
  };

  return (
    <>
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div><h1 className="text-h1 text-ink">{t.portal.calendar}</h1><p className="mt-1 text-meta text-muted">{weekLabel} · {t.portal.privacyNotice}</p></div>
        <form method="get" className="flex items-end gap-2">
          <input type="hidden" name="week" value={toClinicDateTimeLocal(start).slice(0, 10)} />
          <div className="min-w-48 space-y-1"><label htmlFor="portal-dentist" className="text-caption text-muted">{t.appointment.dentist}</label>
            <Select id="portal-dentist" name="dentist" defaultValue={selectedDentist ? String(selectedDentist.id) : ""}>
              <option value="">{t.calendar.allDentists}</option>{allDentists.map((dentist) => <option key={dentist.id} value={dentist.id}>{dentist.fullName}</option>)}
            </Select>
          </div>
          <button type="submit" className="h-11 rounded-[10px] border border-hairline bg-surface px-4 text-meta font-medium text-ink">{t.calendar.applyFilter}</button>
        </form>
      </header>
      <nav aria-label={t.portal.calendar} className="flex flex-wrap gap-2">
        <ButtonLink href={hrefFor(shiftClinicDate(start, -7))} variant="secondary" size="sm">‹ {t.calendar.previousWeek}</ButtonLink>
        <ButtonLink href={hrefFor(new Date())} variant="secondary" size="sm">{t.calendar.thisWeek}</ButtonLink>
        <ButtonLink href={hrefFor(shiftClinicDate(start, 7))} variant="secondary" size="sm">{t.calendar.nextWeek} ›</ButtonLink>
      </nav>
      {calendars.length ? calendars.map(({ dentist, available, reserved }) => (
        <section key={dentist.id} aria-labelledby={`doctor-${dentist.id}`} className="space-y-3">
          <h2 id={`doctor-${dentist.id}`} className="text-h3 text-ink">{dentist.fullName}</h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {days.map((day) => {
              const key = toClinicDateTimeLocal(day).slice(0, 10);
              const dayAvailable = available.filter((slot) => toClinicDateTimeLocal(slot.startAt).slice(0, 10) === key);
              const dayReserved = reserved.filter((slot) => toClinicDateTimeLocal(slot.startAt).slice(0, 10) === key);
              return <Card key={key}>
                <CardHeader><CardTitle className="text-body">{longDate(day)}</CardTitle></CardHeader>
                <CardBody className="space-y-2">
                  {dayReserved.map((slot) => <p key={`reserved-${slot.startAt.toISOString()}`} className="rounded-lg bg-sunken px-3 py-2 text-meta text-muted"><span className="me-2 rounded-full bg-muted/10 px-2 py-0.5 text-caption">{t.portal.reserved}</span><time dir="ltr" className="nums">{timeRange(slot.startAt, slot.endAt)}</time></p>)}
                  {dayAvailable.map((slot) => <PatientBookingButton key={`available-${slot.startAt.toISOString()}`} dentistId={dentist.id} slotStart={toClinicDateTimeLocal(slot.startAt)} label={timeRange(slot.startAt, slot.endAt)} />)}
                  {!dayReserved.length && !dayAvailable.length ? <p className="text-caption text-muted">{t.calendar.noAppointments}</p> : null}
                </CardBody>
              </Card>;
            })}
          </div>
        </section>
      )) : <Card><CardBody className="py-6 text-meta text-muted">{t.portal.noDoctors}</CardBody></Card>}
      <div className="flex flex-wrap gap-4 text-caption text-muted"><span><i aria-hidden="true" className="me-1 inline-block size-2.5 rounded-full bg-primary" />{t.portal.available}</span><span><i aria-hidden="true" className="me-1 inline-block size-2.5 rounded-full bg-muted" />{t.portal.reserved}</span></div>
    </>
  );
}

function first(value: string | string[] | undefined) { return Array.isArray(value) ? value[0] : value; }
