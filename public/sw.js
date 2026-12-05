/* Shell only: never cache API, auth, or HTML documents. */
const CACHE = 'controle-hinos-shell-v1';
self.addEventListener('install', (event) => {
  event.waitUntil(Promise.all([
    caches.open(CACHE).then((cache) => cache.addAll(['/manifest.json', '/favicon.ico'])),
    self.skipWaiting(),
  ]));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))));
  self.clients.claim();
});
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/auth/') || url.pathname.startsWith('/rest/') || url.pathname.startsWith('/realtime/')) return;
  if (request.destination === 'document') return;
  if (url.pathname === '/manifest.json' || url.pathname === '/favicon.ico') {
    event.respondWith(fetch(request).catch(() => caches.match(request)));
  }
});
