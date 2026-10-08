import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/layout/logo";
import { Card } from "@/components/ui/card";
import { getSession } from "@/lib/session";
import { t } from "@/lib/i18n";
import { ClinicRegistrationForm } from "./registration-form";

export const metadata: Metadata = { title: t.clinicRegistration.title };

export default async function ClinicRegistrationPage() {
  if (await getSession()) redirect("/dashboard");
  return (
    <main id="main" className="flex min-h-dvh flex-col lg:flex-row">
      <section className="relative hidden flex-1 flex-col justify-between bg-primary p-12 text-white lg:flex">
        <Link href="/" className="flex items-center gap-3"><Logo className="inline-flex size-8 items-center justify-center rounded-full bg-white/10 text-white" /><span className="text-[17px] font-medium">ClinicAI</span></Link>
        <div><h1 className="text-display text-white">مطب شما، یک فضای کاری مستقل</h1><p className="mt-4 max-w-lg leading-8 text-white/80">ثبت‌نام با تأیید شمارهٔ همراه مسئول مطب انجام می‌شود.</p></div>
        <p className="text-meta text-white/60">{t.brand.tagline}</p>
      </section>
      <section className="flex flex-1 items-center justify-center bg-app px-5 py-10 sm:px-8">
        <Card className="w-full max-w-xl px-6 py-8 sm:px-9 sm:py-10">
          <header className="mb-7 flex flex-col items-center gap-3 text-center">
            <div className="flex items-center gap-2.5 lg:hidden"><Logo /><span className="text-[15px] font-semibold text-ink">{t.brand.name}</span></div>
            <h2 className="text-h2 text-ink">{t.clinicRegistration.title}</h2>
            <p className="max-w-md text-sm leading-7 text-muted">{t.clinicRegistration.intro}</p>
            <div aria-hidden className="h-0.5 w-10 rounded-full bg-brass" />
          </header>
          <ClinicRegistrationForm />
          <p className="mt-6 text-center text-sm text-muted"><Link href="/login" className="font-medium text-primary underline-offset-4 hover:underline">{t.clinicRegistration.backToLogin}</Link></p>
        </Card>
      </section>
    </main>
  );
}
