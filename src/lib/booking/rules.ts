export function normalizeDigits(value: string): string {
  return value.replace(/[۰-۹٠-٩]/g, digit => String("۰۱۲۳۴۵۶۷۸۹".includes(digit) ? "۰۱۲۳۴۵۶۷۸۹".indexOf(digit) : "٠١٢٣٤٥٦٧٨٩".indexOf(digit)));
}
export function normalizeBookingPhone(value: string): string | null {
  let number = normalizeDigits(value).replace(/[ ()-]/g, "");
  if (number.startsWith("0098")) number = "+" + number.slice(2);
  if (/^09\d{9}$/.test(number)) number = "+98" + number.slice(1);
  return /^\+989\d{9}$/.test(number) ? number : null;
}
export function normalizeOtpCode(value: string): string | null {
  const code = normalizeDigits(value).trim();
  return /^\d{6}$/.test(code) ? code : null;
}
export function bookingDay(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {timeZone:"Asia/Tehran",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
  const part = (type: string) => parts.find(p => p.type === type)!.value;
  return part("year")+"-"+part("month")+"-"+part("day");
}
export function otpAllowed(row: {expiresAt:Date;attempts:number;consumedAt:Date|null;delivered:boolean}, now=new Date()) {
  return row.delivered && !row.consumedAt && row.attempts < 5 && row.expiresAt > now;
}
