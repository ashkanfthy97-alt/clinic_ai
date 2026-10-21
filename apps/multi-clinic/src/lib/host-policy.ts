export type AppSurface = "public" | "manager" | "clinic" | "legacy";
type NamedSurface = Exclude<AppSurface, "legacy">;
const localOrigins = { public: "http://public.localhost:3100", manager: "http://manager.localhost:3100", clinic: "http://my.clinic.localhost:3100" };
const productionOrigins = { public: "https://clinicai.ashkan9011.sbs", manager: "https://manager.ashkan9011.sbs", clinic: "https://my.clinic.ashkan9011.sbs" };

export function getSurfaceOrigin(surface: NamedSurface): string {
  const value = process.env[`${surface.toUpperCase()}_APP_ORIGIN`] || (surface === "public" ? process.env.APP_ORIGIN : undefined);
  const fallback = process.env.NODE_ENV === "production" ? productionOrigins : localOrigins;
  const url = new URL(value || fallback[surface]);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.pathname !== "/" || url.search || url.hash) throw new Error("Invalid application origin");
  return url.origin;
}

export function getRequestSurface(host: string | null): AppSurface | null {
  if (!host || /[\s/@\\,#]/.test(host)) return null;
  const authority = host.toLowerCase();
  for (const surface of ["public", "manager", "clinic"] as const) {
    if (new URL(getSurfaceOrigin(surface)).host === authority) return surface;
  }
  if (process.env.NODE_ENV !== "production" && ["localhost:3100", "127.0.0.1:3100"].includes(authority)) return "legacy";
  return null;
}

export function getTrustedRequestOrigin(request: Request): string | null {
  try {
    const url = new URL(request.url);
    const host = request.headers.get("host") ?? url.host;
    const surface = getRequestSurface(host);
    if (!surface) return null;
    return surface === "legacy" ? `http://${host}` : getSurfaceOrigin(surface);
  } catch { return null; }
}

export function isPathAllowed(surface: AppSurface, path: string): boolean {
  if (surface === "legacy") return true;
  if (path === "/appointment-assistant") return surface === "public";
  if (path.startsWith("/_next/") || /\.(?:svg|png|jpg|webp|ico|woff2?)$/.test(path) || ["/api/health", "/api/ready", "/manifest.webmanifest", "/sw.js", "/offline.html", "/privacy", "/access-denied"].includes(path)) return true;
  if (path.startsWith("/api/google/") || path === "/verify-google") return surface === "public" || surface === "clinic" || surface === "manager";
  if (path.startsWith("/api/platform/") || path.startsWith("/workspace/platform")) return surface === "manager";
  if (path.startsWith("/api/clinics/") || path.startsWith("/workspace/clinics") || path.startsWith("/workspace/doctor") || path.startsWith("/api/doctor/") || path.startsWith("/doctor")) return surface === "clinic";
  if (path.startsWith("/api/auth/") || ["/login", "/password-recovery", "/password-reset"].includes(path)) return surface !== "public";
  if (path.startsWith("/api/patient/") || path.startsWith("/patient")) return surface !== "manager";
  if (path === "/workspace" || path === "/register" || path.startsWith("/invitations/") || path.startsWith("/api/staff-invitations/")) return surface === "clinic";
  if (path === "/clinic-application" || path.startsWith("/api/clinic-applications")) return surface === "clinic";
  if (path === "/") return true;
  // New manager and clinic APIs must be explicitly classified, rather than silently exposed.
  if (path.startsWith("/api/")) return surface !== "manager" && ["/api/appointments", "/api/appointment-requests", "/api/assistant/public", "/api/public/availability", "/api/public/appointment-options", "/api/public/appointment-chat"].includes(path);
  return surface === "public" && path.startsWith("/clinics");
}
