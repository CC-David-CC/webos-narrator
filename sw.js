importScripts('./offline-assets.js');
const { revision, files } = self.NARRATOR_OFFLINE;
const scope = self.registration.scope;
const prefix = 'webos-narrator:' + new URL(scope).pathname + '|';
const cacheName = prefix + revision;
const urls = new Set(files.map(([name]) => new URL(name, scope).href));
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    try {
      // addAll commits the set atomically. Subresource Integrity verifies each response.
      await cache.addAll(files.map(([name, integrity]) =>
        new Request(new URL(name, scope), { integrity, cache:'reload', credentials:'same-origin', redirect:'error' })));
    } catch (error) { await caches.delete(cacheName); throw error; }
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(n => n.startsWith(prefix) && n !== cacheName).map(n => caches.delete(n)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (event.request.mode === 'navigate' && (url.pathname === new URL(scope).pathname ||
      url.pathname === new URL('index.html', scope).pathname)) {
    url.href = new URL('index.html', scope).href;
  }
  if (!urls.has(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return (await cache.match(url.href)) || fetch(event.request);
  })());
});
