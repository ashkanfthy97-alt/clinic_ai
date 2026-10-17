import { ApiForm } from "@/components/api-form";
import Link from "next/link";
import {emailProvider} from "@/lib/notifications/email-provider";
export const dynamic='force-dynamic';
export default function RecoveryPage() {
  return (
    <section className="wrap page-section narrow">
      <h1>بازیابی گذرواژه</h1>
      <p>
        ایمیل حساب خود را وارد کنید. کد خصوصی بازیابی ۳۰ دقیقه اعتبار دارد.
        تغییر گذرواژه، کد عامل دوم مدیر را غیرفعال نمی‌کند.
      </p>
      {!emailProvider.configured ? <p role="alert">ارسال ایمیل بازیابی هنوز راه‌اندازی نشده است. برای بازیابی دسترسی با پشتیبانی تماس بگیرید.</p> : <ApiForm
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
      />}
      <p className="auth-footer-link">کد بازیابی دارید؟ <Link href="/password-reset">ثبت گذرواژهٔ جدید</Link></p>
      <Link className="text-link" href="/login">بازگشت به ورود</Link>
    </section>
  );
}
