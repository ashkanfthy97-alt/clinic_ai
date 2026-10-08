import Link from "next/link";
import { Card } from "@/components/ui/card";
import { PasswordRecoveryForm } from "@/components/auth/password-recovery-form";
import { t } from "@/lib/i18n";

export const metadata = { title: t.passwordRecovery.staffTitle };
export const dynamic = "force-dynamic";

export default function StaffPasswordRecoveryPage() {
  return <main id="main" className="flex min-h-dvh items-center justify-center bg-app px-5 py-12">
    <Card className="w-full max-w-md px-7 py-9 sm:px-9">
      <header className="mb-8 text-center"><Link href="/login" className="text-sm font-medium text-primary">{t.passwordRecovery.backToLogin}</Link><h1 className="mt-5 text-2xl font-semibold text-ink">{t.passwordRecovery.staffTitle}</h1><div aria-hidden className="mx-auto mt-4 h-0.5 w-10 rounded-full bg-brass" /></header>
      <PasswordRecoveryForm actor="staff" />
    </Card>
  </main>;
}
