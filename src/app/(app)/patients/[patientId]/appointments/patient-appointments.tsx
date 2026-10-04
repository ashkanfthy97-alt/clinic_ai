"use client";

import { useState, useTransition } from "react";

import { cancelAppointment } from "@/app/actions/appointments";
import { AppointmentShortTime } from "@/components/domain/appointment-time";
import { AppointmentStatusBadge } from "@/components/domain/appointment-status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { showToast } from "@/components/ui/toast";
import { dateTime, shortDate } from "@/lib/format";
import { t } from "@/lib/i18n";
import type { getPatientAppointments } from "@/lib/queries/patients";

type PatientAppointment = Awaited<ReturnType<typeof getPatientAppointments>>[number];

export function PatientAppointments({
  upcoming,
  history,
  canCancel,
}: {
  upcoming: PatientAppointment[];
  history: PatientAppointment[];
  canCancel: boolean;
}) {
  const [selectedForCancellation, setSelectedForCancellation] = useState<PatientAppointment | null>(null);
  const [pending, startTransition] = useTransition();

  function confirmCancellation() {
    if (!selectedForCancellation) return;
    const appointment = selectedForCancellation;
    startTransition(async () => {
      const result = await cancelAppointment(appointment.id);
      if (!result.ok) {
        showToast.error(result.error);
        return;
      }
      showToast.success(t.toast.cancelled);
      setSelectedForCancellation(null);
    });
  }

  return (
    <div className="space-y-8">
      <section aria-labelledby="upcoming-appointments-title" className="space-y-4">
        <header className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="upcoming-appointments-title" className="text-h2 text-ink">{t.patient.upcoming}</h2>
            <p className="mt-1 text-meta text-muted">{t.patient.upcomingDescription}</p>
          </div>
          <span className="nums rounded-full bg-primary-tint px-3 py-1 text-meta font-medium text-primary">{t.patient.appointmentCount(upcoming.length)}</span>
        </header>

        {upcoming.length ? (
          <div className="grid gap-3 lg:grid-cols-2">
            {upcoming.map((appointment) => (
              <Card key={appointment.id} className="overflow-hidden border-s-4 border-s-primary">
                <CardBody className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <time dateTime={appointment.startAt.toISOString()} className="text-body font-semibold text-ink">{shortDate(appointment.startAt)}</time>
                      <AppointmentShortTime startAt={appointment.startAt} className="text-body font-semibold text-primary" />
                      <AppointmentStatusBadge status={appointment.status} />
                    </div>
                    <p className="mt-2 truncate text-body text-ink">{appointment.reason || t.patient.noValue}</p>
                    <p className="mt-1 text-meta text-muted">{t.appointment.dentist}: {appointment.dentistName}</p>
                  </div>
                  {canCancel ? (
                    <Button variant="ghost" size="sm" onClick={() => setSelectedForCancellation(appointment)}>
                      {t.patient.cancelAppointment}
                    </Button>
                  ) : null}
                </CardBody>
              </Card>
            ))}
          </div>
        ) : (
          <Card><CardBody className="py-6 text-body text-muted">{t.patient.noUpcomingAppointments}</CardBody></Card>
        )}
      </section>

      <section aria-labelledby="appointment-history-title" className="space-y-4">
        <header>
          <h2 id="appointment-history-title" className="text-h2 text-ink">{t.patient.history}</h2>
          <p className="mt-1 text-meta text-muted">{t.patient.historyDescription}</p>
        </header>
        {history.length ? (
          <>
            <div className="space-y-2 md:hidden">
              {history.map((appointment) => (
                <Card key={appointment.id}>
                  <CardBody className="space-y-2 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <time dateTime={appointment.startAt.toISOString()} className="nums text-meta font-medium text-ink">{dateTime(appointment.startAt)}</time>
                      <AppointmentStatusBadge status={appointment.status} />
                    </div>
                    <p className="text-body text-ink">{appointment.reason || t.patient.noValue}</p>
                    <p className="text-meta text-muted">{t.appointment.dentist}: {appointment.dentistName}</p>
                  </CardBody>
                </Card>
              ))}
            </div>
            <div className="hidden overflow-x-auto rounded-[14px] border border-hairline bg-surface md:block">
              <table className="w-full text-start text-body">
                <thead className="bg-sunken text-meta text-muted">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-medium">{t.appointment.dateTime}</th>
                    <th scope="col" className="px-4 py-3 font-medium">{t.appointment.reason}</th>
                    <th scope="col" className="px-4 py-3 font-medium">{t.appointment.dentist}</th>
                    <th scope="col" className="px-4 py-3 font-medium">{t.appointment.status}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                {history.map((appointment) => (
                  <tr key={appointment.id}>
                    <td className="whitespace-nowrap px-4 py-3 nums text-ink">{dateTime(appointment.startAt)}</td>
                    <td className="max-w-64 truncate px-4 py-3 text-ink" title={appointment.reason ?? undefined}>{appointment.reason || t.patient.noValue}</td>
                    <td className="px-4 py-3 text-ink">{appointment.dentistName}</td>
                    <td className="px-4 py-3"><AppointmentStatusBadge status={appointment.status} /></td>
                  </tr>
                ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <Card><CardBody className="py-6 text-body text-muted">{t.patient.noAppointmentHistory}</CardBody></Card>
        )}
      </section>

      <Dialog
        open={selectedForCancellation !== null}
        onClose={() => { if (!pending) setSelectedForCancellation(null); }}
        title={t.patient.cancelAppointmentTitle}
        description={t.patient.cancelAppointmentDescription}
        footer={(
          <>
            <Button variant="secondary" onClick={() => setSelectedForCancellation(null)} disabled={pending}>
              {t.patient.keepAppointment}
            </Button>
            <Button variant="danger" onClick={confirmCancellation} disabled={pending}>
              {pending ? t.actions.saving : t.patient.confirmCancellation}
            </Button>
          </>
        )}
      >
        {selectedForCancellation ? (
          <div className="rounded-xl bg-sunken p-4 text-body text-ink">
              <p className="flex items-center gap-2 font-semibold"><span>{shortDate(selectedForCancellation.startAt)}</span><AppointmentShortTime startAt={selectedForCancellation.startAt} /></p>
            <p className="mt-1 text-meta text-muted">{selectedForCancellation.reason || t.patient.noValue}</p>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
