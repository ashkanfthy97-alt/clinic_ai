"use client";

import { useId, useState, type ReactNode, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { PasswordInput } from "./password-input";
import {registrationMessages} from "@/lib/auth/registration-messages";

export type FormField = {
  name: string;
  label: string;
  type?:
    | "text"
    | "email"
    | "password"
    | "textarea"
    | "select"
    | "checkboxes"
    | "checkbox"
    | "time"
    | "number"
    | "datetime-local";
  required?: boolean;
  maxLength?: number;
  minLength?: number;
  value?: string;
  options?: Array<{ value: string; label: string }>;
  direction?: "ltr" | "rtl";
  autoComplete?: string;
  pattern?: string;
  inputMode?: "numeric" | "text";
  includeEmpty?: boolean;
};

export function ApiForm({
  endpoint,
  fields = [],
  submitLabel,
  successMessage = "درخواست انجام شد.",
  redirectTo,
  fixedValues = {},
  refresh = false,
  onSuccess,
  children,
  extraFieldNames = [],
}: {
  endpoint: string;
  fields?: FormField[];
  submitLabel: string;
  successMessage?: string;
  redirectTo?: "/workspace" | "/workspace/platform" | "/login";
  fixedValues?: Record<string, string>;
  refresh?: boolean;
  onSuccess?: () => void | Promise<void>;
  children?: ReactNode;
  extraFieldNames?: string[];
}) {
  const router = useRouter();
  const id = useId();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [editToken, setEditToken] = useState<string | null>(null);
  const [details, setDetails] = useState("");
  const [completed, setCompleted] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || completed) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const payload: Record<string, string> = { ...fixedValues };
    for (const field of fields) {
      const value =
        field.type === "checkboxes"
          ? data.getAll(field.name).join(",")
          : data.get(field.name);
      if (
        typeof value === "string" &&
        (field.required || field.includeEmpty || value.trim())
      )
        payload[field.name] = value;
    }
    for (const name of extraFieldNames) { const value=data.get(name); if(typeof value === "string") payload[name]=value; }
    setPending(true);
    setMessage("");
    setToken(null);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const failure=await response.json().catch(()=>null);
        setMessage(
          endpoint==='/api/auth/password-recovery' && failure?.errorCode==='RECOVERY_UNAVAILABLE'
            ? 'ارسال ایمیل بازیابی هنوز راه‌اندازی نشده است. برای بازیابی دسترسی با پشتیبانی تماس بگیرید.'
            : endpoint==='/api/auth/register' && typeof failure?.errorCode==='string' && registrationMessages[failure.errorCode]
            ? registrationMessages[failure.errorCode]
            : response.status === 429
            ? "تعداد تلاش‌ها زیاد است. کمی بعد دوباره تلاش کنید."
            : "درخواست انجام نشد. اطلاعات و دسترسی خود را بررسی کنید و دوباره تلاش کنید.",
        );
        return;
      }
      const result = await response.json();
      if (typeof result.editToken === "string") setEditToken(result.editToken);
      if (typeof result.status === "string")
        setDetails(
          (
            {
              pending: "در انتظار بررسی",
              approved: "تأیید شده",
              rejected: "رد شده",
              request_changes: "نیازمند اصلاح",
            } as Record<string, string>
          )[result.status] +
            (typeof result.reviewReason === "string"
              ? ` · ${result.reviewReason}`
              : ""),
        );
      if (typeof result.invitationToken === "string")
        setToken(result.invitationToken);
      setMessage(successMessage);
      setCompleted(
        !refresh ||
          Boolean(result.invitationToken) ||
          Boolean(result.editToken) ||
          Boolean(redirectTo),
      );
      form.reset();
      await onSuccess?.();
      if (redirectTo) {
        router.replace(redirectTo);
        router.refresh();
      } else if (refresh && !result.invitationToken) router.refresh();
    } catch {
      setMessage("ارتباط برقرار نشد. کمی بعد دوباره تلاش کنید.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="api-form" onSubmit={submit} aria-busy={pending}>
      {fields.map((field) => (
        <div className="form-field" key={field.name}>
          {field.type !== "checkbox" && <label htmlFor={`${id}-${field.name}`}>
            {field.label}
            {field.required ? " *" : ""}
          </label>}
          {field.type === "checkbox" ? (
            <label className="consent-choice" htmlFor={`${id}-${field.name}`}>
              <input id={`${id}-${field.name}`} type="checkbox" name={field.name} value="yes" required={field.required} disabled={pending || completed}/>
              <span>{field.label}{field.required ? " *" : ""}</span>
            </label>
          ) : field.type === "checkboxes" ? (
            <fieldset>
              <legend>{field.label}</legend>
              {field.options?.map((option) => (
                <label key={option.value}>
                  <input
                    type="checkbox"
                    name={field.name}
                    value={option.value}
                    defaultChecked={field.value
                      ?.split(",")
                      .includes(option.value)}
                    disabled={pending || completed}
                  />
                  {option.label}
                </label>
              ))}
            </fieldset>
          ) : field.type === "select" ? (
            <select
              id={`${id}-${field.name}`}
              name={field.name}
              required={field.required}
              defaultValue={field.value}
              disabled={pending || completed}
            >
              {field.options?.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          ) : field.type === "textarea" ? (
            <textarea
              id={`${id}-${field.name}`}
              name={field.name}
              required={field.required}
              maxLength={field.maxLength}
              rows={4}
              defaultValue={field.value}
              disabled={pending || completed}
            />
          ) : field.type === "password" ? (
            <PasswordInput
              id={`${id}-${field.name}`}
              name={field.name}
              required={field.required}
              maxLength={field.maxLength}
              minLength={field.minLength}
              dir={field.direction}
              autoComplete={field.autoComplete}
              defaultValue={field.value}
              disabled={pending || completed}
              pattern={field.pattern}
              inputMode={field.inputMode}
            />
          ) : (
            <input
              id={`${id}-${field.name}`}
              name={field.name}
              type={field.type ?? "text"}
              pattern={field.pattern}
              inputMode={field.inputMode}
              required={field.required}
              maxLength={field.maxLength}
              minLength={field.minLength}
              dir={field.direction}
              autoComplete={field.autoComplete}
              defaultValue={field.value}
              disabled={pending || completed}
            />
          )}
        </div>
      ))}
      {children}
      <button className="button" type="submit" disabled={pending || completed}>
        {pending ? "در حال انجام…" : submitLabel}
      </button>
      <p className="form-message" role="status" aria-live="polite">
        {message}
      </p>
      {details && <p role="status">{details}</p>}
      {editToken && (
        <div className="token-result">
          <p>
            کد خصوصی اصلاح درخواست فقط اکنون نمایش داده می‌شود. آن را کپی کنید و
            در جای امن نگه دارید؛ بدون این کد پیگیری یا اصلاح ممکن نیست. ایمیل
            خودکار فعال نیست.
          </p>
          <label htmlFor={`${id}-edit-token`}>کد خصوصی پیگیری و اصلاح</label>
          <textarea
            id={`${id}-edit-token`}
            dir="ltr"
            readOnly
            value={editToken}
            rows={2}
            spellCheck={false}
          />
          <button
            type="button"
            className="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(editToken);
                setMessage("کد کپی شد.");
              } catch {
                setMessage("کد را از کادر انتخاب و کپی کنید.");
              }
            }}
          >
            کپی کد خصوصی
          </button>
        </div>
      )}
      {token && (
        <div className="token-result">
          <p>
            این کد یک‌بارمصرف فقط اکنون نمایش داده می‌شود و ۷ روز اعتبار دارد.
            آن را از مسیر مورد اعتماد به دریافت‌کننده بدهید؛ ارسال پیام خودکار
            فعال نیست.
          </p>
          <label htmlFor={`${id}-token`}>کد دعوت</label>
          <textarea
            id={`${id}-token`}
            dir="ltr"
            readOnly
            value={token}
            rows={2}
            spellCheck={false}
          />
          <p>
            دریافت‌کننده باید در صفحه «پذیرش دعوت» کد و ایمیل منطبق خود را وارد
            کند.
          </p>
        </div>
      )}
    </form>
  );
}
