import { PatientName } from "@/components/domain/patient-name";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { t } from "@/lib/i18n";
import type { getDoctorDashboardData } from "@/lib/queries/dashboard";

type MedicalAlert = Awaited<ReturnType<typeof getDoctorDashboardData>>["alerts"][number];

export function AlertsCard({ alerts }: { alerts: MedicalAlert[] }) {
  return (
    <Card>
      <CardHeader><CardTitle>{t.dashboard.alertsForToday}</CardTitle></CardHeader>
      {alerts.length === 0 ? (
        <CardBody><EmptyState title={t.dashboard.alertsForTodayEmpty} /></CardBody>
      ) : (
        <ul className="space-y-3 px-6 pb-4">
          {alerts.map(({ patientId, firstName, lastName, code, alert }) => (
            <li key={patientId} className="rounded-xl border border-danger/20 bg-danger-tint/40 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <PatientName firstName={firstName} lastName={lastName} code={code} />
                <Badge variant="danger">{t.dashboard.alerts}</Badge>
              </div>
              <p className="mt-2 text-[14px] leading-6 text-ink">{alert}</p>
            </li>
          ))}
        </ul>
      )}
      <p className="px-6 pb-5 text-meta leading-6 text-muted">{t.dashboard.alertSmsNote}</p>
    </Card>
  );
}
