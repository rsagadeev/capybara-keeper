// Офлайн-кэш / offline cache. Меняйте VERSION при каждом релизе — старые кэши удалятся.
const VERSION = 'v0.3.3';
const CACHE = 'capybara-' + VERSION;
const V = '?v=' + VERSION;
const PRECACHE = [
  './', './index.html', './manifest.json',
  './styles.css' + V, './i18n.js' + V, './icons.js' + V, './app.js' + V,
  './locales/ru.js' + V, './locales/en.js' + V,
  './capybara.svg' + V, './capybara-plush.png' + V,
  './fonts/nunito-latin.woff2' + V, './fonts/nunito-cyrillic.woff2' + V,
  './icons/icon-192.png' + V, './icons/icon-512.png' + V
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const ks = await caches.keys();
    const old = ks.filter(k => k.startsWith('capybara-') && k !== CACHE);
    await Promise.all(old.map(k => caches.delete(k)));
    await self.clients.claim();
    // если обновились со старой версии — переоткрыть вкладки, даже если в кэше браузера лежит старый HTML
    if (old.length) {
      const windows = await self.clients.matchAll({ type: 'window' });
      await Promise.all(windows.map(c => {
        if (!c.navigate) return Promise.resolve();
        const u = new URL(c.url);
        if (u.searchParams.get('sw') === VERSION) return Promise.resolve();
        u.searchParams.set('sw', VERSION);
        return c.navigate(u.href);
      }));
    }
  })());
});

const STATIC_RE = /\.(?:png|svg|jpe?g|webp|gif|ico|woff2?)(?:$|\?)/i;
function isCacheFirst(url) {
  return STATIC_RE.test(url.pathname) || url.pathname.includes('/fonts/') || url.pathname.includes('/icons/');
}

function fromCache(req) {
  return caches.match(req, { ignoreVary: true }).then(r => r || caches.match(req, { ignoreSearch: true, ignoreVary: true }));
}

function put(req, res) {
  if (res && res.ok) { const c = res.clone(); caches.open(CACHE).then(x => x.put(req, c)); }
  return res;
}

function netFetch(req) {
  return fetch(req, { cache: 'no-store' });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // HTML, JS, CSS, locales, manifest: сначала сеть (без HTTP-кэша), без сети — из кэша
  if (req.mode === 'navigate' || !isCacheFirst(url)) {
    e.respondWith(
      netFetch(req).then(res => put(req, res)).catch(() => fromCache(req).then(r => r || (req.mode === 'navigate' ? caches.match('./index.html', { ignoreVary: true }) : Promise.reject(new Error('offline')))))
    );
    return;
  }

  // Картинки и шрифты с версией в URL: сначала кэш
  e.respondWith(
    caches.match(req, { ignoreVary: true }).then(r => r || netFetch(req).then(res => put(req, res)).catch(() => fromCache(req)))
  );
});
