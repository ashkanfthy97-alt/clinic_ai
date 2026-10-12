import { ApiForm } from "@/components/api-form";

export default function ApplicationPage() {
  return <section className="wrap page-section narrow"><p className="eyebrow">برای مدیران کلینیک</p><h1>درخواست عضویت کلینیک</h1>
    <p>درخواست شما برای بررسی مدیر پلتفرم ثبت می‌شود. ثبت این فرم حساب یا دسترسی مالک ایجاد نمی‌کند.</p>
    <ApiForm endpoint="/api/clinic-applications" submitLabel="ثبت درخواست بررسی" successMessage="درخواست ثبت شد و در انتظار بررسی است. تأیید و دعوت مالک در مرحله بعد انجام می‌شود." fields={[
      { name: "clinicName", label: "نام کلینیک", required: true, maxLength: 160 },
      { name: "treatmentCategory", label: "حوزه خدمات", required: true, maxLength: 100 },
      { name: "contactName", label: "نام فرد مسئول درخواست", required: true, maxLength: 160 },
      { name: "contactEmail", label: "ایمیل دریافت دعوت مالک", type: "email", required: true, maxLength: 254, direction: "ltr" },
      { name: "contactPhone", label: "شماره تماس مسئول (اختیاری، غیرعمومی)", maxLength: 40, direction: "ltr" },
      { name: "requestedSlug", label: "شناسه پیشنهادی صفحه (حروف کوچک انگلیسی، عدد و خط تیره)", maxLength: 80, direction: "ltr" },
      { name: "publicAddress", label: "نشانی عمومی کلینیک (اختیاری)", maxLength: 300 },
      { name: "description", label: "معرفی عمومی کلینیک (اختیاری)", type: "textarea", maxLength: 1500 },
    ]} />
  </section>;
}
