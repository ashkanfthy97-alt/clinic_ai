"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { redeemPatientPortalLink } from "@/app/actions/patient-auth";
import { t } from "@/lib/i18n";

export default function PatientPortalAccessPage() {
  const [message, setMessage] = useState<string>(t.portal.redeeming);
  useEffect(() => {
    const token = window.location.hash.slice(1);
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    Promise.resolve().then(async () => {
      if (!token) { setMessage(t.portal.invalidToken); return; }
      try {
        const result = await redeemPatientPortalLink(token);
        if (result?.error) setMessage(result.error);
      } catch {
        setMessage(t.portal.invalidToken);
      }
    });
  }, []);
  return <main className="grid min-h-dvh place-items-center bg-canvas px-4 py-10"><section className="w-full max-w-lg rounded-2xl border border-hairline bg-surface p-6 text-center shadow-card">
    <p role="status" aria-live="polite" className="text-body text-ink">{message}</p>
    {message === t.portal.invalidToken ? <Link href="/portal/login" className="mt-5 inline-block text-primary underline">{t.portal.loginTitle}</Link> : null}
  </section></main>;
}
