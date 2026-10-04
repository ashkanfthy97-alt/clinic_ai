import type { Metadata } from "next";

import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { t } from "@/lib/i18n";
import { PatientActivationForm } from "./patient-activation-form";

export const metadata: Metadata = { title: t.portal.activationTitle };

export default function PatientActivationPage() {
  return <main className="grid min-h-dvh place-items-center bg-canvas px-4 py-10"><Card className="w-full max-w-lg">
    <CardHeader><CardTitle>{t.portal.activationTitle}</CardTitle></CardHeader>
    <CardBody><PatientActivationForm /></CardBody>
  </Card></main>;
}
