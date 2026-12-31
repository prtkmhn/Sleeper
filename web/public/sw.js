// Offline support: the app shell and its assets are cached after the first visit.
// Weather calls always go to the network. Recorded music is kept once a song has been played: the player asks for all its pieces.
// It lies in a cache of its own that a new version of Lull leaves alone. "Keep all songs" (src/night/offline.ts) puts songs there too.
const SONGS = 'lull-songs', isSong = (path) => /^\/(beds|auditions|parted|real)\/.+\.m4a$/.test(path);
// The spoken lines (src/voice) stay as well, in a cache of their own: the songs' one is tidied by the page.
const SPOKEN = 'lull-spoken', isSpoken = (path) => /^\/voice\/.+\.(voice|safetensors)$/.test(path);
const SHELL = /* shell */ [];
const CACHE = 'lull-v3-' + SHELL.join(',');
// The same file for everyone, whatever a server says it depends on: else a kept page would not open offline.
const ANY = { ignoreVary: true };
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/', '/beds/beds.json', '/samples/bank.json', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png', ...SHELL])).then(() => self.skipWaiting()));
});
// What an older version kept moves in before its cache goes: the songs for good, the recorded instruments until they have been fetched afresh.
async function moveIn() {
  const songs = await caches.open(SONGS), now = await caches.open(CACHE), again = [];
  for (const name of await caches.keys()) {
    if (!name.startsWith('lull-v') || name === CACHE) continue;
    const old = await caches.open(name);
    for (const k of await old.keys()) {
      const { pathname } = new URL(k.url), song = isSong(pathname);
      if (!song && !/^\/(samples|nature)\//.test(pathname)) continue;
      const kept = await old.match(k); if (kept) await (song ? songs : now).put(k, kept);
      if (!song) again.push(k.url);
    }
    await caches.delete(name);
  }
  return again;
}
async function afresh(urls) {
  const now = await caches.open(CACHE);
  for (const url of urls) { const r = await fetch(url, { cache: 'no-cache' }).catch(() => null); if (r && r.ok) await now.put(url, r); }
}
self.addEventListener('activate', (e) => {
  e.waitUntil(moveIn().catch(() => []).then((urls) => { void afresh(urls); return self.clients.claim(); }));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  // The page is fetching a song to keep and puts it away itself.
  if (e.request.headers.has('x-keep')) return;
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
      caches.open(isSong(url.pathname) ? SONGS : isSpoken(url.pathname) ? SPOKEN : CACHE).then(async (c) => { if (isSong(url.pathname) || isSpoken(url.pathname) || url.pathname.startsWith('/auditions/')) await c.delete(e.request, { ignoreSearch: true }); return c.put(e.request, copy); });
    }
    return r;
  })));
});
