import { isIP } from "node:net";

/**
 * Read the address appended by the trusted edge proxy. The edge must prevent
 * direct access to the app and append the verified peer address on the right.
 * Earlier X-Forwarded-For values are client-controlled and must never be used.
 */
export function getTrustedClientIp(forwardedFor: string | null): string | null {
  if (!forwardedFor || forwardedFor.length > 512) return null;
  const address = forwardedFor.split(",").at(-1)?.trim();
  return address && isIP(address) ? address : null;
}
