"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { createPlatformSupportAccess, setManagedClinicStatus, type PlatformActionResult } from "@/app/actions/platform-admin";

type Directory = {
  clinics: Array<{ id: number; slug: string; name: string; status: string; phoneVerified: boolean; memberCount: number; createdAt: Date }>;
  users: Array<{ id: number; email: string; fullName: string; role: string; isActive: boolean; clinicCount: number; isPlatformAdmin: boolean; createdAt: Date }>;
  events: Array<{ id: number; clinicId: number | null; actorId: number | null; action: string; entityId: string | null; createdAt: Date }>;
};
const statusLabels: Record<string, string> = { active: "فعال", pending: "در انتظار", suspended: "معلق", closed: "بسته" };
const roleLabels: Record<string, string> = { doctor: "پزشک", receptionist: "منشی" };

export function PlatformManagementPanel({ directory }: { directory: Directory }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<PlatformActionResult | null>(null);

  function createGrant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(async () => {
      const next = await createPlatformSupportAccess(form);
      setResult(next);
      if (next.ok) router.refresh();
    });
  }

  function changeStatus(clinicId: number, status: "active" | "suspended") {
    startTransition(async () => { setResult(await setManagedClinicStatus(clinicId, status)); router.refresh(); });
  }

  return <div className="space-y-8">
    <section className="rounded-2xl border border-hairline bg-surface p-5 shadow-sm">
      <h2 className="text-lg font-semibold text-ink">کلینیک‌ها</h2>
      <p className="mt-2 text-sm leading-7 text-muted">این فهرست فقط اطلاعات مدیریتی و تعداد عضویت‌ها را نشان می‌دهد و شامل پروندهٔ درمانی نیست.</p>
      <div className="mt-4 divide-y divide-hairline">
        {directory.clinics.map((clinic) => <article key={clinic.id} className="grid gap-4 py-4 lg:grid-cols-[1fr_auto] lg:items-center">
          <div>
            <h3 className="font-semibold text-ink">{clinic.name}</h3>
            <p className="mt-1 text-xs text-muted" dir="ltr">/{clinic.slug} · {clinic.memberCount} عضو · تأیید تلفن: {clinic.phoneVerified ? "بله" : "خیر"}</p>
            <p className="mt-1 text-xs text-muted">وضعیت: {statusLabels[clinic.status] ?? clinic.status}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {clinic.status === "active" ? <button disabled={pending} type="button" onClick={() => changeStatus(clinic.id, "suspended")} className="min-h-10 rounded-lg border border-hairline px-3 text-sm disabled:opacity-60">تعلیق کلینیک</button> : <button disabled={pending || !clinic.phoneVerified} type="button" onClick={() => changeStatus(clinic.id, "active")} className="min-h-10 rounded-lg bg-brand px-3 text-sm font-medium text-white disabled:opacity-50">فعال‌سازی</button>}
            <form onSubmit={createGrant} className="flex min-w-64 flex-wrap gap-2">
              <input type="hidden" name="clinicId" value={clinic.id} />
              <input name="purpose" required minLength={12} maxLength={280} placeholder="دلیل دسترسی پشتیبانی" className="min-h-10 min-w-40 flex-1 rounded-lg border border-hairline px-2 text-sm" />
              <button type="submit" disabled={pending} className="min-h-10 rounded-lg border border-hairline px-3 text-sm disabled:opacity-60">دسترسی محدود</button>
            </form>
          </div>
        </article>)}
      </div>
      {result?.message && <p role="status" className="mt-3 rounded-lg bg-teal-50 p-3 text-sm leading-6 text-teal-900">{result.message}</p>}
      {result?.error && <p role="alert" className="mt-3 rounded-lg bg-amber-50 p-3 text-sm leading-6 text-amber-900">{result.error}</p>}
      {result?.url && <p className="mt-3 text-sm"><Link className="font-semibold text-brand underline" href={result.url}>بازکردن خلاصهٔ پشتیبانی محدود</Link></p>}
    </section>

    <section className="rounded-2xl border border-hairline bg-surface p-5 shadow-sm">
      <h2 className="text-lg font-semibold text-ink">حساب‌های کارکنان</h2>
      <div className="mt-4 divide-y divide-hairline">
        {directory.users.map((user) => <div key={user.id} className="flex flex-wrap justify-between gap-2 py-3">
          <div><p className="text-sm font-medium text-ink">{user.fullName} {user.isPlatformAdmin && <span className="ms-2 rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-900">سوپرادمین</span>}</p><p className="mt-1 text-xs text-muted" dir="ltr">{user.email}</p></div>
          <p className="text-xs text-muted">{roleLabels[user.role] ?? user.role} · {user.clinicCount} کلینیک · {user.isActive ? "فعال" : "غیرفعال"}</p>
        </div>)}
      </div>
      {directory.users.length === 500 && <p className="mt-3 text-xs text-muted">فهرست به ۵۰۰ حساب تازه‌تر محدود شده است.</p>}
    </section>

    <section className="rounded-2xl border border-hairline bg-surface p-5 shadow-sm">
      <h2 className="text-lg font-semibold text-ink">رویدادهای ثبت‌نام و امنیت</h2>
      <div className="mt-4 divide-y divide-hairline">
        {directory.events.map((event) => <div key={event.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
          <p className="font-medium text-ink" dir="ltr">{event.action}</p>
          <p className="text-xs text-muted">کلینیک {event.clinicId ?? "پلتفرم"} · حساب {event.actorId ?? "—"} · {new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(event.createdAt))}</p>
        </div>)}
      </div>
    </section>
  </div>;
}
