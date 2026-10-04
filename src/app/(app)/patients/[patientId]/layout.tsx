import { notFound } from "next/navigation";

import { MedicalAlertBanner } from "@/components/domain/medical-alert-banner";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Tabs } from "@/components/ui/tabs";
import { age, shortDate, telHref } from "@/lib/format";
import { t } from "@/lib/i18n";
import { getPatientProfile } from "@/lib/queries/patients";
import { patientStatus } from "@/lib/status";

export default async function PatientProfileLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ patientId: string }>;
}) {
  const { patientId: rawId } = await params;
  const patientId = Number(rawId);
  if (!Number.isSafeInteger(patientId) || patientId <= 0) notFound();

  const patient = await getPatientProfile(patientId);
  if (!patient) notFound();

  const tabs = [
    { href: `/patients/${patientId}`, label: t.patient.overview },
    { href: `/patients/${patientId}/chart`, label: t.patient.dentalChart },
    { href: `/patients/${patientId}/appointments`, label: t.patient.appointments },
    { href: `/patients/${patientId}/treatments`, label: t.patient.treatments },
  ];
  const patientAge = age(patient.dateOfBirth);
  const gender = patient.gender === "female" ? t.patient.female : patient.gender === "male" ? t.patient.male : patient.gender ? t.patient.other : null;

  return (
    <div className="mx-auto max-w-[1200px] space-y-5">
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex min-w-0 items-center gap-4">
            <Avatar name={`${patient.firstName} ${patient.lastName}`} size="lg" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-h2 text-ink">{patient.firstName} {patient.lastName}</h1>
                <span className="latin text-meta text-muted">{patient.code}</span>
                <Badge variant={patientStatus[patient.status].badge}>{patientStatus[patient.status].label}</Badge>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-muted">
                {patientAge ? <span>{patientAge}</span> : null}
                {gender ? <span>{gender}</span> : null}
                <a href={telHref(patient.phone)} dir="ltr" className="latin hover:text-primary">{patient.phone}</a>
                {patient.email ? <a href={`mailto:${patient.email}`} dir="ltr" className="latin max-w-full truncate hover:text-primary">{patient.email}</a> : null}
              </div>
              <p className="mt-1 text-meta text-faint">{t.patient.createdAt}: {shortDate(patient.createdAt)}</p>
            </div>
          </div>
        </div>
        <MedicalAlertBanner alertText={patient.alerts} className="mx-5 mb-5 sm:mx-6" />
        <Tabs items={tabs} className="px-5 sm:px-6" />
      </Card>
      {children}
    </div>
  );
}
