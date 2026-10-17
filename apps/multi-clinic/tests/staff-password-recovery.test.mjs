import test from "node:test";
import assert from "node:assert/strict";
import { testDatabase, mutation } from "./helpers.mjs";
test("recovery is non-enumerating, expiring, single-use and revokes sessions", async () => {
  const d = await testDatabase();
  try {
    const m = await import("../src/lib/auth/password-recovery.ts");
    assert.equal(typeof m.requestPasswordRecovery, "function");
    const [{ id }] = (
      await d.query(
        "INSERT INTO users(email,display_name,password_hash) VALUES ('owner@test.local','Owner','old') RETURNING id",
      )
    ).rows;
    await d.query(
      "INSERT INTO clinics(slug,name,treatment_category,status) VALUES ('clinic','Clinic','General','active')",
    );
    await d.query(
      "INSERT INTO clinic_memberships(clinic_id,user_id,role) SELECT id,$1,'owner' FROM clinics",
      [id],
    );
    await d.query(
      "INSERT INTO sessions(user_id,token_hash,expires_at) VALUES ($1,'session',now()+interval '1 day')",
      [id],
    );
    let delivered;
    const provider = {
      configured: true,
      async sendPasswordRecovery(email, token) {
        delivered = { email, token };
      },
    };
    const requestRoute = await import(
      "../src/app/api/auth/password-recovery/route.ts"
    );
    const knownHttp = await requestRoute.POST(
      mutation("/api/auth/password-recovery", { email: "owner@test.local" }),
    );
    const unknownHttp = await requestRoute.POST(
      mutation("/api/auth/password-recovery", { email: "unknown@test.local" }),
    );
    assert.equal(knownHttp.status, 503);
    assert.equal(unknownHttp.status, 503);
    assert.deepEqual(await knownHttp.json(), await unknownHttp.json());
    await d.exec(
      "DELETE FROM auth_rate_limits WHERE scope='password_recovery'",
    );
    const known = await m.requestPasswordRecovery("owner@test.local", provider);
    assert.deepEqual(
      await m.requestPasswordRecovery("unknown@test.local", provider),
      known,
    );
    assert.deepEqual(
      await m.requestPasswordRecovery("owner@test.local"),
      known,
    );
    assert.equal(
      JSON.stringify(
        (await d.query("SELECT * FROM password_recovery_tokens")).rows,
      ).includes(delivered.token),
      false,
    );
    assert.equal(
      await m.completePasswordRecovery(delivered.token, "long-password-123"),
      true,
    );
    assert.equal(
      await m.completePasswordRecovery(delivered.token, "long-password-456"),
      false,
    );
    assert.ok(
      (await d.query("SELECT revoked_at FROM sessions")).rows[0].revoked_at,
    );
    await m.requestPasswordRecovery("owner@test.local", provider);
    await d.exec(
      "UPDATE password_recovery_tokens SET expires_at=now()-interval '1 second'",
    );
    assert.equal(
      await m.completePasswordRecovery(delivered.token, "long-password-123"),
      false,
    );
  } finally {
    await d.close();
  }
});
