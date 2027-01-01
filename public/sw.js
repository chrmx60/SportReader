// Netz zuerst, damit Ergebnisse aktuell sind. Ohne Netz erscheint der letzte Stand.
const CACHE = 'sportreader-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  const mine = url.origin === location.origin || url.hostname === 'raw.githubusercontent.com';
  if (e.request.method !== 'GET' || !mine) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(e.request);
      if (res.ok) cache.put(url.origin + url.pathname, res.clone());
      return res;
    } catch (err) {
      const hit = await cache.match(url.origin + url.pathname);
      if (hit) return hit;
      throw err;
    }
  })());
});
