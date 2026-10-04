import { createHash, randomBytes } from "node:crypto";

export const PATIENT_ACCESS_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

export function makePatientToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashPatientToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

export function patientTokenExpiry(now = new Date()): Date {
  return new Date(now.getTime() + PATIENT_ACCESS_TOKEN_TTL_MS);
}

export function isPatientTokenUsable(token: { expiresAt: Date; consumedAt: Date | null }, now = new Date()): boolean {
  return token.consumedAt === null && token.expiresAt.getTime() > now.getTime();
}
