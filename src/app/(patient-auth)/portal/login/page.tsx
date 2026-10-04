import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { Card, CardBody } from "@/components/ui/card";
import { Logo } from "@/components/layout/logo";
import { getPatientSession } from "@/lib/patient-session";
import { t } from "@/lib/i18n";
import { PatientLoginForm } from "./login-form";

export const metadata: Metadata = { title: t.portal.loginTitle };

export default async function PatientLoginPage() {
  if (await getPatientSession()) redirect("/portal");
  return (
    <main className="grid min-h-dvh place-items-center bg-canvas px-4 py-10">
      <Card className="w-full max-w-lg p-6 sm:p-9">
        <header className="mb-7 flex flex-col items-center gap-3 text-center">
          <div className="flex items-center gap-2.5"><Logo /><span className="text-[15px] font-semibold text-ink">{t.brand.name}</span></div>
          <h1 className="text-h2 text-ink">{t.portal.loginTitle}</h1>
          <p className="text-[14px] leading-6 text-muted">{t.portal.loginDescription}</p>
        </header>
        <CardBody className="p-0"><PatientLoginForm /></CardBody>
      </Card>
    </main>
  );
}
