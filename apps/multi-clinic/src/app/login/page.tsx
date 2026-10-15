import Link from "next/link";
import {GoogleSignIn} from "@/components/google-sign-in";
import { headers } from "next/headers";
import { getSurfaceOrigin } from "@/lib/host-policy";
import { ApiForm } from "@/components/api-form";

export default async function LoginPage() {
  const manager = (await headers()).get("x-clinic-surface") === "manager";
  return (
    <section className="wrap page-section narrow">
      <p className="eyebrow">خوش آمدید</p>
      <h1>{manager ? "ورود مدیر پلتفرم" : "ورود به Clinic AI"}</h1>
      <p>
        با حساب خود وارد شوید. دسترسی هر کلینیک بر اساس عضویت معتبر شما تعیین
        می‌شود.
      </p>
      {!manager && <Link className="button secondary" href={`${getSurfaceOrigin("public")}/patient`}>ورود بیمار با شماره همراه</Link>}
      {!manager && <GoogleSignIn roles={["doctor","receptionist"]} label="ورود با گوگل"/>}
      <ApiForm
        endpoint="/api/auth/login"
        submitLabel="ورود"
        redirectTo={manager ? "/workspace/platform" : "/workspace"}
        fields={[
          {
            name: "email",
            label: "ایمیل",
            type: "email",
            required: true,
            maxLength: 254,
            direction: "ltr",
            autoComplete: "username",
          },
          {
            name: "password",
            label: "گذرواژه",
            type: "password",
            required: true,
            maxLength: 128,
            autoComplete: "current-password",
          },
          ...(manager ? [{
            name: "code",
            label: "کد ۶ رقمی برنامهٔ احراز هویت یا کد بازیابی (رمز عبور نیست)",
            maxLength: 64,
            direction: "ltr" as const,
            autoComplete: "one-time-code",
          }] : []),
        ]}
      />
      {!manager && <div className="auth-help-links">
      <Link href="/password-recovery">
        بازیابی گذرواژه کارکنان
      </Link>
      <Link href="/invitations/accept">
        کد دعوت دارید؟ پذیرش دعوت
      </Link>
      </div>}
      {manager && <p className="auth-footer-link">کد عامل دوم را از برنامهٔ احراز هویت بگیرید؛ رمز عبور را در این کادر تکرار نکنید.</p>}
      {!manager && <p className="auth-footer-link">حساب ندارید؟ <Link href="/register">رفتن به صفحهٔ ثبت‌نام</Link></p>}
    </section>
  );
}
