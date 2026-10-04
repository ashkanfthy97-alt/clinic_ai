import type { Metadata } from "next";

import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { getPatientSession } from "@/lib/patient-session";
import { getOwnPortalChart } from "@/lib/queries/patient-portal";
import { longDate } from "@/lib/format";
import { t } from "@/lib/i18n";
import { Odontogram } from "@/app/(app)/patients/[patientId]/chart/odontogram";

export const metadata: Metadata = { title: t.portal.chart };

export default async function PatientChartPage() {
  const session = await getPatientSession();
  if (!session) return null;
  const data = await getOwnPortalChart(session.patientId);
  return (
    <>
      <header><h1 className="text-h1 text-ink">{t.portal.chart}</h1><p className="mt-1 text-meta text-muted">{t.portal.chartReadOnly}</p></header>
      <Odontogram patientId={session.patientId} data={data} canEdit={false} />
      <Card>
        <CardHeader><CardTitle>{t.portal.treatmentHistory}</CardTitle></CardHeader>
        <CardBody>
          {data.treatments.length ? <ol className="space-y-3">{data.treatments.map((treatment, index) => <li key={`${treatment.performedAt.toISOString()}-${index}`} className="border-b border-hairline pb-3 last:border-0">
            <p className="font-medium text-ink">{treatment.procedure}</p>
            <p className="mt-1 text-meta text-muted">{longDate(treatment.performedAt)} · {treatment.dentistName}</p>
          </li>)}</ol> : <p className="text-meta text-muted">{t.patient.noTreatments}</p>}
        </CardBody>
      </Card>
    </>
  );
}
