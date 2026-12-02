#!/bin/sh
# Старый статический сайт capybara-keeper.onrender.com → переадресация на новый сервис (приложение + сервер уведомлений).
# index.html сразу переводит на новый адрес; sw.js чистит старый офлайн-кэш v0.3 и тоже уводит открытые вкладки.
set -e
NEW_URL="${NEW_URL:-https://capybara-keeper-app.onrender.com}"
rm -rf public && mkdir -p public
cat > public/index.html <<HTML
<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Capybara → ${NEW_URL}</title>
<meta http-equiv="refresh" content="0; url=${NEW_URL}/">
<script>location.replace('${NEW_URL}/' + location.search + location.hash);</script>
<style>body{font-family:system-ui,-apple-system,sans-serif;background:#FAFBFC;color:#36404B;display:flex;min-height:100vh;align-items:center;justify-content:center;text-align:center;margin:0;padding:24px}a{color:#3E4958;font-weight:700}</style>
</head><body><p>Капибара переехала / Capybara has moved:<br><a href="${NEW_URL}/">${NEW_URL}</a></p></body></html>
HTML
cat > public/sw.js <<JS
// Капибара переехала на ${NEW_URL}: убираем старый кэш и уводим открытые вкладки.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) await caches.delete(k);
  await self.registration.unregister();
  const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  await Promise.all(cs.map(c => c.navigate ? c.navigate('${NEW_URL}/').catch(() => {}) : null));
})()));
JS
cp public/index.html public/404.html
echo "built redirect public/ -> ${NEW_URL}"
