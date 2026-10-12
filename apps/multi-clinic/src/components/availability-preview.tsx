"use client";
import { useId, useState, type FormEvent } from "react";
type Choice = { value: string; label: string; timeZone?: string };
export function AvailabilityPreview({
  clinicId,
  branches,
  practitioners,
  services,
}: {
  clinicId: string;
  branches: Choice[];
  practitioners: Choice[];
  services: Choice[];
}) {
  const id = useId(),
    [pending, setPending] = useState(false),
    [message, setMessage] = useState(""),
    [slots, setSlots] = useState<
      Array<{ branchId: string; start: string; end: string }>
    >([]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    setPending(true);
    setMessage("");
    setSlots([]);
    try {
      const response = await fetch(
        `/api/clinics/${clinicId}/operations/availability`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            branchId: data.get("branchId"),
            practitionerId: data.get("practitionerId"),
            serviceId: data.get("serviceId"),
            localDate: data.get("date"),
          }),
        },
      );
      const result = await response.json();
      if (!response.ok) throw new Error();
      setSlots(result.result);
      if (!result.result.length)
        setMessage(
          "زمان قابل‌رزروی پیدا نشد. وضعیت انتشار، بررسی مدرک و برنامه‌ها را بررسی کنید.",
        );
    } catch {
      setMessage("پیش‌نمایش در دسترس نیست. دوباره تلاش کنید.");
    } finally {
      setPending(false);
    }
  }
  return (
    <article className="entry-card">
      <h2>پیش‌نمایش زمان آزاد</h2>
      <p>
        بازه دو روزه از تاریخ میلادی انتخاب‌شده؛ نمایش ساعت محلی شعبه. ثبت نوبت
        در مرحله بعد فعال می‌شود.
      </p>
      <form className="api-form" onSubmit={submit}>
        {[
          { name: "branchId", label: "شعبه", items: branches },
          { name: "practitionerId", label: "پزشک", items: practitioners },
          { name: "serviceId", label: "خدمت", items: services },
        ].map((x) => (
          <label key={x.name} htmlFor={`${id}-${x.name}`}>
            {x.label}
            <select id={`${id}-${x.name}`} name={x.name} required>
              {x.items.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        ))}
        <label htmlFor={`${id}-date`}>
          تاریخ میلادی
          <input id={`${id}-date`} name="date" type="date" required />
        </label>
        <button
          className="button"
          disabled={
            pending ||
            !branches.length ||
            !practitioners.length ||
            !services.length
          }
        >
          {pending ? "در حال بررسی…" : "نمایش زمان‌ها"}
        </button>
      </form>
      <p role="status">{message}</p>
      <ul>
        {slots.map((s) => (
          <li key={s.start}>
            {new Date(s.start).toLocaleString("fa-IR", {
              timeZone:
                branches.find((b) => b.value === s.branchId)?.timeZone ??
                "Asia/Tehran",
            })}{" "}
            تا{" "}
            {new Date(s.end).toLocaleTimeString("fa-IR", {
              timeZone:
                branches.find((b) => b.value === s.branchId)?.timeZone ??
                "Asia/Tehran",
            })}
          </li>
        ))}
      </ul>
    </article>
  );
}
