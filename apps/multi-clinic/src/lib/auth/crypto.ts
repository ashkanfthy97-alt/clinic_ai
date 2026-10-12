import "server-only";
import { createHash, createHmac, randomBytes } from "node:crypto";

function requiredSecret(name: "SESSION_SECRET" | "AUTH_RATE_LIMIT_SECRET"): string {
  const value = process.env[name];
  if (!value || value.length < 32) throw new Error("Authentication unavailable");
  return value;
}

export function newOpaqueToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashSessionToken(token: string): string {
  return createHmac("sha256", requiredSecret("SESSION_SECRET")).update(token).digest("hex");
}

export function hashRateLimitKey(value: string): string {
  return createHmac("sha256", requiredSecret("AUTH_RATE_LIMIT_SECRET")).update(value).digest("hex");
}

export function hashInviteToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
