import type { Metadata } from "next";

import { AppointmentStatusBadge } from "@/components/domain/appointment-status-badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { getPatientSession } from "@/lib/patient-session";
import { getOwnPortalAppointments } from "@/lib/queries/patient-portal";
import { longDate, timeRange } from "@/lib/format";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t.portal.appointments };

export default async function PatientAppointmentsPage() {
  const session = await getPatientSession();
  if (!session) return null;
  const appointments = await getOwnPortalAppointments(session.patientId);
  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-h1 text-ink">{t.portal.appointments}</h1><p className="mt-1 text-meta text-muted">{t.portal.ownDataOnly}</p></div>
        <ButtonLink href="/portal/calendar">{t.portal.findAppointment}</ButtonLink>
      </header>
      {appointments.length ? <section className="grid gap-3 md:grid-cols-2">
        {appointments.map((appointment) => <Card key={appointment.id}>
          <CardHeader className="items-start"><div><CardTitle className="text-body-lg">{longDate(appointment.startAt)}</CardTitle><p className="mt-1 text-meta text-muted">{timeRange(appointment.startAt, appointment.endAt)}</p></div><AppointmentStatusBadge status={appointment.status} /></CardHeader>
          <CardBody className="space-y-1"><p className="text-meta text-ink">{t.appointment.dentist}: {appointment.dentistName}</p>{appointment.reason ? <p className="text-meta text-muted">{t.appointment.reason}: {appointment.reason}</p> : null}</CardBody>
        </Card>)}
      </section> : <Card><CardBody className="py-8 text-center text-meta text-muted">{t.portal.noAppointments}</CardBody></Card>}
    </>
  );
}
