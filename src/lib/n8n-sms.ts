import { t } from "@/lib/i18n";

export type N8nSmsTemplate = "portal_invite" | "treatment_complete";
export type N8nSmsResult = { ok: true } | { ok: false; error: "not_configured" | "invalid_config" | "timeout" | "delivery_failed" };

export function buildPatientPortalLink(rawToken: string, purpose: "activation" | "portal_access", baseUrl: string): string {
  const path = purpose === "activation" ? "/portal/activate" : "/portal/access";
  const origin = new URL(baseUrl).origin;
  return `${origin}${path}#${rawToken}`;
}

export async function sendN8nSms(input: { phone: string; template: N8nSmsTemplate; portalUrl: string }): Promise<N8nSmsResult> {
  const endpoint = process.env.N8N_SMS_WEBHOOK_URL;
  const secret = process.env.N8N_SMS_WEBHOOK_SECRET;
  if (!endpoint || !secret) return { ok: false, error: "not_configured" };
  try {
    const url = new URL(endpoint);
    const localHttp = process.env.NODE_ENV !== "production" && url.protocol === "http:" && ["localhost", "127.0.0.1", "::1"].includes(url.hostname);
    if (url.protocol !== "https:" && !localHttp) {
      return { ok: false, error: "invalid_config" };
    }
    const portalUrl = new URL(input.portalUrl);
    if (!/^\+?[0-9 ()-]{7,40}$/.test(input.phone) || !portalUrl.hash ||
      (process.env.NODE_ENV === "production" && portalUrl.protocol !== "https:")) return { ok: false, error: "invalid_config" };
    const message = input.template === "portal_invite" ? t.portal.inviteSmsText : t.portal.treatmentSmsText;
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${secret}` },
      body: JSON.stringify({ event: input.template, phone: input.phone, message: `${message} ${input.portalUrl}`, portalUrl: input.portalUrl }),
      signal: AbortSignal.timeout(5_000),
      cache: "no-store",
    });
    return response.ok ? { ok: true } : { ok: false, error: "delivery_failed" };
  } catch (error) {
    return error instanceof Error && error.name === "TimeoutError"
      ? { ok: false, error: "timeout" }
      : { ok: false, error: "delivery_failed" };
  }
}
