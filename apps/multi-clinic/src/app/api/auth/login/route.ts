import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db/client";
import { users } from "@/db/schema";
import { consumeMfaCode, isMfaEnrolled } from "@/lib/auth/mfa";
import { createSession, sessionCookieName } from "@/lib/auth/session";
import {
  canAttemptLoginFromRequest,
  recordLoginFailure,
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
    if (!(await canAttemptLoginFromRequest(request)))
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
      const withinFailureLimit = await recordLoginFailure(email);
      return genericFailure(withinFailureLimit ? 401 : 429);
    }

    let mfaVerified = false;
    if (
      user.platformRole === "platform_admin" &&
      (await isMfaEnrolled(user.id))
    ) {
      const code = boundedText(body.code, 64);
      if (!(await consumeMfaCode(user.id, code ?? "")))
        return genericFailure(401);
      mfaVerified = true;
    }
    const session = await createSession(user.id, mfaVerified);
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
