import { createHmac, timingSafeEqual } from "node:crypto";

export type PasswordRecoveryActor = "staff" | "patient";

function asciiDigits(value: string): string {
  return [...value].map((character) => {
    const persian = "۰۱۲۳۴۵۶۷۸۹".indexOf(character);
    if (persian >= 0) return String(persian);
    const arabic = "٠١٢٣٤٥٦٧٨٩".indexOf(character);
    return arabic >= 0 ? String(arabic) : character;
  }).join("");
}

export function normalizeRecoveryEmail(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 320) return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

export function normalizeRecoveryPhone(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 40) return null;
  let digits = asciiDigits(value).replace(/\D/g, "");
  if (digits.startsWith("0098") && digits.length === 14) digits = digits.slice(4);
  else if (digits.startsWith("98") && digits.length === 12) digits = digits.slice(2);
  else if (digits.startsWith("0") && digits.length === 11) digits = digits.slice(1);
  return /^9\d{9}$/.test(digits) ? digits : null;
}

export function normalizeRecoveryCode(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 20) return null;
  const code = asciiDigits(value);
  return /^\d{6}$/.test(code) ? code : null;
}

export function recoveryPasswordIsValid(value: unknown, actor: PasswordRecoveryActor): value is string {
  if (typeof value !== "string" || value.length > 128) return false;
  return value.length >= (actor === "staff" ? 12 : 10);
}

export function createPasswordRecoveryCodeHash(input: {
  secret: string;
  challengeId: string;
  actorType: PasswordRecoveryActor;
  code: string;
}): string {
  return createHmac("sha256", input.secret)
    .update(`clinic-ai-password-reset:${input.actorType}:${input.challengeId}:${input.code}`)
    .digest("hex");
}

export function recoveryCodeMatches(expected: string, input: {
  secret: string;
  challengeId: string;
  actorType: PasswordRecoveryActor;
  code: string;
}): boolean {
  if (!/^[a-f0-9]{64}$/.test(expected) || !/^\d{6}$/.test(input.code)) return false;
  const actual = createPasswordRecoveryCodeHash(input);
  return timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(actual, "hex"));
}
