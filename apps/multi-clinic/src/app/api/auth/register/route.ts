import { getRequestSurface } from "@/lib/host-policy";
import { NextResponse } from "next/server";
import { db } from "@/db/client";
import { users, auditEvents } from "@/db/schema";
import { hashPassword } from "@/lib/auth/password";
import { createSession, sessionCookieName } from "@/lib/auth/session";
import { canAttemptRateLimitedRequest, consumeAuthRateLimit } from "@/lib/auth/rate-limit";
import { boundedText, normalizeEmail, readJsonObject, isSameOriginMutation, genericFailure } from "@/lib/http";
import {latinDigits} from "@/lib/auth/input-format";
const invalid=(errorCode:string,status=400)=>NextResponse.json({errorCode},{status,headers:{"Cache-Control":"no-store"}});
export const runtime = "nodejs";
export async function POST(request: Request) {
  const surface = getRequestSurface(request.headers.get("host") ?? new URL(request.url).host);
  if (!surface || surface === "manager" || surface === "public") return genericFailure(403);
  if (!isSameOriginMutation(request)) return genericFailure(403);
  const body = await readJsonObject(request, 4096);
  const email = normalizeEmail(body?.email), displayName = boundedText(body?.displayName, 160), password = boundedText(body?.password, 128), rawLicense = boundedText(body?.medicalLicenseNumber, 32);
  const license=rawLicense?latinDigits(rawLicense):null;
  if(!body) return genericFailure();
  if(!email) return invalid("EMAIL_INVALID");
  if(!displayName) return invalid("NAME_REQUIRED");
  if(!password || password.length<12) return invalid("PASSWORD_INVALID");
  if(body.medicalLicenseNumber!==undefined&&(!license || !/^[0-9]{3,12}$/.test(license))) return invalid("LICENSE_INVALID");
  if(body.consentAccepted!=="yes") return invalid("CONSENT_REQUIRED");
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
  } catch(error) {
    const code=(error as {code?:string;cause?:{code?:string}})?.code ?? (error as {cause?:{code?:string}})?.cause?.code;
    return invalid(code==="23505"?"REGISTRATION_UNAVAILABLE":"SERVICE_UNAVAILABLE",code==="23505"?409:503);
  }
}
