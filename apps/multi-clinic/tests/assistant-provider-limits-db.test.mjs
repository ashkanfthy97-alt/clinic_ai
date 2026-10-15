import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { sql } from 'drizzle-orm';
import { createProviderLimiter, databaseProviderLimitRepository } from '../src/lib/assistant/provider-limits.ts';

const testUrl = process.env.LOCAL_TEST_DATABASE_URL;
test('PostgreSQL atomically bounds concurrent provider admission, deduplicates, and recovers expired leases/windows', { skip: !testUrl }, async () => {
  const parsed = new URL(testUrl);
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname), 'Only an isolated localhost database is allowed');
  assert.match(parsed.pathname, /_test$/);
  const { randomBytes } = await import('node:crypto');
  const { Pool } = await import('pg');
  const { readdir, readFile } = await import('node:fs/promises');
  const adminUrl = new URL(testUrl); adminUrl.pathname = '/postgres';
  const admin = new Pool({connectionString:adminUrl.href,max:2});
  const name = `clinicai_voice_test_${randomBytes(6).toString('hex')}`;
  await admin.query(`CREATE DATABASE "${name}"`);
  const connection = new URL(testUrl); connection.pathname = '/' + name;
  const pool = new Pool({connectionString:connection.href,max:12});
  const migrations = new URL('../src/db/migrations/',import.meta.url);
  for(const file of (await readdir(migrations)).filter(f=>f.endsWith('.sql')).sort()) await pool.query(await readFile(new URL(file,migrations),'utf8'));
  globalThis.networkHealthPool = pool;
  process.env.NODE_ENV = 'test'; process.env.DATABASE_URL = connection.href;
  const { db } = await import('../src/db/client.ts');
  const config = { requests: 100, windowMs: 60000, globalConcurrency: 2, actorConcurrency: 1, leaseMs: 35000, dedupeMs: 60000 };
  const workers = [createProviderLimiter(databaseProviderLimitRepository, config), createProviderLimiter(databaseProviderLimitRepository, config)];
  const actor = n => ({ kind: 'staff', userId: String(900000 + n), clinicId: 'synthetic-clinic' });
  const key = n => createHash('sha256').update(`staff:synthetic-clinic:${900000 + n}`).digest('hex');
  const input = n => ({ actor: actor(n), operation: 'synthetic-db-check', requestId: `req${n}`, payload: `synthetic message ${n}` });
  const keys = Array.from({ length: 20 }, (_, n) => key(n));
  const cleanup = async () => {
    for (const actorKey of keys) {
      await db.execute(sql`DELETE FROM assistant_provider_operations WHERE actor_key = ${actorKey}`);
      await db.execute(sql`DELETE FROM assistant_provider_windows WHERE actor_key = ${actorKey}`);
    }
  };
  const leases = [];
  try {
    await cleanup();
    const competing = await Promise.all(Array.from({ length: 20 }, (_, n) => workers[n % 2].acquire(input(n))));
    leases.push(...competing.filter(result => result.ok));
    assert.equal(leases.length, 2);
    assert.equal(competing.filter(result => !result.ok && result.code === 'provider_busy').length, 18);
    const counts = await db.execute(sql`SELECT count(*)::int AS count FROM assistant_provider_operations WHERE active AND lease_until > clock_timestamp()`);
    assert.equal(counts.rows[0].count, 2);
    const acceptedIndex = competing.findIndex(result => result.ok);
    await Promise.all(leases.map(lease => lease.release()));
    assert.deepEqual(await workers[1].acquire(input(acceptedIndex)), { ok: false, code: 'duplicate_request' });
    const newRequest = { ...input(acceptedIndex), requestId: 'different-request' };
    assert.deepEqual(await workers[1].acquire(newRequest), { ok: false, code: 'duplicate_request' });
    const distinct = { ...input(acceptedIndex), requestId: 'distinct', payload: 'synthetic distinct content' };
    const active = await workers[0].acquire(distinct); assert.equal(active.ok, true); leases.push(active);
    assert.deepEqual(await workers[1].acquire({ ...distinct, requestId: 'another', payload: 'synthetic another content' }), { ok: false, code: 'provider_busy' });
    // Simulate a crashed process without waiting on the wall clock.
    await db.execute(sql`UPDATE assistant_provider_operations SET lease_until = clock_timestamp() - interval '1 second', dedupe_until = clock_timestamp() - interval '1 second' WHERE actor_key = ${key(acceptedIndex)}`);
    const recovered = await workers[1].acquire(distinct); assert.equal(recovered.ok, true); leases.push(recovered); await recovered.release();
    const limited = createProviderLimiter(databaseProviderLimitRepository, { ...config, requests: 1 });
    assert.deepEqual(await limited.acquire({ ...distinct, requestId: 'over-budget', payload: 'synthetic budget check' }), { ok: false, code: 'rate_limited' });
    await db.execute(sql`UPDATE assistant_provider_windows SET window_until = clock_timestamp() - interval '1 second' WHERE actor_key = ${key(acceptedIndex)}`);
    const reset = await limited.acquire({ ...distinct, requestId: 'reset-window', payload: 'synthetic reset window' }); assert.equal(reset.ok, true); leases.push(reset);
  } finally {
    await Promise.all(leases.map(lease => lease.release()));
    await cleanup(); await pool.end(); await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`); await admin.end();
  }
});
