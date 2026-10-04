import { notFound } from "next/navigation";

import { AppointmentStatusBadge } from "@/components/domain/appointment-status-badge";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { dateTime, telHref } from "@/lib/format";
import { t } from "@/lib/i18n";
import { getPatientLatestVisits, getPatientProfile } from "@/lib/queries/patients";
import { NotesEditor } from "./notes-editor";
import { PatientPortalInvite } from "./patient-portal-invite";

export default async function PatientOverviewPage({ params }: { params: Promise<{ patientId: string }> }) {
  const { patientId: rawId } = await params;
  const patientId = Number(rawId);
  if (!Number.isSafeInteger(patientId) || patientId <= 0) notFound();

  const patient = await getPatientProfile(patientId);
  if (!patient) notFound();
  const visits = await getPatientLatestVisits(patientId);
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <div className="space-y-5">
        <PatientPortalInvite patientId={patient.id} />
        <Card>
          <CardHeader><CardTitle>{t.patient.personalInfo}</CardTitle></CardHeader>
          <CardBody className="space-y-4">
            <InfoRow label={t.patient.phone}>
              <a href={telHref(patient.phone)} dir="ltr" className="latin text-primary hover:underline">{patient.phone}</a>
            </InfoRow>
            <InfoRow label={t.patient.email}>
              {patient.email ? <a href={`mailto:${patient.email}`} dir="ltr" className="latin text-primary hover:underline">{patient.email}</a> : <MutedValue />}
            </InfoRow>
            <InfoRow label={t.patient.address}>{patient.address || <MutedValue />}</InfoRow>
            <InfoRow label={t.patient.emergencyContact}>
              {patient.emergencyContactName || patient.emergencyContactPhone ? (
                <span>{patient.emergencyContactName || t.patient.noValue}{patient.emergencyContactPhone ? <> · <a href={telHref(patient.emergencyContactPhone)} dir="ltr" className="latin text-primary hover:underline">{patient.emergencyContactPhone}</a></> : null}</span>
              ) : <MutedValue />}
            </InfoRow>
          </CardBody>
        </Card>

        <Card>
          <CardHeader><CardTitle>{t.patient.notes}</CardTitle></CardHeader>
          <CardBody>
            <NotesEditor key={patient.notes ?? "empty"} patientId={patient.id} notes={patient.notes} />
          </CardBody>
        </Card>
      </div>

      <div className="space-y-5">
        <Card>
          <CardHeader><CardTitle>{t.patient.latestVisits}</CardTitle></CardHeader>
          {visits.length === 0 ? (
            <CardBody><EmptyState title={t.patient.noVisits} /></CardBody>
          ) : (
            <ol className="divide-y divide-hairline px-6">
              {visits.map((visit) => (
                <li key={visit.id} className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-1 last:pb-5">
                  <div className="min-w-0">
                    <time className="block text-[14px] font-medium text-ink" dateTime={visit.startAt.toISOString()}>{dateTime(visit.startAt)}</time>
                    <p className="mt-1 truncate text-meta text-muted">{visit.reason || visit.dentistName}</p>
                  </div>
                  <AppointmentStatusBadge status={visit.status} />
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>
    </div>
  );
}

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap justify-between gap-2 border-b border-hairline pb-3 last:border-0 last:pb-0">
      <span className="text-meta text-muted">{label}</span>
      <span className="max-w-[70%] text-end text-[14px] leading-6 text-ink">{children}</span>
    </div>
  );
}

function MutedValue() {
  return <span className="text-muted">{t.patient.noValue}</span>;
}
