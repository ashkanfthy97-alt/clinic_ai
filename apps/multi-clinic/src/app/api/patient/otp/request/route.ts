import { NextResponse } from "next/server";
import { isSameOriginMutation, readJsonObject, genericFailure } from "@/lib/http";
import { canAttemptRateLimitedRequest } from "@/lib/auth/rate-limit";
import { requestPatientOtp } from "@/lib/patients/otp";
export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  const body = await readJsonObject(request, 2048);
  if (!body) return genericFailure();
  try {
    if (!(await canAttemptRateLimitedRequest(request, { scope: "patient_otp_ip", maximum: 30 }))) return genericFailure(429);
    const forwarded = process.env.AUTH_TRUST_PROXY === "true" ? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() : undefined;
    const result = await requestPatientOtp(body.mobile, body.purpose, { ip: forwarded });
    return NextResponse.json({ ok: true, message: "اگر شماره امکان ورود داشته باشد، کد ارسال می‌شود.", ...(result.developmentCode ? { developmentCode: result.developmentCode } : {}) }, { headers: { "Cache-Control": "no-store" } });
  } catch { return genericFailure(503); }
}
