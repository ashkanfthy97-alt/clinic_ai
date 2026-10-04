import assert from "node:assert/strict";
import test from "node:test";

import { buildPatientPortalLink, sendN8nSms } from "../src/lib/n8n-sms.ts";

test("keeps patient tokens in the URL fragment", () => {
  assert.equal(buildPatientPortalLink("opaque-token", "portal_access", "https://clinic.example"), "https://clinic.example/portal/access#opaque-token");
});

test("does not send when the n8n endpoint or secret is missing", async () => {
  const previousUrl = process.env.N8N_SMS_WEBHOOK_URL;
  const previousSecret = process.env.N8N_SMS_WEBHOOK_SECRET;
  delete process.env.N8N_SMS_WEBHOOK_URL;
  delete process.env.N8N_SMS_WEBHOOK_SECRET;
  const result = await sendN8nSms({ phone: "09123456789", template: "portal_invite", portalUrl: "http://localhost:3000/portal/activate#token" });
  assert.deepEqual(result, { ok: false, error: "not_configured" });
  if (previousUrl) process.env.N8N_SMS_WEBHOOK_URL = previousUrl;
  if (previousSecret) process.env.N8N_SMS_WEBHOOK_SECRET = previousSecret;
});

test("sends only the SMS event, destination, message and portal link to n8n", async () => {
  const previous = { url: process.env.N8N_SMS_WEBHOOK_URL, secret: process.env.N8N_SMS_WEBHOOK_SECRET };
  process.env.N8N_SMS_WEBHOOK_URL = "https://n8n.example/webhook/clinic";
  process.env.N8N_SMS_WEBHOOK_SECRET = "test-secret";
  const originalFetch = globalThis.fetch;
  let request;
  globalThis.fetch = async (url, options) => { request = { url, options }; return new Response(null, { status: 204 }); };
  try {
    const result = await sendN8nSms({ phone: "09123456789", template: "treatment_complete", portalUrl: "https://clinic.example/portal/access#token" });
    assert.deepEqual(result, { ok: true });
    assert.equal(request.url.toString(), "https://n8n.example/webhook/clinic");
    assert.equal(request.options.headers.authorization, "Bearer test-secret");
    const payload = JSON.parse(request.options.body);
    assert.deepEqual(Object.keys(payload).sort(), ["event", "message", "phone", "portalUrl"]);
    assert.equal(payload.phone, "09123456789");
    assert.equal(payload.portalUrl, "https://clinic.example/portal/access#token");
    assert.equal("patientId" in payload, false);
  } finally {
    globalThis.fetch = originalFetch;
    if (previous.url) process.env.N8N_SMS_WEBHOOK_URL = previous.url; else delete process.env.N8N_SMS_WEBHOOK_URL;
    if (previous.secret) process.env.N8N_SMS_WEBHOOK_SECRET = previous.secret; else delete process.env.N8N_SMS_WEBHOOK_SECRET;
  }
});
