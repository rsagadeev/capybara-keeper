// Офлайн-кэш / offline cache. Меняйте VERSION при каждом релизе — старые кэши удалятся.
const VERSION = 'v0.9.29';
const CACHE = 'capybara-' + VERSION;
const V = '?v=' + VERSION;
const PRECACHE = [
  './', './index.html', './manifest.json',
  './styles.css' + V, './i18n.js' + V, './icons.js' + V, './native.js' + V, './app.js' + V, './games.js' + V, './arcade.js' + V, './lb.js' + V, './house.js' + V, './alive.js' + V, './walk3d.js' + V, './vendor/three-lite.min.js' + V,
  './locales/ru.js' + V, './locales/en.js' + V,
  './capybara.svg' + V, './capybara-plush.png' + V, './capa64.webp' + V,
  './fonts/nunito-latin.woff2' + V, './fonts/nunito-cyrillic.woff2' + V,
  './icons/icon-192.png' + V, './icons/icon-512.png' + V,
  './voices/manifest.json' + V
];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(PRECACHE);
    try {
      const m = await fetch('./voices/manifest.json' + V, { cache: 'no-store' }).then(r => r.json());
      await Promise.all((m.files || []).map(f => c.add('./voices/' + f + V).catch(() => {})));
    } catch (err) {}
    await self.skipWaiting();
  })());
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

const STATIC_RE = /\.(?:png|svg|jpe?g|webp|gif|ico|woff2?|mp3)(?:$|\?)/i;
function isCacheFirst(url) {
  return STATIC_RE.test(url.pathname) || url.pathname.includes('/fonts/') || url.pathname.includes('/icons/') || url.pathname.includes('/voices/');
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
  if (url.pathname.startsWith('/api/') || url.pathname === '/healthz') return; // сервер уведомлений — только сеть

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

/* ===== Пуш-уведомления от капибары =====
 * На iPhone работают только у приложения, открытого с экрана «Домой» (iOS 16.4+).
 * Каждый push обязательно показывает уведомление — иначе iOS отзывает подписку. */
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { title: 'Capybara', body: e.data ? e.data.text() : '' }; }
  const opts = {
    body: d.body || '', icon: './icons/icon-192.png', badge: './icons/icon-192.png', image: './capybara-plush.png?v=' + VERSION,
    tag: d.tag || 'capy', renotify: true, requireInteraction: d.kind === 'warn' || d.kind === 'end', vibrate: [120, 60, 120, 60, 200],
    data: { url: d.url || './', kind: d.kind || 'test', sid: d.sid || null }, timestamp: d.ts || Date.now(),
  };
  e.waitUntil((async () => {
    await self.registration.showNotification(d.title || 'Capybara', opts);
    const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    cs.forEach(c => c.postMessage({ type: 'push', kind: d.kind, sid: d.sid }));
  })());
});

// открыть приложение на экране миссии (или сфокусировать уже открытое)
async function openFromNotification(d) {
  const target = new URL(d.url || './', self.registration.scope).href;
  const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const c of cs) {
    if (new URL(c.url).origin !== self.location.origin) continue;
    const go = (d.kind === 'warn' || d.kind === 'end') ? 'mission' : (d.kind === 'test' ? null : 'wait');
    c.postMessage({ type: 'open', go, sid: d.sid, from: d.kind, kind: d.kind });
    try { await c.focus(); return 'focused'; } catch (_) { return 'messaged'; }
  }
  if (self.clients.openWindow) { await self.clients.openWindow(target); return 'opened'; }
  return 'none';
}
self.openFromNotification = openFromNotification; // для автотеста

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(openFromNotification(e.notification.data || {}));
});

self.addEventListener('pushsubscriptionchange', e => {
  // подписку сменил браузер — приложение переподпишется при следующем открытии (syncPush)
});
