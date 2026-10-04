"use client";

import { useActionState, useState, useTransition } from "react";

import { completeTreatment, retryTreatmentPortalLink } from "@/app/actions/patient-portal";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { chartTeeth } from "@/lib/dental-numbering";
import { faNum } from "@/lib/format";
import { t } from "@/lib/i18n";

export function TreatmentCompletionForm({ patientId }: { patientId: number }) {
  const [state, action, pending] = useActionState(completeTreatment, {});
  const [retryState, setRetryState] = useState("");
  const [retryPending, startRetry] = useTransition();
  return (
    <Card>
      <CardHeader><CardTitle>{t.portal.treatmentComplete}</CardTitle></CardHeader>
      <CardBody className="space-y-4">
        <form action={action} className="space-y-4">
          <input type="hidden" name="patientId" value={patientId} />
          <div className="space-y-1.5"><Label htmlFor="treatment-procedure">{t.portal.treatmentProcedure}</Label><Input id="treatment-procedure" name="procedure" maxLength={255} required /></div>
          <div className="space-y-1.5"><Label htmlFor="treatment-tooth">{t.chart.tooth} ({t.chart.toothNumber})</Label><Select id="treatment-tooth" name="toothRef" defaultValue=""><option value="">{t.patient.noValue}</option>{chartTeeth.map((tooth) => <option key={tooth.fdiNumber} value={tooth.fdiNumber}>{faNum(tooth.number)} · FDI {tooth.fdiNumber}</option>)}</Select></div>
          {state.error ? <p role="alert" className="text-meta text-danger">{state.error}</p> : null}
          {state.success ? <p role="status" className="text-meta text-primary">{state.success}</p> : null}
          <Button type="submit" disabled={pending}>{pending ? t.availability.saving : t.portal.treatmentComplete}</Button>
        </form>
        {state.treatmentSaved && state.treatmentId && state.error ? (
          <Button type="button" variant="secondary" disabled={retryPending} onClick={() => startRetry(async () => {
            const result = await retryTreatmentPortalLink(state.treatmentId!);
            setRetryState(result.success ?? result.error ?? "");
          })}>{retryPending ? t.portal.inviting : t.portal.retrySms}</Button>
        ) : null}
        {retryState ? <p role="status" className="text-meta text-muted">{retryState}</p> : null}
      </CardBody>
    </Card>
  );
}
