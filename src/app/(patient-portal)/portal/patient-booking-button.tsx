"use client";

import { useActionState } from "react";

import { bookPatientAppointment } from "@/app/actions/patient-booking";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";

export function PatientBookingButton({ dentistId, slotStart, label }: { dentistId: number; slotStart: string; label: string }) {
  const [state, action, pending] = useActionState(bookPatientAppointment, {});
  return (
    <form action={action} className="space-y-1">
      <input type="hidden" name="dentistId" value={dentistId} />
      <input type="hidden" name="slotStart" value={slotStart} />
      <Button type="submit" variant="secondary" size="sm" disabled={pending} aria-label={`${t.portal.book} ${label}`}>
        <span dir="ltr" className="nums">{label}</span><span>{pending ? t.availability.saving : t.portal.book}</span>
      </Button>
      {state.error ? <span role="alert" className="block text-caption text-danger">{state.error}</span> : null}
      {state.success ? <span role="status" className="block text-caption text-primary">{state.success}</span> : null}
    </form>
  );
}
