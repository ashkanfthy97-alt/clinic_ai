import test from 'node:test';
import assert from 'node:assert/strict';
import { testDatabase } from './helpers.mjs';

test('operational readiness follows database availability without exposing errors; liveness survives database loss', async () => {
  const database = await testDatabase();
  try {
    const route = await import('../src/app/api/ready/route.ts').catch(() => ({}));
    assert.equal(typeof route.GET, 'function', 'readiness route must exist');
    const ready = await route.GET();
    assert.equal(ready.status, 200);
    assert.deepEqual(await ready.json(), { status: 'ready' });
    assert.equal(ready.headers.get('cache-control'), 'no-store');

    await database.close();
    const unavailable = await route.GET();
    assert.equal(unavailable.status, 503);
    assert.deepEqual(await unavailable.json(), { status: 'unavailable' });
    assert.equal(unavailable.headers.get('cache-control'), 'no-store');
    const { GET } = await import('../src/app/api/health/route.ts');
    const alive = GET();
    assert.equal(alive.status, 200);
    assert.equal(alive.headers.get('cache-control'), 'no-store');
  } finally {
    if (!database.closed) await database.close();
  }
});
