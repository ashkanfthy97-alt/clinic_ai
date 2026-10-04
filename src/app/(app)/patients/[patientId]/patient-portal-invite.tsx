"use client";

import { useState, useTransition } from "react";

import { sendPatientPortalInvite, type PatientPortalActionState } from "@/app/actions/patient-portal";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { t } from "@/lib/i18n";

export function PatientPortalInvite({ patientId }: { patientId: number }) {
  const [pending, startTransition] = useTransition();
  const [state, setState] = useState<PatientPortalActionState>({});
  function send() {
    setState({});
    startTransition(async () => setState(await sendPatientPortalInvite(patientId)));
  }
  return (
    <Card>
      <CardHeader><CardTitle>{t.portal.title}</CardTitle></CardHeader>
      <CardBody className="space-y-3">
        <p className="text-meta leading-6 text-muted">{t.portal.inviteDescription}</p>
        <Button type="button" variant="secondary" onClick={send} disabled={pending}>{pending ? t.portal.inviting : t.portal.invite}</Button>
        {state.error ? <p role="alert" className="text-meta text-danger">{state.error}</p> : null}
        {state.success ? <p role="status" className="text-meta text-primary">{state.success}</p> : null}
      </CardBody>
    </Card>
  );
}
