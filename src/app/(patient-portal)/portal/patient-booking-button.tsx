"use client";

import { useActionState, useRef } from "react";

import { bookPatientAppointment } from "@/app/actions/patient-booking";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";

export function PatientBookingButton({ dentistId, slotStart, label }: { dentistId: number; slotStart: string; label: string }) {
  const requestId = useRef<string | null>(null);
  const [state, action, pending] = useActionState(async (previous: {error?:string;success?:string}, form: FormData) => {
    requestId.current ??= crypto.randomUUID();
    form.set("requestId", requestId.current);
    return bookPatientAppointment(previous, form);
  }, {});
  return (
    <form action={action} className="space-y-1">
      <input type="hidden" name="dentistId" value={dentistId} />
      <input type="hidden" name="slotStart" value={slotStart} />
      <Button type="submit" variant="secondary" size="sm" disabled={pending || !!state.success} aria-label={`${t.portal.book} ${label}`}>
        <span dir="ltr" className="nums">{label}</span><span>{pending ? t.availability.saving : t.portal.book}</span>
      </Button>
      {state.error ? <span role="alert" className="block text-caption text-danger">{state.error}</span> : null}
      {state.success ? <span role="status" className="block text-caption text-primary">{state.success}</span> : null}
    </form>
  );
}
