import { NextResponse } from "next/server";
import { beginMfaEnrollment, confirmMfaEnrollmentSession } from "@/lib/auth/mfa";
import {
  getCurrentUser,
  sessionCookieName,
} from "@/lib/auth/session";
import {
  boundedText,
  genericFailure,
  isSameOriginMutation,
  readJsonObject,
} from "@/lib/http";
export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  try {
    const user = await getCurrentUser(),
      body = await readJsonObject(request, 1024);
    if (!user || user.platformRole !== "platform_admin" || !body)
      return genericFailure(403);
    if (body.action === "begin")
      return Response.json(await beginMfaEnrollment(user.id), {
        headers: { "Cache-Control": "no-store" },
      });
    const code = boundedText(body.code, 6);
    if (body.action !== "confirm" || !code) return genericFailure();
    const { recoveryCodes, session } = await confirmMfaEnrollmentSession(user.id, user.sessionId, code);
    // Enrollment establishes a new elevated session; old password-only sessions remain restricted.
    const response = NextResponse.json(
      { ok: true, recoveryCodes },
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
    return genericFailure();
  }
}
