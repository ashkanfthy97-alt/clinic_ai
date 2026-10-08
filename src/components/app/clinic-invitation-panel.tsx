"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { createClinicInvitationAction, revokeClinicInvitationAction, type InvitationActionResult } from "@/app/actions/clinic-invitations";

type InvitationRow = { id: number; email: string; role: "doctor" | "receptionist"; expiresAt: Date; createdAt: Date };
const roleLabels = { doctor: "پزشک", receptionist: "منشی" } as const;

export function ClinicInvitationPanel({ initialInvitations }: { initialInvitations: InvitationRow[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<InvitationActionResult | null>(null);
  const [revokingId, setRevokingId] = useState<number | null>(null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    startTransition(async () => {
      const next = await createClinicInvitationAction(form);
      setResult(next);
      if (next.ok) { formElement.reset(); router.refresh(); }
    });
  }

  function revoke(id: number) {
    setRevokingId(id);
    startTransition(async () => {
      const next = await revokeClinicInvitationAction(id);
      setResult(next);
      setRevokingId(null);
      if (next.ok) router.refresh();
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <section className="rounded-2xl border border-hairline bg-surface p-5 shadow-sm">
        <h2 className="text-lg font-semibold text-ink">دعوت همکار</h2>
        <p className="mt-2 text-sm leading-7 text-muted">نقش همکار از طرف مالک مطب تعیین می‌شود. پیوند دعوت فقط برای یک ایمیل و همین مطب معتبر است.</p>
        <form className="mt-5 space-y-4" onSubmit={submit}>
          <label className="block text-sm font-medium text-ink">ایمیل همکار
            <input name="email" type="email" required maxLength={255} autoComplete="email" className="mt-1.5 min-h-11 w-full rounded-xl border border-hairline bg-white px-3 text-left text-sm" dir="ltr" />
          </label>
          <label className="block text-sm font-medium text-ink">نقش در مطب
            <select name="role" className="mt-1.5 min-h-11 w-full rounded-xl border border-hairline bg-white px-3 text-sm">
              <option value="receptionist">منشی</option>
              <option value="doctor">پزشک</option>
            </select>
          </label>
          <button type="submit" disabled={pending} className="min-h-11 w-full rounded-xl bg-brand px-4 font-semibold text-white disabled:opacity-60">{pending ? "در حال ثبت…" : "ساخت دعوت"}</button>
        </form>
        {result?.message && <p role="status" className="mt-4 rounded-xl bg-teal-50 p-3 text-sm leading-6 text-teal-900">{result.message}</p>}
        {result?.error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm leading-6 text-red-800">{result.error}</p>}
        {result?.url && <div className="mt-3 rounded-xl border border-dashed border-amber-400 p-3">
          <label className="block text-sm font-medium text-ink" htmlFor="development-invitation-link">پیوند آزمایشی برای کپی دستی</label>
          <input id="development-invitation-link" readOnly value={result.url} className="mt-2 min-h-11 w-full rounded-lg border border-hairline px-2 text-left text-xs" dir="ltr" onFocus={(event) => event.currentTarget.select()} />
        </div>}
      </section>

      <section className="rounded-2xl border border-hairline bg-surface p-5 shadow-sm">
        <h2 className="text-lg font-semibold text-ink">دعوت‌های فعال</h2>
        <p className="mt-2 text-sm leading-7 text-muted">هر دعوت پس از ۷ روز منقضی می‌شود و با ساخت دعوت تازه برای همان ایمیل، دعوت پیشین باطل می‌شود.</p>
        {initialInvitations.length === 0 ? <p className="mt-5 rounded-xl bg-canvas p-4 text-sm text-muted">دعوت فعالی وجود ندارد.</p> : <ul className="mt-4 divide-y divide-hairline">
          {initialInvitations.map((invitation) => <li key={invitation.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div className="min-w-0">
              <p className="break-all text-sm font-medium text-ink" dir="ltr">{invitation.email}</p>
              <p className="mt-1 text-xs text-muted">{roleLabels[invitation.role]} · انقضا {new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium" }).format(new Date(invitation.expiresAt))}</p>
            </div>
            <button type="button" disabled={pending && revokingId === invitation.id} onClick={() => revoke(invitation.id)} className="min-h-10 rounded-lg border border-hairline px-3 text-sm text-ink disabled:opacity-60">لغو دعوت</button>
          </li>)}
        </ul>}
      </section>
    </div>
  );
}
