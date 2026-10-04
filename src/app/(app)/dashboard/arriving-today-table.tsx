"use client";

import { AppointmentTime, DentistChip, PatientName } from "@/components/domain";
import { AppointmentStatusBadge } from "@/components/domain/appointment-status-badge";
import { AppointmentRowActions } from "./appointment-actions";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Cell, HeadCell, Row, Table } from "@/components/ui/table";
import { telHref } from "@/lib/format";
import { t } from "@/lib/i18n";
import type { AppointmentOptions, getReceptionistDashboardData } from "@/lib/queries/dashboard";

type DashboardAppointment = Awaited<ReturnType<typeof getReceptionistDashboardData>>["today"][number];

export function ArrivingTodayTable({
  appointments,
  options,
  now,
}: {
  appointments: DashboardAppointment[];
  options: AppointmentOptions;
  now: Date;
}) {
  return (
    <Card id="arriving-today">
      <CardHeader>
        <div>
          <CardTitle>{t.dashboard.arrivingToday}</CardTitle>
          <p className="mt-1 text-meta text-muted">{t.dashboard.appointmentsToday(appointments.length)}</p>
        </div>
      </CardHeader>
      {appointments.length === 0 ? (
        <CardBody>
          <EmptyState
            title={t.dashboard.scheduleEmpty.title}
            description={t.dashboard.scheduleEmpty.description}
          />
        </CardBody>
      ) : (
        <>
          <div className="hidden overflow-x-auto md:block">
            <Table>
              <thead>
                <tr className="border-b border-hairline bg-sunken/60">
                  <HeadCell>{t.appointment.dateTime}</HeadCell>
                  <HeadCell>{t.appointment.patient}</HeadCell>
                  <HeadCell>{t.appointment.dentist}</HeadCell>
                  <HeadCell>{t.appointment.status}</HeadCell>
                  <HeadCell><span className="sr-only">{t.actions.appointmentActions}</span></HeadCell>
                </tr>
              </thead>
              <tbody>
                {appointments.map((appointment) => (
                  <Row key={appointment.id}>
                    <Cell><AppointmentTime startAt={appointment.startAt} endAt={appointment.endAt} /></Cell>
                    <Cell>
                      <div className="space-y-1">
                        <PatientName {...appointment.patient} />
                        <a className="latin text-meta text-muted underline-offset-2 hover:underline" href={telHref(appointment.patient.phone)}>
                          {appointment.patient.phone}
                        </a>
                      </div>
                    </Cell>
                    <Cell><DentistChip name={appointment.dentist.fullName} color={appointment.dentist.calendarColor ?? undefined} size="sm" /></Cell>
                    <Cell><AppointmentStatusBadge status={appointment.status} /></Cell>
                    <Cell className="min-w-[300px]">
                      <AppointmentRowActions appointment={appointment} options={options} now={now} />
                    </Cell>
                  </Row>
                ))}
              </tbody>
            </Table>
          </div>

          <div className="space-y-3 px-4 pb-5 md:hidden">
            {appointments.map((appointment) => (
              <article key={appointment.id} className="rounded-xl border border-hairline p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <PatientName {...appointment.patient} />
                    <a className="latin block text-meta text-muted" href={telHref(appointment.patient.phone)}>
                      {appointment.patient.phone}
                    </a>
                  </div>
                  <AppointmentStatusBadge status={appointment.status} />
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-3 text-meta text-muted">
                  <AppointmentTime startAt={appointment.startAt} endAt={appointment.endAt} className="text-[14px]" />
                  <DentistChip name={appointment.dentist.fullName} color={appointment.dentist.calendarColor ?? undefined} size="sm" />
                </div>
                <div className="mt-3 border-t border-hairline pt-2">
                  <AppointmentRowActions appointment={appointment} options={options} now={now} />
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </Card>
  );
}
