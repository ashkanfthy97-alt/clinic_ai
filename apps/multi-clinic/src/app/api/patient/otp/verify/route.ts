import { NextResponse } from "next/server";
import { genericFailure, isSameOriginMutation, readJsonObject } from "@/lib/http";
import { verifyPatientOtp } from "@/lib/patients/otp";
import { patientSessionCookieName } from "@/lib/patients/session";
export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  const body = await readJsonObject(request, 2048);
  if (!body) return genericFailure();
  try {
    const result = await verifyPatientOtp(body.mobile, body.code, body.purpose);
    if (!result.ok) return genericFailure(401);
    const response = NextResponse.json({ ok: true, patient: { id: result.patient.id } }, { headers: { "Cache-Control": "no-store" } });
    response.cookies.set(patientSessionCookieName(), result.token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires: result.expiresAt });
    return response;
  } catch { return genericFailure(503); }
}
