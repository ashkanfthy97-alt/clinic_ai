import test from "node:test";
import assert from "node:assert/strict";
import { testDatabase } from "./helpers.mjs";
test("MFA begin/confirm transactions acquire users then MFA locks in the same order", async () => {
  const d = await testDatabase();
  let statements = [];
  const pool = globalThis.networkHealthPool,
    query = pool.query;
  const observed = async (config, ...args) => {
    statements.push(typeof config === "string" ? config : config.text);
    return query(config, ...args);
  };
  pool.query = observed;
  pool.connect = async () => ({ query: observed, release() {} });
  try {
    const [{ id }] = (
      await d.query(
        "INSERT INTO users(email,display_name,platform_role) VALUES ('admin@test.local','Admin','platform_admin') RETURNING id",
      )
    ).rows;
    const mfa = await import("../src/lib/auth/mfa.ts");
    const locks = () =>
      statements
        .filter((sql) => sql.includes("for update"))
        .map((sql) => sql.match(/from "([^"]+)"/)[1]);
    const setup = await mfa.beginMfaEnrollment(id),
      beginLocks = locks();
    statements = [];
    const codes = await mfa.confirmMfaEnrollment(
      id,
      mfa.totpCode(setup.secret),
    );
    const confirmLocks = locks();
    assert.deepEqual(
      beginLocks,
      confirmLocks,
      "opposite enrollment lock order can deadlock",
    );
    assert.deepEqual(confirmLocks, ["users", "admin_mfa"]);
    statements = [];
    assert.equal(await mfa.consumeMfaCode(id, codes[0]), true);
    assert.deepEqual(locks(), ["users", "admin_mfa"]);
  } finally {
    await d.close();
  }
});
