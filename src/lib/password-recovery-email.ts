import "server-only";

import { normalizeRecoveryEmail } from "@/lib/password-recovery-rules";

/** Sends a short-lived staff password-reset code through the explicitly configured n8n email workflow. */
export async function deliverStaffPasswordResetEmail(email: string, code: string): Promise<boolean> {
  const endpoint = process.env.N8N_EMAIL_WEBHOOK_URL;
  const secret = process.env.N8N_EMAIL_WEBHOOK_SECRET;
  if (!endpoint || !secret || !normalizeRecoveryEmail(email) || !/^\d{6}$/.test(code)) return false;
  try {
    const url = new URL(endpoint);
    const localHttp = process.env.NODE_ENV !== "production" && url.protocol === "http:" && ["localhost", "127.0.0.1", "::1"].includes(url.hostname);
    if (url.protocol !== "https:" && !localHttp) return false;
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${secret}` },
      body: JSON.stringify({ event: "staff_password_reset", email, code, expiresInSeconds: 600 }),
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    return response.ok;
  } catch { return false; }
}
