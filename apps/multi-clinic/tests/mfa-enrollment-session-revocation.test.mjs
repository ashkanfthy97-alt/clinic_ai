import test from "node:test";
import assert from "node:assert/strict";
import { testDatabase, mutation, withRequest } from "./helpers.mjs";

test("MFA enrollment cannot issue an elevated session after source session revocation", async () => {
  const d = await testDatabase();
  const { db } = await import("../src/db/client.ts");
  const original = db.transaction;
  try {
    const [{ id }] = (await d.query("INSERT INTO users(email,display_name,platform_role) VALUES ('admin@test.local','Admin','platform_admin') RETURNING id")).rows;
    const { createSession, sessionCookieName } = await import("../src/lib/auth/session.ts");
    const session = await createSession(id);
    const cookie = `${sessionCookieName()}=${session.token}`;
    const { beginMfaEnrollment, totpCode } = await import("../src/lib/auth/mfa.ts");
    const setup = await beginMfaEnrollment(id);
    const route = await import("../src/app/api/auth/mfa/route.ts");
    // getCurrentUser has already resolved the password-only session. Revoke
    // it immediately before the MFA transaction begins, like logout/reset.
    db.transaction = async (...args) => {
      await d.query("UPDATE sessions SET revoked_at=now() WHERE user_id=$1", [id]);
      db.transaction = original;
      return original.apply(db, args);
    };
    const request = mutation("/api/auth/mfa", { action: "confirm", code: totpCode(setup.secret) }, cookie);
    const response = await withRequest(request, () => route.POST(request));
    assert.equal(response.status, 400);
    assert.equal(response.headers.get("set-cookie"), null);
    assert.equal((await d.query("SELECT count(*)::int AS n FROM sessions WHERE revoked_at IS NULL")).rows[0].n, 0);
  } finally {
    db.transaction = original;
    await d.close();
  }
});
