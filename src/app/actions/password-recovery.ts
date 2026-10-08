"use server";

import { createHash, randomBytes, randomInt } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import { cookies } from "next/headers";

import { db } from "@/db";
import {
  auditLog, clinicMemberships, clinics, patientAccounts, patientSessions, patients, platformSessions,
  passwordResetChallenges, staffSessions, users,
} from "@/db/schema";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limit";
import { deliverPatientPasswordResetSms } from "@/lib/booking/sms";
import { deliverStaffPasswordResetEmail } from "@/lib/password-recovery-email";
import {
  createPasswordRecoveryCodeHash, normalizeRecoveryCode, normalizeRecoveryEmail,
  normalizeRecoveryPhone, recoveryCodeMatches, recoveryPasswordIsValid,
  type PasswordRecoveryActor,
} from "@/lib/password-recovery-rules";
import { hashPasswordAsync } from "@/lib/password";
import { t } from "@/lib/i18n";

const challengeCookie = { staff: "staff_password_recovery", patient: "patient_password_recovery" } as const;
const challengeLifetimeMs = 10 * 60 * 1000;
const maxAttempts = 5;
const genericMessage = "اگر حسابی با این اطلاعات وجود داشته باشد، کد بازیابی به نشانی ثبت‌شده ارسال می‌شود.";
const invalidMessage = "کد بازیابی معتبر نیست یا مهلت آن تمام شده است. دوباره درخواست کد بدهید.";
const unavailableMessage = "تغییر گذرواژه ممکن نشد. دوباره تلاش کنید.";

export type PasswordRecoveryState = { stage?: "verify" | "complete"; message?: string; error?: string };

function hash(value: string) { return createHash("sha256").update(value).digest("hex"); }

function cookieOptions() {
  return { httpOnly: true, sameSite: "strict" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: challengeLifetimeMs / 1000 };
}

function newChallengeId() { return randomBytes(24).toString("hex"); }

function recoveryCookie(value: string | undefined, actor: PasswordRecoveryActor) {
  if (!value || value.length > 120) return null;
  const [id, token, ...extra] = value.split(".");
  if (extra.length || !/^[a-f0-9]{48}$/.test(id ?? "") || !/^[A-Za-z0-9_-]{43}$/.test(token ?? "")) return null;
  return { id, tokenHash: hash(token), actor };
}

async function issueChallenge(input: { actor: PasswordRecoveryActor; userId?: number; patientAccountId?: number; clinicId?: number; destination: string }): Promise<boolean> {
  const sessionSecret = process.env.SESSION_SECRET;
  if (!sessionSecret) return false;
  const id = newChallengeId();
  const browserToken = randomBytes(32).toString("base64url");
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + challengeLifetimeMs);
  try {
    await db.transaction(async (tx) => {
      if (input.actor === "staff" && input.userId) {
        await tx.update(passwordResetChallenges).set({ consumedAt: now }).where(and(
          eq(passwordResetChallenges.actorType, "staff"), eq(passwordResetChallenges.userId, input.userId), isNull(passwordResetChallenges.consumedAt),
        ));
      } else if (input.actor === "patient" && input.patientAccountId && input.clinicId) {
        await tx.update(passwordResetChallenges).set({ consumedAt: now }).where(and(
          eq(passwordResetChallenges.actorType, "patient"), eq(passwordResetChallenges.patientAccountId, input.patientAccountId),
          eq(passwordResetChallenges.clinicId, input.clinicId), isNull(passwordResetChallenges.consumedAt),
        ));
      } else return;
      await tx.insert(passwordResetChallenges).values({
        id, actorType: input.actor, userId: input.userId, patientAccountId: input.patientAccountId,
        clinicId: input.clinicId, browserTokenHash: hash(browserToken),
        codeHash: createPasswordRecoveryCodeHash({ secret: sessionSecret, challengeId: id, actorType: input.actor, code }),
        expiresAt, createdAt: now,
      });
    });
    const sent = input.actor === "staff"
      ? await deliverStaffPasswordResetEmail(input.destination, code)
      : await deliverPatientPasswordResetSms(input.destination, code);
    if (sent) {
      await db.update(passwordResetChallenges).set({ delivered: true }).where(and(eq(passwordResetChallenges.id, id), isNull(passwordResetChallenges.consumedAt)));
      (await cookies()).set(challengeCookie[input.actor], `${id}.${browserToken}`, cookieOptions());
      return true;
    }
    await db.update(passwordResetChallenges).set({ consumedAt: new Date() }).where(eq(passwordResetChallenges.id, id));
    return false;
  } catch { return false; }
}

