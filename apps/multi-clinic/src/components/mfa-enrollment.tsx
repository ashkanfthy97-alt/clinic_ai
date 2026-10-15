"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
export function MfaEnrollment() {
  const [secret, setSecret] = useState(""),
    [code, setCode] = useState(""),
    [codes, setCodes] = useState<string[]>([]),
    [pending, setPending] = useState(false),
    [message, setMessage] = useState("");
  async function request(action: "begin" | "confirm") {
    setPending(true);
    setMessage("");
    try {
      const response = await fetch("/api/auth/mfa", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, code }),
      });
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (action === "begin") setSecret(result.secret);
      else {
        setCodes(result.recoveryCodes);
        setSecret("");
        setCode("");
        setMessage("عامل دوم فعال شد. کدهای بازیابی را در جای امن ذخیره کنید.");
      }
    } catch {
      setMessage("درخواست انجام نشد. کد را بررسی کنید یا کمی بعد تلاش کنید.");
    } finally {
      setPending(false);
    }
  }
  function confirm(event: FormEvent) {
    event.preventDefault();
    void request("confirm");
  }
  return (
    <article className="entry-card">
      <h2>فعال‌سازی عامل دوم مدیر</h2>
      <p>
        کد شش‌رقمی برنامه رمزساز هر ۳۰ ثانیه تغییر می‌کند. عملیات مدیریتی تا
        تأیید این مرحله بسته است.
      </p>
      {!secret && !codes.length && (
        <button
          type="button"
          className="button"
          disabled={pending}
          onClick={() => void request("begin")}
        >
          ساخت کلید رمزساز
        </button>
      )}
      {secret && (
        <>
          <p>
            کلید زیر را در برنامه رمزساز با نام «شبکه سلامت» و گزینه TOTP وارد
            کنید. کلید را با دیگران به اشتراک نگذارید.
          </p>
          <label htmlFor="mfa-secret">کلید خصوصی رمزساز</label>
          <textarea id="mfa-secret" dir="ltr" readOnly value={secret} />
          <form className="api-form" onSubmit={confirm}>
            <label htmlFor="mfa-code">کد شش‌رقمی رمزساز</label>
            <input
              id="mfa-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              dir="ltr"
            />
            <button className="button" disabled={pending}>
              تأیید و فعال‌سازی
            </button>
          </form>
        </>
      )}
      {codes.length > 0 && (
        <>
          <p>
            این هشت کد فقط اکنون نمایش داده می‌شوند. هر کد برای یک ورود جایگزین
            عامل دوم است؛ کپی کنید و خارج از این مرورگر نگه دارید.
          </p>
          <label htmlFor="recovery-codes">کدهای بازیابی خصوصی</label>
          <textarea
            id="recovery-codes"
            dir="ltr"
            readOnly
            rows={8}
            value={codes.join("\n")}
          />
          <Link className="button" href="/workspace/platform">
            رفتن به مدیریت پلتفرم
          </Link>
        </>
      )}
      <p role="status" aria-live="polite">
        {pending ? "در حال انجام…" : message}
      </p>
    </article>
  );
}
