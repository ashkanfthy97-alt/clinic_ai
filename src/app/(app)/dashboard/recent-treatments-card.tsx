import { PatientName } from "@/components/domain/patient-name";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { dateTime, faNum } from "@/lib/format";
import { t } from "@/lib/i18n";
import type { getDoctorDashboardData } from "@/lib/queries/dashboard";

type Treatment = Awaited<ReturnType<typeof getDoctorDashboardData>>["recentTreatments"][number];

export function RecentTreatmentsCard({ treatments }: { treatments: Treatment[] }) {
  return (
    <Card>
      <CardHeader><CardTitle>{t.dashboard.recentTreatments}</CardTitle></CardHeader>
      {treatments.length === 0 ? (
        <CardBody><EmptyState title={t.dashboard.recentTreatmentsEmpty} /></CardBody>
      ) : (
        <ul className="divide-y divide-hairline px-6">
          {treatments.map((treatment) => (
            <li key={treatment.id} className="py-4 first:pt-1 last:pb-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <PatientName
                  firstName={treatment.patientFirstName}
                  lastName={treatment.patientLastName}
                  code={treatment.patientCode}
                />
                <time className="text-meta text-muted" dateTime={treatment.performedAt.toISOString()}>
                  {dateTime(treatment.performedAt)}
                </time>
              </div>
              <p className="mt-1.5 text-[14px] font-medium text-ink">
                {treatment.procedure}
                {treatment.toothRef ? <span className="ms-2 text-meta text-muted">{t.dashboard.treatmentTooth(treatment.toothRef)} · {faNum(treatment.toothRef)}</span> : null}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
