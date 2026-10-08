"use server";

import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { clinicMemberships, clinicRegistrationChallenges, clinics, users } from "@/db/schema";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limit";
import { hashPasswordAsync } from "@/lib/password";
import { createSession } from "@/lib/session";
import { bookingHash, getOrCreateBookingDevice } from "@/lib/booking/identity";
import { deliverOtp } from "@/lib/booking/sms";
import { clinicSlugBase, normalizeClinicRegistration, normalizeClinicRegistrationCode } from "@/lib/clinic-registration-rules";

export type ClinicRegistrationState = {
  stage?: "verify" | "pending";
  challengeId?: string;
  developmentCode?: string;
  message?: string;
  error?: string;
};

const challengeCookie = "clinic_owner_registration";
const challengeAgeMs = 5 * 60 * 1000;
const genericFailure = "ثبت‌نام انجام نشد. اطلاعات را بررسی کنید یا کمی بعد دوباره تلاش کنید.";
const unavailable = "تأیید پیامکی فعلاً در دسترس نیست. تنظیمات پیامک را بررسی کنید و دوباره کد را بفرستید.";
function codeDigest(id: string, code: string) {
  const key = process.env.SESSION_SECRET;
  if (!key) throw new Error("SESSION_SECRET is not set.");
  return createHmac("sha256", key).update(`clinic-owner:${id}:${code}`).digest("hex");
}
function constantDigestEqual(expected: string, actual: string) {
  if (!/^[a-f0-9]{64}$/.test(expected) || !/^[a-f0-9]{64}$/.test(actual)) return false;
  return timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(actual, "hex"));
}
async function sendCode(challengeId: string, phone: string, deviceHash: string, clinicId: number, userId: number): Promise<ClinicRegistrationState> {
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const now = new Date();
  const [challenge] = await db.insert(clinicRegistrationChallenges).values({
    id: challengeId, clinicId, userId, phoneHash: bookingHash(`clinic-registration-phone:${phone}`),
    deviceHash, codeHash: codeDigest(challengeId, code), expiresAt: new Date(now.getTime() + challengeAgeMs),
  }).returning({ id: clinicRegistrationChallenges.id });
  if (!challenge) return { error: genericFailure };

  let developmentCode: string | undefined;
  if (process.env.NODE_ENV !== "production" && (!process.env.N8N_SMS_WEBHOOK_URL || !process.env.N8N_SMS_WEBHOOK_SECRET)) {
    developmentCode = code;
    await db.update(clinicRegistrationChallenges).set({ delivered: true }).where(eq(clinicRegistrationChallenges.id, challengeId));
  } else if (await deliverOtp(phone, code)) {
    await db.update(clinicRegistrationChallenges).set({ delivered: true }).where(eq(clinicRegistrationChallenges.id, challengeId));
  }
  const store = await cookies();
  store.set(challengeCookie, `${challengeId}.${deviceHash}`, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 300,
  });
  return {
    stage: "verify", challengeId, developmentCode,
    message: developmentCode ? "کد آزمایشی محلی نمایش داده شده است؛ در محیط واقعی فقط پیامک تأییدشده پذیرفته می‌شود." :
      process.env.N8N_SMS_WEBHOOK_URL && process.env.N8N_SMS_WEBHOOK_SECRET ? "اگر شماره معتبر باشد، کد تأیید ارسال می‌شود." : unavailable,
    error: !developmentCode && !(process.env.N8N_SMS_WEBHOOK_URL && process.env.N8N_SMS_WEBHOOK_SECRET) ? unavailable : undefined,
  };
}

export async function registerClinicOwner(_previous: ClinicRegistrationState, form: FormData): Promise<ClinicRegistrationState> {
  const input = normalizeClinicRegistration({
    clinicName: form.get("clinicName"), ownerName: form.get("ownerName"), email: form.get("email"),
    phone: form.get("phone"), password: form.get("password"),
  });
  if (!input) return { error: "نام مطب، نام مسئول، ایمیل، شمارهٔ همراه و گذرواژهٔ معتبر را وارد کنید." };
  if (!await consumeAuthRateLimit("clinic-registration", input.email) || !await consumeAuthRateLimit("clinic-registration", input.phone)) return { error: "درخواست‌های زیادی ثبت شده است. کمی بعد دوباره تلاش کنید." };
  const smsConfigured = Boolean(process.env.N8N_SMS_WEBHOOK_URL && process.env.N8N_SMS_WEBHOOK_SECRET);
  if (process.env.NODE_ENV === "production" && !smsConfigured) return { error: unavailable };

  try {
    const device = await getOrCreateBookingDevice();
    const deviceHash = bookingHash("device:" + device);
    const passwordHash = await hashPasswordAsync(input.password);
    const clinicSlug = `${clinicSlugBase(input.clinicName)}-${randomBytes(4).toString("hex")}`;
    const challengeId = randomBytes(24).toString("hex");
    const [created] = await db.transaction(async (tx) => {
      const [user] = await tx.insert(users).values({
        email: input.email, passwordHash, fullName: input.ownerName, role: "doctor", isActive: false,
      }).returning({ id: users.id });
      if (!user) throw new Error("Registration could not create the owner account.");
      const [clinic] = await tx.insert(clinics).values({
        slug: clinicSlug, name: input.clinicName, phone: input.phone, status: "pending",
      }).returning({ id: clinics.id });
      if (!clinic) throw new Error("Registration could not create the clinic.");
      await tx.insert(clinicMemberships).values({ clinicId: clinic.id, userId: user.id, role: "owner", status: "suspended" });
      return [{ clinicId: clinic.id, userId: user.id }];
    });
    return await sendCode(challengeId, input.phone, deviceHash, created.clinicId, created.userId);
  } catch {
    return { error: genericFailure };
  }
}

