import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { cookies } from "next/headers";
import { cache } from "react";
import { db } from "@/db";
import { platformRoleGrants, platformSessions, users } from "@/db/schema";
import { PLATFORM_SESSION_COOKIE } from "@/lib/session-cookie";

const MAX_AGE = 60 * 60 * 12;
type Payload = { token: string; issuedAt: number; expiresAt: number };
export type PlatformSession = { userId: number; email: string; fullName: string };

function secret(): string {
  const value = process.env.SESSION_SECRET;
  if (!value) throw new Error("SESSION_SECRET is not set.");
  return value;
}
function hash(value: string): string { return createHash("sha256").update(value).digest("hex"); }
function sign(value: string): string { return createHmac("sha256", secret()).update(value).digest("base64url"); }
function encode(payload: Payload): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(body)}`;
}
function decode(value: string | undefined, now = Date.now()): Payload | null {
  if (!value || value.length > 1024) return null;
  const [body, signature, ...extra] = value.split(".");
  if (!body || !signature || extra.length) return null;
  const expected = Buffer.from(sign(body));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString()) as Payload;
    if (!/^[A-Za-z0-9_-]{43}$/.test(payload.token) || !Number.isSafeInteger(payload.issuedAt) || !Number.isSafeInteger(payload.expiresAt) || payload.issuedAt > now || payload.expiresAt <= now || payload.expiresAt - payload.issuedAt > MAX_AGE * 1000) return null;
    return payload;
  } catch { return null; }
}

export async function createPlatformSession(userId: number): Promise<void> {
  const [candidate] = await db.select({ id: users.id, passwordHash: users.passwordHash, isActive: users.isActive })
    .from(users).innerJoin(platformRoleGrants, eq(platformRoleGrants.userId, users.id))
    .where(and(eq(users.id, userId), eq(users.isActive, true), eq(platformRoleGrants.role, "super_admin"), isNull(platformRoleGrants.revokedAt))).limit(1);
  if (!candidate) throw new Error("Unauthorized platform account.");
  const issuedAt = Date.now();
  const payload = { token: randomBytes(32).toString("base64url"), issuedAt, expiresAt: issuedAt + MAX_AGE * 1000 };
  await db.insert(platformSessions).values({ userId: candidate.id, tokenHash: hash(payload.token), passwordFingerprint: hash(candidate.passwordHash), expiresAt: new Date(payload.expiresAt) });
  const store = await cookies();
  store.set(PLATFORM_SESSION_COOKIE, encode(payload), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/platform", maxAge: MAX_AGE });
}

export async function destroyPlatformSession(): Promise<void> {
  const store = await cookies();
  const payload = decode(store.get(PLATFORM_SESSION_COOKIE)?.value);
  if (payload) await db.update(platformSessions).set({ revokedAt: new Date() }).where(eq(platformSessions.tokenHash, hash(payload.token)));
  store.delete(PLATFORM_SESSION_COOKIE);
}

export const getPlatformSession = cache(async (): Promise<PlatformSession | null> => {
  const store = await cookies();
  const payload = decode(store.get(PLATFORM_SESSION_COOKIE)?.value);
  if (!payload) return null;
  const [stored] = await db.select().from(platformSessions).where(and(eq(platformSessions.tokenHash, hash(payload.token)), isNull(platformSessions.revokedAt), gt(platformSessions.expiresAt, new Date()))).limit(1);
  if (!stored || stored.expiresAt.getTime() !== payload.expiresAt) return null;
  const [user] = await db.select({ id: users.id, email: users.email, fullName: users.fullName, passwordHash: users.passwordHash, isActive: users.isActive })
    .from(users).innerJoin(platformRoleGrants, eq(platformRoleGrants.userId, users.id))
    .where(and(eq(users.id, stored.userId), eq(users.isActive, true), eq(platformRoleGrants.role, "super_admin"), isNull(platformRoleGrants.revokedAt))).limit(1);
  if (!user || stored.passwordFingerprint !== hash(user.passwordHash)) return null;
  return { userId: user.id, email: user.email, fullName: user.fullName };
});
