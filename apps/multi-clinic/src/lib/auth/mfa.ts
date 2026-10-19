import "server-only";
import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { adminMfa, auditEvents, sessions, users } from "@/db/schema";
import { hashInviteToken } from "./crypto";
import { consumeAuthRateLimit } from "./rate-limit";
import { normalizeMfaCode } from "./input-format";
import { createSession } from "./session";
const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function encryptionKey() {
  const key = process.env.MFA_ENCRYPTION_KEY;
  if (!key || !/^[a-f0-9]{64}$/i.test(key))
    throw new Error("Authentication unavailable");
  return Buffer.from(key, "hex");
}
function encode(bytes: Buffer) {
  let value = 0,
    bits = 0,
    result = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      result += alphabet[(value >>> bits) & 31];
    }
  }
  if (bits) result += alphabet[(value << (5 - bits)) & 31];
  return result;
}
function decode(secret: string) {
  let value = 0,
    bits = 0;
  const bytes = [];
  for (const char of secret) {
    const n = alphabet.indexOf(char);
    if (n < 0) throw new Error("Invalid secret");
    value = (value << 5) | n;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((value >>> bits) & 255);
    }
  }
  return Buffer.from(bytes);
}
export function totpCode(secret: string, now = Date.now()): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 30000)));
  const digest = createHmac("sha1", decode(secret)).update(counter).digest();
  const offset = digest[19] & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1000000).padStart(
    6,
    "0",
  );
}
export function encryptMfaSecret(secret: string) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(secret, "utf8"),
    cipher.final(),
  ]);
  return [iv, cipher.getAuthTag(), ciphertext]
    .map((b) => b.toString("base64url"))
    .join(".");
}
export function decryptMfaSecret(value: string) {
  const [iv, tag, ciphertext] = value
    .split(".")
    .map((s) => Buffer.from(s, "base64url"));
  const cipher = createDecipheriv("aes-256-gcm", encryptionKey(), iv);
  cipher.setAuthTag(tag);
  return Buffer.concat([cipher.update(ciphertext), cipher.final()]).toString(
    "utf8",
  );
}
async function requireAdmin(userId: string) {
  const [user] = await db
    .select({ role: users.platformRole, disabled: users.disabledAt })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!user || user.role !== "platform_admin" || user.disabled)
    throw new Error("Not authorized");
}
type MfaTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
async function lockAdmin(tx: MfaTransaction, userId: string) {
  // Enrollment and verification always acquire the user row before its MFA row.
  // The user lock also keeps role/disable changes out of the transaction.
  const [user] = await tx
    .select({ role: users.platformRole, disabled: users.disabledAt })
    .from(users)
    .where(eq(users.id, userId))
    .for("update");
  if (!user || user.role !== "platform_admin" || user.disabled)
    throw new Error("Not authorized");
}
function matchingStep(secret: string, code: string, lastStep: number) {
  if (!/^\d{6}$/.test(code)) return null;
  const step = Math.floor(Date.now() / 30000);
  for (const offset of [0, -1, 1]) {
    const candidate = step + offset;
    if (
      candidate > lastStep &&
      timingSafeEqual(
        Buffer.from(totpCode(secret, candidate * 30000)),
        Buffer.from(code),
      )
    )
      return candidate;
  }
  return null;
}
export async function beginMfaEnrollment(userId: string) {
  await requireAdmin(userId);
  if (
    !(await consumeAuthRateLimit({
      scope: "mfa_setup",
      identifier: userId,
      maximum: 5,
      windowMs: 900000,
    }))
  )
    throw new Error("Unavailable");
  const secret = encode(randomBytes(20));
  const encrypted = encryptMfaSecret(secret);
  await db.transaction(async (tx) => {
    await lockAdmin(tx, userId);
    const [current] = await tx
      .select()
      .from(adminMfa)
      .where(eq(adminMfa.userId, userId))
      .for("update");
    if (current?.enabledAt) throw new Error("Already enrolled");
    await tx
      .insert(adminMfa)
      .values({ userId, secretCiphertext: encrypted })
      .onConflictDoUpdate({
        target: adminMfa.userId,
        set: { secretCiphertext: encrypted, lastStep: -1, recoveryHashes: [] },
      });
  });
  return {
    secret,
    uri: `otpauth://totp/NetworkHealth:platform-admin?secret=${secret}&issuer=NetworkHealth&algorithm=SHA1&digits=6&period=30`,
  };
}
export async function confirmMfaEnrollment(userId: string, code: string) {
  return (await confirmMfaEnrollmentResult(userId, code)).recoveryCodes;
}
export async function confirmMfaEnrollmentSession(userId: string, sessionId: string, code: string) {
  const result = await confirmMfaEnrollmentResult(userId, code, sessionId);
  if (!result.session) throw new Error("Not authorized");
  return { recoveryCodes: result.recoveryCodes, session: result.session };
}
async function confirmMfaEnrollmentResult(userId: string, code: string, sourceSessionId?: string) {
  await requireAdmin(userId);
  if (
    !(await consumeAuthRateLimit({
      scope: "mfa_confirm",
      identifier: userId,
      maximum: 5,
      windowMs: 900000,
    }))
  )
    throw new Error("Unavailable");
  return db.transaction(async (tx) => {
    await lockAdmin(tx, userId);
    // Keep the source session active through enrollment and rotation. Logout
    // and password reset must not be followed by issuance from a stale read.
    if (sourceSessionId) {
      const [source] = await tx.select({ id: sessions.id }).from(sessions)
        .where(and(eq(sessions.id, sourceSessionId), eq(sessions.userId, userId),
          isNull(sessions.revokedAt), gt(sessions.expiresAt, new Date())))
        .for("no key update").limit(1);
      if (!source) throw new Error("Not authorized");
    }
    const [mfa] = await tx
      .select()
      .from(adminMfa)
      .where(eq(adminMfa.userId, userId))
      .for("update");
    if (!mfa || mfa.enabledAt) throw new Error("Unavailable");
    const step = matchingStep(
      decryptMfaSecret(mfa.secretCiphertext),
      code,
      mfa.lastStep,
    );
    if (step === null) throw new Error("Unavailable");
    const codes = Array.from({ length: 8 }, () =>
      randomBytes(16).toString("hex"),
    );
    await tx
      .update(adminMfa)
      .set({
        enabledAt: new Date(),
        lastStep: step,
        recoveryHashes: codes.map(hashInviteToken),
      })
      .where(eq(adminMfa.userId, userId));
    await tx.insert(auditEvents).values({
      actorUserId: userId,
      action: "mfa.enrolled",
      targetType: "user",
      targetId: userId,
    });
    const session = sourceSessionId ? await createSession(userId, true, tx) : null;
    if (sourceSessionId) await tx.update(sessions).set({ revokedAt: new Date() })
      .where(eq(sessions.id, sourceSessionId));
    return { recoveryCodes: codes, session };
  });
}
export async function isMfaEnrolled(userId: string) {
  const [mfa] = await db
    .select({ enabledAt: adminMfa.enabledAt })
    .from(adminMfa)
    .where(eq(adminMfa.userId, userId));
  return Boolean(mfa?.enabledAt);
}
export async function consumeMfaCode(userId: string, code: string) {
  code = normalizeMfaCode(code);
  await requireAdmin(userId);
  if (
    !(await consumeAuthRateLimit({
      scope: "mfa_attempt",
      identifier: userId,
      maximum: 5,
      windowMs: 900000,
    }))
  )
    return false;
  return db.transaction(async (tx) => {
    return consumeMfaCodeInTransaction(tx, userId, code);
  });
}
// Callers must rate limit before entering the transaction. Keeping proof
// consumption with identity linking and session creation makes them atomic.
export async function consumeMfaCodeInTransaction(tx: MfaTransaction, userId: string, code: string) {
    code = normalizeMfaCode(code);
    await lockAdmin(tx, userId);
    const [mfa] = await tx
      .select()
      .from(adminMfa)
      .where(eq(adminMfa.userId, userId))
      .for("update");
    if (!mfa?.enabledAt) return false;
    const secret = decryptMfaSecret(mfa.secretCiphertext);
    const step = matchingStep(secret, code, mfa.lastStep);
    const hash = hashInviteToken(code),
      recovery =
        /^[a-f0-9]{32}$/.test(code) && mfa.recoveryHashes.includes(hash);
    if (step === null && !recovery) return false;
    await tx
      .update(adminMfa)
      .set(
        recovery
          ? { recoveryHashes: mfa.recoveryHashes.filter((h) => h !== hash) }
          : { lastStep: step! },
      )
      .where(eq(adminMfa.userId, userId));
    return true;
}
