"use client";

import { useActionState, useEffect, useState } from "react";

import { activatePatientAccount } from "@/app/actions/patient-auth";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { t } from "@/lib/i18n";

export function PatientActivationForm() {
  const [state, action, pending] = useActionState(activatePatientAccount, {});
  const [token, setToken] = useState("");
  useEffect(() => {
    const rawToken = window.location.hash.slice(1);
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    Promise.resolve().then(() => setToken(rawToken));
  }, []);

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="token" value={token} />
      <p className="text-meta leading-6 text-muted">{t.portal.activationDescription}</p>
      <div className="space-y-1.5"><Label htmlFor="activation-password">{t.portal.newPassword}</Label><Input id="activation-password" name="password" type="password" autoComplete="new-password" minLength={10} maxLength={256} required disabled={!token || pending} /></div>
      <div className="space-y-1.5"><Label htmlFor="activation-confirmation">{t.portal.confirmPassword}</Label><Input id="activation-confirmation" name="confirmation" type="password" autoComplete="new-password" minLength={10} maxLength={256} required disabled={!token || pending} /></div>
      <FieldError message={state.error} />
      <Button type="submit" size="lg" className="w-full" disabled={!token || pending}>{pending ? t.portal.submitting : t.portal.activate}</Button>
    </form>
  );
}
