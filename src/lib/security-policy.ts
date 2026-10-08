/** A nonce-based policy for Next.js document responses. */
export function buildContentSecurityPolicy(nonce: string, development: boolean): string {
  if (!/^[A-Za-z0-9+/_=-]{16,}$/.test(nonce)) throw new Error("Invalid CSP nonce.");
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' 'nonce-${nonce}' 'unsafe-inline'`,
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self'${development ? " ws: wss:" : ""}`,
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-src 'none'",
    "frame-ancestors 'none'",
  ];
  if (!development) directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}

const staffProtectedPrefixes = ["/dashboard", "/appointments", "/patients", "/availability", "/team"] as const;
const publicPatientPages = new Set(["/portal/login", "/portal/access", "/portal/activate", "/portal/forgot-password"]);
const publicPlatformPages = new Set(["/platform/login"]);

export function routeRequiresStaffSession(pathname: string): boolean {
  return staffProtectedPrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export function routeRequiresPatientSession(pathname: string): boolean {
  return (pathname === "/portal" || pathname.startsWith("/portal/")) && !publicPatientPages.has(pathname);
}

export function routeRequiresPlatformSession(pathname: string): boolean {
  return (pathname === "/platform" || pathname.startsWith("/platform/")) && !publicPlatformPages.has(pathname);
}
