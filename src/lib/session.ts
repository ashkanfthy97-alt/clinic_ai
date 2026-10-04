/**
 * Cookie session — signed (HMAC-SHA256), role-aware, opaque to the client.
 *
 * The database is imported lazily inside getSession: src/db/index.ts throws
 * at module evaluation when DATABASE_URL is missing, and middleware is
 * evaluated at build time where no database is configured.
 */

import { createHmac, timingSafeEqual } from "node:crypto";

import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { cache } from "react";

import { t } from "@/lib/i18n";
import { SESSION_COOKIE } from "@/lib/session-cookie";
import type { UserRole } from "@/lib/status";

const SESSION_MAX_AGE = 60 * 60 * 12; // 12h — a clinic workday

export { SESSION_COOKIE };

export type Session = {
  userId: number;
  email: string;
  fullName: string;
  role: UserRole;
};

/* ------------------------------ signing ----------------------------- */

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s) {
    throw new Error(
      "SESSION_SECRET is not set. Add SESSION_SECRET to .env.local (any long random string).",
    );
  }
  return s;
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

function encode(session: Session): string {
  const payload = Buffer.from(JSON.stringify(session)).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

function decode(raw: string | undefined): Session | null {
  if (!raw) return null;
  const [payload, mac] = raw.split(".");
  if (!payload || !mac) return null;

  const expected = Buffer.from(sign(payload));
  const actual = Buffer.from(mac);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString()) as Session;
    if (
      typeof parsed.userId !== "number" ||
      (parsed.role !== "doctor" && parsed.role !== "receptionist")
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/* ------------------------------- public ------------------------------ */

export async function createSession(session: Session): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, encode(session), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

/** Current session (verified signature, fresh user row) — or null. Cached per request. */
export const getSession = cache(async (): Promise<Session | null> => {
  const store = await cookies();
  const session = decode(store.get(SESSION_COOKIE)?.value);
  if (!session) return null;

  const { db } = await import("@/db");
  const { users } = await import("@/db/schema");

  const [row] = await db
    .select({
      id: users.id,
      email: users.email,
      fullName: users.fullName,
      role: users.role,
      isActive: users.isActive,
    })
    .from(users)
    .where(eq(users.id, session.userId))
    .limit(1);

  if (!row || !row.isActive) return null;
  return { userId: row.id, email: row.email, fullName: row.fullName, role: row.role };
});

export async function requireSession(): Promise<Session> {
  const session = await getSession();
  if (!session) {
    throw new Error(t.a11y.unauthorized);
  }
  return session;
}

export async function requireRole(role: UserRole): Promise<Session> {
  const session = await requireSession();
  if (session.role !== role) {
    throw new Error(t.a11y.forbidden);
  }
  return session;
}