export async function requestStaffPasswordReset(_previous: PasswordRecoveryState, form: FormData): Promise<PasswordRecoveryState> {
  const email = normalizeRecoveryEmail(form.get("email"));
  if (!email || !await consumeAuthRateLimit("staff-password-reset", email)) return { stage: "verify", message: genericMessage };
  try {
    const [user] = await db.select({ id: users.id, email: users.email }).from(users)
      .innerJoin(clinicMemberships, and(eq(clinicMemberships.userId, users.id), eq(clinicMemberships.status, "active")))
      .innerJoin(clinics, and(eq(clinics.id, clinicMemberships.clinicId), eq(clinics.status, "active")))
      .where(and(eq(users.email, email), eq(users.isActive, true))).limit(1);
    if (user) await issueChallenge({ actor: "staff", userId: user.id, destination: user.email });
  } catch { /* Keep the public response identical for unknown users and delivery/database failures. */ }
  return { stage: "verify", message: genericMessage };
}

export async function requestPatientPasswordReset(_previous: PasswordRecoveryState, form: FormData): Promise<PasswordRecoveryState> {
  const phone = normalizeRecoveryPhone(form.get("phone"));
  if (!phone || !await consumeAuthRateLimit("patient-password-reset", phone)) return { stage: "verify", message: genericMessage };
  try {
    const matchingPhone = sql`right(regexp_replace(translate(${patients.phone}, '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789'), '[^0-9]', '', 'g'), 10) = ${phone}`;
    const accounts = await db.select({ accountId: patientAccounts.id, patientId: patients.id, clinicId: clinics.id, phone: patients.phone })
      .from(patientAccounts)
      .innerJoin(patients, and(eq(patientAccounts.patientId, patients.id), eq(patientAccounts.clinicId, patients.clinicId)))
      .innerJoin(clinics, and(eq(clinics.id, patients.clinicId), eq(clinics.status, "active")))
      .where(and(matchingPhone, eq(patients.status, "active"), isNull(patients.deletedAt))).limit(2);
    // A shared family phone cannot safely identify a specific patient account; fail closed.
    if (accounts.length === 1) {
      const account = accounts[0];
      await issueChallenge({ actor: "patient", patientAccountId: account.accountId, clinicId: account.clinicId, destination: account.phone });
    }
  } catch { /* Keep the public response identical for unknown patients and delivery/database failures. */ }
  return { stage: "verify", message: genericMessage };
}

