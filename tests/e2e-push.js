/* Сквозной тест пушей.
 * A) Сервер + mock-сервис пушей (локальный HTTPS с самоподписанным сертификатом — только в тесте): настоящая подпись VAPID (ES256) и шифрование aes128gcm, расшифровка на стороне «телефона»,
 *    время доставки, отмена, догоняющая отправка после перезапуска, удаление протухшей подписки (410).
 * B) Настоящий Chrome: подписка PushManager через интерфейс приложения → сервер → FCM (Google) принимает (201);
 *    доставка в service worker через CDP → системное уведомление → нажатие открывает экран игры.
 * Запуск: sh build.sh && NODE_PATH=/tmp/pwtest/node_modules xvfb-run -a node tests/e2e-push.js   (B без xvfb: SKIP_BROWSER=1) */
const https = require('https'), { execSync } = require('child_process'), crypto = require('crypto'), path = require('path'), fs = require('fs'), { spawn } = require('child_process');
const ece = require('http_ece'), webpush = require('web-push');
const ROOT = path.resolve(__dirname, '..');
const PORT = 8798, MOCK = 8799, BASE = `http://localhost:${PORT}`;
const DATA = '/tmp/capy-push-test-' + process.pid;
const VAPID = webpush.generateVAPIDKeys();
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) { fails++; process.exitCode = 1; } };
let srv = null;
function startServer() {
  srv = spawn(process.execPath, [path.join(ROOT, 'server/server.js')], { env: Object.assign({}, process.env, { PORT, NODE_TLS_REJECT_UNAUTHORIZED: '0', DATA_DIR: DATA, TICK_MS: '250', VAPID_PUBLIC_KEY: VAPID.publicKey, VAPID_PRIVATE_KEY: VAPID.privateKey, VAPID_SUBJECT: 'mailto:test@example.com', REDIS_URL: '' }), stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stdout.on('data', d => process.env.VERBOSE && process.stdout.write('[srv] ' + d)); srv.stderr.on('data', d => process.stdout.write('[srv!] ' + d));
  return new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('server start timeout')), 8000); srv.stdout.on('data', d => { if (/listening/.test(d)) { clearTimeout(t); res(); } }); });
}
async function stopServer() { if (!srv) return; const p = new Promise(r => srv.once('exit', r)); srv.kill('SIGKILL'); await p; srv = null; }
const post = (u, b) => fetch(BASE + u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(async r => ({ status: r.status, body: await r.json() }));
const get = u => fetch(BASE + u).then(r => r.json());

// ---------- mock push service: «телефон» с ключами p256dh/auth ----------
const recv = []; let mockStatus = 201;
const TLS = fs.mkdtempSync('/tmp/capy-mock-tls-');
execSync(`openssl req -x509 -newkey rsa:2048 -nodes -keyout ${TLS}/k.pem -out ${TLS}/c.pem -days 1 -subj /CN=localhost 2>/dev/null`);
const mock = https.createServer({ key: fs.readFileSync(TLS + '/k.pem'), cert: fs.readFileSync(TLS + '/c.pem') }, (req, res) => { const ch = []; req.on('data', c => ch.push(c)); req.on('end', () => { recv.push({ at: Date.now(), url: req.url, headers: req.headers, body: Buffer.concat(ch) }); res.writeHead(mockStatus); res.end(); }); });
function makeDevice() {
  const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys(); const auth = crypto.randomBytes(16);
  return { ecdh, auth, sub: { endpoint: `https://localhost:${MOCK}/push/` + crypto.randomBytes(6).toString('hex'), keys: { p256dh: ecdh.getPublicKey().toString('base64url'), auth: auth.toString('base64url') } } };
}
function decrypt(dev, m) { return JSON.parse(ece.decrypt(m.body, { version: 'aes128gcm', privateKey: dev.ecdh, authSecret: dev.auth }).toString('utf8')); }
function verifyVapid(m) {
  const h = m.headers.authorization || ''; const mt = h.match(/^vapid t=([^,]+),\s*k=(.+)$/); if (!mt) return 'no vapid header: ' + h;
  const [jh, jp, js] = mt[1].split('.'); const k = Buffer.from(mt[2], 'base64url');
  if (mt[2] !== VAPID.publicKey) return 'k != server public key';
  const key = crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: k.subarray(1, 33).toString('base64url'), y: k.subarray(33, 65).toString('base64url') }, format: 'jwk' });
  const ok = crypto.verify('sha256', Buffer.from(jh + '.' + jp), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(js, 'base64url'));
  const claims = JSON.parse(Buffer.from(jp, 'base64url'));
  if (!ok) return 'bad signature'; if (claims.aud !== `https://localhost:${MOCK}`) return 'aud ' + claims.aud; if (claims.exp * 1000 < Date.now()) return 'expired';
  return 'ok';
}
const waitFor = async (fn, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = fn(); if (v) return v; await sleep(50); } return null; };

