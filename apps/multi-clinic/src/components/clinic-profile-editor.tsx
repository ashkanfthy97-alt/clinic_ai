"use client";
import { useId, useState, type FormEvent } from "react";
import { InsuranceContractsFields } from "./insurance-fields";
import type { InsuranceContracts } from "@/lib/insurance";
import { useRouter } from "next/navigation";
type Faq = { question: string; answer: string };
type Profile = {
  insuranceContracts?: InsuranceContracts;
  name: string;
  description: string | null;
  publicPhone: string | null;
  publicAddress: string | null;
  languages: string[];
  amenities: string[];
  faq: Faq[];
  profileStatus: string;
  profileReviewReason: string | null;
};
type Branch = { name: string; city: string; address: string } | null;
const labels: Record<string, string> = {
  draft: "پیش‌نویس",
  pending_review: "در انتظار بازبینی",
  published: "منتشر شده",
  changes_requested: "نیازمند اصلاح",
  suspended: "تعلیق شده",
};
export function ClinicProfileEditor({
  clinicId,
  profile,
  branch,
}: {
  clinicId: string;
  profile: Profile;
  branch: Branch;
}) {
  const id = useId(),
    router = useRouter(),
    [faq, setFaq] = useState(profile.faq),
    [pending, setPending] = useState(false),
    [message, setMessage] = useState("");
  const fields = [
    { name: "name", label: "نام عمومی کلینیک", value: profile.name, max: 160 },
    {
      name: "description",
      label: "معرفی عمومی",
      value: profile.description ?? "",
      max: 1500,
      multiline: true,
    },
    {
      name: "publicPhone",
      label: "تلفن عمومی",
      value: profile.publicPhone ?? "",
      max: 40,
    },
    {
      name: "publicAddress",
      label: "نشانی عمومی",
      value: profile.publicAddress ?? "",
      max: 300,
    },
    {
      name: "languages",
      label: "زبان‌ها (با ویرگول جدا کنید)",
      value: profile.languages.join(","),
      max: 1000,
    },
    {
      name: "amenities",
      label: "امکانات و دسترس‌پذیری (با ویرگول جدا کنید)",
      value: profile.amenities.join(","),
      max: 1000,
    },
    {
      name: "branchName",
      label: "نام شعبه اصلی",
      value: branch?.name ?? "",
      max: 160,
    },
    { name: "city", label: "شهر شعبه", value: branch?.city ?? "", max: 100 },
    {
      name: "branchAddress",
      label: "نشانی شعبه",
      value: branch?.address ?? "",
      max: 300,
    },
  ];
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget),
      button = (event.nativeEvent as SubmitEvent)
        .submitter as HTMLButtonElement | null;
    const values: Record<string, string> = {};
    for (const field of fields)
      values[field.name] = String(data.get(field.name) ?? "");
    values.faq = JSON.stringify(faq);
    values.insuranceContracts = String(data.get("insuranceContracts") ?? "");
    setPending(true);
    setMessage("");
    try {
      const endpoint = `/api/clinics/${clinicId}/profile`;
      const send = async (body: Record<string, string>) => {
        const response = await fetch(endpoint, {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        if (!response.ok) throw new Error();
      };
      await send(values);
      if (button?.value === "submit") await send({ action: "submit" });
      setMessage(
        button?.value === "submit"
          ? "پروفایل برای بازبینی ارسال شد."
          : "پیش‌نویس ذخیره شد.",
      );
      router.refresh();
    } catch {
      setMessage("ذخیره انجام نشد. اطلاعات اجباری و دسترسی را بررسی کنید.");
    } finally {
      setPending(false);
    }
  }
  return (
    <article className="entry-card">
      <h2>پروفایل عمومی</h2>
      <p>
        وضعیت: {labels[profile.profileStatus]}
        {profile.profileReviewReason && ` · ${profile.profileReviewReason}`}
      </p>
      <p>
        ویرایش، اطلاعات را به پیش‌نویس برمی‌گرداند و تا بازبینی دوباره نمایش
        عمومی ندارد. مشخصه‌های تأییدشده را مدیر پلتفرم ثبت می‌کند.
      </p>
      <form className="api-form" onSubmit={submit} aria-busy={pending}>
        <fieldset disabled={pending || profile.profileStatus === "suspended"}>
<InsuranceContractsFields value={profile.insuranceContracts}/>
          {fields.map((field) => (
            <div className="form-field" key={field.name}>
              <label htmlFor={`${id}-${field.name}`}>
                {field.label}
                {["languages", "amenities"].includes(field.name)
                  ? " (اختیاری)"
                  : " *"}
              </label>
              {field.multiline ? (
                <textarea
                  id={`${id}-${field.name}`}
                  name={field.name}
                  defaultValue={field.value}
                  maxLength={field.max}
                  required
                />
              ) : (
                <input
                  id={`${id}-${field.name}`}
                  name={field.name}
                  defaultValue={field.value}
                  maxLength={field.max}
                  required={!["languages", "amenities"].includes(field.name)}
                />
              )}
            </div>
          ))}
          <h3>پرسش‌های رایج</h3>
          {faq.map((item, i) => (
            <div className="form-field" key={i}>
              <label htmlFor={`${id}-q-${i}`}>پرسش {i + 1}</label>
              <input
                id={`${id}-q-${i}`}
                required
                maxLength={200}
                value={item.question}
                onChange={(e) =>
                  setFaq(
                    faq.map((row, n) =>
                      n === i ? { ...row, question: e.target.value } : row,
                    ),
                  )
                }
              />
              <label htmlFor={`${id}-a-${i}`}>پاسخ</label>
              <textarea
                id={`${id}-a-${i}`}
                required
                maxLength={1000}
                value={item.answer}
                onChange={(e) =>
                  setFaq(
                    faq.map((row, n) =>
                      n === i ? { ...row, answer: e.target.value } : row,
                    ),
                  )
                }
              />
              <button
                type="button"
                className="text-link"
                onClick={() => setFaq(faq.filter((_, n) => n !== i))}
              >
                حذف پرسش {i + 1}
              </button>
            </div>
          ))}
          <button
            type="button"
            className="text-link"
            disabled={faq.length >= 20}
            onClick={() => setFaq([...faq, { question: "", answer: "" }])}
          >
            افزودن پرسش
          </button>
          <button className="button" name="action" value="save">
            ذخیره پیش‌نویس
          </button>
          <button className="button" name="action" value="submit">
            ذخیره و ارسال برای بازبینی
          </button>
        </fieldset>
      </form>
      <p role="status" aria-live="polite">
        {pending ? "در حال ذخیره…" : message}
      </p>
    </article>
  );
}
