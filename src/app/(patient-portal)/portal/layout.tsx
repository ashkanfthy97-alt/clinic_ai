import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { logoutPatient } from "@/app/actions/patient-auth";
import { Button, ButtonLink } from "@/components/ui/button";
import { AssistantLauncher } from "@/components/assistant/assistant-launcher";
import { getPatientSession } from "@/lib/patient-session";
import { getConfiguredAssistantProvider } from "@/lib/assistant/providers/configured";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function PatientPortalLayout({ children }: { children: React.ReactNode }) {
  const session = await getPatientSession();
  if (!session) redirect("/portal/login");
  const assistantVoiceEnabled = Boolean(getConfiguredAssistantProvider() && process.env.ASSISTANT_AZURE_SPEECH_KEY && process.env.ASSISTANT_AZURE_SPEECH_REGION);
  return (
    <div className="min-h-dvh bg-canvas">
      <header className="border-b border-hairline bg-surface">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center justify-between gap-4">
            <Link href="/portal" className="font-semibold text-ink">{t.brand.name} · {t.portal.title}</Link>
            <form action={logoutPatient}><Button type="submit" variant="ghost" size="sm">{t.portal.logout}</Button></form>
          </div>
          <nav aria-label={t.portal.title} className="flex gap-2 overflow-x-auto pb-1">
            <ButtonLink href="/portal" variant="ghost" size="sm" className="shrink-0">{t.portal.home}</ButtonLink>
            <ButtonLink href="/portal/calendar" variant="ghost" size="sm" className="shrink-0">{t.portal.calendar}</ButtonLink>
            <ButtonLink href="/portal/appointments" variant="ghost" size="sm" className="shrink-0">{t.portal.appointments}</ButtonLink>
            <ButtonLink href="/portal/chart" variant="ghost" size="sm" className="shrink-0">{t.portal.chart}</ButtonLink>
          </nav>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:py-9">{children}</main>
      <AssistantLauncher voiceEnabled={assistantVoiceEnabled} />
    </div>
  );
}
