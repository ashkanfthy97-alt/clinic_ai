"use client";

import { useActionState } from "react";
import { loginPlatformAdmin, type PlatformLoginState } from "@/app/actions/platform-auth";

const initialState: PlatformLoginState = {};

export function PlatformLoginForm() {
  const [state, action, pending] = useActionState(loginPlatformAdmin, initialState);
  return <form action={action} className="mt-6 space-y-4">
    <label className="block text-sm font-medium text-ink">ایمیل مدیر پلتفرم<input name="email" type="email" autoComplete="username" required maxLength={254} dir="ltr" className="mt-1.5 min-h-11 w-full rounded-xl border border-hairline bg-white px-3" /></label>
    <label className="block text-sm font-medium text-ink">گذرواژه<input name="password" type="password" autoComplete="current-password" required maxLength={256} className="mt-1.5 min-h-11 w-full rounded-xl border border-hairline bg-white px-3" /></label>
    <button type="submit" disabled={pending} className="min-h-11 w-full rounded-xl bg-brand px-4 font-semibold text-white disabled:opacity-60">{pending ? "در حال ورود…" : "ورود به مدیریت پلتفرم"}</button>
    {state.error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{state.error}</p>}
  </form>;
}
