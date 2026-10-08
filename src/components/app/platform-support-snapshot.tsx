"use client";

import { useState, useTransition } from "react";
import { revokePlatformSupportAccess, type PlatformActionResult } from "@/app/actions/platform-admin";

export function PlatformSupportSnapshot({ grantId, clinic, activeMemberships, activeInvitations, grantExpiresAt }: {
  grantId: number; clinic: { name: string; slug: string; status: string; createdAt: Date };
  activeMemberships: number; activeInvitations: number; grantExpiresAt: Date;
}) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<PlatformActionResult | null>(null);
  function revoke() { startTransition(async () => setResult(await revokePlatformSupportAccess(grantId))); }
  return <section className="rounded-2xl border border-hairline bg-surface p-6 shadow-sm">
    <p className="text-sm font-medium text-brand">دسترسی پشتیبانی فقط‌خواندنی</p>
    <h1 className="mt-2 text-2xl font-bold">{clinic.name}</h1>
    <p className="mt-2 text-sm text-muted" dir="ltr">/{clinic.slug} · {clinic.status}</p>
    <dl className="mt-6 grid gap-4 sm:grid-cols-2">
      <div className="rounded-xl bg-canvas p-4"><dt className="text-sm text-muted">عضویت‌های فعال</dt><dd className="mt-1 text-xl font-semibold">{activeMemberships}</dd></div>
      <div className="rounded-xl bg-canvas p-4"><dt className="text-sm text-muted">دعوت‌های فعال</dt><dd className="mt-1 text-xl font-semibold">{activeInvitations}</dd></div>
    </dl>
    <p className="mt-5 text-sm leading-7 text-muted">این خلاصه شامل پرونده، نوبت، نمودار دندان یا اطلاعات شناسایی بیمار نیست. دسترسی تا {new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(grantExpiresAt))} معتبر است.</p>
    <button type="button" onClick={revoke} disabled={pending} className="mt-5 min-h-11 rounded-lg border border-hairline px-4 text-sm disabled:opacity-60">لغو دسترسی پشتیبانی</button>
    {result?.message && <p role="status" className="mt-3 text-sm text-brand">{result.message}</p>}
    {result?.error && <p role="alert" className="mt-3 text-sm text-amber-800">{result.error}</p>}
  </section>;
}