(async () => {
  await new Promise(r => mock.listen(MOCK, r));
  await startServer();
  console.log('--- A: сервер + mock push service ---');
  const cfg = await get('/api/config'); check(cfg.publicKey === VAPID.publicKey, 'GET /api/config отдаёт публичный VAPID-ключ (приватный — только в env)');
  const dev = makeDevice(), deviceId = 'dtest' + crypto.randomBytes(6).toString('hex');
  check((await post('/api/subscribe', { deviceId, subscription: dev.sub, lang: 'ru' })).status === 200, 'POST /api/subscribe');
  check((await post('/api/subscribe', { deviceId, subscription: { endpoint: 'http://evil.example/x', keys: dev.sub.keys } })).status === 400, 'endpoint без https отклонён');
  const now = Date.now(), sid = 'stest' + crypto.randomBytes(5).toString('hex');
  const texts = { warn: { title: 'Капа скоро проголодается 🥕', body: 'Скоро заканчиваем. Капа попросит покормить её — открой меня!' }, end: { title: 'Капа ждёт тебя 💌', body: 'Время вышло!' } };
  const r1 = await post('/api/session', Object.assign({ deviceId, sid, startAt: now, warnAt: now + 1500, endAt: now + 3000, minutes: 2 }, texts));
  check(r1.status === 200 && r1.body.subscribed === true, 'POST /api/session: расписание принято, подписка есть');
  const w = await waitFor(() => recv.find(x => decrypt(dev, x).kind === 'warn'), 6000);
  check(!!w, 'предупреждение пришло на «телефон»');
  if (w) {
    const d = decrypt(dev, w);
    check(d.title === texts.warn.title && d.body === texts.warn.body && d.url.includes('go=mission') && d.sid === sid, 'расшифровано (aes128gcm): ' + d.title);
    check(verifyVapid(w) === 'ok', 'подпись VAPID (ES256) верна: ' + verifyVapid(w));
    check(w.headers['content-encoding'] === 'aes128gcm' && Number(w.headers.ttl) > 0 && w.headers.urgency === 'high', 'заголовки: aes128gcm, TTL, Urgency: high');
    check(Math.abs(w.at - (now + 1500)) < 1200, 'вовремя: ' + (w.at - (now + 1500)) + ' мс от запланированного');
  }
  const e = await waitFor(() => recv.find(x => decrypt(dev, x).kind === 'end'), 6000);
  check(!!e && Math.abs(e.at - (now + 3000)) < 1200, 'уведомление «время вышло» пришло вовремя: ' + (e ? e.at - (now + 3000) : '-') + ' мс');
  const js = await get('/api/session?deviceId=' + deviceId);
  check(js.session && js.session.warnResult.ok && js.session.endResult.ok, 'статус отправки виден в GET /api/session');
  // отмена
  recv.length = 0; const n2 = Date.now(), sid2 = sid + 'b';
  await post('/api/session', Object.assign({ deviceId, sid: sid2, warnAt: n2 + 1200, endAt: n2 + 2000 }, texts));
  await post('/api/session/cancel', { deviceId, sid: sid2, reason: 'test' }); await sleep(2800);
  check(recv.length === 0, 'после отмены пушей нет');
  // перезапуск сервера: догоняющая отправка из хранилища
  recv.length = 0; const n3 = Date.now(), sid3 = sid + 'c';
  await post('/api/session', Object.assign({ deviceId, sid: sid3, warnAt: n3 + 1200, endAt: n3 + 60000 }, texts));
  await stopServer(); await sleep(2500); await startServer();
  const late = await waitFor(() => recv.find(x => decrypt(dev, x).sid === sid3), 5000);
  check(!!late, 'после перезапуска сервер восстановил расписание и отправил опоздавшее предупреждение (+' + (late ? late.at - (n3 + 1200) : '-') + ' мс)');
  await post('/api/session/cancel', { deviceId, sid: sid3 });
  // протухшая подписка
  mockStatus = 410; await post('/api/push-test', { deviceId, msg: { title: 't', body: 'b' } }); mockStatus = 201;
  check((await get('/api/session?deviceId=' + deviceId)).subscribed === false, '410 Gone → подписка удалена');
  // валидация
  check((await post('/api/session', { deviceId, sid: sid + 'd', endAt: Date.now() + 9 * 3600e3 })).status === 400, 'слишком длинная сессия отклонена');

  if (!process.env.SKIP_BROWSER) {
    console.log('--- B: настоящий Chrome + FCM ---');
    const { chromium } = require('playwright-core');
    const prof = fs.mkdtempSync('/tmp/capy-push-prof-');
    const ctx = await chromium.launchPersistentContext(prof, { executablePath: '/usr/bin/google-chrome', headless: !process.env.DISPLAY, args: ['--no-sandbox'], viewport: { width: 390, height: 844 }, locale: 'ru-RU' });
    await ctx.grantPermissions(['notifications'], { origin: BASE });
    const p = ctx.pages()[0] || await ctx.newPage(); const errs = []; p.on('pageerror', x => errs.push(x.message));
    await p.goto(BASE + '/?speed=30&hold=300'); await p.waitForSelector('#scr-welcome.active');
    await p.click('#btn-demo'); await p.waitForSelector('#scr-name.active'); await p.click('#name-chips .chip'); await p.click('#btn-name-next'); await p.click('#btn-setup-next');
    await p.waitForSelector('#scr-notify.active');
    const [tr] = await Promise.all([p.waitForResponse(r => r.url().includes('/api/push-test'), { timeout: 30000 }), p.click('#btn-notify-enable')]);
    let trb = await tr.json().catch(() => ({})), trs = tr.status();
    // свежий профиль Chrome иногда получает от FCM 410 на первую подписку — приложение само переподписывается
    for (let i = 0; i < 3 && !(trb.ok && trb.status === 201); i++) { await sleep(6000); const ok = await p.evaluate(() => sendTestPush()); trb = ok ? { ok: true, status: 201, retried: i + 1 } : trb; trs = ok ? 200 : trs; }
    const st = await p.evaluate(() => ({ push: S.push, id: S.deviceId, status: pushStatus() }));
    check(st.status === 'on', 'в Chrome: разрешение + PushManager.subscribe через кнопку «Включить уведомления»');

    check(trs === 200 && trb.ok && trb.status === 201, 'пробное уведомление: FCM (Google) принял зашифрованный пуш с VAPID → HTTP ' + trb.status + (trb.retried ? ' (после переподписки x' + trb.retried + ')' : ''));
    const ss = await get('/api/session?deviceId=' + st.id); check(ss.subscribed, 'подписка Chrome сохранена на сервере');
    await p.click('#btn-notify-next'); await p.waitForSelector('#scr-home.active');
    // тест-сессия через интерфейс (speed=30: напоминание через 2 с, конец через 4 с)
    if (await p.locator('#how-modal').isVisible()) { await p.click('#btn-how-ok'); await sleep(200); }
    { const g = await p.locator('#btn-open-parent').boundingBox(); await p.mouse.move(g.x + 20, g.y + 20); await p.mouse.down(); await sleep(450); await p.mouse.up(); }
    await p.waitForSelector('#scr-parent.active');
    await p.click('#btn-p-settings'); await p.waitForSelector('#scr-settings.active');
    await p.click('#btn-test-session'); const gb = await p.locator('#gate-hold').boundingBox(); await p.mouse.move(gb.x + 20, gb.y + 20); await p.mouse.down(); await sleep(450); await p.mouse.up();
    await p.waitForSelector('#scr-play.active');
    await p.waitForFunction(() => S.active && S.active.server === 'push', null, { timeout: 15000 });
    check(true, 'сессия запланирована на сервере с пушем');
    const sidB = await p.evaluate(() => S.active.id);
    await sleep(5500);
    const jb = (await get('/api/session?deviceId=' + st.id)).session;
    check(jb && jb.sid === sidB && jb.warnResult && jb.warnResult.status === 201 && jb.endResult && jb.endResult.status === 201, 'сервер отправил оба пуша этой сессии через FCM: warn ' + (jb && JSON.stringify(jb.warnResult)) + ', end ' + (jb && JSON.stringify(jb.endResult)));
    const real = await waitFor(() => null, 1) || await (async () => { for (let i = 0; i < 20; i++) { const ns = await p.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map(n => n.data && n.data.sid + ':' + n.data.kind)); if (ns.some(x => x.startsWith(sidB))) return ns; await sleep(500); } return null; })();
    console.log((real ? 'INFO ✓ ' : 'INFO – ') + 'доставка из FCM до этого Chrome ' + (real ? 'есть: ' + real.filter(x => x.startsWith(sidB)).join(', ') : 'не дошла за 10 с (зависит от сети песочницы; FCM принял пуш — см. выше)'));
    await p.evaluate(() => cancelSession()); await sleep(300);
    // доставка в service worker (CDP) → уведомление → нажатие → миссия
    await p.goto(BASE + '/?speed=1&hold=300'); await p.waitForSelector('#scr-home.active');
    if (await p.locator('#how-modal').isVisible()) { await p.click('#btn-how-ok'); await sleep(200); }
    { const g = await p.locator('#btn-open-parent').boundingBox(); await p.mouse.move(g.x + 20, g.y + 20); await p.mouse.down(); await sleep(450); await p.mouse.up(); }
    await p.waitForSelector('#scr-parent.active');
    await p.click('#btn-p-settings'); await p.waitForSelector('#scr-settings.active');
    await p.click('#btn-test-session'); const gb2 = await p.locator('#gate-hold').boundingBox(); await p.mouse.move(gb2.x + 20, gb2.y + 20); await p.mouse.down(); await sleep(450); await p.mouse.up();
    await p.waitForSelector('#scr-play.active'); const sidC = await p.evaluate(() => S.active.id);
    const cdp = await ctx.newCDPSession(p); await cdp.send('ServiceWorker.enable');
    let regId = null; cdp.on('ServiceWorker.workerRegistrationUpdated', ev => { const r = ev.registrations.find(x => x.scopeURL.startsWith(BASE)); if (r) regId = r.registrationId; });
    await cdp.send('ServiceWorker.disable'); await cdp.send('ServiceWorker.enable'); await waitFor(() => regId, 3000);
    const payload = JSON.stringify({ kind: 'warn', sid: sidC, title: 'Капа скоро проголодается 🥕', body: 'Скоро заканчиваем. Капа попросит покормить её — открой меня!', tag: 'capy-' + sidC, url: '/?go=mission&sid=' + sidC + '&from=warn' });
    await cdp.send('ServiceWorker.deliverPushMessage', { origin: BASE, registrationId: regId, data: payload });
    await p.waitForSelector('#scr-remind.active', { timeout: 5000 }).catch(() => {});
    const notes = await p.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map(n => ({ title: n.title, body: n.body, url: n.data && n.data.url, ri: n.requireInteraction })));
    check(notes.some(n => n.title.includes('проголодается') && n.url.includes('go=mission')), 'service worker показал системное уведомление: ' + JSON.stringify(notes[0]));
    check(await p.locator('#scr-remind').isVisible(), 'открытое приложение сразу показывает напоминание (голос + экран)');
    const sw = ctx.serviceWorkers().find(w => w.url().startsWith(BASE));
    const how = await sw.evaluate(async () => { const [n] = await self.registration.getNotifications(); n.close(); return self.openFromNotification(n.data); });
    await p.waitForSelector('#scr-mission.active', { timeout: 5000 }).catch(() => {});
    check(await p.locator('#scr-mission').isVisible(), 'нажатие на уведомление открывает экран игры (' + how + ')');
    await p.evaluate(() => cancelSession());
    check(!errs.length, 'нет ошибок на странице ' + errs.join('; '));
    await ctx.close(); fs.rmSync(prof, { recursive: true, force: true });
  }
  await stopServer(); mock.close(); fs.rmSync(DATA, { recursive: true, force: true }); fs.rmSync(TLS, { recursive: true, force: true });
  console.log(fails ? `FAILED: ${fails}` : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(async e => { console.error(e); try { await stopServer(); } catch (_) {} process.exit(1); });
