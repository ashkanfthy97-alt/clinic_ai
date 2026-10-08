import { redirect } from "next/navigation";
import { Card } from "@/components/ui/card";
import { PublicFooter } from "@/components/public/public-footer";
import { PublicHeader } from "@/components/public/public-header";
import { PasswordRecoveryForm } from "@/components/auth/password-recovery-form";
import { getPatientSession } from "@/lib/patient-session";
import { t } from "@/lib/i18n";

export const metadata = { title: t.passwordRecovery.patientTitle };
export const dynamic = "force-dynamic";

export default async function PatientPasswordRecoveryPage() {
  if (await getPatientSession()) redirect("/portal");
  return <><PublicHeader /><main id="main" className="bg-app px-5 py-16 sm:py-24"><Card className="mx-auto w-full max-w-md px-7 py-9 sm:px-9"><header className="mb-8 text-center"><h1 className="text-2xl font-semibold text-ink">{t.passwordRecovery.patientTitle}</h1><p className="mt-3 text-sm leading-7 text-muted">{t.passwordRecovery.patientIntro}</p></header><PasswordRecoveryForm actor="patient" /></Card></main><PublicFooter /></>;
}
