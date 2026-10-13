import "server-only";
import { isIP } from "node:net";
import { sql } from "drizzle-orm";
import { db } from "@/db/client";
import { authRateLimits } from "@/db/schema";
import { hashRateLimitKey } from "./crypto";

export async function consumeAuthRateLimit(input: {
  scope: string;
  identifier: string;
  maximum: number;
  windowMs: number;
  now?: Date;
}): Promise<boolean> {
  if (!/^[a-z0-9_:-]{1,64}$/i.test(input.scope) || input.identifier.length > 512) {
    return false;
  }
  const now = input.now ?? new Date();
  const start = new Date(Math.floor(now.getTime() / input.windowMs) * input.windowMs);
  const keyHash = hashRateLimitKey(input.identifier);
  const [bucket] = await db
    .insert(authRateLimits)
    .values({ scope: input.scope, keyHash, windowStart: start, requestCount: 1, updatedAt: now })
    .onConflictDoUpdate({
      target: [authRateLimits.scope, authRateLimits.keyHash, authRateLimits.windowStart],
      set: {
        requestCount: sql`${authRateLimits.requestCount} + 1`,
        updatedAt: now,
      },
    })
    .returning({ requestCount: authRateLimits.requestCount });

  return Boolean(bucket && bucket.requestCount <= input.maximum);
}

export async function canAttemptRateLimitedRequest(
  request: Request,
  input: { scope: string; maximum: number; windowMs?: number },
): Promise<boolean> {
  const windowMs = 15 * 60 * 1000;
  // Only trust a forwarded address when the operator explicitly configures a
  // proxy that overwrites the header. Without that setting, the request has no
  // trustworthy client IP, so callers rely on their per-identity limits.
  if (process.env.AUTH_TRUST_PROXY !== "true") return true;
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (!forwarded || !isIP(forwarded)) return false;
  return consumeAuthRateLimit({
    scope: input.scope,
    identifier: forwarded,
    maximum: input.maximum,
    windowMs: input.windowMs ?? windowMs,
  });
}

export async function canAttemptLoginFromRequest(request: Request, email: string): Promise<boolean> {
  // This fixed bucket bounds password work and identity-bucket creation even
  // when clients rotate emails or the deployment has no trusted proxy address.
  if (!(await consumeAuthRateLimit({ scope: "login_request", identifier: "staff_login", maximum: 100, windowMs: 900000 }))) return false;
  if (!(await canAttemptRateLimitedRequest(request, { scope: "login_ip", maximum: 30 }))) return false;
  return consumeAuthRateLimit({ scope: "login_email_request", identifier: email, maximum: 5, windowMs: 900000 });
}
