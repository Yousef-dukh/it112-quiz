const CACHE_PREFIX = `it112-study-room-${self.registration.scope}-`;
const CACHE = `${CACHE_PREFIX}v2`;
const FILES = ['./', './index.html', './styles.css', './app.js', './engine.js', './data/chapters.json',
  ...Array.from({ length: 9 }, (_, index) => `./data/chapter-${index + 1}.json`)];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting()));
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
    try {
      const response = await fetch(request);
      if (response.ok) return response;
      return (await caches.match(request)) ?? response;
    } catch {
      return (await caches.match(request)) ?? (request.mode === 'navigate' ? await caches.match('./index.html') : Response.error());
    }
  })());
});
