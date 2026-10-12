"use client";

import { useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export type FormField = {
  name: string; label: string; type?: "text" | "email" | "password" | "textarea" | "select";
  required?: boolean; maxLength?: number; minLength?: number; value?: string;
  options?: Array<{ value: string; label: string }>; direction?: "ltr" | "rtl";
  autoComplete?: string;
};

export function ApiForm({ endpoint, fields = [], submitLabel, successMessage = "درخواست انجام شد.",
  redirectTo, fixedValues = {}, refresh = false,
}: { endpoint: string; fields?: FormField[]; submitLabel: string; successMessage?: string;
  redirectTo?: "/workspace" | "/login"; fixedValues?: Record<string, string>; refresh?: boolean }) {
  const router = useRouter();
  const id = useId();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || completed) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const payload: Record<string, string> = { ...fixedValues };
    for (const field of fields) {
      const value = data.get(field.name);
      if (typeof value === "string" && (field.required || value.trim())) payload[field.name] = value;
    }
    setPending(true); setMessage(""); setToken(null);
    try {
      const response = await fetch(endpoint, { method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      if (!response.ok) {
        setMessage(response.status === 429 ? "تعداد تلاش‌ها زیاد است. کمی بعد دوباره تلاش کنید." : "درخواست انجام نشد. اطلاعات و دسترسی خود را بررسی کنید و دوباره تلاش کنید.");
        return;
      }
      const result = await response.json();
      if (typeof result.invitationToken === "string") setToken(result.invitationToken);
      setMessage(successMessage); setCompleted(true); form.reset();
      if (redirectTo) { router.replace(redirectTo); router.refresh(); }
      else if (refresh && !result.invitationToken) router.refresh();
    } catch { setMessage("ارتباط برقرار نشد. کمی بعد دوباره تلاش کنید."); }
    finally { setPending(false); }
  }

  return <form className="api-form" onSubmit={submit} aria-busy={pending}>
    {fields.map((field) => <div className="form-field" key={field.name}>
      <label htmlFor={`${id}-${field.name}`}>{field.label}{field.required ? " *" : ""}</label>
      {field.type === "select" ? <select id={`${id}-${field.name}`} name={field.name} required={field.required} defaultValue={field.value} disabled={pending || completed}>
        {field.options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select> : field.type === "textarea" ? <textarea id={`${id}-${field.name}`} name={field.name} required={field.required} maxLength={field.maxLength} rows={4} defaultValue={field.value} disabled={pending || completed} /> :
        <input id={`${id}-${field.name}`} name={field.name} type={field.type ?? "text"} required={field.required}
          maxLength={field.maxLength} minLength={field.minLength} dir={field.direction} autoComplete={field.autoComplete}
          defaultValue={field.value} disabled={pending || completed} />}
    </div>)}
    <button className="button" type="submit" disabled={pending || completed}>{pending ? "در حال انجام…" : submitLabel}</button>
    <p className="form-message" role="status" aria-live="polite">{message}</p>
    {token && <div className="token-result"><p>این کد یک‌بارمصرف فقط اکنون نمایش داده می‌شود و ۷ روز اعتبار دارد. آن را از مسیر مورد اعتماد به دریافت‌کننده بدهید؛ ارسال پیام خودکار فعال نیست.</p>
      <label htmlFor={`${id}-token`}>کد دعوت</label><textarea id={`${id}-token`} dir="ltr" readOnly value={token} rows={2} spellCheck={false} />
      <p>دریافت‌کننده باید در صفحه «پذیرش دعوت» کد و ایمیل منطبق خود را وارد کند.</p>
    </div>}
  </form>;
}
