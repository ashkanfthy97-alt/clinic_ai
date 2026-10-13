import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { createRequire, syncBuiltinESMExports } from "node:module";
import { randomBytes } from "node:crypto";
import { testDatabase, mutation, withRequest } from "./helpers.mjs";

test("invitation rejects random, expired and mismatched capabilities without hashing or unbounded buckets", async () => {
  const d = await testDatabase();
  const crypto = createRequire(import.meta.url)("node:crypto"), original = crypto.scrypt;
  let work = 0, reads = 0;
  mock.method(crypto, "scrypt", (...args) => { work++; return original(...args); });
  syncBuiltinESMExports();
  const pool = globalThis.networkHealthPool, query = pool.query;
  const observed = async (config, ...args) => { if ((typeof config === "string" ? config : config.text).includes('from "staff_invites"')) reads++; return query(config, ...args); };
  pool.query = observed; pool.connect = async () => ({ query: observed, release() {} });
  process.env.AUTH_TRUST_PROXY = "false";
  try {
    const accept = await import("../src/app/api/staff-invitations/accept/route.ts");
    const send = (token, email = "owner@test.local") => { const request = mutation("/api/staff-invitations/accept", { token, email, displayName: "Owner", password: "long-owner-password" }); return withRequest(request, () => accept.POST(request)); };
    for (let i = 0; i < 35; i++) await send(randomBytes(32).toString("base64url"));
    assert.equal(work, 0, "random capabilities never invoke scrypt");
    assert.equal(reads, 30, "fixed request gate bounds invitation lookup work");
    assert.equal((await d.query("SELECT count(*)::int AS n FROM auth_rate_limits WHERE scope LIKE 'invite_accept%'")).rows[0].n, 1);
    await d.exec("DELETE FROM auth_rate_limits");
    const [{ id: clinic }] = (await d.query("INSERT INTO clinics(slug,name,treatment_category,status) VALUES ('invite','Clinic','General','active') RETURNING id")).rows;
    const [{ id: actor }] = (await d.query("INSERT INTO users(email,display_name) VALUES ('actor@test.local','Actor') RETURNING id")).rows;
    const auth = await import("../src/lib/auth/crypto.ts"), token = auth.newOpaqueToken();
    await d.query("INSERT INTO staff_invites(clinic_id,email,role,token_hash,expires_at,invited_by_user_id) VALUES ($1,'owner@test.local','doctor',$2,now()+interval '1 day',$3)", [clinic, auth.hashInviteToken(token), actor]);
    assert.equal((await send(token, "other@test.local")).status, 400); assert.equal(work, 0);
    await d.exec("UPDATE staff_invites SET expires_at=now()-interval '1 second'");
    assert.equal((await send(token)).status, 400); assert.equal(work, 0);
    await d.exec("UPDATE staff_invites SET expires_at=now()+interval '1 day'");
    assert.equal((await send(token)).status, 200); assert.equal(work, 1);
    assert.equal((await send(token)).status, 400); assert.equal(work, 1, "used invitation does not hash again");
  } finally { crypto.scrypt = original; syncBuiltinESMExports(); mock.restoreAll(); delete process.env.AUTH_TRUST_PROXY; await d.close(); }
});
