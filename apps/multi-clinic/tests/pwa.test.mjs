import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

test('pwa: caches only allowlisted static assets; public navigation falls back offline; private routes bypass', async () => {
  const source = await readFile(new URL('../public/sw.js', import.meta.url), 'utf8').catch(() => '');
  assert.ok(source, 'service worker must exist');
  const listeners = {}, stored = new Map();
  const cache = { addAll: async paths => paths.forEach(path => stored.set(path, new Response(path))), match: async request => stored.get(typeof request === 'string' ? request : new URL(request.url).pathname) };
  const context = { URL, Response, self: { location: { origin: 'https://clinic.test' }, addEventListener: (name, cb) => { listeners[name] = cb; }, skipWaiting() {}, clients: { claim() {} } }, caches: { open: async () => cache, keys: async () => [], delete: async () => true, match: cache.match }, fetch: async () => { throw new Error('offline'); } };
  vm.runInNewContext(source, context);
  let installed; listeners.install({ waitUntil: promise => { installed = promise; } }); await installed;
  assert.ok(stored.has('/offline.html'));
  assert.ok(!stored.has('/'));
  const request = async (path, mode = 'navigate', method = 'GET') => {
    let response; listeners.fetch({ request: { url: `https://clinic.test${path}`, mode, method }, respondWith: promise => { response = promise; } });
    return response ? await response : undefined;
  };
  assert.equal(await (await request('/clinics?q=یاس')).text(), '/offline.html');
  for (const path of ['/api/patients', '/login', '/otp', '/workspace', '/patients', '/clinics/example', '/auth/session', '/booking']) assert.equal(await request(path), undefined);
  assert.equal(await request('/', 'navigate', 'POST'), undefined);
  assert.equal(await request('/unknown.js', 'cors'), undefined);
  assert.equal(await (await request('/icons/icon-192.png', 'cors')).text(), '/icons/icon-192.png');
});

test('pwa: install manifest references usable PNGs and Persian offline shell disables operations', async () => {
  const module = await import('../src/app/manifest.ts').catch(() => ({}));
  assert.equal(typeof module.default, 'function', 'manifest must exist');
  const manifest = module.default();
  assert.equal(manifest.display, 'standalone'); assert.equal(manifest.dir, 'rtl');
  assert.equal(manifest.short_name, 'Clinic AI'); assert.equal(manifest.theme_color, '#2864db');
  for (const icon of manifest.icons) {
    const png = await readFile(new URL(`../public${icon.src}`, import.meta.url));
    assert.equal(png.readUInt32BE(16), Number(icon.sizes.split('x')[0]));
    assert.equal(png.readUInt32BE(20), Number(icon.sizes.split('x')[1]));
  }
  const shell = await readFile(new URL('../public/offline.html', import.meta.url), 'utf8');
  assert.match(shell, /lang="fa"/); assert.match(shell, /dir="rtl"/); assert.match(shell, /جست‌وجو/); assert.match(shell, /رزرو/); assert.match(shell, /disabled/);
});
