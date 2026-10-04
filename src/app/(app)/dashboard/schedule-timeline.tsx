import { AppointmentStatusBadge } from "@/components/domain/appointment-status-badge";
import { PatientName } from "@/components/domain/patient-name";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { timeRange } from "@/lib/format";
import { t } from "@/lib/i18n";
import type { getDoctorDashboardData } from "@/lib/queries/dashboard";

type Appointment = Awaited<ReturnType<typeof getDoctorDashboardData>>["today"][number];

export function ScheduleTimeline({ appointments, now }: { appointments: Appointment[]; now: Date }) {
  const currentId = appointments.find(({ startAt, endAt, status }) =>
    (status === "scheduled" || status === "confirmed") && startAt <= now && endAt > now,
  )?.id;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.dashboard.doctorSchedule}</CardTitle>
        <span className="text-meta text-muted">{t.dashboard.appointmentsToday(appointments.length)}</span>
      </CardHeader>
      {appointments.length === 0 ? (
        <CardBody><EmptyState title={t.dashboard.scheduleEmpty.title} description={t.dashboard.doctorScheduleEmpty} /></CardBody>
      ) : (
        <ol className="space-y-3 px-4 pb-5 sm:px-6">
          {appointments.map((appointment, index) => {
            const isCurrent = appointment.id === currentId;
            return (
              <li key={appointment.id} className="relative">
                {index < appointments.length - 1 ? (
                  <span aria-hidden className="absolute start-[21px] top-12 h-[calc(100%-20px)] w-px bg-hairline" />
                ) : null}
                <article className={`relative flex gap-3 rounded-xl border p-3 sm:gap-4 sm:p-4 ${isCurrent ? "border-primary/40 bg-primary-tint/40" : "border-transparent bg-sunken/50"}`}>
                  <span aria-hidden className={`mt-1 size-3 shrink-0 rounded-full border-2 bg-surface ${isCurrent ? "border-primary" : "border-hairline"}`} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="nums text-[14px] font-semibold text-ink">{timeRange(appointment.startAt, appointment.endAt)}</span>
                      <div className="flex items-center gap-2">
                        {isCurrent ? <span className="text-meta font-medium text-primary">{t.dashboard.currentAppointment}</span> : null}
                        <AppointmentStatusBadge status={appointment.status} />
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <PatientName {...appointment.patient} />
                        {appointment.reason ? <p className="mt-1 truncate text-meta text-muted">{appointment.reason}</p> : null}
                      </div>
                      <ButtonLink
                        href={`/patients/${appointment.patientId}/chart`}
                        variant={isCurrent ? "primary" : "secondary"}
                        size="sm"
                        aria-label={`${t.actions.startTreatment}: ${appointment.patient.firstName} ${appointment.patient.lastName}`}
                      >
                        {t.actions.startTreatment}
                      </ButtonLink>
                    </div>
                  </div>
                </article>
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}
