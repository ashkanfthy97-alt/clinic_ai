import "server-only";

import { getPublicOrigin } from "@/lib/public-origin";
import { normalizeInvitationEmail } from "@/lib/clinic-invitation-rules";

export type InvitationDelivery = "accepted" | "not_configured" | "failed";

export function clinicInvitationUrl(token: string, baseUrl: string | undefined, production: boolean): string | null {
  const origin = getPublicOrigin(baseUrl, production);
  if (!origin || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  return `${origin}/join#${token}`;
}

/** A 2xx response means the webhook accepted the request; it does not prove mailbox delivery. */
export async function deliverClinicInvitationEmail(email: string, role: "doctor" | "receptionist", url: string): Promise<InvitationDelivery> {
  const endpoint = process.env.N8N_EMAIL_WEBHOOK_URL;
  const secret = process.env.N8N_EMAIL_WEBHOOK_SECRET;
  if (!endpoint || !secret) return "not_configured";
  if (!normalizeInvitationEmail(email) || !/^https:\/\//.test(url)) return "failed";
  try {
    const target = new URL(endpoint);
    if (target.protocol !== "https:") return "failed";
    const response = await fetch(target, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${secret}` },
      body: JSON.stringify({ event: "clinic_staff_invitation", email, role, url, expiresInSeconds: 604800 }),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    return response.ok ? "accepted" : "failed";
  } catch { return "failed"; }
}
