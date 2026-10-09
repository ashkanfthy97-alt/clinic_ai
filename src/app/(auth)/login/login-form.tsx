"use client";

import { useActionState } from "react";
import Link from "next/link";

import { login } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { t } from "@/lib/i18n";

export function LoginForm({ redirectTo }: { redirectTo?: string }) {
  const [state, formAction, pending] = useActionState(login, {});

  return (
    <form action={formAction} className="space-y-5">
      {/* Where to go after login — set by the middleware's `from` param. */}
      <input type="hidden" name="redirectTo" value={redirectTo ?? ""} />
      <div className="space-y-1.5">
        <Label htmlFor="email">{t.login.email}</Label>
        <Input
          id="email"
          name="email"
          type="email"
          dir="ltr"
          autoComplete="email"
          required
          className="latin text-start"
          placeholder={t.login.emailPlaceholder}
          aria-invalid={state.error ? "true" : undefined}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="password">{t.login.password}</Label>
        <Input
          id="password"
          name="password"
          type="password"
          dir="ltr"
          autoComplete="current-password"
          required
          className="text-start"
          aria-invalid={state.error ? "true" : undefined}
        />
      </div>
      <p className="-mt-2 text-end text-sm"><Link href="/forgot-password" className="font-medium text-primary underline-offset-4 hover:underline">{t.passwordRecovery.forgot}</Link></p>

      <FieldError message={state.error} />

      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? t.login.submitting : t.login.submit}
      </Button>
      <div className="pt-1 text-center">
        <p className="text-sm text-muted">دندان‌پزشک یا مالک مطب هستید؟</p>
        <Link
          href="/register"
          className="mt-2 inline-flex min-h-10 items-center justify-center rounded-lg border border-hairline bg-surface px-4 text-sm font-medium text-muted transition-colors hover:border-primary/40 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          ثبت‌نام مطب
        </Link>
      </div>
    </form>
  );
}
