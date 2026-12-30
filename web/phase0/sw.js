// Keeps a full copy of the test on the device. Raise the version whenever any
// file here changes, or devices keep the old copy.
const CACHE = 'phase0-v3';
const FILES = ['./', 'index.html', 'stage.html', 'audience.html', 'style.css', 'engine.js', 'screen.js', 'song.json', 'clip.mp4',
  'icon.png', 'manifest.webmanifest', 'fonts/roboto-mono-300.woff2', 'fonts/roboto-mono-500.woff2', ...['kick', 'snare', 'hh', 'pad', 'bass'].map((v) => `sounds/${v}.wav`)];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('phase0-') && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', (e) => {
  if (e.request.method === 'GET') e.respondWith(caches.match(e.request, { ignoreSearch: true, ignoreVary: true }).then((hit) => hit ?? fetch(e.request)));
});
