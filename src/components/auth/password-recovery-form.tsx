"use client";

import Link from "next/link";
import { useActionState } from "react";

import { continuePatientPasswordRecovery, continueStaffPasswordRecovery, type PasswordRecoveryState } from "@/app/actions/password-recovery";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { t } from "@/lib/i18n";

export function PasswordRecoveryForm({ actor }: { actor: "staff" | "patient" }) {
  const action = actor === "staff" ? continueStaffPasswordRecovery : continuePatientPasswordRecovery;
  const [state, formAction, pending] = useActionState<PasswordRecoveryState, FormData>(action, {});
  const complete = state.stage === "complete";
  const verifying = state.stage === "verify";

  if (complete) {
    return <div className="space-y-5" role="status">
      <p className="rounded-xl bg-primary-tint p-4 text-sm leading-7 text-primary">{state.message}</p>
      <Link href={actor === "staff" ? "/login" : "/portal/login"} className="flex min-h-12 items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-white">{t.passwordRecovery.backToLogin}</Link>
    </div>;
  }

  return <form action={formAction} className="space-y-5">
    <input type="hidden" name="intent" value={verifying ? "complete" : "request"} />
    {verifying ? <>
      <p className="rounded-xl bg-primary-tint p-4 text-sm leading-7 text-primary" role="status">{state.message ?? t.passwordRecovery.generic}</p>
      <div className="space-y-1.5"><Label htmlFor="recovery-code">{t.passwordRecovery.code}</Label><Input id="recovery-code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={12} required dir="ltr" className="text-center tracking-[.35em]" /></div>
      <div className="space-y-1.5"><Label htmlFor="recovery-password">{t.passwordRecovery.newPassword}</Label><Input id="recovery-password" name="password" type="password" autoComplete="new-password" minLength={actor === "staff" ? 12 : 10} maxLength={128} required dir="ltr" className="text-start" /></div>
      <div className="space-y-1.5"><Label htmlFor="recovery-confirmation">{t.passwordRecovery.confirmation}</Label><Input id="recovery-confirmation" name="confirmation" type="password" autoComplete="new-password" minLength={actor === "staff" ? 12 : 10} maxLength={128} required dir="ltr" className="text-start" /></div>
    </> : <>
      <p className="text-sm leading-7 text-muted">{actor === "staff" ? t.passwordRecovery.staffIntro : t.passwordRecovery.patientIntro}</p>
      {actor === "staff"
        ? <div className="space-y-1.5"><Label htmlFor="recovery-email">{t.passwordRecovery.email}</Label><Input id="recovery-email" name="email" type="email" autoComplete="email" maxLength={254} required dir="ltr" className="text-start" /></div>
        : <div className="space-y-1.5"><Label htmlFor="recovery-phone">{t.passwordRecovery.phone}</Label><Input id="recovery-phone" name="phone" type="tel" autoComplete="tel" inputMode="tel" maxLength={40} placeholder="۰۹۱۲۳۴۵۶۷۸۹" required dir="ltr" className="text-start" /></div>}
    </>}
    <FieldError message={state.error} />
    <Button type="submit" size="lg" className="w-full" disabled={pending}>{pending ? t.passwordRecovery.submitting : verifying ? t.passwordRecovery.completeReset : t.passwordRecovery.request}</Button>
    <p className="text-center text-sm"><Link href={actor === "staff" ? "/login" : "/portal/login"} className="font-medium text-primary underline-offset-4 hover:underline">{t.passwordRecovery.backToLogin}</Link></p>
  </form>;
}
