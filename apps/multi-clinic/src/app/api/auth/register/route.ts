import { getRequestSurface } from "@/lib/host-policy";
import { NextResponse } from "next/server";
import { db } from "@/db/client";
import { users, auditEvents } from "@/db/schema";
import { hashPassword } from "@/lib/auth/password";
import { createSession, sessionCookieName } from "@/lib/auth/session";
import { canAttemptRateLimitedRequest, consumeAuthRateLimit } from "@/lib/auth/rate-limit";
import { boundedText, normalizeEmail, readJsonObject, isSameOriginMutation, genericFailure } from "@/lib/http";
export const runtime = "nodejs";
export async function POST(request: Request) {
  const surface = getRequestSurface(request.headers.get("host") ?? new URL(request.url).host);
  if (!surface || surface === "manager" || surface === "public") return genericFailure(403);
  if (!isSameOriginMutation(request)) return genericFailure(403);
  const body = await readJsonObject(request, 4096);
  const email = normalizeEmail(body?.email), displayName = boundedText(body?.displayName, 160), password = boundedText(body?.password, 128), license = boundedText(body?.medicalLicenseNumber, 32);
  if (!body || !email || !displayName || !password || password.length < 12 || !license || !/^[0-9۰-۹]{3,12}$/.test(license) || body.consentAccepted !== "yes") return genericFailure();
  try {
    if (!(await consumeAuthRateLimit({ scope: "doctor_register_global", identifier: "doctor_registration", maximum: 40, windowMs: 900000 })) || !(await canAttemptRateLimitedRequest(request, { scope: "doctor_register_ip", maximum: 10 })) || !(await consumeAuthRateLimit({ scope: "doctor_register_email", identifier: email, maximum: 3, windowMs: 900000 }))) return genericFailure(429);
    const passwordHash = await hashPassword(password);
    const session = await db.transaction(async (tx) => {
      const [user] = await tx.insert(users).values({ email, displayName, passwordHash, accountKind: "doctor", medicalLicenseNumber: license, platformRole: "member" }).returning({ id: users.id });
      await tx.insert(auditEvents).values({ actorUserId: user.id, action: "doctor.registered", targetType: "user", targetId: user.id });
      return createSession(user.id,false,tx);
    });
    const response = NextResponse.json({ ok: true }, { status: 201, headers: { "Cache-Control": "no-store" } });
    response.cookies.set(sessionCookieName(), session.token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires: session.expiresAt });
    return response;
  } catch { return genericFailure(); }
}
