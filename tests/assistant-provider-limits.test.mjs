import assert from 'node:assert/strict';
import test from 'node:test';
import { createProviderLimiter, providerLimitConfig } from '../src/lib/assistant/provider-limits.ts';
import { loadModule } from './auth-module-harness.mjs';
import { createAssistantOrchestrator } from '../src/lib/assistant/orchestrator.ts';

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

function routeHarness(operation, repo, provider, options = {}) {
  const limits = createProviderLimiter(repo, { ...config, requests: 10, ...options }, () => new Date(0));
  const env = { OPENAI_API_KEY: 'synthetic', ASSISTANT_OPENAI_MODEL: 'synthetic', ASSISTANT_AZURE_SPEECH_KEY: 'synthetic', ASSISTANT_AZURE_SPEECH_REGION: 'synthetic' };
  const path = operation === 'assistant' ? '../src/app/api/assistant/route.ts' : `../src/app/api/assistant/speech/${operation}/route.ts`;
  return loadModule(path, {
    '@/lib/assistant/request-context': { isSameOriginPost: () => true, resolveAssistantContext: async () => ({ ok: true, context: { actor } }) },
    '@/lib/assistant/provider-limits': { acquireProviderLease: input => limits.acquire(input), providerLimitResponse: result => Response.json(result, { status: result.code === 'limits_unavailable' ? 503 : 429, headers: { 'Cache-Control': 'no-store' } }) },
    '@/lib/assistant/providers/configured': { getConfiguredAssistantProvider: () => provider },
    '@/lib/assistant/providers/openai-responses': { createOpenAIResponsesProvider: () => provider },
    '@/lib/assistant/orchestrator': { createAssistantOrchestrator: options.orchestrator ?? createAssistantOrchestrator },
    '@/lib/assistant/providers/azure-speech': provider,
  }, { process: { env }, Response, Request, ReadableStream, TextEncoder, TextDecoder, Uint8Array, AbortSignal, fetch: options.fetch });
}
function routeRequest(operation, signal) {
  const body = operation === 'assistant' ? JSON.stringify({ message: 'synthetic message', requestId: 'synthetic-req' }) : operation === 'synthesize' ? JSON.stringify({ text: 'synthetic speech' }) : new Uint8Array(44);
  return new Request('http://localhost/api', { method: 'POST', body, signal, headers: { 'content-type': operation === 'transcribe' ? 'audio/wav' : 'application/json' } });
}
for (const operation of ['assistant', 'transcribe', 'synthesize']) {
  test(`${operation} route invokes mocked provider once, cleans up success, and rejects duplicates before provider work`, async () => {
    let calls = 0; const repo = repository();
    const provider = operation === 'assistant' ? { async *streamTurn() { calls++; yield { type: 'text_delta', text: 'synthetic response' }; yield { type: 'done' }; } } : {
      async transcribePersianSpeech() { calls++; return 'synthetic text'; },
      async synthesizePersianSpeech() { calls++; return new Uint8Array([1, 2]); },
    };
    const route = routeHarness(operation, repo, provider);
    const response = await route.POST(routeRequest(operation)); await response.arrayBuffer();
    assert.equal(response.status, 200); assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(repo.rows[0].active, false);
    const duplicate = await route.POST(routeRequest(operation));
    assert.equal(duplicate.status, 429); assert.equal(calls, 1);
  });
  test(`${operation} route releases its lease when mocked provider fails`, async () => {
    const repo = repository();
    const fail = async () => { throw new Error('private synthetic provider error'); };
    const provider = { streamTurn: async function* () { throw new Error('private synthetic provider error'); }, transcribePersianSpeech: fail, synthesizePersianSpeech: fail };
    const route = routeHarness(operation, repo, provider);
    const response = await route.POST(routeRequest(operation));
    const body = await response.text();
    assert.equal(repo.rows[0].active, false); assert.equal(body.includes('private synthetic'), false);
  });
}
test('stream cancellation aborts mocked chat fetch before releasing capacity', async () => {
  const repo = repository(); let started; let aborted = false;
  const ready = new Promise(resolve => { started = resolve; });
  const provider = { async *streamTurn(_input, signal) {
    started();
    await new Promise((_, reject) => signal.addEventListener('abort', () => { aborted = true; reject(new Error('cancelled')); }, { once: true }));
  } };
  const route = routeHarness('assistant', repo, provider);
  const response = await route.POST(routeRequest('assistant')); await ready;
  assert.equal(repo.rows[0].active, true);
  await response.body.cancel();
  assert.equal(aborted, true); assert.equal(repo.rows[0].active, false);
});
test('speech disconnect merges cancellation into provider fetch and cleans up after rejection', async () => {
  const repo = repository(); let started; let aborted = false;
  const ready = new Promise(resolve => { started = resolve; });
  const provider = { async transcribePersianSpeech(_audio, config) { return config.fetchImpl('http://synthetic'); } };
  const fetchMock = async (_url, init) => {
    started();
    return new Promise((_, reject) => init.signal.addEventListener('abort', () => { aborted = true; reject(new Error('cancelled')); }, { once: true }));
  };
  const route = routeHarness('transcribe', repo, provider, { fetch: fetchMock });
  const controller = new AbortController();
  const response = route.POST(routeRequest('transcribe', controller.signal)); await ready;
  controller.abort(); await response;
  assert.equal(aborted, true); assert.equal(repo.rows[0].active, false);
});
test('orchestrator timeout holds chat capacity until the pending aborted provider operation settles', async () => {
  const repo = repository(); let aborted; let finish;
  const abortObserved = new Promise(resolve => { aborted = resolve; });
  const cleanup = new Promise(resolve => { finish = resolve; });
  const provider = { async *streamTurn(_input, signal) {
    signal.addEventListener('abort', aborted, { once: true });
    await cleanup;
    throw new Error('cancelled');
  } };
  const orchestrator = provider => async function* () {
    provider.streamTurn({}, new AbortController().signal)[Symbol.asyncIterator]().next().catch(() => {});
    yield { type: 'error', requestId: 'synthetic-req', code: 'timeout' };
  };
  const route = routeHarness('assistant', repo, provider, { orchestrator });
  const response = await route.POST(routeRequest('assistant'));
  await abortObserved;
  assert.equal(repo.rows[0].active, true);
  finish(); await response.text();
  assert.equal(repo.rows[0].active, false);
});
