import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { createRequire, syncBuiltinESMExports } from "node:module";
import { randomBytes } from "node:crypto";
import { testDatabase, mutation } from "./helpers.mjs";
test("reset rejects random capabilities before scrypt and bounds request buckets/lookup work", async () => {
  const d = await testDatabase();
  const crypto = createRequire(import.meta.url)("node:crypto"),
    scrypt = crypto.scrypt;
  let hashCalls = 0,
    tokenReads = 0;
  mock.method(crypto, "scrypt", function (...args) {
    hashCalls++;
    return scrypt(...args);
  });
  syncBuiltinESMExports();
  const pool = globalThis.networkHealthPool,
    query = pool.query;
  const observed = async (config, ...args) => {
    const sql = typeof config === "string" ? config : config.text;
    if (sql.includes('from "password_recovery_tokens"')) tokenReads++;
    return query(config, ...args);
  };
  pool.query = observed;
  pool.connect = async () => ({ query: observed, release() {} });
  const oldTrust = process.env.AUTH_TRUST_PROXY;
  process.env.AUTH_TRUST_PROXY = "false";
  try {
    const route = await import(
      "../src/app/api/auth/password-recovery/complete/route.ts"
    );
    for (let i = 0; i < 35; i++) {
      const request = mutation("/api/auth/password-recovery/complete", {
        token: randomBytes(32).toString("base64url"),
        password: "long-new-password",
      });
      request.headers.set("x-forwarded-for", `203.0.113.${i + 1}`);
      const response = await route.POST(request);
      assert.equal(response.status, 400);
      assert.deepEqual(await response.json(), { error: "درخواست انجام نشد." });
    }
    assert.equal(
      hashCalls,
      0,
      "unknown tokens must not invoke expensive password hashing",
    );
    assert.equal(
      (
        await d.query(
          "SELECT count(*)::int AS count FROM auth_rate_limits WHERE scope LIKE 'password_reset%' ",
        )
      ).rows[0].count,
      1,
      "untrusted addresses and random tokens must not create independent buckets",
    );
    assert.equal(
      tokenReads,
      30,
      "global throttle prevents further token queries",
    );
    await d.exec(
      "DELETE FROM auth_rate_limits WHERE scope LIKE 'password_reset%'",
    );
    const [{ id }] = (
      await d.query(
        "INSERT INTO users(email,display_name,password_hash) VALUES ('owner@test.local','Owner','old') RETURNING id",
      )
    ).rows;
    await d.query(
      "INSERT INTO sessions(user_id,token_hash,expires_at) VALUES ($1,'session',now()+interval '1 day')",
      [id],
    );
    const auth = await import("../src/lib/auth/crypto.ts"),
      token = auth.newOpaqueToken();
    await d.query(
      "INSERT INTO password_recovery_tokens(user_id,token_hash,expires_at) VALUES ($1,$2,now()+interval '30 minutes')",
      [id, auth.hashInviteToken(token)],
    );
    const reset = () =>
      route.POST(
        mutation("/api/auth/password-recovery/complete", {
          token,
          password: "long-new-password",
        }),
      );
    assert.equal((await reset()).status, 200);
    assert.equal(hashCalls, 1);
    assert.equal((await reset()).status, 400);
    assert.equal(hashCalls, 1, "replay must not hash again");
    assert.ok(
      (await d.query("SELECT revoked_at FROM sessions")).rows[0].revoked_at,
    );
    const expired = auth.newOpaqueToken();
    await d.query(
      "INSERT INTO password_recovery_tokens(user_id,token_hash,expires_at) VALUES ($1,$2,now()-interval '1 second')",
      [id, auth.hashInviteToken(expired)],
    );
    assert.equal(
      (
        await route.POST(
          mutation("/api/auth/password-recovery/complete", {
            token: expired,
            password: "long-new-password",
          }),
        )
      ).status,
      400,
    );
    assert.equal(hashCalls, 1, "expired tokens must not hash");
    process.env.AUTH_TRUST_PROXY = "true";
    await d.exec(
      "DELETE FROM auth_rate_limits WHERE scope LIKE 'password_reset%'",
    );
    tokenReads = 0;
    for (let i = 0; i < 11; i++) {
      const request = mutation("/api/auth/password-recovery/complete", {
        token: randomBytes(32).toString("base64url"),
        password: "long-new-password",
      });
      request.headers.set("x-forwarded-for", "203.0.113.10");
      assert.equal((await route.POST(request)).status, 400);
    }
    assert.equal(
      tokenReads,
      10,
      "trusted per-IP throttle runs before token DB lookup",
    );
    assert.equal(hashCalls, 1);
  } finally {
    crypto.scrypt = scrypt;
    syncBuiltinESMExports();
    mock.restoreAll();
    if (oldTrust === undefined) delete process.env.AUTH_TRUST_PROXY;
    else process.env.AUTH_TRUST_PROXY = oldTrust;
    await d.close();
  }
});
