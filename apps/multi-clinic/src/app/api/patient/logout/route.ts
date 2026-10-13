import { NextResponse } from "next/server";
import { patientSessionCookieName, revokePatientSession } from "@/lib/patients/session";
import { genericFailure, isSameOriginMutation } from "@/lib/http";
export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  try {
    const name = patientSessionCookieName();
    const token = request.headers.get("cookie")?.split(";").map((part) => part.trim()).find((part) => part.startsWith(name + "="))?.slice(name.length + 1);
    if (token && token.length >= 32 && token.length <= 128) await revokePatientSession(token);
    const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    response.cookies.set(name, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires: new Date(0), maxAge: 0 });
    return response;
  } catch { return genericFailure(503); }
}
