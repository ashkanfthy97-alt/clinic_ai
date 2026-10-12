const toUtcDate = (value: string) => new Date(`${value}T12:00:00.000Z`);

const toIsoDate = (value: Date) => value.toISOString().slice(0, 10);

export const shiftIsoDate = (value: string, days: number) => {
  const date = toUtcDate(value);
  date.setUTCDate(date.getUTCDate() + days);
  return toIsoDate(date);
};

export const getSaturdayOfIsoWeek = (value: string) => {
  const date = toUtcDate(value);
  const daysSinceSaturday = (date.getUTCDay() + 1) % 7;
  date.setUTCDate(date.getUTCDate() - daysSinceSaturday);
  return toIsoDate(date);
};

export const getIsoWeek = (saturday: string) =>
  Array.from({ length: 7 }, (_, index) => shiftIsoDate(saturday, index));

const persianDateFormatter = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Asia/Tehran",
});

export const formatPersianDate = (value: string) => persianDateFormatter.format(toUtcDate(value));

export const formatPersianMonth = (value: string) =>
  new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Tehran",
  }).format(toUtcDate(value));

export const formatPersianWeekday = (value: string) =>
  new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    weekday: "short",
    timeZone: "Asia/Tehran",
  }).format(toUtcDate(value));

export const formatPersianDayNumber = (value: string) =>
  new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    day: "numeric",
    timeZone: "Asia/Tehran",
  }).format(toUtcDate(value));
