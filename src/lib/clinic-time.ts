const CLINIC_TIME_ZONE = "Asia/Tehran";

type DateParts = { year: number; month: number; day: number; hour?: number; minute?: number };

function partsAt(date: Date, includeTime = false): DateParts {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: CLINIC_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    ...(includeTime ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" as const } : {}),
  });
  const parts = Object.fromEntries(
    formatter.formatToParts(date).map(({ type, value }) => [type, value]),
  );
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    ...(includeTime
      ? { hour: Number(parts.hour), minute: Number(parts.minute) }
      : {}),
  };
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function localDateTime(parts: DateParts): string {
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}T${pad(parts.hour ?? 0)}:${pad(parts.minute ?? 0)}`;
}

/** Convert a datetime-local value as wall-clock time in the clinic's timezone. */
export function parseClinicDateTimeLocal(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;

  const [, year, month, day, hour, minute] = match.map(Number);
  if (
    month < 1 || month > 12 ||
    day < 1 || day > 31 ||
    hour < 0 || hour > 23 ||
    minute < 0 || minute > 59
  ) return null;

  const targetUtc = Date.UTC(year, month - 1, day, hour, minute);
  const guessed = new Date(targetUtc);
  const offsetParts = partsAt(guessed, true);
  const representedUtc = Date.UTC(
    offsetParts.year,
    offsetParts.month - 1,
    offsetParts.day,
    offsetParts.hour,
    offsetParts.minute,
  );
  const result = new Date(targetUtc - (representedUtc - targetUtc));

  return localDateTime(partsAt(result, true)) === value ? result : null;
}

/** Format a Date for `<input type="datetime-local">` in the clinic timezone. */
export function toClinicDateTimeLocal(date: Date): string {
  return localDateTime(partsAt(date, true));
}

/** Half-open clinic-local day range [start, end), independent of server timezone. */
export function clinicDayRange(referenceDate = new Date()): { start: Date; end: Date } {
  const { year, month, day } = partsAt(referenceDate);
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  const start = parseClinicDateTimeLocal(`${year}-${pad(month)}-${pad(day)}T00:00`);
  const end = parseClinicDateTimeLocal(
    `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}T00:00`,
  );
  if (!start || !end) throw new Error("Unable to calculate clinic-local day range");
  return { start, end };
}

/** Saturday-through-Friday week boundaries in the clinic timezone. */
export function clinicWeekRange(referenceDate = new Date()): { start: Date; end: Date } {
  const { year, month, day } = partsAt(referenceDate);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const daysSinceSaturday = (weekday + 1) % 7;
  const saturday = new Date(Date.UTC(year, month - 1, day - daysSinceSaturday));
  const nextSaturday = new Date(Date.UTC(
    saturday.getUTCFullYear(),
    saturday.getUTCMonth(),
    saturday.getUTCDate() + 7,
  ));
  const start = parseClinicDateTimeLocal(
    `${saturday.getUTCFullYear()}-${pad(saturday.getUTCMonth() + 1)}-${pad(saturday.getUTCDate())}T00:00`,
  );
  const end = parseClinicDateTimeLocal(
    `${nextSaturday.getUTCFullYear()}-${pad(nextSaturday.getUTCMonth() + 1)}-${pad(nextSaturday.getUTCDate())}T00:00`,
  );
  if (!start || !end) throw new Error("Unable to calculate clinic-local week range");
  return { start, end };
}

/** Seven clinic-local midnight dates for the week containing a reference date. */
export function clinicWeekDays(referenceDate = new Date()): Date[] {
  const { start } = clinicWeekRange(referenceDate);
  return Array.from({ length: 7 }, (_, offset) => shiftClinicDate(start, offset));
}

/** Add whole local calendar days without assuming the server's timezone. */
export function shiftClinicDate(referenceDate: Date, offset: number): Date {
  if (!Number.isSafeInteger(offset)) throw new Error("Calendar day offset must be an integer");
  const { year, month, day } = partsAt(referenceDate);
  const date = new Date(Date.UTC(year, month - 1, day + offset));
  const localStart = parseClinicDateTimeLocal(
    `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}T00:00`,
  );
  if (!localStart) throw new Error("Unable to calculate clinic-local calendar day");
  return localStart;
}
