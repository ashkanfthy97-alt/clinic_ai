import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import {
  auditEvents,
  passwordRecoveryTokens,
  sessions,
  users,
} from "@/db/schema";
import {
  emailProvider,
  type EmailProvider,
} from "@/lib/notifications/email-provider";
import { hashInviteToken, newOpaqueToken } from "./crypto";
import { hashPassword } from "./password";
import {getSurfaceOrigin} from '@/lib/host-policy';
import {
  canAttemptRateLimitedRequest,
  consumeAuthRateLimit,
} from "./rate-limit";
const response = {
  ok: true,
  message: "اگر حساب واجد شرایط باشد، راهنمای بازیابی ارسال می‌شود.",
};
export async function requestPasswordRecovery(
  email: string,
  provider: EmailProvider = emailProvider,
  request?: Request,
) {
  // Gate rotating identities before creating per-email buckets or querying
  // accounts. Keep the public result identical when any budget is exhausted.
  if (
    !(await consumeAuthRateLimit({
      scope: "password_recovery_request",
      identifier: "staff_password_recovery",
      maximum: 100,
      windowMs: 900000,
    }))
  ) return response;
  if (
    request &&
    !(await canAttemptRateLimitedRequest(request, {
      scope: "password_recovery_ip",
      maximum: 10,
    }))
  ) return response;
  if (
    !(await consumeAuthRateLimit({
      scope: "password_recovery",
      identifier: email,
      maximum: 3,
      windowMs: 900000,
    }))
  )
    return response;
  if (!provider.configured) return response;
  const [user] = await db
    .select({ id: users.id,platformRole:users.platformRole })
    .from(users)
    .where(
      and(
        eq(users.email, email),
        isNull(users.disabledAt),
      ),
    )
    .limit(1);
  if (!user) return response;
  const token = newOpaqueToken();
  const [row] = await db
    .insert(passwordRecoveryTokens)
    .values({
      userId: user.id,
      tokenHash: hashInviteToken(token),
      expiresAt: new Date(Date.now() + 1800000),
    })
    .returning({ id: passwordRecoveryTokens.id });
  try {
    await provider.sendPasswordRecovery(email, token,getSurfaceOrigin(user.platformRole==='platform_admin'?'manager':'clinic'));
  } catch {
    await db
      .delete(passwordRecoveryTokens)
      .where(eq(passwordRecoveryTokens.id, row.id));
  }
  return response;
}
export async function completePasswordRecovery(
  token: string,
  password: string,
  request?: Request,
) {
  if (
    !/^[A-Za-z0-9_-]{43}$/.test(token) ||
    password.length < 12 ||
    password.length > 128
  )
    return false;
  if (
    !(await consumeAuthRateLimit({
      scope: "password_reset_request",
      identifier: "staff_password_recovery",
      maximum: 30,
      windowMs: 900000,
    }))
  )
    return false;
  // The fixed aggregate bucket also bounds direct service callers and requests
  // without a trustworthy proxy address. Random tokens never create buckets.
  if (
    request &&
    !(await canAttemptRateLimitedRequest(request, {
      scope: "password_reset_ip",
      maximum: 10,
    }))
  )
    return false;
  return db.transaction(async (tx) => {
    const [recovery] = await tx
      .select()
      .from(passwordRecoveryTokens)
      .where(eq(passwordRecoveryTokens.tokenHash, hashInviteToken(token)))
      .for("update");
    if (!recovery || recovery.usedAt || recovery.expiresAt <= new Date())
      return false;
    const [user] = await tx
      .select()
      .from(users)
      .where(eq(users.id, recovery.userId))
      .for("update");
    if (!user || user.disabledAt)
      return false;
    // Hold the token and account locks before doing expensive password work.
    // Unknown, expired and consumed capabilities never reach scrypt.
    const passwordHash = await hashPassword(password);
    await tx.update(users).set({ passwordHash }).where(eq(users.id, user.id));
    await tx
      .update(passwordRecoveryTokens)
      .set({ usedAt: new Date() })
      .where(eq(passwordRecoveryTokens.userId, user.id));
    await tx
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(eq(sessions.userId, user.id));
    await tx.insert(auditEvents).values({
      actorUserId: user.id,
      action: "password.recovered",
      targetType: "user",
      targetId: user.id,
    });
    return true;
  });
}
