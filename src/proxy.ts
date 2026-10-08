import { NextResponse, type NextRequest } from "next/server";

import { PATIENT_SESSION_COOKIE, PLATFORM_SESSION_COOKIE, SESSION_COOKIE } from "@/lib/session-cookie";
import { buildContentSecurityPolicy, routeRequiresPatientSession, routeRequiresPlatformSession, routeRequiresStaffSession } from "@/lib/security-policy";

function nextWithContentSecurityPolicy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const policy = buildContentSecurityPolicy(nonce, process.env.NODE_ENV === "development");
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

/**
 * Route guard (IMPLEMENTATION.md §3): cookieless users are bounced to
 * /login (keeping a `from` param). The cookie is NOT validated here —
 * a forged/expired one must not bounce /login ⇄ /dashboard forever.
 * The login page re-renders the form for an invalid session and
 * redirects valid sessions to /dashboard itself (signature + DB check).
 * /login is excluded from the matcher: redirecting a cookieless /login
 * back to /login?from=… would loop forever.
 */
export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (routeRequiresPatientSession(path)) {
    if (!request.cookies.has(PATIENT_SESSION_COOKIE)) {
      const loginUrl = new URL("/portal/login", request.url);
      if (path !== "/portal") loginUrl.searchParams.set("from", path + request.nextUrl.search);
      return NextResponse.redirect(loginUrl);
    }
    return nextWithContentSecurityPolicy(request);
  }

  if (routeRequiresPlatformSession(path) && !request.cookies.has(PLATFORM_SESSION_COOKIE)) {
    const loginUrl = new URL("/platform/login", request.url);
    loginUrl.searchParams.set("from", path + request.nextUrl.search);
    return NextResponse.redirect(loginUrl);
  }

  if (routeRequiresStaffSession(path) && !request.cookies.has(SESSION_COOKIE)) {
    const loginUrl = new URL("/login", request.url);
    const { search } = request.nextUrl;
    const pathname = path;
    if (pathname !== "/") {
      loginUrl.searchParams.set("from", pathname + search);
    }
    return NextResponse.redirect(loginUrl);
  }

  return nextWithContentSecurityPolicy(request);
}

export const config = {
  matcher: [{
    source: "/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)",
    missing: [
      { type: "header", key: "next-router-prefetch" },
      { type: "header", key: "purpose", value: "prefetch" },
    ],
  }],
};
