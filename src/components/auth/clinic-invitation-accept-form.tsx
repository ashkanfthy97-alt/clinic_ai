"use client";

import Link from "next/link";
import { useEffect, useState, useTransition, type FormEvent } from "react";
import { acceptClinicInvitation, previewClinicInvitation, type InvitationActionResult } from "@/app/actions/clinic-invitations";

export function ClinicInvitationAcceptForm({ isAuthenticated }: { isAuthenticated: boolean }) {
  const [token, setToken] = useState("");
  const [preview, setPreview] = useState<InvitationActionResult | null>(null);
  const [result, setResult] = useState<InvitationActionResult | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const raw = window.location.hash.slice(1);
    const pendingPreview = raw
      ? previewClinicInvitation(raw)
      : Promise.resolve({ ok: false, error: "پیوند دعوت ناقص است. پیوند کامل را از ایمیل یا مالک مطب باز کنید." });
    void pendingPreview.then((value) => { setToken(raw); setPreview(value); });
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    data.set("token", window.location.hash.slice(1));
    startTransition(async () => {
      const accepted = await acceptClinicInvitation(data);
      setResult(accepted);
      if (accepted.ok) window.history.replaceState(null, "", window.location.pathname);
    });
  }

  return <div className="mx-auto max-w-xl rounded-2xl border border-hairline bg-surface p-6 shadow-sm md:p-8">
    <h1 className="text-2xl font-bold text-ink">پذیرش دعوت همکاری</h1>
    {pending && !preview && <p className="mt-4 text-sm text-muted" role="status">در حال بررسی پیوند…</p>}
    {preview?.ok && <>
      <p className="mt-4 leading-7 text-muted">دعوت پیوستن به <strong className="text-ink">{preview.clinicName}</strong> با نقش {preview.role === "doctor" ? "پزشک" : "منشی"} معتبر است.</p>
      <form onSubmit={submit} className="mt-6 space-y-4">
        {!isAuthenticated && <>
          <label className="block text-sm font-medium text-ink">نام و نام خانوادگی<input name="fullName" required minLength={2} maxLength={120} autoComplete="name" className="mt-1.5 min-h-11 w-full rounded-xl border border-hairline px-3" /></label>
          <label className="block text-sm font-medium text-ink">گذرواژه<input name="password" type="password" required minLength={12} maxLength={128} autoComplete="new-password" className="mt-1.5 min-h-11 w-full rounded-xl border border-hairline px-3" /><span className="mt-1 block text-xs text-muted">حداقل ۱۲ نویسه</span></label>
        </>}
        {isAuthenticated && <p className="rounded-xl bg-canvas p-3 text-sm leading-6 text-muted">دعوت فقط برای حسابی پذیرفته می‌شود که ایمیل آن با گیرندهٔ دعوت یکسان باشد.</p>}
        <button type="submit" disabled={pending || !token} className="min-h-11 w-full rounded-xl bg-brand px-4 font-semibold text-white disabled:opacity-60">{pending ? "در حال پذیرش…" : "پذیرش و ورود به مطب"}</button>
      </form>
      {result?.error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm leading-6 text-red-800">{result.error}</p>}
      {!isAuthenticated && <p className="mt-4 text-sm text-muted">اگر قبلاً با این ایمیل حساب ساخته‌اید، <Link className="font-semibold text-brand underline" href="/login">وارد شوید</Link> و سپس پیوند دعوت را دوباره باز کنید.</p>}
    </>}
    {!pending && preview && !preview.ok && <p role="alert" className="mt-4 rounded-xl bg-amber-50 p-3 text-sm leading-6 text-amber-900">{preview.error}</p>}
    {preview === null && <p className="mt-4 text-sm text-muted" role="status">در حال بررسی پیوند…</p>}
  </div>;
}
