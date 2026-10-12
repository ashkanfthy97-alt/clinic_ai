"use client";

import { useCallback, useEffect, useState, useTransition } from "react";

import { submitPublicBooking, initializePublicBooking, getPublicSlotsResult } from "@/app/actions/public-booking";
import { Button, ButtonLink } from "@/components/ui/button";
import { makeBookingRequestId, publicSlotsStatus, type PublicSlot, type PublicSlotsStatus } from "@/lib/booking/public-slot-state";
import { formatPersianDate, formatPersianDayNumber, formatPersianMonth, formatPersianWeekday, getIsoWeek, getSaturdayOfIsoWeek, shiftIsoDate } from "@/lib/booking/persian-calendar";
import { publicCopy as c } from "@/lib/i18n";

import { BookingAssistant } from "./booking-assistant";
import { PhoneOtpForm } from "./phone-otp-form";
import type { LocalBookingDemoOtp } from "@/lib/booking/demo-otp";

const field = "mt-2 min-h-12 w-full rounded-field border border-hairline bg-surface px-4 text-base";

const timeLabel = (value: string) =>
  value.slice(11).replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);

export function BookingForm({
  doctors,
  today,
  maxDate,
  initialService,
  clinicSlug = "meshgin-clinic",
  demoOtp,
}: {
  doctors: { id: number; name: string }[];
  today: string;
  maxDate: string;
  initialService: string;
  clinicSlug?: string;
  demoOtp?: LocalBookingDemoOtp;
}) {
  const [service, setService] = useState(
    c.serviceOptions.some((option) => option.id === initialService) ? initialService : "checkup",
  );
  const [doctor, setDoctor] = useState(doctors[0]?.id ?? 0);
  const [date, setDate] = useState(today);
  const [weekStart, setWeekStart] = useState(() => getSaturdayOfIsoWeek(today));
  const [slotRetry, setSlotRetry] = useState(0);
  const [slotResult, setSlotResult] = useState<{ key: string; status: PublicSlotsStatus; slots: PublicSlot[] }>({ key: "", status: "loading", slots: [] });
  const [selected, setSelected] = useState("");
  const [stage, setStage] = useState(0);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [verified, setVerified] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<number | null>(null);
  const [mode, setMode] = useState<"manual" | "assistant">("manual");
  const [requestId, setRequestId] = useState<string | null>(null);
  const [setupFailed, setSetupFailed] = useState(false);
  const [pending, start] = useTransition();
  const [draftSlot, setDraftSlot] = useState("");
  const slotRequestKey = `${clinicSlug}:${doctor}:${date}:${slotRetry}:${draftSlot}`;
  const currentSlotResult = slotResult.key === slotRequestKey;
  const slotStatus = currentSlotResult ? slotResult.status : "loading";
  const slots = currentSlotResult ? slotResult.slots : [];

  const initializeRequest = useCallback(async () => {
    try {
      const result = await initializePublicBooking();
      const id = makeBookingRequestId(result.ok, () => window.crypto.randomUUID());
      if (!id) throw new Error("Booking initialization failed");
      setRequestId(id);
      setSetupFailed(false);
    } catch {
      setRequestId(null);
      setSetupFailed(true);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void initializePublicBooking()
      .then((result) => {
        if (cancelled) return;
        const id = makeBookingRequestId(result.ok, () => window.crypto.randomUUID());
        setRequestId(id);
        setSetupFailed(!id);
      })
      .catch(() => {
        if (cancelled) return;
        setRequestId(null);
        setSetupFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const request = doctor ? getPublicSlotsResult(doctor, date, clinicSlug) : Promise.resolve({ ok: true as const, slots: [] });

    void request
      .then((result) => {
        if (cancelled) return;

        const status = publicSlotsStatus(result);
        const nextSlots = status === "available" && result.ok ? result.slots : [];
        setSlotResult({ key: slotRequestKey, status, slots: nextSlots });
        if (draftSlot && result.ok && result.slots.some((slot) => slot.start === draftSlot)) {
          setSelected(draftSlot);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setSlotResult({ key: slotRequestKey, status: "unavailable", slots: [] });
      });

    return () => {
      cancelled = true;
    };
  }, [doctor, date, draftSlot, clinicSlug, slotRetry, slotRequestKey]);

  const submit = () =>
    start(async () => {
      if (!requestId) {
        setSetupFailed(true);
        return;
      }

      setError("");
      try {
        const result = await submitPublicBooking({
          firstName,
          lastName,
          dentistId: doctor,
          slotStart: selected,
          serviceId: service,
          requestId,
          clinicSlug,
        });

        if (!result.ok) {
          setError(result.error ?? c.failed);
          if (result.error === c.invalidCode) setVerified(false);
          return;
        }

        if (result.appointmentId) setReceipt(result.appointmentId);
        else setError(c.failed);
      } catch {
        setError(c.failed);
      }
    });

  const summary = (
    <div className="space-y-4">
      <p className="text-sm text-muted">{c.summary}</p>
      <h3 className="text-lg font-semibold">
        {c.serviceOptions.find((option) => option.id === service)?.title}
      </h3>
      <p>{doctors.find((item) => item.id === doctor)?.name}</p>
      <p className="text-sm text-muted">{formatPersianDate(date)}</p>
      {selected ? (
        <p className="text-xl font-semibold text-primary" dir="ltr">
          {timeLabel(selected)}
        </p>
      ) : null}
      <p className="border-t border-hairline pt-4 text-xs leading-6 text-muted">{c.dailyNotice}</p>
    </div>
  );

  if (receipt) {
    return (
      <section className="mx-auto max-w-xl rounded-card border border-hairline bg-surface p-8 text-center">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-primary-tint text-3xl text-primary">
          ✓
        </div>
        <h2 className="text-2xl font-semibold">{c.booked}</h2>
        <p className="mt-4 text-muted">
          {c.receipt}: <span className="font-semibold text-ink">{new Intl.NumberFormat("fa-IR", { useGrouping: false }).format(receipt)}</span>
        </p>
        <div className="my-6 rounded-card bg-app p-5">{summary}</div>
        <ButtonLink href="/portal/login">{c.login}</ButtonLink>
      </section>
    );
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_320px]">
      <section className="rounded-card border border-hairline bg-surface p-5 sm:p-8">
        <ol className="mb-7 flex items-center gap-3 border-b border-hairline pb-6 text-sm">
          <li className={stage === 0 ? "font-semibold text-primary" : "text-muted"}>۱ · {c.chooseTime}</li>
          <span aria-hidden="true">←</span>
          <li className={stage === 1 ? "font-semibold text-primary" : "text-muted"}>۲ · {c.phone}</li>
        </ol>

        {setupFailed ? (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-field bg-danger-tint p-4 text-sm text-danger" role="alert">
            <span>{c.bookingSetupFailed}</span>
            <Button type="button" variant="secondary" size="sm" onClick={initializeRequest}>
              {c.retry}
            </Button>
          </div>
        ) : null}

        {stage === 0 ? (
          <>
            <div className="mb-7 grid grid-cols-2 gap-2 rounded-field bg-sunken p-1">
              <button
                type="button"
                aria-pressed={mode === "manual"}
                onClick={() => setMode("manual")}
                className={`min-h-11 rounded-lg px-2 text-sm ${mode === "manual" ? "bg-surface text-primary shadow-sm" : "text-muted"}`}
              >
                {c.manual}
              </button>
              <button
                type="button"
                aria-pressed={mode === "assistant"}
                onClick={() => setMode("assistant")}
                className={`min-h-11 rounded-lg px-2 text-sm ${mode === "assistant" ? "bg-surface text-primary shadow-sm" : "text-muted"}`}
              >
                {c.assistant}
              </button>
            </div>

            {mode === "assistant" ? (
              <BookingAssistant
                clinicSlug={clinicSlug}
                onDraft={(draft) => {
                  setSelected("");
                  if (draft.serviceId) setService(draft.serviceId);
                  if (draft.dentistId) setDoctor(draft.dentistId);
                  if (draft.slotStart) {
                    const draftDate = draft.slotStart.slice(0, 10);
                    setDate(draftDate);
                    setWeekStart(getSaturdayOfIsoWeek(draftDate));
                    setDraftSlot(draft.slotStart);
                  }
                  setMode("manual");
                }}
              />
            ) : null}

            <div className="grid gap-5 sm:grid-cols-2">
              <label className="block text-sm font-medium">
                {c.chooseService}
                <select value={service} onChange={(event) => setService(event.target.value)} className={field}>
                  {c.serviceOptions.map((option) => (
                    <option key={option.id} value={option.id}>{option.title}</option>
                  ))}
                </select>
              </label>
              <label className="block text-sm font-medium">
                {c.chooseDoctor}
                <select
                  value={doctor}
                  onChange={(event) => {
                    setSelected("");
                    setDoctor(Number(event.target.value));
                    setDraftSlot("");
                  }}
                  className={field}
                  disabled={!doctors.length}
                >
                  {doctors.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
                </select>
              </label>
            </div>
            {!doctors.length ? <p role="status" className="mt-5 text-sm text-muted">{c.noDoctors}</p> : null}

            <label className="mt-6 block text-sm font-medium">
              {c.chooseDate}
              <div className="mt-2 rounded-field border border-hairline bg-surface p-3 sm:p-4" dir="rtl">
                {(() => {
                  const week = getIsoWeek(weekStart);
                  const availableDates = week.filter((day) => day >= today && day <= maxDate);
                  const firstDate = availableDates[0] ?? today;
                  const lastDate = availableDates.at(-1) ?? today;
                  const firstMonth = formatPersianMonth(firstDate);
                  const lastMonth = formatPersianMonth(lastDate);
                  const canGoBack = weekStart > getSaturdayOfIsoWeek(today);
                  const canGoForward = shiftIsoDate(weekStart, 7) <= maxDate;

                  const moveWeek = (offset: number) => {
                    const nextWeekStart = shiftIsoDate(weekStart, offset * 7);
                    const nextWeek = getIsoWeek(nextWeekStart);
                    const nextDate = nextWeek.find((day) => day >= today && day <= maxDate);
                    if (!nextDate) return;
                    setWeekStart(nextWeekStart);
                    setDate(nextDate);
                    setSelected("");
                    setDraftSlot("");
                  };

                  return (
                    <>
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          aria-label="هفتهٔ قبل"
                          disabled={!canGoBack}
                          onClick={() => moveWeek(-1)}
                          className="flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-hairline text-primary transition hover:bg-primary-tint disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <span aria-hidden="true">→</span>
                        </button>
                        <span className="text-sm font-semibold text-ink" aria-live="polite">
                          {firstMonth === lastMonth ? firstMonth : `${firstMonth} – ${lastMonth}`}
                        </span>
                        <button
                          type="button"
                          aria-label="هفتهٔ بعد"
                          disabled={!canGoForward}
                          onClick={() => moveWeek(1)}
                          className="flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-hairline text-primary transition hover:bg-primary-tint disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <span aria-hidden="true">←</span>
                        </button>
                      </div>
                      <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
                        {week.map((day) => {
                          const disabled = day < today || day > maxDate;
                          const isSelected = day === date;
                          return (
                            <button
                              key={day}
                              type="button"
                              disabled={disabled}
                              aria-pressed={isSelected}
                              aria-label={formatPersianDate(day)}
                              onClick={() => {
                                setSelected("");
                                setDate(day);
                                setDraftSlot("");
                              }}
                              className={`flex min-h-[4.5rem] flex-col items-center justify-center rounded-lg border px-2 py-2 text-sm transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-35 ${isSelected ? "border-primary bg-primary-tint text-primary" : "border-hairline bg-surface text-ink hover:border-primary/50"}`}
                            >
                              <span className="text-xs text-muted">{formatPersianWeekday(day)}</span>
                              <span className="mt-1 text-lg font-semibold">{formatPersianDayNumber(day)}</span>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  );
                })()}
              </div>
              <span className="mt-2 block text-xs text-muted">{formatPersianDate(date)}</span>
            </label>

            <fieldset className="mt-7" aria-busy={slotStatus === "loading"}>
              <legend className="mb-3 text-sm font-medium">{c.chooseTime}</legend>
              {slotStatus === "loading" ? (
                <p role="status" className="rounded-field bg-app p-4 text-sm text-muted">{c.loading}</p>
              ) : null}
              {slotStatus === "unavailable" ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-field bg-danger-tint p-4 text-sm text-danger" role="alert">
                  <span>{c.slotsUnavailable}</span>
                  <Button type="button" variant="secondary" size="sm" onClick={() => setSlotRetry((value) => value + 1)}>
                    {c.retry}
                  </Button>
                </div>
              ) : null}
              {slotStatus === "empty" ? (
                <p role="status" className="rounded-field bg-app p-4 text-sm leading-7 text-muted">{c.noSlots}</p>
              ) : null}
              {slotStatus === "available" ? (
                <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                  {slots.map((slot) => (
                    <label
                      key={slot.start}
                      className={`flex min-h-12 cursor-pointer items-center justify-center rounded-field border text-base has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary ${selected === slot.start ? "border-primary bg-primary-tint text-primary" : "border-hairline bg-surface"}`}
                    >
                      <input
                        type="radio"
                        name="slot"
                        className="sr-only"
                        value={slot.start}
                        checked={selected === slot.start}
                        onChange={() => setSelected(slot.start)}
                      />
                      {timeLabel(slot.start)}
                    </label>
                  ))}
                </div>
              ) : null}
            </fieldset>

            <div className="mt-8 flex justify-end">
              <Button type="button" size="lg" disabled={!selected || slotStatus !== "available" || !requestId} onClick={() => setStage(1)}>
                {c.next}<span aria-hidden="true">←</span>
              </Button>
            </div>
          </>
        ) : (
          <>
            <div className="mb-6 grid gap-5 sm:grid-cols-2">
              <label className="block text-sm font-medium">
                {c.firstName}
                <input value={firstName} onChange={(event) => setFirstName(event.target.value)} autoComplete="given-name" maxLength={80} className={field} />
              </label>
              <label className="block text-sm font-medium">
                {c.lastName}
                <input value={lastName} onChange={(event) => setLastName(event.target.value)} autoComplete="family-name" maxLength={80} className={field} />
              </label>
            </div>
            {!verified ? (
              <PhoneOtpForm purpose="booking" clinicSlug={clinicSlug} onVerified={() => setVerified(true)} demoOtp={demoOtp} />
            ) : (
              <div className="space-y-5">
                <p role="status" className="rounded-field bg-primary-tint p-4 text-sm text-primary">{c.verified}</p>
                <Button
                  type="button"
                  size="lg"
                  className="w-full"
                  disabled={pending || !requestId || !firstName.trim() || !lastName.trim()}
                  onClick={submit}
                >
                  {pending ? c.loading : c.finalBook}
                </Button>
              </div>
            )}
            <Button type="button" variant="ghost" className="mt-5" disabled={pending} onClick={() => { setStage(0); setError(""); }}>
              {c.back}
            </Button>
          </>
        )}

        {error ? <p role="alert" className="mt-5 rounded-field bg-danger-tint p-4 text-sm text-danger">{error}</p> : null}
      </section>
      <aside className="rounded-card border border-hairline bg-surface p-6 lg:sticky lg:top-6">{summary}</aside>
    </div>
  );
}
