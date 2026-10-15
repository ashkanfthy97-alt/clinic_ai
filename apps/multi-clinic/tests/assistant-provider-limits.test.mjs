import assert from 'node:assert/strict';
import test from 'node:test';
import { createProviderLimiter, providerLimitConfig } from '../src/lib/assistant/provider-limits.ts';



// A shared fake repository models atomic database admission for separate workers.
function repository() {
  const rows = []; const counts = new Map();
  return {
    rows,
    async acquire(input, config) {
      const now = input.now.getTime();
      for (let i = rows.length - 1; i >= 0; i--) if (rows[i].dedupeUntil <= now) rows.splice(i, 1);
      const count = counts.get(input.actorKey);
      const current = count && count.until > now ? count : { count: 0, until: now + config.windowMs };
      current.count++; counts.set(input.actorKey, current);
      if (current.count > config.requests) return { ok: false, code: 'rate_limited' };
      if (rows.some(r => r.actorKey === input.actorKey && (r.operationKey === input.operationKey || r.payloadKey === input.payloadKey))) return { ok: false, code: 'duplicate_request' };
      const active = rows.filter(r => r.active && r.leaseUntil > now);
      if (active.length >= config.globalConcurrency || active.filter(r => r.actorKey === input.actorKey).length >= config.actorConcurrency) return { ok: false, code: 'provider_busy' };
      rows.push({ ...input, active: true, leaseUntil: now + config.leaseMs, dedupeUntil: now + config.dedupeMs });
      return { ok: true, leaseId: input.leaseId };
    },
    async release(id) { const row = rows.find(r => r.leaseId === id); if (row) row.active = false; },
  };
}
const config = { requests: 3, windowMs: 1000, globalConcurrency: 2, actorConcurrency: 1, leaseMs: 100, dedupeMs: 200 };
const actor = { kind: 'staff', userId: 7, role: 'doctor' };
function input(n, overrides = {}) { return { actor, operation: 'assistant', requestId: `req${n}`, payload: `message${n}`, ...overrides }; }

test('shared workers bound per-actor and global provider concurrency and recover expired crash leases', async () => {
  const repo = repository(); let now = 0;
  const a = createProviderLimiter(repo, config, () => new Date(now));
  const b = createProviderLimiter(repo, config, () => new Date(now));
  const first = await a.acquire(input(1)); assert.equal(first.ok, true);
  assert.deepEqual(await b.acquire(input(2)), { ok: false, code: 'provider_busy' });
  assert.equal((await b.acquire(input(3, { actor: { ...actor, userId: 8 } }))).ok, true);
  assert.deepEqual(await a.acquire(input(4, { actor: { ...actor, userId: 9 } })), { ok: false, code: 'provider_busy' });
  now = 101;
  assert.equal((await b.acquire(input(5, { actor: { ...actor, userId: 9 } }))).ok, true);
});
test('completion releases capacity but prevents repeated content or reused request ids from calling a paid provider', async () => {
  const repo = repository(); let now = 0;
  const limits = createProviderLimiter(repo, { ...config, requests: 10 }, () => new Date(now));
  const lease = await limits.acquire(input(1)); await lease.release(); await lease.release();
  assert.deepEqual(await limits.acquire(input(2, { payload: 'message1' })), { ok: false, code: 'duplicate_request' });
  assert.deepEqual(await limits.acquire(input(1, { payload: 'different' })), { ok: false, code: 'duplicate_request' });
  assert.equal(repo.rows[0].payloadKey.includes('message'), false);
  now = 201; assert.equal((await limits.acquire(input(1))).ok, true);
});
test('all endpoints share actor request budget and reset after the fixed window', async () => {
  const repo = repository(); let now = 0;
  const limits = createProviderLimiter(repo, config, () => new Date(now));
  for (let n = 0; n < 3; n++) { const lease = await limits.acquire(input(n, { operation: `speech${n}` })); assert.equal(lease.ok, true); await lease.release(); }
  assert.deepEqual(await limits.acquire(input(5)), { ok: false, code: 'rate_limited' });
  now = 1001; assert.equal((await limits.acquire(input(5))).ok, true);
});
test('database failures fail closed and never invoke the expensive operation', async () => {
  const limits = createProviderLimiter({ async acquire() { throw new Error('database secret'); }, async release() {} }, config);
  let calls = 0;
  const admitted = await limits.acquire(input(1));
  if (admitted.ok) calls++;
  assert.deepEqual(admitted, { ok: false, code: 'limits_unavailable' }); assert.equal(calls, 0);
});
test('disconnect aborts provider and holds capacity until provider cleanup, including already aborted requests', async () => {
  const repo = repository(); const limits = createProviderLimiter(repo, config, () => new Date(0));
  const controller = new AbortController();
  const lease = await limits.acquire(input(1, { signal: controller.signal }));
  controller.abort(); await new Promise(resolve => setImmediate(resolve));
  assert.equal(lease.signal.aborted, true); assert.equal(repo.rows[0].active, true);
  await lease.release(); assert.equal(repo.rows[0].active, false);
  assert.deepEqual(await limits.acquire(input(2, { signal: controller.signal })), { ok: false, code: 'request_cancelled' });
});
test('production configuration validates bounded numeric settings', () => {
  assert.equal(providerLimitConfig({ ASSISTANT_PROVIDER_REQUESTS: '9' }).requests, 9);
  assert.throws(() => providerLimitConfig({ ASSISTANT_PROVIDER_GLOBAL_CONCURRENCY: '0' }));
  assert.throws(() => providerLimitConfig({ ASSISTANT_PROVIDER_REQUESTS: 'NaN' }));
});
