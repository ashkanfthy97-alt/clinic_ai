import { ApiForm } from "@/components/api-form";

const fields: import("@/components/api-form").FormField[] = [
  {
    name: "legalName",
    label: "نام قانونی کلینیک (خصوصی، برای بررسی)",
    required: true,
    maxLength: 200,
  },
  {
    name: "clinicName",
    label: "نام عمومی کلینیک",
    required: true,
    maxLength: 160,
  },
  {
    name: "treatmentCategory",
    label: "حوزه خدمات",
    required: true,
    maxLength: 100,
  },
  {
    name: "contactName",
    label: "نام فرد مسئول درخواست",
    required: true,
    maxLength: 160,
  },
  {
    name: "contactEmail",
    label: "ایمیل دریافت دعوت مالک",
    type: "email",
    required: true,
    maxLength: 254,
    direction: "ltr",
  },
  {
    name: "contactPhone",
    label: "شماره تماس مسئول (خصوصی)",
    required: true,
    maxLength: 40,
    direction: "ltr",
  },
  {
    name: "requestedSlug",
    label: "شناسه پیشنهادی صفحه (حروف کوچک انگلیسی، عدد و خط تیره)",
    maxLength: 80,
    direction: "ltr",
  },
  {
    name: "publicAddress",
    label: "نشانی عمومی کلینیک (اختیاری)",
    maxLength: 300,
  },
  {
    name: "description",
    label: "معرفی عمومی کلینیک (اختیاری)",
    type: "textarea",
    maxLength: 1500,
  },
];
export default function ApplicationPage() {
  return (
    <section className="wrap page-section narrow">
      <p className="eyebrow">برای مدیران کلینیک</p>
      <h1>درخواست عضویت کلینیک</h1>
      <p>
        درخواست شما برای بررسی مدیر پلتفرم ثبت می‌شود. ثبت این فرم حساب یا
        دسترسی مالک ایجاد نمی‌کند.
      </p>
      <p>
        اطلاعات تماس و نام قانونی تنها برای بررسی و دعوت نگهداری می‌شود. نام
        عمومی، معرفی و نشانی پس از بازبینی قابل انتشار است. نسخه رضایت:
        ۲۰۲۶/۱۰/۱۲.
      </p>
      <ApiForm
        endpoint="/api/clinic-applications"
        submitLabel="ثبت درخواست بررسی"
        successMessage="درخواست ثبت شد و در انتظار بررسی است. تأیید و دعوت مالک در مرحله بعد انجام می‌شود."
        fixedValues={{ consentVersion: "2026-10-12" }}
        fields={[
          ...fields,
          {
            name: "consentAccepted",
            label:
              "اطلاعیه حریم خصوصی را خواندم و با استفاده از اطلاعات برای بررسی درخواست و تماس موافقم",
            type: "select",
            required: true,
            options: [
              { value: "", label: "انتخاب کنید" },
              { value: "yes", label: "موافقم" },
            ],
          },
        ]}
      />
      <h2>پیگیری یا اصلاح درخواست قبلی</h2>
      <ApiForm
        endpoint="/api/clinic-applications/edit"
        submitLabel="نمایش نتیجه بررسی"
        fixedValues={{ action: "status" }}
        fields={[
          {
            name: "editToken",
            label: "کد خصوصی پیگیری",
            required: true,
            maxLength: 128,
            direction: "ltr",
          },
        ]}
      />
      <ApiForm
        endpoint="/api/clinic-applications/edit"
        submitLabel="ارسال اصلاحات برای بررسی دوباره"
        fixedValues={{ consentVersion: "2026-10-12", consentAccepted: "yes" }}
        fields={[
          {
            name: "editToken",
            label: "کد خصوصی اصلاح",
            required: true,
            maxLength: 128,
            direction: "ltr",
          },
          ...fields,
        ]}
      />
    </section>
  );
}
