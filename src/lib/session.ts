import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { cookies } from "next/headers";
import { cache } from "react";
import { t } from "@/lib/i18n";
import { SESSION_COOKIE } from "@/lib/session-cookie";
import type { UserRole } from "@/lib/status";

const SESSION_MAX_AGE = 60 * 60 * 12;
export { SESSION_COOKIE };
export type Session = { userId: number; email: string; fullName: string; role: UserRole };
type SessionPayload = { token: string; issuedAt: number; expiresAt: number };
function secret(): string {
  const value = process.env.SESSION_SECRET;
  if (!value) throw new Error("SESSION_SECRET is not set.");
  return value;
}
function hash(value: string): string { return createHash("sha256").update(value).digest("hex"); }
function sign(payload: string): string { return createHmac("sha256", secret()).update(payload).digest("base64url"); }
function encode(payload: SessionPayload): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(body)}`;
}
function decode(raw: string | undefined, now = Date.now()): SessionPayload | null {
  if (!raw || raw.length > 1024) return null;
  const parts = raw.split(".");
  if (parts.length !== 2) return null;
  const [body, signature] = parts;
  if (!body || !signature) return null;
  const expected = Buffer.from(sign(body));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString()) as SessionPayload;
    if (typeof payload.token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(payload.token) ||
        !Number.isSafeInteger(payload.issuedAt) || !Number.isSafeInteger(payload.expiresAt) ||
        payload.issuedAt > now || payload.expiresAt <= now || payload.expiresAt <= payload.issuedAt ||
        payload.expiresAt - payload.issuedAt > SESSION_MAX_AGE * 1000) return null;
    return payload;
  } catch { return null; }
}
export async function createSession(session: Session): Promise<void> {
  const { db } = await import("@/db");
  const { users, staffSessions } = await import("@/db/schema");
  const [user] = await db.select().from(users).where(eq(users.id, session.userId)).limit(1);
  if (!user || !user.isActive || (user.role !== "doctor" && user.role !== "receptionist")) throw new Error(t.a11y.unauthorized);
  const issuedAt = Date.now();
  const payload = { token: randomBytes(32).toString("base64url"), issuedAt, expiresAt: issuedAt + SESSION_MAX_AGE * 1000 };
  // Persist before emitting a cookie. Only token/password fingerprints are stored.
  await db.insert(staffSessions).values({ userId: user.id, tokenHash: hash(payload.token), passwordFingerprint: hash(user.passwordHash), expiresAt: new Date(payload.expiresAt) });
  const store = await cookies();
  store.set(SESSION_COOKIE, encode(payload), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSION_MAX_AGE });
}
export async function destroySession(): Promise<void> {
  const store = await cookies();
  const payload = decode(store.get(SESSION_COOKIE)?.value);
  if (payload) {
    const { db } = await import("@/db");
    const { staffSessions } = await import("@/db/schema");
    await db.update(staffSessions).set({ revokedAt: new Date() }).where(eq(staffSessions.tokenHash, hash(payload.token)));
  }
  store.delete(SESSION_COOKIE);
}
/** Security events can revoke every session for an account. Password changes also invalidate fingerprints. */
export async function revokeStaffSessions(userId: number): Promise<void> {
  const { db } = await import("@/db");
  const { staffSessions } = await import("@/db/schema");
  await db.update(staffSessions).set({ revokedAt: new Date() }).where(eq(staffSessions.userId, userId));
}
/** Fresh active user and persisted, unrevoked session, cached only for this request. */
export const getSession = cache(async (): Promise<Session | null> => {
  const store = await cookies();
  const payload = decode(store.get(SESSION_COOKIE)?.value);
  if (!payload) return null;
  const { db } = await import("@/db");
  const { users, staffSessions } = await import("@/db/schema");
  const [stored] = await db.select().from(staffSessions).where(and(eq(staffSessions.tokenHash, hash(payload.token)), isNull(staffSessions.revokedAt), gt(staffSessions.expiresAt, new Date()))).limit(1);
  if (!stored || stored.revokedAt || stored.expiresAt.getTime() <= Date.now() || stored.expiresAt.getTime() !== payload.expiresAt) return null;
  const [user] = await db.select().from(users).where(eq(users.id, stored.userId)).limit(1);
  if (!user || !user.isActive || (user.role !== "doctor" && user.role !== "receptionist") || stored.passwordFingerprint !== hash(user.passwordHash)) return null;
  return { userId: user.id, email: user.email, fullName: user.fullName, role: user.role };
});
export async function requireSession(): Promise<Session> {
  const session = await getSession();
  if (!session) throw new Error(t.a11y.unauthorized);
  return session;
}
export async function requireRole(role: UserRole): Promise<Session> {
  const session = await requireSession();
  if (session.role !== role) throw new Error(t.a11y.forbidden);
  return session;
}
