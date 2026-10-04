/**
 * Display formatting helpers — Persian (fa-IR), Jalali calendar.
 * Pure functions, no domain logic. All user-facing output uses
 * Persian digits and the Solar Hijri calendar via Intl.
 * Tabular-numeral alignment is applied by the `nums` CSS utility.
 */

const fa = "fa-IR";
const clinicTimeZone = "Asia/Tehran";

/** "لوسيا فرناندز" style full name — fields are stored as-is */
export function fullName(p: { firstName: string; lastName: string }): string {
  return `${p.firstName} ${p.lastName}`;
}

/** "لوسيا ف." — space-constrained contexts (alerts, chips) */
export function shortName(p: { firstName: string; lastName: string }): string {
  return `${p.firstName} ${p.lastName.charAt(0)}.`;
}

/** "لوسيا ف. · PAT-0001" */
export function nameWithCode(
  p: { firstName: string; lastName: string; code: string },
): string {
  return `${shortName(p)} · ${p.code}`;
}

/** "۳۸ ساله" */
export function age(dateOfBirth: Date | null): string | null {
  if (!dateOfBirth) return null;
  const now = new Date();
  let years = now.getFullYear() - dateOfBirth.getFullYear();
  const monthDiff = now.getMonth() - dateOfBirth.getMonth();
  if (
    monthDiff < 0 ||
    (monthDiff === 0 && now.getDate() < dateOfBirth.getDate())
  ) {
    years--;
  }
  return `${new Intl.NumberFormat(fa).format(years)} ساله`;
}

/** "۰۹:۰۰" — wall-clock time, Persian digits */
export function time(date: Date): string {
  return date.toLocaleTimeString(fa, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: clinicTimeZone,
  });
}

/** "سه‌شنبه ۳۰ مهر" — Jalali via Intl unicode extension */
export function shortDate(date: Date): string {
  return date.toLocaleDateString(fa, {
    weekday: "short",
    day: "numeric",
    month: "long",
    calendar: "persian",
    numberingSystem: "arabext",
    timeZone: clinicTimeZone,
  });
}

/** "سه‌شنبه ۳۰ مهر ۱۴۰۵" — greeting date line */
export function longDate(date: Date): string {
  return date.toLocaleDateString(fa, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    calendar: "persian",
    numberingSystem: "arabext",
    timeZone: clinicTimeZone,
  });
}

/** "۳۰ مهر · ۰۹:۰۰" — history tables, treatments timeline */
export function dateTime(date: Date): string {
  return `${date.toLocaleDateString(fa, {
    day: "numeric",
    month: "long",
    calendar: "persian",
    numberingSystem: "arabext",
    timeZone: clinicTimeZone,
  })} · ${time(date)}`;
}

/** "۰۹:۰۰–۰۹:۴۵" */
export function timeRange(start: Date, end: Date): string {
  return `${time(start)}–${time(end)}`;
}

/** Greeting by hour */
export function greeting(date: Date): string {
  const h = date.getHours();
  if (h < 12) return "صبح بخیر";
  if (h < 18) return "ظهر بخیر";
  return "عصر بخیر";
}

/** Iranian phone normalization → tel: link (keeps leading +, ASCII digits) */
export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

/** Native number → Persian digits ("6" → "۶") */
export function faNum(n: number): string {
  return new Intl.NumberFormat(fa).format(n);
}
