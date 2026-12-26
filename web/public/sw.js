// Offline support: the app shell and its assets are cached after the first visit.
// Weather calls always go to the network. Recorded music is kept once a song has been played: the player asks for all its pieces.
const SHELL = /* shell */ [];
const CACHE = 'lull-v3-' + SHELL.join(',');
// The same file for everyone, whatever a server says it depends on: else a kept page would not open offline.
const ANY = { ignoreVary: true };
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png', ...SHELL])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('lull-v') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put('/', copy)); return r; }).catch(() => caches.match('/', ANY)));
    return;
  }
  // The list of recorded music may change: ask first, use the kept one offline.
  if (url.pathname === '/beds/beds.json' || url.pathname === '/auditions/index.json') {
    e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((r) => {
      if (r.ok && r.headers.get('content-type')?.includes('json')) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return r;
    }).catch(() => caches.match(e.request, ANY)));
    return;
  }
  e.respondWith(caches.match(e.request, ANY).then((hit) => hit || fetch(e.request).then((r) => {
    if (r.ok) {
      const copy = r.clone();
      // A new recording under an old name takes the old one's place.
      caches.open(CACHE).then(async (c) => { if (url.pathname.startsWith('/beds/') || url.pathname.startsWith('/auditions/')) await c.delete(e.request, { ignoreSearch: true }); return c.put(e.request, copy); });
    }
    return r;
  })));
});
