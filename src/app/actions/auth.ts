"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";

import { db } from "@/db";
import { users } from "@/db/schema";
import { t } from "@/lib/i18n";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limit";
import { verifyPassword } from "@/lib/password";
import { createSession, destroySession, type Session } from "@/lib/session";

// Public dummy digest equalizes expensive verification for unknown/inactive accounts; it is never an account credential.
const DUMMY_PASSWORD_HASH = `scrypt:${"00".repeat(16)}:${"00".repeat(64)}`;

export type LoginState = { error?: string };

/**
 * Only same-origin internal paths from the middleware's `from` param —
 * never a full URL, protocol-relative or back-sliding (//, /\\, http:).
 */
function safeFrom(raw: string | null | undefined): string | null {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) {
    return null;
  }
  return raw;
}

export async function login(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!email || email.length > 254 || !password || password.length > 256) {
    return { error: t.login.invalid };
  }

  if (!await consumeAuthRateLimit("staff-login", email)) return { error: t.login.invalid };

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  const verified = verifyPassword(password, user?.passwordHash ?? DUMMY_PASSWORD_HASH);
  if (!user || !user.isActive || !verified) {
    return { error: t.login.invalid };
  }

  // Best-effort audit stamp — never blocks the login.
  try {
    await db
      .update(users)
      .set({ lastLoginAt: new Date() })
      .where(eq(users.id, user.id));
  } catch {
    // lastLoginAt is informational; ignore failures.
  }

  const session: Session = {
    userId: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
  };
  await createSession(session);
  redirect(safeFrom(String(formData.get("redirectTo") ?? "")) ?? "/dashboard");
}

export async function logout(): Promise<void> {
  await destroySession();
  redirect("/login");
}
