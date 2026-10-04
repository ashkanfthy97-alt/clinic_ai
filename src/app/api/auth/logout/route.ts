import { NextResponse } from "next/server";

import { SESSION_COOKIE } from "@/lib/session";

/** POST /api/auth/logout — clears the session cookie (IMPLEMENTATION.md §1). */
export async function POST(request: Request): Promise<NextResponse> {
  const response = NextResponse.redirect(new URL("/login", request.url), {
    status: 303,
  });
  response.cookies.delete(SESSION_COOKIE);
  return response;
}
