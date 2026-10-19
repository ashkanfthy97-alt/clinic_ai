import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { Pool } from 'pg';

test('native PostgreSQL manager Google MFA proofs admit one winner and session failures roll back all login writes', { skip: !process.env.LOCAL_TEST_DATABASE_URL }, async () => {
  const target = new URL(process.env.LOCAL_TEST_DATABASE_URL);
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(target.hostname));
  assert.equal(target.port, '55432');
  assert.equal(target.pathname, '/clinicai_concurrency_test');
  const adminUrl = new URL(target); adminUrl.pathname = '/postgres';
  const admin = new Pool({ connectionString: adminUrl.href, max: 2 });
  const name = 'clinicai_google_manager_test_' + randomBytes(6).toString('hex');
  await admin.query(`CREATE DATABASE "${name}"`);
  const connection = new URL(target); connection.pathname = '/' + name;
  const pool = new Pool({ connectionString: connection.href, max: 12 });
  try {
    const migrations = new URL('../src/db/migrations/', import.meta.url);
    for (const file of (await readdir(migrations)).filter(f => f.endsWith('.sql')).sort()) await pool.query(await readFile(new URL(file, migrations), 'utf8'));
    globalThis.networkHealthPool = pool;
    Object.assign(process.env, { NODE_ENV: 'test', DATABASE_URL: connection.href, SESSION_SECRET: 'google-manager-native-session-secret-32-characters', AUTH_RATE_LIMIT_SECRET: 'google-manager-native-rate-secret-32-characters', MFA_ENCRYPTION_KEY: '42'.repeat(32), GOOGLE_CLIENT_ID: 'test-client', GOOGLE_CLIENT_SECRET: 'test-secret' });
    const google = await import('../src/lib/auth/google.ts');
    const mfa = await import('../src/lib/auth/mfa.ts');
    const { hashInviteToken } = await import('../src/lib/auth/crypto.ts');
    const origin = 'http://manager.localhost:3100';
    const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', recovery = 'ab'.repeat(16);
    async function pending(subject, email) {
      const started = await google.startGoogle(origin, 'platform_admin', null);
      const attempt = await google.consumeGoogleAttempt(origin, new URL(started.url).searchParams.get('state'), started.browser);
      return google.createGooglePending(attempt, { subject, email, displayName: 'Native admin' });
    }
    async function account(email) {
      const id = (await pool.query("insert into users(email,display_name,platform_role) values($1,'Native admin','platform_admin') returning id", [email])).rows[0].id;
      await pool.query('insert into admin_mfa(user_id,secret_ciphertext,enabled_at,recovery_hashes) values($1,$2,now(),$3)', [id, mfa.encryptMfaSecret(secret), JSON.stringify([hashInviteToken(recovery)])]);
      return id;
    }
    const id = await account('race@test.local');
    const tokens = await Promise.all(Array.from({ length: 4 }, () => pending('race-admin', 'race@test.local')));
    const results = await Promise.allSettled(tokens.map(token => google.completeGoogleLogin(token, origin, { consentAccepted: 'yes', code: mfa.totpCode(secret) })));
    assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
    assert.equal((await pool.query('select count(*)::int n from sessions where user_id=$1', [id])).rows[0].n, 1);
    assert.equal((await pool.query('select count(*)::int n from google_accounts')).rows[0].n, 1);
    await pool.query('delete from auth_rate_limits');
    const recoveryTokens = await Promise.all(Array.from({ length: 4 }, () => pending('race-admin', 'race@test.local')));
    const recovered = await Promise.allSettled(recoveryTokens.map(token => google.completeGoogleLogin(token, origin, { consentAccepted: 'yes', code: recovery })));
    assert.equal(recovered.filter(r => r.status === 'fulfilled').length, 1);
    assert.equal((await pool.query('select count(*)::int n from sessions where user_id=$1', [id])).rows[0].n, 2);
    await pool.query("update users set platform_role='member' where id=$1", [id]);
    const rollbackId = await account('rollback@test.local');
    const rollbackToken = await pending('rollback-admin', 'rollback@test.local');
    await pool.query("create function reject_google_manager_session() returns trigger language plpgsql as $$ begin raise exception 'injected session failure'; end; $$");
    await pool.query('create trigger reject_google_manager_session before insert on sessions for each row execute function reject_google_manager_session()');
    await assert.rejects(() => google.completeGoogleLogin(rollbackToken, origin, { consentAccepted: 'yes', code: mfa.totpCode(secret) }));
    assert.equal((await pool.query('select last_step from admin_mfa where user_id=$1', [rollbackId])).rows[0].last_step, -1);
    assert.equal((await pool.query("select count(*)::int n from google_accounts where subject='rollback-admin'")).rows[0].n, 0);
    assert.equal((await pool.query('select count(*)::int n from sessions where user_id=$1', [rollbackId])).rows[0].n, 0);
    assert.equal((await pool.query("select count(*)::int n from audit_events where actor_user_id=$1 and action='auth.google.signed_in'", [rollbackId])).rows[0].n, 0);
    assert.ok(await google.pendingGoogle(rollbackToken, origin));
    await pool.query('drop trigger reject_google_manager_session on sessions');
    await pool.query('drop function reject_google_manager_session()');
    assert.ok((await google.completeGoogleLogin(rollbackToken, origin, { consentAccepted: 'yes', code: mfa.totpCode(secret) })).token);
  } finally {
    await pool.end(); delete globalThis.networkHealthPool;
    await admin.query(`DROP DATABASE "${name}"`); await admin.end();
  }
});
