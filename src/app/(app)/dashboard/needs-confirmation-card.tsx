import { AppointmentShortTime } from "@/components/domain/appointment-time";
import { PatientName } from "@/components/domain/patient-name";
import { ConfirmAppointmentButton } from "@/app/(app)/dashboard/appointment-actions";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { faNum } from "@/lib/format";
import { t } from "@/lib/i18n";
import type { getReceptionistDashboardData } from "@/lib/queries/dashboard";

type PendingAppointment = Awaited<ReturnType<typeof getReceptionistDashboardData>>["pendingConfirmations"][number];

export function NeedsConfirmationCard({ appointments }: { appointments: PendingAppointment[] }) {
  const visible = appointments.slice(0, 6);

  return (
    <Card id="needs-confirmation">
      <CardHeader>
        <div>
          <CardTitle>{t.dashboard.needsConfirmation}</CardTitle>
          <p className="mt-1 text-meta text-muted">{t.dashboard.pendingCount}: {faNum(appointments.length)}</p>
        </div>
      </CardHeader>
      {visible.length === 0 ? (
        <CardBody>
          <EmptyState title={t.dashboard.needsConfirmationEmpty} />
        </CardBody>
      ) : (
        <ul className="divide-y divide-hairline px-5">
          {visible.map((appointment) => (
            <li key={appointment.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-5">
              <AppointmentShortTime startAt={appointment.startAt} className="shrink-0 text-[14px]" />
              <div className="min-w-0 flex-1">
                <PatientName {...appointment.patient} />
                <p className="mt-0.5 truncate text-meta text-muted">{appointment.dentist.fullName}</p>
              </div>
              <ConfirmAppointmentButton id={appointment.id} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
