"use client";

import { useActionState } from "react";

import { loginPatient } from "@/app/actions/patient-auth";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { t } from "@/lib/i18n";

export function PatientLoginForm() {
  const [state, action, pending] = useActionState(loginPatient, {});
  return (
    <form action={action} className="space-y-5">
      <div className="space-y-1.5">
        <Label htmlFor="patient-identifier">{t.portal.identifier}</Label>
        <Input id="patient-identifier" name="identifier" type="text" inputMode="email" autoComplete="username" required maxLength={255} placeholder={t.portal.identifierPlaceholder} aria-invalid={state.error ? "true" : undefined} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="patient-password">{t.portal.password}</Label>
        <Input id="patient-password" name="password" type="password" autoComplete="current-password" required maxLength={256} aria-invalid={state.error ? "true" : undefined} />
      </div>
      <FieldError message={state.error} />
      <Button type="submit" size="lg" className="w-full" disabled={pending}>{pending ? t.portal.submitting : t.portal.submit}</Button>
    </form>
  );
}
