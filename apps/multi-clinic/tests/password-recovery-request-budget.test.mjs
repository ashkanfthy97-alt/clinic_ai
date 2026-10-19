import test from "node:test";
import assert from "node:assert/strict";
import { testDatabase, mutation } from "./helpers.mjs";

test("recovery requests bound rotating identities and trusted client IPs before account lookup and mail", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2030-01-01T00:00:00Z") });
  const d = await testDatabase();
  const previousTrust = process.env.AUTH_TRUST_PROXY;
  let lookups = 0, deliveries = 0;
  const pool = globalThis.networkHealthPool, query = pool.query;
  pool.query = async (config, ...args) => {
    const sql = typeof config === "string" ? config : config.text;
    if (sql.includes('from "users"')) lookups++;
    return query(config, ...args);
  };
  const provider = { configured: true, async sendPasswordRecovery() { deliveries++; } };
  try {
    process.env.AUTH_TRUST_PROXY = "false";
    const { requestPasswordRecovery } = await import("../src/lib/auth/password-recovery.ts");
    const expected = await requestPasswordRecovery("unknown@test.local", provider);
    for (let i = 0; i < 110; i++) {
      const request = mutation("/api/auth/password-recovery", {});
      request.headers.set("x-forwarded-for", `203.0.113.${i + 1}`);
      assert.deepEqual(await requestPasswordRecovery(`rotated-${i}@test.local`, provider, request), expected);
    }
    assert.equal(lookups, 100, "aggregate budget must gate all account lookups, even without a trusted proxy");
    assert.equal((await d.query("SELECT count(*)::int AS n FROM auth_rate_limits WHERE scope LIKE 'password_recovery%' ")).rows[0].n, 101, "identity bucket creation stops at the aggregate limit");
    assert.equal(deliveries, 0);

    await d.exec("DELETE FROM auth_rate_limits");
    process.env.AUTH_TRUST_PROXY = "true";
    lookups = 0;
    for (let i = 0; i < 12; i++) {
      const request = mutation("/api/auth/password-recovery", {});
      request.headers.set("x-forwarded-for", "203.0.113.10");
      assert.deepEqual(await requestPasswordRecovery(`same-ip-${i}@test.local`, provider, request), expected);
    }
    assert.equal(lookups, 10, "one trusted address cannot rotate identities beyond its budget");
    assert.equal((await d.query("SELECT count(*)::int AS n FROM auth_rate_limits WHERE scope = 'password_recovery'")).rows[0].n, 10);
    assert.deepEqual(await requestPasswordRecovery("missing-ip@test.local", provider, mutation("/api/auth/password-recovery", {})), expected);
    assert.equal(lookups, 10, "trusted-proxy mode fails closed when the overwritten IP is absent");

    await d.exec("DELETE FROM auth_rate_limits");
    process.env.AUTH_TRUST_PROXY = "false";
    await d.query("INSERT INTO users(email,display_name) VALUES ('owner@test.local','Owner')");
    for (let i = 0; i < 4; i++) assert.deepEqual(await requestPasswordRecovery("owner@test.local", provider), expected);
    assert.equal(deliveries, 3, "existing per-account delivery limit remains enforced");
  } finally {
    if (previousTrust === undefined) delete process.env.AUTH_TRUST_PROXY;
    else process.env.AUTH_TRUST_PROXY = previousTrust;
    await d.close();
  }
});
