import { timingSafeEqual } from "node:crypto";
import { normalizeBookingPhone, normalizeDigits } from "@/lib/booking/rules";

export type ClinicRegistration = {
  clinicName: string;
  ownerName: string;
  email: string;
  phone: string;
  password: string;
};

export function normalizeClinicRegistration(value: Partial<Record<keyof ClinicRegistration, unknown>>): ClinicRegistration | null {
  const clinicName = typeof value.clinicName === "string" ? value.clinicName.trim().replace(/\s+/g, " ") : "";
  const ownerName = typeof value.ownerName === "string" ? value.ownerName.trim().replace(/\s+/g, " ") : "";
  const email = typeof value.email === "string" ? value.email.trim().toLowerCase() : "";
  const phone = typeof value.phone === "string" ? normalizeBookingPhone(value.phone) : null;
  const password = typeof value.password === "string" ? value.password : "";
  if (!clinicName || clinicName.length > 160 || !ownerName || ownerName.length > 120 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !phone ||
      password.length < 12 || password.length > 128) return null;
  return { clinicName, ownerName, email, phone, password };
}

export function clinicSlugBase(name: string): string {
  const slug = name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 55).replace(/-$/g, "");
  return slug || "clinic";
}

export function registrationCodeMatches(expected: string, actual: string): boolean {
  const left = normalizeClinicRegistrationCode(expected);
  const right = normalizeClinicRegistrationCode(actual);
  if (!/^\d{6}$/.test(left) || !/^\d{6}$/.test(right)) return false;
  return timingSafeEqual(Buffer.from(left), Buffer.from(right));
}

export function normalizeClinicRegistrationCode(value: string): string {
  return normalizeDigits(value).trim();
}
