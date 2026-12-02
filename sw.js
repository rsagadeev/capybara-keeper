// Офлайн-кэш / offline cache. Меняйте VERSION при каждом релизе — старые кэши удалятся.
const VERSION = 'v0.3.2';
const CACHE = 'capybara-' + VERSION;
const FILES = ['./', './index.html', './styles.css', './i18n.js', './icons.js', './locales/ru.js', './locales/en.js', './app.js', './capybara.svg', './capybara-plush.png', './fonts/nunito-latin.woff2', './fonts/nunito-cyrillic.woff2', './manifest.json', './icons/icon-192.png', './icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('capybara-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') { // страница: сначала сеть, без сети — из кэша
    e.respondWith(fetch(req).then(res => { const c = res.clone(); caches.open(CACHE).then(x => x.put('./index.html', c)); return res; }).catch(() => caches.match('./index.html', { ignoreVary: true })));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true, ignoreVary: true }).then(r => r || fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  })));
});
