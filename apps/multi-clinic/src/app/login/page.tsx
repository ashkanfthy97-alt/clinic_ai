import Link from "next/link";
import {GoogleSignIn} from "@/components/google-sign-in";
import { headers } from "next/headers";
import { getSurfaceOrigin } from "@/lib/host-policy";
import { LoginForm } from "@/components/login-form";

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
      <LoginForm manager={manager}/>
      {!manager && <div className="auth-help-links">
      <Link href="/password-recovery">
        بازیابی گذرواژه کارکنان
      </Link>
      <Link href="/invitations/accept">
        کد دعوت دارید؟ پذیرش دعوت
      </Link>
      </div>}
      {manager && <p className="auth-footer-link">اگر حساب هنوز رمزساز ندارد، پس از ورود آن را در صفحهٔ امنیت فعال می‌کنید. کدهای نسخهٔ محلی در پایگاه تازهٔ سرور معتبر نیستند.</p>}
      {!manager && <p className="auth-footer-link">حساب ندارید؟ <Link href="/register">رفتن به صفحهٔ ثبت‌نام</Link></p>}
    </section>
  );
}
