import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { getPatientSession } from "@/lib/patient-session";
import { getOwnPortalAppointments } from "@/lib/queries/patient-portal";
import { longDate, timeRange } from "@/lib/format";
import { t } from "@/lib/i18n";

export default async function PatientPortalHomePage() {
  const session = await getPatientSession();
  if (!session) return null;
  const appointments = await getOwnPortalAppointments(session.patientId);
  const upcoming = appointments.filter((item) => item.startAt > new Date() && (item.status === "scheduled" || item.status === "confirmed"));
  return (
    <>
      <header>
        <h1 className="text-h1 text-ink">{t.portal.home}، {session.fullName}</h1>
        <p className="mt-1 text-[15px] leading-7 text-muted">{t.portal.ownDataOnly}</p>
      </header>
      <section className="grid gap-4 sm:grid-cols-2">
        <Card><CardHeader><CardTitle>{t.portal.appointments}</CardTitle></CardHeader><CardBody>
          {upcoming.length ? <ul className="space-y-3">{upcoming.slice(0, 3).map((item) => (
            <li key={item.id} className="rounded-xl border border-hairline p-3">
              <p className="font-medium text-ink">{longDate(item.startAt)}</p>
              <p className="mt-1 text-meta text-muted">{timeRange(item.startAt, item.endAt)} · {item.dentistName}</p>
            </li>
          ))}</ul> : <p className="text-meta text-muted">{t.portal.noAppointments}</p>}
          <ButtonLink href="/portal/appointments" variant="ghost" size="sm" className="mt-3">{t.portal.appointments}</ButtonLink>
        </CardBody></Card>
        <Card><CardHeader><CardTitle>{t.portal.calendar}</CardTitle></CardHeader><CardBody>
          <p className="text-meta leading-6 text-muted">{t.portal.calendarDescription}</p>
          <ButtonLink href="/portal/calendar" className="mt-4">{t.portal.findAppointment}</ButtonLink>
        </CardBody></Card>
      </section>
    </>
  );
}
