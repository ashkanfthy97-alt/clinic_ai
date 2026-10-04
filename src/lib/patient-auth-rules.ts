import { verifyPassword } from "@/lib/password";

const persianDigits = "۰۱۲۳۴۵۶۷۸۹";
const arabicDigits = "٠١٢٣٤٥٦٧٨٩";

function asciiDigits(value: string) {
  return [...value].map((char) => {
    const persian = persianDigits.indexOf(char);
    if (persian >= 0) return String(persian);
    const arabic = arabicDigits.indexOf(char);
    return arabic >= 0 ? String(arabic) : char;
  }).join("");
}

export function normalizePhone(value: string): string {
  let digits = asciiDigits(value).replace(/\D/g, "");
  if (digits.startsWith("0098") && digits.length === 14) digits = digits.slice(4);
  else if (digits.startsWith("98") && digits.length === 12) digits = digits.slice(2);
  else if (digits.startsWith("0") && digits.length === 11) digits = digits.slice(1);
  return digits;
}

export function normalizePatientIdentifier(value: string): string | null {
  const normalized = value.trim().toLowerCase();
  if (normalized.includes("@")) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized) ? `email:${normalized}` : null;
  }
  const phone = normalizePhone(normalized);
  return /^9\d{9}$/.test(phone) ? `phone:${phone}` : null;
}

export type PatientCredentialRecord = {
  patientId: number;
  fullName: string;
  phone: string;
  email: string | null;
  passwordHash: string | null;
  active: boolean;
};

export function resolvePatientCredentials<T extends PatientCredentialRecord>(
  accounts: T[],
  identifier: string,
  password: string,
): T | null {
  const normalized = normalizePatientIdentifier(identifier);
  if (!normalized || !password || password.length > 256) return null;
  const candidates = accounts.filter((account) => {
    if (!account.active || !account.passwordHash) return false;
    const identity = normalized.startsWith("email:")
      ? account.email?.trim().toLowerCase() === normalized.slice(6)
      : normalizePhone(account.phone) === normalized.slice(6);
    return Boolean(identity) && verifyPassword(password, account.passwordHash);
  });
  return candidates.length === 1 ? candidates[0] : null;
}
