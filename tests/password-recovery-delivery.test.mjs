import assert from "node:assert/strict";
import test from "node:test";
import { deliverStaffPasswordResetEmail } from "../src/lib/password-recovery-email.ts";
import { deliverPatientPasswordResetSms } from "../src/lib/booking/sms.ts";

const withEnv = async (env, run) => {
  const old = { url: process.env.N8N_EMAIL_WEBHOOK_URL, secret: process.env.N8N_EMAIL_WEBHOOK_SECRET, nodeEnv: process.env.NODE_ENV };
  Object.assign(process.env, env);
  try { await run(); }
  finally {
    if (old.url === undefined) delete process.env.N8N_EMAIL_WEBHOOK_URL; else process.env.N8N_EMAIL_WEBHOOK_URL = old.url;
    if (old.secret === undefined) delete process.env.N8N_EMAIL_WEBHOOK_SECRET; else process.env.N8N_EMAIL_WEBHOOK_SECRET = old.secret;
    if (old.nodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = old.nodeEnv;
  }
};

test("staff reset email stays fail-closed until a delivery webhook is configured", async () => {
  await withEnv({ N8N_EMAIL_WEBHOOK_URL: "", N8N_EMAIL_WEBHOOK_SECRET: "" }, async () => {
    assert.equal(await deliverStaffPasswordResetEmail("staff@example.test", "123456"), false);
  });
});

test("staff reset email sends only the configured reset event over the authenticated webhook", async () => {
  await withEnv({ N8N_EMAIL_WEBHOOK_URL: "https://mail.example.test/hook", N8N_EMAIL_WEBHOOK_SECRET: "synthetic-secret", NODE_ENV: "production" }, async () => {
    const originalFetch = globalThis.fetch;
    let request;
    globalThis.fetch = async (url, options) => { request = { url: String(url), options }; return new Response(null, { status: 202 }); };
    try {
      assert.equal(await deliverStaffPasswordResetEmail("staff@example.test", "123456"), true);
      assert.equal(request.url, "https://mail.example.test/hook");
      assert.equal(request.options.headers.authorization, "Bearer synthetic-secret");
      assert.deepEqual(JSON.parse(request.options.body), { event: "staff_password_reset", email: "staff@example.test", code: "123456", expiresInSeconds: 600 });
    } finally { globalThis.fetch = originalFetch; }
  });
});

test("staff reset email rejects non-HTTPS production webhook and invalid address", async () => {
  await withEnv({ N8N_EMAIL_WEBHOOK_URL: "http://mail.example.test/hook", N8N_EMAIL_WEBHOOK_SECRET: "synthetic-secret", NODE_ENV: "production" }, async () => {
    assert.equal(await deliverStaffPasswordResetEmail("staff@example.test", "123456"), false);
    assert.equal(await deliverStaffPasswordResetEmail("not-an-email", "123456"), false);
  });
});

test("patient reset SMS uses the password recovery event on the configured SMS webhook", async () => {
  await withEnv({ N8N_SMS_WEBHOOK_URL: "https://sms.example.test/hook", N8N_SMS_WEBHOOK_SECRET: "synthetic-secret", NODE_ENV: "production" }, async () => {
    const originalFetch = globalThis.fetch;
    let request;
    globalThis.fetch = async (url, options) => { request = { url: String(url), options }; return new Response(null, { status: 202 }); };
    try {
      assert.equal(await deliverPatientPasswordResetSms("09123456789", "123456"), true);
      assert.equal(request.options.headers.authorization, "Bearer synthetic-secret");
      assert.deepEqual(JSON.parse(request.options.body), { event: "patient_password_reset", phone: "09123456789", code: "123456", expiresInSeconds: 600 });
    } finally { globalThis.fetch = originalFetch; }
  });
});
