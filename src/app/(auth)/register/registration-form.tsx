"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { t } from "@/lib/i18n";
import { continueClinicRegistration, type ClinicRegistrationState } from "@/app/actions/clinic-registration";

export function ClinicRegistrationForm() {
  const [state, formAction, pending] = useActionState<ClinicRegistrationState, FormData>(continueClinicRegistration, {});
  if (state.stage === "pending") {
    return <div className="space-y-4 rounded-2xl border border-primary/15 bg-primary-tint p-5 text-sm leading-7 text-primary" role="status">
      <p>{state.message}</p>
      <p className="text-xs text-muted">پس از فعال‌شدن فضای کاری، با ایمیل و گذرواژه‌ای که ثبت کردید وارد می‌شوید.</p>
    </div>;
  }
  if (state.stage === "verify" && state.challengeId) {
    return (
      <form action={formAction} className="space-y-5">
        <input type="hidden" name="challengeId" value={state.challengeId} />
        <div className="space-y-1.5"><Label htmlFor="registration-code">{t.clinicRegistration.code}</Label><Input id="registration-code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={12} required dir="ltr" className="text-center tracking-[.35em]" /></div>
        {state.developmentCode ? <p className="rounded-xl bg-primary-tint p-4 text-sm leading-7 text-primary">کد آزمایشی: <b dir="ltr" className="ms-1 font-mono text-lg">{state.developmentCode}</b><span className="block text-xs">این کد فقط در محیط توسعه نمایش داده می‌شود.</span></p> : null}
        {state.message ? <p className="text-sm leading-7 text-muted" role="status">{state.message}</p> : null}
        <FieldError message={state.error} />
        <Button type="submit" name="intent" value="verify" size="lg" className="w-full" disabled={pending}>{pending ? t.clinicRegistration.verifying : t.clinicRegistration.verify}</Button>
        <button type="submit" name="intent" value="resend" className="min-h-11 w-full text-sm font-medium text-primary underline-offset-4 hover:underline" disabled={pending}>{t.clinicRegistration.resend}</button>
      </form>
    );
  }
  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="intent" value="start" />
      <div className="space-y-1.5"><Label htmlFor="clinicName">{t.clinicRegistration.clinicName}</Label><Input id="clinicName" name="clinicName" autoComplete="organization" maxLength={160} required /></div>
      <div className="space-y-1.5"><Label htmlFor="ownerName">{t.clinicRegistration.ownerName}</Label><Input id="ownerName" name="ownerName" autoComplete="name" maxLength={120} required /></div>
      <div className="space-y-1.5"><Label htmlFor="email">{t.clinicRegistration.email}</Label><Input id="email" name="email" type="email" dir="ltr" autoComplete="email" maxLength={254} required className="text-start" /></div>
      <div className="space-y-1.5"><Label htmlFor="phone">{t.clinicRegistration.phone}</Label><Input id="phone" name="phone" type="tel" dir="ltr" autoComplete="tel" inputMode="tel" maxLength={40} placeholder="۰۹۱۲۳۴۵۶۷۸۹" required className="text-start" /></div>
      <div className="space-y-1.5"><Label htmlFor="password">{t.clinicRegistration.password}</Label><Input id="password" name="password" type="password" dir="ltr" autoComplete="new-password" minLength={12} maxLength={128} required className="text-start" /></div>
      <FieldError message={state.error} />
      <Button type="submit" size="lg" className="w-full" disabled={pending}>{pending ? t.clinicRegistration.verifying : t.clinicRegistration.submit}</Button>
    </form>
  );
}
