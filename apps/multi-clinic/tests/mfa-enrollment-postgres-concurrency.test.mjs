import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { Pool } from "pg";

test("native PostgreSQL MFA enrollment source-session contention and atomic rotation", {
  skip: !process.env.LOCAL_TEST_DATABASE_URL,
  timeout: 60000,
}, async (t) => {
  const target = new URL(process.env.LOCAL_TEST_DATABASE_URL);
  assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(target.hostname), "Only local PostgreSQL permitted");
  assert.equal(target.pathname, "/clinicai_concurrency_test", "Require the explicit isolated test marker");
  assert.notEqual(process.env.NODE_ENV, "production");
  const adminUrl = new URL(target);
  adminUrl.pathname = "/postgres";
  const admin = new Pool({ connectionString: adminUrl.href, max: 2, statement_timeout: 10000 });
  const name = `clinicai_mfa_test_${randomBytes(6).toString("hex")}`;
  const connection = new URL(target);
  connection.pathname = `/${name}`;
  const applicationName = "clinicai-mfa-enrollment-test";
  const environment = {
    NODE_ENV: "test",
    DATABASE_URL: connection.href,
    SESSION_SECRET: "native-mfa-test-session-secret-over-32-characters",
    AUTH_RATE_LIMIT_SECRET: "native-mfa-test-rate-secret-over-32-characters",
    MFA_ENCRYPTION_KEY: "42".repeat(32),
  };
  const previous = Object.fromEntries(Object.keys(environment).map(key => [key, process.env[key]]));
  const previousPool = globalThis.networkHealthPool;
  let pool, created = false;
  try {
    await admin.query(`CREATE DATABASE "${name}"`);
    created = true;
    pool = new Pool({
      connectionString: connection.href,
      max: 10,
      application_name: applicationName,
      statement_timeout: 10000,
    });
    const migrations = new URL("../src/db/migrations/", import.meta.url);
    for (const file of (await readdir(migrations)).filter(file => file.endsWith(".sql")).sort()) {
      await pool.query(await readFile(new URL(file, migrations), "utf8"));
    }
    Object.assign(process.env, environment);
    globalThis.networkHealthPool = pool;
    const mfa = await import("../src/lib/auth/mfa.ts");
    const sessions = await import("../src/lib/auth/session.ts");
    const { hashSessionToken } = await import("../src/lib/auth/crypto.ts");

    let previousAdmin;
    async function fixture(label) {
      // The schema permits one platform admin. Retire the preceding fixture
      // actor before creating the next; all rows remain in this throwaway DB.
      if (previousAdmin) await pool.query("UPDATE users SET platform_role='member' WHERE id=$1", [previousAdmin]);
      const userId = (await pool.query(
        "INSERT INTO users(email,display_name,platform_role) VALUES ($1,'Test admin','platform_admin') RETURNING id",
        [`${label}@test.local`],
      )).rows[0].id;
      previousAdmin = userId;
      const setup = await mfa.beginMfaEnrollment(userId);
      const source = await sessions.createSession(userId);
      const sessionId = (await pool.query("SELECT id FROM sessions WHERE token_hash=$1", [hashSessionToken(source.token)])).rows[0].id;
      return { userId, sessionId, code: mfa.totpCode(setup.secret) };
    }

    async function waitForLock(table) {
      for (let i = 0; i < 120; i++) {
        const { rows } = await admin.query(
          "SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname=$1 AND application_name=$2 AND wait_event_type='Lock' AND query LIKE $3",
          [name, applicationName, `%from "${table}"%`],
        );
        if (rows[0].n > 0) return;
        await new Promise(resolve => setTimeout(resolve, 20));
      }
      // Query only aggregate lock state; never include SQL parameters, tokens,
      // or connection strings in failure output.
      assert.fail(`Expected PostgreSQL lock wait on ${table} was not observed`);
    }

    async function accountState(userId) {
      return (await pool.query(`
        SELECT
          (SELECT count(*)::int FROM sessions WHERE user_id=$1) AS total,
          (SELECT count(*)::int FROM sessions WHERE user_id=$1 AND revoked_at IS NULL) AS active,
          (SELECT count(*)::int FROM sessions WHERE user_id=$1 AND mfa_verified_at IS NOT NULL) AS elevated,
          (SELECT enabled_at IS NOT NULL FROM admin_mfa WHERE user_id=$1) AS enabled,
          (SELECT count(*)::int FROM audit_events WHERE actor_user_id=$1 AND action='mfa.enrolled') AS enrolled_audits
      `, [userId])).rows[0];
    }

    await t.test("revocation committed while enrollment waits on the source session rejects issuance", async () => {
      const subject = await fixture("revoked-source");
      const blocker = await pool.connect();
      let outcomes;
      await blocker.query("BEGIN");
      try {
        await blocker.query("UPDATE sessions SET revoked_at=now() WHERE id=$1", [subject.sessionId]);
        outcomes = Promise.allSettled([mfa.confirmMfaEnrollmentSession(subject.userId, subject.sessionId, subject.code)]);
        await waitForLock("sessions");
        assert.deepEqual(await accountState(subject.userId), {
          total: 1, active: 1, elevated: 0, enabled: false, enrolled_audits: 0,
        }, "uncommitted revocation remains invisible to other connections");
      } finally {
        await blocker.query("COMMIT");
        blocker.release();
      }
      const [outcome] = await outcomes;
      assert.equal(outcome.status, "rejected");
      assert.match(outcome.reason.message, /Not authorized/);
      assert.deepEqual(await accountState(subject.userId), {
        total: 1, active: 0, elevated: 0, enabled: false, enrolled_audits: 0,
      });
    });

    await t.test("expiry committed during a source-session lock wait rejects issuance", async () => {
      const subject = await fixture("expired-source");
      const blocker = await pool.connect();
      let outcomes;
      await blocker.query("BEGIN");
      try {
        await blocker.query("UPDATE sessions SET created_at=now()-interval '1 day', expires_at=now()-interval '1 second' WHERE id=$1", [subject.sessionId]);
        outcomes = Promise.allSettled([mfa.confirmMfaEnrollmentSession(subject.userId, subject.sessionId, subject.code)]);
        await waitForLock("sessions");
      } finally {
        await blocker.query("COMMIT");
        blocker.release();
      }
      const [outcome] = await outcomes;
      assert.equal(outcome.status, "rejected");
      assert.match(outcome.reason.message, /Not authorized/);
      assert.equal((await accountState(subject.userId)).elevated, 0);
      assert.equal((await accountState(subject.userId)).enabled, false);
    });

    await t.test("two concurrent confirmations rotate the active source exactly once without deadlock", async () => {
      const subject = await fixture("active-source");
      const blocker = await pool.connect();
      let outcomes;
      await blocker.query("BEGIN");
      try {
        await blocker.query("SELECT id FROM sessions WHERE id=$1 FOR UPDATE", [subject.sessionId]);
        outcomes = Promise.allSettled([mfa.confirmMfaEnrollmentSession(subject.userId, subject.sessionId, subject.code)]);
        await waitForLock("sessions");
        const competitor = Promise.allSettled([mfa.confirmMfaEnrollmentSession(subject.userId, subject.sessionId, subject.code)]);
        // The first transaction holds the user lock while waiting on source;
        // the second must wait in the same user -> session -> MFA order.
        await waitForLock("users");
        outcomes = Promise.all([outcomes, competitor]).then(results => results.flat());
        assert.deepEqual(await accountState(subject.userId), {
          total: 1, active: 1, elevated: 0, enabled: false, enrolled_audits: 0,
        });
      } finally {
        await blocker.query("COMMIT");
        blocker.release();
      }
      const result = await outcomes;
      assert.equal(result.filter(outcome => outcome.status === "fulfilled").length, 1);
      const rejected = result.find(outcome => outcome.status === "rejected");
      assert.match(rejected.reason.message, /Not authorized/);
      const completed = result.find(outcome => outcome.status === "fulfilled").value;
      assert.equal(completed.recoveryCodes.length, 8);
      assert.deepEqual(await accountState(subject.userId), {
        total: 2, active: 1, elevated: 1, enabled: true, enrolled_audits: 1,
      });
      assert.equal((await pool.query("SELECT revoked_at IS NOT NULL AS revoked FROM sessions WHERE id=$1", [subject.sessionId])).rows[0].revoked, true);
      assert.equal((await pool.query("SELECT count(*)::int AS n FROM sessions WHERE user_id=$1 AND token_hash=$2 AND revoked_at IS NULL AND mfa_verified_at IS NOT NULL", [subject.userId, hashSessionToken(completed.session.token)])).rows[0].n, 1);
    });

    await t.test("failure after replacement issuance rolls back enrollment, audit, new session and source revocation", async () => {
      const subject = await fixture("rollback-source");
      // Deliberately reject the final source revocation. All earlier writes
      // must disappear with it; this trigger exists only in this temporary DB.
      await pool.query(`CREATE FUNCTION reject_mfa_source_revoke() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          IF OLD.id = '${subject.sessionId}'::uuid AND NEW.revoked_at IS NOT NULL THEN
            RAISE EXCEPTION 'intentional MFA rotation rollback probe';
          END IF;
          RETURN NEW;
        END;
      $$`);
      await pool.query("CREATE TRIGGER reject_mfa_source_revoke BEFORE UPDATE ON sessions FOR EACH ROW EXECUTE FUNCTION reject_mfa_source_revoke()");
      try {
        await assert.rejects(
          mfa.confirmMfaEnrollmentSession(subject.userId, subject.sessionId, subject.code),
          error => error.cause?.message === "intentional MFA rotation rollback probe" || error.message === "intentional MFA rotation rollback probe",
        );
      } finally {
        await pool.query("DROP TRIGGER reject_mfa_source_revoke ON sessions");
        await pool.query("DROP FUNCTION reject_mfa_source_revoke()");
      }
      assert.deepEqual(await accountState(subject.userId), {
        total: 1, active: 1, elevated: 0, enabled: false, enrolled_audits: 0,
      });
    });
  } finally {
    if (pool) await pool.end();
    if (previousPool === undefined) delete globalThis.networkHealthPool;
    else globalThis.networkHealthPool = previousPool;
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    try {
      if (created) {
        assert.match(name, /^clinicai_mfa_test_[a-f0-9]{12}$/);
        await admin.query(`DROP DATABASE "${name}"`);
      }
    } finally {
      await admin.end();
    }
  }
});
