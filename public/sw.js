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

// Mitteilungen aus worker/push. Der Tipp darauf öffnet die App an der passenden Stelle.
self.addEventListener('push', (e) => {
  const { title, body, tag, url } = e.data.json();
  e.waitUntil(self.registration.showNotification(title, { body, tag, renotify: !!tag, icon: './icon-192.png', data: { url } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = e.notification.data?.url ?? '#/';
  e.waitUntil((async () => {
    const [open] = await self.clients.matchAll({ type: 'window' });
    if (!open) return self.clients.openWindow(new URL(url, self.registration.scope).href);
    open.postMessage({ open: url });
    return open.focus();
  })());
});
