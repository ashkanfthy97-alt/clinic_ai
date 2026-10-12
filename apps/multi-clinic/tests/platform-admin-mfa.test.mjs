import test from "node:test";
import assert from "node:assert/strict";
import { testDatabase, mutation, withRequest } from "./helpers.mjs";
test("RFC6238 encrypted MFA enrollment, replay, recovery and rate limit", async () => {
  const d = await testDatabase();
  try {
    const m = await import("../src/lib/auth/mfa.ts");
    assert.equal(typeof m.totpCode, "function");
    assert.equal(
      m.totpCode("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", 59000),
      "287082",
    );
    const [{ id }] = (
      await d.query(
        "INSERT INTO users(email,display_name,platform_role) VALUES ('admin@test.local','Admin','platform_admin') RETURNING id",
      )
    ).rows;
    const passwords = await import("../src/lib/auth/password.ts");
    await d.query("UPDATE users SET password_hash=$1 WHERE id=$2", [
      await passwords.hashPassword("long-admin-password"),
      id,
    ]);
    const login = await import("../src/app/api/auth/login/route.ts");
    const loginRequest = mutation("/api/auth/login", {
      email: "admin@test.local",
      password: "long-admin-password",
    });
    const restricted = await login.POST(loginRequest);
    assert.equal(restricted.status, 200);
    const cookie = restricted.headers.get("set-cookie").split(";")[0];
    const auth = await import("../src/lib/auth/authorization.ts");
    await assert.rejects(
      withRequest(
        new Request("http://localhost:3100", { headers: { cookie } }),
        () => auth.requirePlatformAdmin(),
      ),
    );
    const mfaRoute = await import("../src/app/api/auth/mfa/route.ts");
    const beginRequest = mutation("/api/auth/mfa", { action: "begin" }, cookie);
    const beginResponse = await withRequest(beginRequest, () =>
      mfaRoute.POST(beginRequest),
    );
    assert.equal(beginResponse.status, 200);
    const setup = await beginResponse.json();
    const stored = (await d.query("SELECT * FROM admin_mfa")).rows[0];
    assert.equal(JSON.stringify(stored).includes(setup.secret), false);
    assert.equal(await m.consumeMfaCode(id, "000000"), false);
    const code = m.totpCode(setup.secret);
    const confirmRequest = mutation(
      "/api/auth/mfa",
      { action: "confirm", code },
      cookie,
    );
    const confirmResponse = await withRequest(confirmRequest, () =>
      mfaRoute.POST(confirmRequest),
    );
    assert.equal(
      confirmResponse.status,
      200,
      JSON.stringify({
        enabled: (
          await d.query(
            "SELECT enabled_at IS NOT NULL AS enabled FROM admin_mfa",
          )
        ).rows,
        count: (await d.query("SELECT count(*) FROM sessions")).rows,
      }),
    );
    const codes = (await confirmResponse.json()).recoveryCodes;
    assert.equal(codes.length, 8);
    const elevatedCookie = confirmResponse.headers
      .get("set-cookie")
      .split(";")[0];
    assert.ok(
      await withRequest(
        new Request("http://localhost:3100", {
          headers: { cookie: elevatedCookie },
        }),
        () => auth.requirePlatformAdmin(),
      ),
    );
    await assert.rejects(
      withRequest(
        new Request("http://localhost:3100", { headers: { cookie } }),
        () => auth.requirePlatformAdmin(),
      ),
    );
    assert.equal(await m.consumeMfaCode(id, code), false);
    assert.equal(await m.consumeMfaCode(id, codes[0]), true);
    assert.equal(await m.consumeMfaCode(id, codes[0]), false);
    assert.equal(
      JSON.stringify((await d.query("SELECT * FROM admin_mfa")).rows).includes(
        codes[1],
      ),
      false,
    );
    for (let i = 0; i < 6; i++) await m.consumeMfaCode(id, "111111");
    assert.equal(await m.consumeMfaCode(id, codes[1]), false);
    const key = process.env.MFA_ENCRYPTION_KEY;
    delete process.env.MFA_ENCRYPTION_KEY;
    assert.throws(() => m.decryptMfaSecret(stored.secret_ciphertext));
    process.env.MFA_ENCRYPTION_KEY = key;
  } finally {
    await d.close();
  }
});
