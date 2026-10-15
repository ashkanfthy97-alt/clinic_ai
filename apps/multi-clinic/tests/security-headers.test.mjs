import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import imported from '../next.config.ts';
const config = imported.default ?? imported;

test('security headers block framing, MIME sniffing and unsafe document base while allowing explicit voice and OAuth', async () => {
  const entries = await config.headers();
  const headers = Object.fromEntries(entries.find(entry => entry.source === '/:path*').headers.map(({ key, value }) => [key.toLowerCase(), value]));
  assert.equal(config.poweredByHeader, false);
  assert.equal(headers['x-frame-options'], 'DENY');
  assert.equal(headers['x-content-type-options'], 'nosniff');
  assert.match(headers['content-security-policy'], /frame-ancestors 'none'/);
  assert.match(headers['content-security-policy'], /object-src 'none'/);
  assert.match(headers['content-security-policy'], /base-uri 'self'/);
  assert.match(headers['permissions-policy'], /microphone=\(self\)/);
  assert.match(headers['permissions-policy'], /camera=\(\)/);
  assert.equal(headers['cross-origin-opener-policy'], 'same-origin-allow-popups');
});

test('reverse proxy covers all three approved hosts and never caches registration or APIs', async () => {
  const source = await readFile(new URL('../deploy/Caddyfile.test', import.meta.url), 'utf8');
  for (const host of ['clinicai.ashkan9011.sbs', 'manager.ashkan9011.sbs', 'my.clinic.ashkan9011.sbs']) assert.ok(source.includes(host));
  assert.match(source, /@private path[^\n]*\/register\*/);
  assert.match(source, /header @private >Cache-Control "no-store"/);
  assert.match(source, /header_up X-Forwarded-For \{remote_host\}/);
  assert.match(source, /max_size 8MB/);
});
