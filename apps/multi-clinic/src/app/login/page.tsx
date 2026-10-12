import Link from "next/link";
import { ApiForm } from "@/components/api-form";

export default function LoginPage() {
  return (
    <section className="wrap page-section narrow">
      <p className="eyebrow">دسترسی به فضای همکاری</p>
      <h1>ورود به شبکه سلامت</h1>
      <p>
        با حساب خود وارد شوید. دسترسی هر کلینیک بر اساس عضویت معتبر شما تعیین
        می‌شود.
      </p>
      <ApiForm
        endpoint="/api/auth/login"
        submitLabel="ورود"
        redirectTo="/workspace"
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
          {
            name: "code",
            label: "کد عامل دوم یا بازیابی (برای مدیر پلتفرم)",
            maxLength: 64,
            direction: "ltr",
            autoComplete: "one-time-code",
          },
        ]}
      />
      <Link className="text-link" href="/password-recovery">
        بازیابی گذرواژه کارکنان
      </Link>
      <Link className="text-link" href="/invitations/accept">
        کد دعوت دارید؟ پذیرش دعوت
      </Link>
    </section>
  );
}
