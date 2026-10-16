import { getRequestSurface } from "@/lib/host-policy";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db/client";
import { users, adminMfa } from "@/db/schema";
import { consumeMfaCode } from "@/lib/auth/mfa";
import { createSession, sessionCookieName } from "@/lib/auth/session";
import {
  canAttemptLoginFromRequest,
} from "@/lib/auth/rate-limit";
import { verifyPassword } from "@/lib/auth/password";
import {
  boundedText,
  genericFailure,
  isSameOriginMutation,
  normalizeEmail,
  readJsonObject,
} from "@/lib/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  const body = await readJsonObject(request, 4096);
  const email = normalizeEmail(body?.email);
  const password = boundedText(body?.password, 128);
  if (!body || !email || !password) return genericFailure();

  try {
    if (!(await canAttemptLoginFromRequest(request, email)))
      return genericFailure(429);
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    const passwordMatches = await verifyPassword(
      password,
      user?.passwordHash ?? null,
    );
    if (!user || user.disabledAt || !passwordMatches) {
      return genericFailure(401);
    }

    const surface = getRequestSurface(request.headers.get("host") ?? new URL(request.url).host);
    if (!surface || (surface === "manager" && user.platformRole !== "platform_admin") || (surface === "clinic" && user.platformRole === "platform_admin") || surface === "public") return genericFailure(403);
    const [mfaSnapshot] = user.platformRole === "platform_admin" ? await db.select().from(adminMfa).where(eq(adminMfa.userId,user.id)).limit(1) : [];
    let mfaVerified = false;
    if (
      user.platformRole === "platform_admin" &&
      mfaSnapshot?.enabledAt
    ) {
      const code = boundedText(body.code, 64);
      if(!code) return NextResponse.json({errorCode:"MFA_REQUIRED"},{status:401,headers:{"Cache-Control":"no-store"}});
      if (!(await consumeMfaCode(user.id, code ?? "")))
        return NextResponse.json({errorCode:"MFA_INVALID"},{status:401,headers:{"Cache-Control":"no-store"}});
      mfaVerified = true;
    }
    const session = await db.transaction(async tx => {
      const [current] = await tx.select().from(users).where(eq(users.id,user.id)).for("no key update").limit(1);
      if (!current || current.disabledAt || current.passwordHash !== user.passwordHash || current.platformRole !== user.platformRole || current.email !== user.email) return null;
      if (current.platformRole === "platform_admin") {
        const [mfa] = await tx.select().from(adminMfa).where(eq(adminMfa.userId,user.id)).for("update").limit(1);
        if (Boolean(mfa?.enabledAt) !== Boolean(mfaSnapshot?.enabledAt) || (mfa?.enabledAt && (!mfaVerified || mfa.secretCiphertext !== mfaSnapshot?.secretCiphertext || mfa.enabledAt.getTime() !== mfaSnapshot?.enabledAt?.getTime()))) return null;
      }
      return createSession(user.id,mfaVerified,tx);
    });
    if (!session) return genericFailure(401);
    const response = NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
    response.cookies.set(sessionCookieName(), session.token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      expires: session.expiresAt,
    });
    return response;
  } catch {
    return genericFailure(503);
  }
}
