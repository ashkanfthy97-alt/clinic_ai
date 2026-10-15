import { NextResponse, type NextRequest } from "next/server";
import { documentPolicy } from "@/lib/security-policy";
import { getRequestSurface, getSurfaceOrigin, isPathAllowed } from "@/lib/host-policy";

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  // Container probes use loopback and carry no session or application data.
  if (["/api/health", "/api/ready"].includes(path) && /^(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(request.headers.get("host") ?? "")) return NextResponse.next();
  let surface;
  try { surface = getRequestSurface(request.headers.get("host")); } catch { surface = null; }
  if (!surface) return new NextResponse("میزبان معتبر نیست.", { status: 421 });
  if (!isPathAllowed(surface, path)) {
    if (path.startsWith("/api/") || !["GET", "HEAD"].includes(request.method)) return NextResponse.json({ error: "دسترسی مجاز نیست." }, { status: 403, headers: { "Cache-Control": "no-store" } });
    const target = path.startsWith("/workspace/platform") ? "manager" : path.startsWith("/clinics") ? "public" : "clinic";
    if (target === surface) return new NextResponse("دسترسی مجاز نیست.", { status: 403, headers: { "Cache-Control": "no-store" } });
    return NextResponse.redirect(new URL(path, getSurfaceOrigin(target)), 307);
  }
  const headers = new Headers(request.headers);
  headers.set("x-clinic-surface", surface);
  const document = !path.startsWith('/api/') && !path.startsWith('/_next/') && !/\.[a-z0-9]+$/i.test(path);
  const nonce = document ? Buffer.from(crypto.randomUUID()).toString('base64') : null;
  const policy = nonce ? documentPolicy(nonce,process.env.NODE_ENV !== 'production') : null;
  if(nonce&&policy){headers.set('x-nonce',nonce);headers.set('Content-Security-Policy',policy);}
  const secureResponse=(response:NextResponse)=>{if(policy){response.headers.set('Content-Security-Policy',policy);response.headers.set('Cache-Control','private, no-store');}if(path.startsWith('/api/'))response.headers.set('Cache-Control','no-store');return response;};
  if (path === "/" && ["manager", "clinic"].includes(surface)) {
    const url = request.nextUrl.clone();
    url.pathname = surface === "manager" ? "/workspace/platform" : "/workspace";
    return secureResponse(NextResponse.rewrite(url, { request: { headers } }));
  }
  return secureResponse(NextResponse.next({ request: { headers } }));
}

export const config = { matcher: ["/((?!_next/static|_next/image).*)"] };
