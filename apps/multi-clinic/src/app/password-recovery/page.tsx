import { ApiForm } from "@/components/api-form";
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
      <h2>ثبت گذرواژه تازه</h2>
      <ApiForm
        endpoint="/api/auth/password-recovery/complete"
        submitLabel="تغییر گذرواژه"
        fields={[
          {
            name: "token",
            label: "کد خصوصی بازیابی",
            required: true,
            maxLength: 128,
            direction: "ltr",
          },
          {
            name: "password",
            label: "گذرواژه تازه (حداقل ۱۲ نویسه)",
            type: "password",
            required: true,
            minLength: 12,
            maxLength: 128,
            autoComplete: "new-password",
          },
        ]}
      />
    </section>
  );
}
