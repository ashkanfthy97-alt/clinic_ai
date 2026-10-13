import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';

test('readiness fails closed within the probe budget when PostgreSQL never completes connection setup', async () => {
  assert.equal(process.env.DATABASE_URL, undefined, 'never use an external database in this test');
  const sockets = new Set();
  const server = createServer(socket => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  process.env.DATABASE_URL = `postgresql://validation:validation@127.0.0.1:${server.address().port}/validation`;
  let timer, pool;
  try {
    const route = await import('../src/app/api/ready/route.ts');
    ({ pool } = await import('../src/db/client.ts'));
    const response = await Promise.race([
      route.GET(),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Database connection exceeded readiness budget')), 4_000); }),
    ]);
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { status: 'unavailable' });
  } finally {
    clearTimeout(timer);
    for (const socket of sockets) socket.destroy();
    await new Promise(resolve => server.close(resolve));
    if (pool) await pool.end();
    delete process.env.DATABASE_URL;
  }
});
