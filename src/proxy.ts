import { NextResponse, type NextRequest } from "next/server";

import { PATIENT_SESSION_COOKIE, SESSION_COOKIE } from "@/lib/session-cookie";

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
  if (request.nextUrl.pathname === "/portal" || request.nextUrl.pathname.startsWith("/portal/")) {
    const path = request.nextUrl.pathname;
    if (path === "/portal/login" || path === "/portal/access" || path === "/portal/activate") {
      return NextResponse.next();
    }
    if (!request.cookies.has(PATIENT_SESSION_COOKIE)) {
      const loginUrl = new URL("/portal/login", request.url);
      if (path !== "/portal") loginUrl.searchParams.set("from", path + request.nextUrl.search);
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next();
  }

  if (!request.cookies.has(SESSION_COOKIE)) {
    const loginUrl = new URL("/login", request.url);
    const { pathname, search } = request.nextUrl;
    if (pathname !== "/") {
      loginUrl.searchParams.set("from", pathname + search);
    }
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/appointments/:path*", "/patients/:path*", "/availability/:path*", "/portal", "/portal/:path*"],
};
