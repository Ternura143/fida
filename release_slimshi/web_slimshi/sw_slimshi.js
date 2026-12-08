/* Offline cache for the hosted web build (added by pack_slimshi.py --web; the live game has no worker).
   Art, fonts and three.js: cache first, since their names never change within a build.
   Page, code and styles: network first, cache as the fallback, so a new upload shows at once.
   Each build has its own cache name; the previous build's cache is deleted when this one takes over. */
const CACHE = 'game-__BUILD__';
const LONG = /\/(assets_slimshi|fonts_slimshi|vendor_slimshi)\//;

function isCacheableResponse(res) {
  return !!res && res.status === 200 && res.type !== 'opaque';
}

function remember(cache, req, res) {
  if (!isCacheableResponse(res)) return;
  cache.put(req, res.clone()).catch(() => {});
}

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('game-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  if (url.protocol === 'chrome-extension:' || (url.protocol !== 'http:' && url.protocol !== 'https:')) return;
  if (url.origin !== self.location.origin || url.pathname.includes('/api/')) return;
  if (LONG.test(url.pathname)) {
    e.respondWith(caches.open(CACHE).then((c) => c.match(req).then((hit) => hit || fetch(req).then((res) => {
      remember(c, req, res);
      return res;
    }))));
    return;
  }
  e.respondWith(fetch(req, { cache: 'no-cache' }).then((res) => {
    if (isCacheableResponse(res)) caches.open(CACHE).then((c) => remember(c, req, res));
    return res;
  }).catch(() => caches.match(req).then((hit) => hit || Response.error())));
});
