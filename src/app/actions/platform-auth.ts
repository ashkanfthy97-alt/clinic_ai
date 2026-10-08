"use server";

import { and, eq, isNull } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { auditLog, platformRoleGrants, users } from "@/db/schema";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limit";
import { createPlatformSession, destroyPlatformSession } from "@/lib/platform-session";
import { verifyPassword } from "@/lib/password";

const DUMMY_PASSWORD_HASH = `scrypt:${"00".repeat(16)}:${"00".repeat(64)}`;
export type PlatformLoginState = { error?: string };

function safePlatformPath(value: unknown): string | null {
  if (typeof value !== "string" || !value.startsWith("/platform") || value.startsWith("//") || value.startsWith("/\\")) return null;
  return value === "/platform/login" ? null : value;
}

export async function loginPlatformAdmin(_previous: PlatformLoginState, formData: FormData): Promise<PlatformLoginState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!email || email.length > 254 || !password || password.length > 256 || !await consumeAuthRateLimit("platform-login", email)) return { error: "ایمیل یا گذرواژه معتبر نیست." };
  const [account] = await db.select({ id: users.id, email: users.email, fullName: users.fullName, passwordHash: users.passwordHash })
    .from(users).innerJoin(platformRoleGrants, and(eq(platformRoleGrants.userId, users.id), eq(platformRoleGrants.role, "super_admin"), isNull(platformRoleGrants.revokedAt)))
    .where(and(eq(users.email, email), eq(users.isActive, true))).limit(1);
  if (!account || !verifyPassword(password, account.passwordHash ?? DUMMY_PASSWORD_HASH)) return { error: "ایمیل یا گذرواژه معتبر نیست." };
  await createPlatformSession(account.id);
  try { await db.insert(auditLog).values({ actorId: account.id, action: "platform.admin.login", entity: "platform_sessions", diff: JSON.stringify({ result: "success" }) }); } catch { /* session remains valid if optional audit storage is unavailable */ }
  redirect(safePlatformPath(formData.get("from")) ?? "/platform");
}

export async function logoutPlatformAdmin(): Promise<void> {
  await destroyPlatformSession();
  redirect("/platform/login");
}
