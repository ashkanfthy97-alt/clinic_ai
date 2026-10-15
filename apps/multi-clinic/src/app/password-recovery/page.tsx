import { ApiForm } from "@/components/api-form";
import Link from "next/link";
export default function RecoveryPage() {
  return (
    <section className="wrap page-section narrow">
      <h1>بازیابی گذرواژه کارکنان</h1>
      <p>
        در صورت فعال بودن ارسال ایمیل، راهنمای بازیابی برای حساب واجد شرایط
        ارسال می‌شود.
      </p>
      <ApiForm
        endpoint="/api/auth/password-recovery"
        submitLabel="درخواست راهنمای بازیابی"
        successMessage="اگر حساب واجد شرایط باشد، راهنمای بازیابی ارسال می‌شود."
        fields={[
          {
            name: "email",
            label: "ایمیل",
            type: "email",
            required: true,
            maxLength: 254,
            direction: "ltr",
          },
        ]}
      />
      <p className="auth-footer-link">کد بازیابی دارید؟ <Link href="/password-reset">ثبت گذرواژهٔ جدید</Link></p>
      <Link className="text-link" href="/login">بازگشت به ورود</Link>
    </section>
  );
}
