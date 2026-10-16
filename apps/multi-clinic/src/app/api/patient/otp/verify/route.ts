import { NextResponse } from "next/server";
import { genericFailure, isSameOriginMutation, readJsonObject } from "@/lib/http";
import { verifyPatientOtp } from "@/lib/patients/otp";
import { patientSessionCookieName } from "@/lib/patients/session";
import { resolvePatientSession,revokePatientSession } from "@/lib/patients/session";
import { linkGooglePatientPhone } from "@/lib/patients/google-phone-link";
export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  const body = await readJsonObject(request, 2048);
  if (!body) return genericFailure();
  try {
    const cookieName=patientSessionCookieName();
    const currentToken=request.headers.get('cookie')?.split(';').map(value=>value.trim()).find(value=>value.startsWith(cookieName+'='))?.slice(cookieName.length+1);
    const current=currentToken?await resolvePatientSession(currentToken):null;
    const result = await verifyPatientOtp(body.mobile, body.code, body.purpose);
    if (!result.ok) return genericFailure(401);
    try { if(current)await linkGooglePatientPhone(current.id,result.patient.id,current.sessionId); }
    catch { await revokePatientSession(result.token);return NextResponse.json({error:"این شماره به حساب دیگری متصل است؛ ابتدا خارج شوید و با حساب قبلی وارد شوید."},{status:409,headers:{"Cache-Control":"no-store"}}); }
    const response = NextResponse.json({ ok: true, patient: { id: result.patient.id } }, { headers: { "Cache-Control": "no-store" } });
    response.cookies.set(patientSessionCookieName(), result.token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires: result.expiresAt });
    return response;
  } catch { return genericFailure(503); }
}
