import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { Logo } from "@/components/layout/logo";
import { Card } from "@/components/ui/card";
import { t } from "@/lib/i18n";
import { getSession } from "@/lib/session";

import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: t.login.title };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  // Already signed in with a VALID session → straight to the shell.
  // (The middleware no longer does this: cookie presence alone can't be
  // trusted there, and trusting it caused a /login ⇄ /dashboard loop for
  // forged cookies. Signature + DB check happens here instead.)
  const session = await getSession();
  if (session) {
    redirect("/dashboard");
  }

  const { from } = await searchParams;

  return (
    <main id="main" className="flex min-h-dvh flex-col lg:flex-row">
      {/* Brand panel — the one Markazi "brand moment" (DESIGN.md §3.2) */}
      <section className="relative hidden flex-1 flex-col justify-between bg-primary p-12 text-white lg:flex">
        <div className="flex items-center gap-3">
          <Logo className="inline-flex size-8 items-center justify-center rounded-full bg-white/10 text-white" />
          <span className="text-[17px] font-medium">{t.brand.latinName}</span>
        </div>
        <div>
          <h2 className="text-display text-white">{t.login.heroTitle}</h2>
          <p className="mt-3 max-w-md text-[15px] leading-7 text-white/80">
            {t.login.heroSubtitle}
          </p>
        </div>
        <p className="text-meta text-white/60">{t.brand.tagline}</p>
      </section>

      {/* Form panel */}
      <section className="flex flex-1 items-center justify-center bg-app px-6 py-12">
        <Card className="w-full max-w-md px-8 py-10">
          <header className="mb-8 flex flex-col items-center gap-3 text-center">
            <div className="flex items-center gap-2.5 lg:hidden">
              <Logo />
              <span className="text-[15px] font-semibold text-ink">
                {t.brand.name}
              </span>
            </div>
            <h1 className="text-h2 text-ink">{t.login.title}</h1>
            {/* Brass rule — decorative accent (DESIGN.md §2.2) */}
            <div aria-hidden className="h-0.5 w-10 rounded-full bg-brass" />
          </header>
          <LoginForm redirectTo={from} />
        </Card>
      </section>
    </main>
  );
}