async function completeReset(actor: PasswordRecoveryActor, form: FormData): Promise<PasswordRecoveryState> {
  const rawCookie = (await cookies()).get(challengeCookie[actor])?.value;
  const parsed = recoveryCookie(rawCookie, actor);
  const code = normalizeRecoveryCode(form.get("code"));
  const password = form.get("password");
  const confirmation = form.get("confirmation");
  if (!recoveryPasswordIsValid(password, actor) || password !== confirmation) return { stage: "verify", error: t.passwordRecovery.mismatch };
  if (!parsed || !code) return { stage: "verify", error: invalidMessage };
  const sessionSecret = process.env.SESSION_SECRET;
  if (!sessionSecret) return { stage: "verify", error: unavailableMessage };
  const now = new Date();

  try {
    const completed = await db.transaction(async (tx) => {
      const [challenge] = await tx.select().from(passwordResetChallenges).where(and(
        eq(passwordResetChallenges.id, parsed.id), eq(passwordResetChallenges.actorType, actor),
        eq(passwordResetChallenges.browserTokenHash, parsed.tokenHash), isNull(passwordResetChallenges.consumedAt),
      )).for("update").limit(1);
      if (!challenge || !challenge.delivered || challenge.expiresAt <= now || challenge.attempts >= maxAttempts) return false;
      const matched = recoveryCodeMatches(challenge.codeHash, { secret: sessionSecret, challengeId: challenge.id, actorType: actor, code });
      if (!matched) {
        const attempts = challenge.attempts + 1;
        await tx.update(passwordResetChallenges).set({ attempts, ...(attempts >= maxAttempts ? { consumedAt: now } : {}) }).where(eq(passwordResetChallenges.id, challenge.id));
        return false;
      }

      const passwordHash = await hashPasswordAsync(password);
      if (actor === "staff" && challenge.userId) {
        const [user] = await tx.update(users).set({ passwordHash }).where(and(eq(users.id, challenge.userId), eq(users.isActive, true))).returning({ id: users.id });
        if (!user) return false;
        await tx.update(staffSessions).set({ revokedAt: now }).where(and(eq(staffSessions.userId, user.id), isNull(staffSessions.revokedAt)));
        await tx.update(platformSessions).set({ revokedAt: now }).where(and(eq(platformSessions.userId, user.id), isNull(platformSessions.revokedAt)));
        await tx.update(passwordResetChallenges).set({ consumedAt: now }).where(and(eq(passwordResetChallenges.actorType, "staff"), eq(passwordResetChallenges.userId, user.id), isNull(passwordResetChallenges.consumedAt)));
        await tx.insert(auditLog).values({ action: "auth.password.reset", entity: "users", entityId: String(user.id), diff: JSON.stringify({ channel: "email" }) });
        return true;
      }
      if (actor === "patient" && challenge.patientAccountId && challenge.clinicId) {
        const [clinic] = await tx.select({ id: clinics.id }).from(clinics).where(and(eq(clinics.id, challenge.clinicId), eq(clinics.status, "active"))).limit(1);
        const [patient] = await tx.select({ id: patients.id }).from(patients).innerJoin(patientAccounts, and(eq(patientAccounts.patientId, patients.id), eq(patientAccounts.clinicId, challenge.clinicId)))
          .where(and(eq(patientAccounts.id, challenge.patientAccountId), eq(patients.clinicId, challenge.clinicId), eq(patients.status, "active"), isNull(patients.deletedAt))).limit(1);
        if (!clinic || !patient) return false;
        const [account] = await tx.update(patientAccounts).set({ passwordHash, activatedAt: now }).where(and(eq(patientAccounts.id, challenge.patientAccountId), eq(patientAccounts.clinicId, challenge.clinicId))).returning({ id: patientAccounts.id });
        if (!account) return false;
        await tx.update(patientSessions).set({ revokedAt: now }).where(and(eq(patientSessions.patientAccountId, account.id), eq(patientSessions.clinicId, challenge.clinicId), isNull(patientSessions.revokedAt)));
        await tx.update(passwordResetChallenges).set({ consumedAt: now }).where(and(eq(passwordResetChallenges.actorType, "patient"), eq(passwordResetChallenges.patientAccountId, account.id), eq(passwordResetChallenges.clinicId, challenge.clinicId), isNull(passwordResetChallenges.consumedAt)));
        await tx.insert(auditLog).values({ clinicId: challenge.clinicId, patientAccountId: account.id, action: "patient.password.reset", entity: "patient_accounts", entityId: String(account.id), diff: JSON.stringify({ channel: "sms" }) });
        return true;
      }
      return false;
    });
    if (!completed) return { stage: "verify", error: invalidMessage };
    (await cookies()).delete(challengeCookie[actor]);
    return { stage: "complete", message: t.passwordRecovery.complete };
  } catch { return { stage: "verify", error: unavailableMessage }; }
}

export async function completeStaffPasswordReset(_previous: PasswordRecoveryState, form: FormData): Promise<PasswordRecoveryState> {
  return completeReset("staff", form);
}

export async function completePatientPasswordReset(_previous: PasswordRecoveryState, form: FormData): Promise<PasswordRecoveryState> {
  return completeReset("patient", form);
}

export async function continueStaffPasswordRecovery(previous: PasswordRecoveryState, form: FormData): Promise<PasswordRecoveryState> {
  return String(form.get("intent")) === "complete"
    ? completeStaffPasswordReset(previous, form)
    : requestStaffPasswordReset(previous, form);
}

export async function continuePatientPasswordRecovery(previous: PasswordRecoveryState, form: FormData): Promise<PasswordRecoveryState> {
  return String(form.get("intent")) === "complete"
    ? completePatientPasswordReset(previous, form)
    : requestPatientPasswordReset(previous, form);
}
