import "server-only";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { otpChallenges } from "@/db/schema";
import { consumeAuthRateLimit } from "@/lib/auth/rate-limit";
import { getOrCreatePatient, normalizeIranianMobile } from "./phone";
import { createPatientSession } from "./session";
import { smsProvider } from "@/lib/notifications/sms-provider";

export type OtpPurpose = "booking" | "login" | "request_status";
function otpHash(value: string) {
  const secret = process.env.PATIENT_OTP_HASH_SECRET;
  if (!secret || secret.length < 32) throw new Error("OTP unavailable");
  return createHmac("sha256", secret).update(value).digest("hex");
}
function validPurpose(value: unknown): value is OtpPurpose {
  return value === "booking" || value === "login" || value === "request_status";
}
export async function requestPatientOtp(rawMobile: unknown, purpose: unknown, input: { ip?: string } = {}) {
  const mobile = normalizeIranianMobile(rawMobile);
  if (!mobile || !validPurpose(purpose)) return { accepted: false };
  if (!smsProvider.configured) throw new Error("SMS unavailable");
  if (!await consumeAuthRateLimit({scope:"sms_global",identifier:"otp_sms",maximum:100,windowMs:900000})) return {accepted:true,developmentCode:undefined};
  const { patientPhoneLookupHash } = await import("./phone");
  const lookup = patientPhoneLookupHash(mobile);
  const [byPhone, byIp] = await Promise.all([
    consumeAuthRateLimit({ scope: "patient_otp_phone", identifier: lookup, maximum: 5, windowMs: 15 * 60_000 }),
    process.env.AUTH_TRUST_PROXY === "true" && input.ip
      ? consumeAuthRateLimit({ scope: "patient_otp_ip", identifier: input.ip, maximum: 30, windowMs: 15 * 60_000 })
      : Promise.resolve(true),
  ]);
  if (!byPhone || !byIp) return { accepted: true, developmentCode: undefined };
  const now = new Date();
  await db.update(otpChallenges).set({ consumedAt: now }).where(and(eq(otpChallenges.phoneLookupHash, lookup), eq(otpChallenges.purpose, purpose), isNull(otpChallenges.consumedAt)));
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const [challenge] = await db.insert(otpChallenges).values({ phoneLookupHash: lookup, purpose, codeHash: otpHash(`${lookup}:${purpose}:${code}`), expiresAt: new Date(now.getTime() + 5 * 60_000) }).returning({ id: otpChallenges.id });
  try { await smsProvider.sendOtp(mobile, code); }
  catch (error) {
    await db.update(otpChallenges).set({ consumedAt: new Date() }).where(eq(otpChallenges.id, challenge.id));
    throw error;
  }
  return { accepted: true, developmentCode: process.env.NODE_ENV !== "production" && process.env.PATIENT_OTP_PROVIDER === "mock" ? code : undefined };
}

export async function verifyPatientOtp(rawMobile: unknown, rawCode: unknown, purpose: unknown, now = new Date()) {
  const mobile = normalizeIranianMobile(rawMobile), code = typeof rawCode === "string" ? rawCode : "";
  if (!mobile || !validPurpose(purpose) || !/^\d{6}$/.test(code)) return { ok: false as const };
  const { patientPhoneLookupHash } = await import("./phone");
  const lookup = patientPhoneLookupHash(mobile);
  const outcome = await db.transaction(async (tx) => {
    const [challenge] = await tx.select().from(otpChallenges).where(and(eq(otpChallenges.phoneLookupHash, lookup), eq(otpChallenges.purpose, purpose), isNull(otpChallenges.consumedAt))).orderBy(desc(otpChallenges.createdAt)).limit(1).for("update");
    if (!challenge || challenge.expiresAt <= now || challenge.attempts >= 5) return false;
    const candidate = Buffer.from(otpHash(`${lookup}:${purpose}:${code}`), "hex"), expected = Buffer.from(challenge.codeHash, "hex");
    const matches = candidate.length === expected.length && timingSafeEqual(candidate, expected);
    if (!matches) {
      const attempts = challenge.attempts + 1;
      await tx.update(otpChallenges).set({ attempts, ...(attempts >= 5 ? { consumedAt: now } : {}) }).where(eq(otpChallenges.id, challenge.id));
      return false;
    }
    await tx.update(otpChallenges).set({ consumedAt: now }).where(eq(otpChallenges.id, challenge.id));
    return true;
  });
  if (!outcome) return { ok: false as const };
  const patient = await getOrCreatePatient(mobile);
  const session = await createPatientSession(patient.id);
  return { ok: true as const, patient, ...session };
}

export async function publicOtpResponse(rawMobile: unknown, purpose: OtpPurpose, input: { ip?: string } = {}) {
  try { await requestPatientOtp(rawMobile, purpose, input); }
  catch { /* Keep account existence and provider state out of the public message. */ }
  return { message: "اگر شماره امکان ورود داشته باشد، کد ارسال می‌شود." };
}
