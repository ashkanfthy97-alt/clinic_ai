import { notFound } from "next/navigation";

import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { dateTime } from "@/lib/format";
import { t } from "@/lib/i18n";
import { toChartNumber } from "@/lib/dental-numbering";
import { getPatientProfile, getPatientTreatments } from "@/lib/queries/patients";
import { appointmentStatus } from "@/lib/status";
import { getSession } from "@/lib/session";
import { TreatmentCompletionForm } from "./treatment-completion-form";

export default async function PatientTreatmentsPage({ params }: { params: Promise<{ patientId: string }> }) {
  const { patientId: rawId } = await params;
  const patientId = Number(rawId);
  if (!Number.isSafeInteger(patientId) || patientId <= 0) notFound();

  const [patient, treatments, session] = await Promise.all([
    getPatientProfile(patientId),
    getPatientTreatments(patientId),
    getSession(),
  ]);
  if (!patient) notFound();

  return (
    <section aria-labelledby="treatments-heading" className="space-y-4">
      {session?.role === "doctor" ? <TreatmentCompletionForm patientId={patientId} /> : null}
      <Card>
        <CardHeader className="flex-wrap">
          <div>
            <CardTitle id="treatments-heading">{t.patient.treatments}</CardTitle>
            <p className="mt-1 text-meta text-muted">{t.patient.treatmentFeedDescription}</p>
          </div>
          <span className="nums rounded-full bg-surface-alt px-3 py-1 text-meta font-medium text-muted">
            {t.patient.treatmentCount(treatments.length)}
          </span>
        </CardHeader>
        <CardBody>
          {treatments.length ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {treatments.map((treatment) => {
                const chartNumber = treatment.toothRef === null ? null : toChartNumber(treatment.toothRef);
                return (
                  <article key={treatment.id} className="group rounded-xl border border-hairline bg-surface p-4 transition-colors hover:border-primary/30 hover:bg-sunken/50 sm:p-5">
                    <div className="flex items-start gap-3">
                      <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-tint text-primary">
                        <svg width="21" height="21" viewBox="0 0 24 24" fill="none">
                          <path d="M7.2 3.5c-2.2 0-3.7 1.7-3.7 4.1 0 2.3 1.2 4.1 2.1 6.4.8 2.2 1 6.5 2.6 6.5 1.5 0 1.4-5.5 3.8-5.5s2.3 5.5 3.8 5.5c1.6 0 1.8-4.3 2.6-6.5.9-2.3 2.1-4.1 2.1-6.4 0-2.4-1.5-4.1-3.7-4.1-1.9 0-3.1 1.4-4.8 1.4S9.1 3.5 7.2 3.5Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
                        </svg>
                      </span>
                      <div className="min-w-0 flex-1">
                        <time dateTime={treatment.performedAt.toISOString()} className="text-meta font-medium text-primary">
                          {dateTime(treatment.performedAt)}
                        </time>
                        <h3 dir="auto" className="mt-1 text-body font-semibold text-ink">{treatment.procedure}</h3>
                      </div>
                      <span className="shrink-0 rounded-full bg-success-tint px-2.5 py-1 text-caption font-medium text-success">{appointmentStatus.completed.label}</span>
                    </div>
                    <div className="mt-4 flex flex-wrap items-center gap-2 text-meta text-muted">
                      {chartNumber !== null ? (
                        <span className="rounded-full bg-sunken px-2.5 py-1">{t.patient.treatmentTooth(chartNumber)}</span>
                      ) : null}
                      <span>{t.patient.performedBy}: <bdi dir="auto" className="font-medium text-ink">{treatment.dentistName}</bdi></span>
                    </div>
                    {treatment.notes ? (
                      <p dir="auto" className="mt-3 border-t border-hairline pt-3 text-meta leading-6 text-muted">{treatment.notes}</p>
                    ) : null}
                  </article>
                );
              })}
            </div>
          ) : (
            <EmptyState title={t.patient.noTreatments} description={t.patient.treatmentFeedDescription} />
          )}
        </CardBody>
      </Card>
    </section>
  );
}
