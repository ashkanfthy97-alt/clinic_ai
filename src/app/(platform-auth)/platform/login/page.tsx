import type { Metadata } from "next";
import { PlatformLoginForm } from "@/components/auth/platform-login-form";

export const metadata: Metadata = { title: "ورود مدیر پلتفرم | ClinicAI", robots: { index: false, follow: false } };

export default function PlatformLoginPage() {
  return <main className="flex min-h-dvh items-center justify-center bg-canvas px-4 py-10">
    <section className="w-full max-w-md rounded-2xl border border-hairline bg-surface p-6 shadow-sm md:p-8">
      <p className="text-sm font-medium text-brand">مدیریت پلتفرم ClinicAI</p>
      <h1 className="mt-2 text-2xl font-bold text-ink">ورود سوپرادمین</h1>
      <p className="mt-3 text-sm leading-7 text-muted">این ورود جدا از حساب‌های کادر مطب است و فقط برای حسابی فعال می‌شود که به‌صورت مدیریتی مجوز گرفته باشد.</p>
      <PlatformLoginForm />
    </section>
  </main>;
}
