import { AppointmentShortTime } from "@/components/domain/appointment-time";
import { DentistChip } from "@/components/domain/dentist-chip";
import { PatientName } from "@/components/domain/patient-name";
import { AppointmentStatusBadge } from "@/components/domain/appointment-status-badge";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { t } from "@/lib/i18n";
import type { getReceptionistDashboardData } from "@/lib/queries/dashboard";

type DashboardAppointment = Awaited<ReturnType<typeof getReceptionistDashboardData>>["today"][number];

/** Reception-focused preview of the next few visits; doctor treatment flow remains Phase 4. */
export function TodaySchedule({ appointments, now }: { appointments: DashboardAppointment[]; now: Date }) {
  const upcoming = appointments.filter(({ startAt }) => startAt.getTime() > now.getTime()).slice(0, 4);

  return (
    <Card>
      <CardHeader><CardTitle>{t.dashboard.upcomingToday}</CardTitle></CardHeader>
      {upcoming.length === 0 ? (
        <CardBody><EmptyState title={t.dashboard.nextEmpty} /></CardBody>
      ) : (
        <ol className="space-y-4 px-6 pb-5">
          {upcoming.map((appointment, index) => (
            <li key={appointment.id} className="relative flex gap-4">
              {index < upcoming.length - 1 ? (
                <span aria-hidden className="absolute start-[5px] top-5 h-[calc(100%+4px)] w-px bg-hairline" />
              ) : null}
              <span aria-hidden className="relative mt-1.5 size-3 shrink-0 rounded-full border-2 border-primary bg-surface" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <AppointmentShortTime startAt={appointment.startAt} />
                  <AppointmentStatusBadge status={appointment.status} />
                </div>
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                  <PatientName {...appointment.patient} />
                  <DentistChip name={appointment.dentist.fullName} color={appointment.dentist.calendarColor ?? undefined} size="sm" />
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
