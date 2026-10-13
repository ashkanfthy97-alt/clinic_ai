import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { createRequire, syncBuiltinESMExports } from "node:module";
import { randomBytes } from "node:crypto";
import { testDatabase, mutation, withRequest } from "./helpers.mjs";

test("login gates identity and aggregate requests before password work, including correct guesses", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2030-01-01T00:00:00Z") });
  const d = await testDatabase();
  const crypto = createRequire(import.meta.url)("node:crypto"), original = crypto.scrypt;
  let work = 0;
  mock.method(crypto, "scrypt", (...args) => { work++; return original(...args); });
  syncBuiltinESMExports();
  process.env.AUTH_TRUST_PROXY = "false";
  try {
    const password = await import("../src/lib/auth/password.ts");
    await d.query("INSERT INTO users(email,display_name,password_hash) VALUES ('owner@test.local','Owner',$1)", [await password.hashPassword("long-owner-password")]);
    work = 0;
    const login = await import("../src/app/api/auth/login/route.ts");
    const send = (email, password = "wrong-password") => login.POST(mutation("/api/auth/login", { email, password }));
    for (let i = 0; i < 5; i++) assert.equal((await send("owner@test.local")).status, 401);
    assert.equal((await send("owner@test.local", "long-owner-password")).status, 429);
    assert.equal(work, 5, "even a correct sixth guess must be blocked before scrypt");
    for (let i = 0; i < 105; i++) await send(`random-${i}@test.local`);
    assert.ok(work <= 100, "rotating email and untrusted IP cannot bypass aggregate hash budget");
    const buckets = (await d.query("SELECT count(*)::int AS n FROM auth_rate_limits WHERE scope LIKE 'login%'")).rows[0].n;
    assert.ok(buckets <= 101, "identity buckets are bounded by the aggregate gate");
    await d.exec("DELETE FROM auth_rate_limits");
    assert.equal((await send("owner@test.local", "long-owner-password")).status, 200);
    const limits = await import("../src/lib/auth/rate-limit.ts");
    const input = { scope: "gate_atomic", identifier: "same", maximum: 5, windowMs: 900000, now: new Date("2030-01-01T00:00:00Z") };
    const results = await Promise.all(Array.from({ length: 12 }, () => limits.consumeAuthRateLimit(input)));
    assert.equal(results.filter(Boolean).length, 5, "atomic UPSERT grants only five concurrent requests");
    assert.equal(await limits.consumeAuthRateLimit({ ...input, now: new Date("2030-01-01T00:15:00Z") }), true, "next fixed window restores access");
  } finally { crypto.scrypt = original; syncBuiltinESMExports(); mock.restoreAll(); delete process.env.AUTH_TRUST_PROXY; await d.close(); }
});
