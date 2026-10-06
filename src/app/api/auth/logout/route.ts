import { NextResponse } from "next/server";

import { destroySession, SESSION_COOKIE } from "@/lib/session";

/** POST /api/auth/logout — revokes the persisted session and clears its cookie (IMPLEMENTATION.md §1). */
export async function POST(request: Request): Promise<NextResponse> {
  await destroySession();
  const response = NextResponse.redirect(new URL("/login", request.url), {
    status: 303,
  });
  response.cookies.delete(SESSION_COOKIE);
  return response;
}
