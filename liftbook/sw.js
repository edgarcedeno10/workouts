// Liftbook service worker: keeps a copy of the app so it opens and works with no signal.
// Your workout log is not stored here; it lives in the app's IndexedDB on the phone.
const SHELL_CACHE = 'liftbook-shell-v5';
const IMG_CACHE = 'liftbook-img-v1';
const FONT_CACHE = 'liftbook-fonts-v1';
const KEEP = [SHELL_CACHE, IMG_CACHE, FONT_CACHE];
const SHELL = ['./', 'exercises.json', 'instructions.json', 'manifest.json', 'icon-v2-180.png', 'icon-v2-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL_CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('liftbook-') && !KEEP.includes(k)).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    if (!url.pathname.startsWith(new URL('./', self.location).pathname)) return; // other pages on this site
    if (url.pathname.includes('/img/c')) return e.respondWith(cacheFirst(req, IMG_CACHE));
    if (req.mode === 'navigate') return e.respondWith(networkFirst(req, './'));
    return e.respondWith(networkFirst(req));
  }
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') return e.respondWith(cacheFirst(req, FONT_CACHE));
});

// Fresh copy when online; the saved copy right away when offline, or after 3 s on a weak signal.
async function networkFirst(req, fallbackKey){
  const cache = await caches.open(SHELL_CACHE);
  const net = fetch(req, {cache:'no-cache'}).then(res => { if (res && res.ok) cache.put(fallbackKey || req, res.clone()); return res; });
  const timeout = new Promise(r => setTimeout(r, 3000, null));
  try {
    const res = await Promise.race([net.catch(() => null), timeout]);
    if (res) return res;
  } catch (e) {}
  const hit = await cache.match(fallbackKey || req, {ignoreSearch:true});
  if (hit) return hit;
  try { return await net; } catch (e) { return new Response('Offline', {status:503, statusText:'Offline'}); }
}

async function cacheFirst(req, name){
  const cache = await caches.open(name);
  const hit = await cache.match(req);
  if (hit) return hit;
  try {
    const res = await fetch(req);
    if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
    return res;
  } catch (e) {
    return new Response('', {status:504, statusText:'Offline'});
  }
}
