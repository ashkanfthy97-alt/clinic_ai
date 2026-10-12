/* No runtime response caching: only these public files can enter this cache. */
const CACHE = 'network-health-public-v1';
const ASSETS = ['/offline.html', '/icons/icon-192.png', '/icons/icon-512.png'];
const PRIVATE = /^\/(api|auth|login|logout|otp|workspace|patients?|clinical|booking|appointments?|clinic-application|invite|admin)(\/|$)/;
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('network-health-public-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || PRIVATE.test(url.pathname)) return;
  if (ASSETS.includes(url.pathname) && !url.search) {
    event.respondWith(caches.open(CACHE).then(cache => cache.match(request)).then(cached => cached || fetch(request)));
    return;
  }
  // Only public landing/list navigations get a generic offline shell, never a cached result.
  if (request.mode === 'navigate' && (url.pathname === '/' || url.pathname === '/clinics')) {
    event.respondWith(fetch(request).catch(() => caches.open(CACHE).then(cache => cache.match('/offline.html'))));
  }
});
