const CACHE_PREFIX = `it112-study-room-${self.registration.scope}-`;
const CACHE = `${CACHE_PREFIX}v3`;
const FILES = ['./', './index.html', './styles.css', './app.js', './engine.js', './data/chapters.json',
  ...Array.from({ length: 9 }, (_, index) => `./data/chapter-${index + 1}.json`)];

self.addEventListener('install', event => {
  const requests = FILES.map(path => new Request(new URL(path, self.registration.scope), { cache: 'reload' }));
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(requests)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(CACHE_PREFIX) && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin
    || !url.href.startsWith(self.registration.scope)) return;
  const childPath = './' + url.pathname.slice(new URL(self.registration.scope).pathname.length);
  if (request.mode !== 'navigate' && !FILES.includes(childPath)) return;
  event.respondWith((async () => {
    let networkResponse;
    try {
      networkResponse = await fetch(request, { cache: 'no-cache' });
      if (networkResponse.ok) return networkResponse;
    } catch {
      // The versioned cache serves a complete copy when the network is unavailable.
    }
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request);
    if (cached) return cached;
    if (request.mode === 'navigate') {
      const page = await cache.match(new URL('./index.html', self.registration.scope));
      if (page) return page;
    }
    return networkResponse ?? Response.error();
  })());
});
