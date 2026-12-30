// Keeps the whole app and every sound on the device. The build fills in FILES
// with a fingerprint for each one, so an update only downloads what changed.
const FILES = __FILES__;
const CACHE = 'backtrack';
const keyFor = (path) => `${path}?v=${FILES[path]}`;

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(Object.keys(FILES).map(async (path) => {
      if (await cache.match(keyFor(path))) return;
      const response = await fetch(path, { cache: 'reload' });
      if (!response.ok) throw new Error(`${path}: ${response.status}`);
      await cache.put(keyFor(path), response);
    }));
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const wanted = new Set(Object.keys(FILES).map((path) => new URL(keyFor(path), location).href));
    for (const request of await cache.keys()) if (!wanted.has(request.url)) await cache.delete(request);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !(url.pathname in FILES)) return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(keyFor(url.pathname), { ignoreVary: true })).then((hit) => hit ?? fetch(e.request)));
});
