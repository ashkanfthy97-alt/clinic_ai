import { NextResponse } from "next/server";
import { revokeSession, sessionCookieName } from "@/lib/auth/session";
import { genericFailure, isSameOriginMutation, readJsonObject } from "@/lib/http";
import { cookies } from "next/headers";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  if (!(await readJsonObject(request, 1024))) return genericFailure();
  try {
    const name = sessionCookieName();
    const token = (await cookies()).get(name)?.value;
    if (token && token.length <= 128) await revokeSession(token);
    const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    response.cookies.set(name, "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      expires: new Date(0),
    });
    return response;
  } catch {
    return genericFailure(503);
  }
}