async function resendCode(challengeId: string): Promise<ClinicRegistrationState> {
  if (!/^[a-f0-9]{48}$/.test(challengeId)) return { error: genericFailure };
  const cookieValue = (await cookies()).get(challengeCookie)?.value ?? "";
  const [cookieId, cookieDeviceHash] = cookieValue.split(".");
  if (cookieId !== challengeId || !/^[a-f0-9]{64}$/.test(cookieDeviceHash ?? "")) return { error: genericFailure };
  const [challenge] = await db.select().from(clinicRegistrationChallenges).where(and(
    eq(clinicRegistrationChallenges.id, challengeId), eq(clinicRegistrationChallenges.deviceHash, cookieDeviceHash),
    isNull(clinicRegistrationChallenges.consumedAt), gt(clinicRegistrationChallenges.expiresAt, new Date()),
  )).limit(1);
  if (!challenge) return { error: genericFailure };
  const [clinic] = await db.select({ phone: clinics.phone, status: clinics.status }).from(clinics).where(eq(clinics.id, challenge.clinicId)).limit(1);
  if (!clinic || clinic.status !== "pending" || !clinic.phone || !await consumeAuthRateLimit("clinic-registration", challenge.phoneHash)) return { error: unavailable };
  await db.update(clinicRegistrationChallenges).set({ consumedAt: new Date() }).where(and(eq(clinicRegistrationChallenges.userId, challenge.userId), isNull(clinicRegistrationChallenges.consumedAt)));
  return sendCode(randomBytes(24).toString("hex"), clinic.phone, cookieDeviceHash, challenge.clinicId, challenge.userId);
}

async function verifyCode(challengeId: string, rawCode: string): Promise<ClinicRegistrationState> {
  if (!/^[a-f0-9]{48}$/.test(challengeId) || typeof rawCode !== "string" || rawCode.length > 20) return { error: genericFailure };
  const cookieValue = (await cookies()).get(challengeCookie)?.value ?? "";
  const [cookieId, deviceHash] = cookieValue.split(".");
  if (cookieId !== challengeId || !/^[a-f0-9]{64}$/.test(deviceHash ?? "")) return { error: genericFailure };
  const [result] = await db.transaction(async (tx) => {
    const [challenge] = await tx.select().from(clinicRegistrationChallenges).where(and(
      eq(clinicRegistrationChallenges.id, challengeId), eq(clinicRegistrationChallenges.deviceHash, deviceHash),
      isNull(clinicRegistrationChallenges.consumedAt), gt(clinicRegistrationChallenges.expiresAt, new Date()),
    )).for("update").limit(1);
    if (!challenge || !challenge.delivered || challenge.attempts >= 5) return [{ ok: false as const }];
    const nextAttempts = challenge.attempts + 1;
    await tx.update(clinicRegistrationChallenges).set({ attempts: nextAttempts }).where(eq(clinicRegistrationChallenges.id, challenge.id));
    const normalizedCode = normalizeClinicRegistrationCode(rawCode);
    const expected = codeDigest(challenge.id, normalizedCode);
    if (!constantDigestEqual(challenge.codeHash, expected)) return [{ ok: false as const }];
    const [clinic] = await tx.select({ status: clinics.status }).from(clinics).where(and(eq(clinics.id, challenge.clinicId), eq(clinics.status, "pending"))).for("update").limit(1);
    if (!clinic) return [{ ok: false as const }];
    await tx.update(clinicRegistrationChallenges).set({ consumedAt: new Date() }).where(eq(clinicRegistrationChallenges.id, challenge.id));
    if (process.env.CLINICAI_TENANT_ENFORCEMENT_READY !== "true") {
      await tx.update(clinics).set({ phoneVerifiedAt: new Date() }).where(eq(clinics.id, challenge.clinicId));
      return [{ ok: true as const, pending: true as const }];
    }
    await tx.update(clinics).set({ status: "active", phoneVerifiedAt: new Date() }).where(eq(clinics.id, challenge.clinicId));
    await tx.update(users).set({ isActive: true }).where(eq(users.id, challenge.userId));
    await tx.update(clinicMemberships).set({ status: "active" }).where(and(
      eq(clinicMemberships.clinicId, challenge.clinicId), eq(clinicMemberships.userId, challenge.userId), eq(clinicMemberships.role, "owner"),
    ));
    return [{ ok: true as const, pending: false as const, userId: challenge.userId, clinicId: challenge.clinicId }];
  });
  if (!result?.ok) return { stage: "verify", challengeId, error: "کد نادرست، منقضی یا مصرف‌شده است." };
  if (result.pending) {
    (await cookies()).delete(challengeCookie);
    return { stage: "pending", message: "شمارهٔ همراه تأیید شد. فضای مطب پس از تکمیل کنترل‌های جداسازی داده فعال می‌شود." };
  }
  await createSession({ userId: result.userId, clinicId: result.clinicId });
  (await cookies()).delete(challengeCookie);
  redirect("/dashboard");
}

export async function continueClinicRegistration(previous: ClinicRegistrationState, form: FormData): Promise<ClinicRegistrationState> {
  const intent = String(form.get("intent") ?? "start");
  if (intent === "verify") return verifyCode(String(form.get("challengeId") ?? ""), String(form.get("code") ?? ""));
  if (intent === "resend") return resendCode(String(form.get("challengeId") ?? ""));
  if (previous.challengeId) return { ...previous, error: "ابتدا کد پیامکی را تأیید کنید." };
  return registerClinicOwner(previous, form);
}
