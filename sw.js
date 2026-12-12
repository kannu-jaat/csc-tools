// Smart CSC Tools - Service Worker
// Update ke baad sirf VERSION badlo (v1 -> v2) taaki purana cache hat jaye.
const VERSION = 'v1';
const PAGES = 'pages-' + VERSION;
const ASSETS = 'assets-' + VERSION;
const MAX_ASSETS = 250;

// Ads aur YouTube kabhi cache nahi honge
const SKIP = /googlesyndication|doubleclick|googleadservices|google-analytics|googletagmanager|youtube\.com|youtube-nocookie/;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(PAGES).then((c) => c.add('/')).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== PAGES && k !== ASSETS)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (!url.protocol.startsWith('http')) return;
  if (SKIP.test(url.hostname)) return;

  // HTML pages: cache se turant dikhao, background me update karo
  if (req.mode === 'navigate') {
    e.respondWith(staleWhileRevalidate(e, req));
    return;
  }

  // Images, fonts, CSS, JS (Tailwind CDN bhi): cache-first
  if (['image', 'font', 'style', 'script'].includes(req.destination)) {
    e.respondWith(cacheFirst(req));
  }
});

async function staleWhileRevalidate(event, req) {
  const cache = await caches.open(PAGES);
  const hit = await cache.match(req);

  const network = fetch(req)
    .then((res) => {
      if (res.ok) cache.put(req, res.clone()).catch(() => {});
      return res;
    })
    .catch(() => null);

  event.waitUntil(network);
  return hit || (await network) || (await cache.match('/')) || Response.error();
}

async function cacheFirst(req) {
  const cache = await caches.open(ASSETS);
  const hit = await cache.match(req);
  if (hit) return hit;

  try {
    const res = await fetch(req);
    // opaque = cross-origin image (play-lh, pdf.net etc.)
    if (res.ok || res.type === 'opaque') {
      cache.put(req, res.clone()).then(() => trim(cache)).catch(() => {});
    }
    return res;
  } catch (err) {
    return Response.error();
  }
}

async function trim(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_ASSETS; i++) {
    await cache.delete(keys[i]);
  }
}
