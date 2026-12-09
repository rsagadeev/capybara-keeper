/* v0.9.29: приложение для App Store / Google Play (Capacitor) — проверка без телефона.
   Сборка mobile/www открывается в Chromium с эмуляцией iPhone 14 с ДРУГОГО адреса (как capacitor://localhost),
   мост Capacitor подменён (VoiceRecorder, LocalNotifications, Haptics, KeepAwake, StatusBar, SplashScreen, App),
   OpenAI — мок (платных вызовов нет). Проверяется: CORS к серверу, /privacy и /terms, нативный диктофон → AAC(ADTS) →
   сервер перекладывает в M4A, родительский замок, согласие на ИИ, таблица рекордов выключена, местные уведомления,
   модерация фото игрушки. Запуск: TEST_LANG=ru node tests/e2e-v0929-native.js  (сначала: cd mobile && node scripts/prepare-web.js) */
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), { spawn, execSync } = require('child_process');
const { chromium, devices } = require('playwright-core');
const ROOT = path.join(__dirname, '..'), WWW = path.join(ROOT, 'mobile', 'www');
const LANG = process.env.TEST_LANG === 'en' ? 'en' : 'ru', OFF = LANG === 'en' ? 1 : 0;
const MOCK_PORT = 9931 + OFF, SRV_PORT = 8871 + OFF * 3, APP_PORT = 8872 + OFF * 3, KEY = 'sk-mock-' + 'n4t1v3x0123456789';
const OUT = process.env.OUT_DIR || path.join(ROOT, 'screenshots-review', 'v0929') + '/'; fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) { fails++; process.exitCode = 1; } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const calls = { moderation: [], stt: [], edit: [] };
const GOOD = fs.readFileSync(path.join(ROOT, 'capybara-plush.png')).toString('base64');
const BADB64 = fs.readFileSync(path.join(ROOT, 'icons', 'icon-192.png')).toString('base64'), BADMARK = BADB64.slice(400, 460);
// --- мок OpenAI
const mock = http.createServer((req, res) => {
  const ch = []; req.on('data', c => ch.push(c)); req.on('end', () => {
    const raw = Buffer.concat(ch), send = (o, st = 200) => { res.writeHead(st, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (req.headers.authorization !== 'Bearer ' + KEY) return send({ error: { message: 'bad key' } }, 401);
    if (req.url === '/v1/moderations') { const b = JSON.parse(raw); const s = JSON.stringify(b.input); calls.moderation.push(s.slice(0, 80)); return send({ results: [{ flagged: s.includes(BADMARK), categories: { violence: s.includes(BADMARK) } }] }); }
    if (req.url === '/v1/audio/transcriptions') {
      const s = raw.toString('latin1'); const fn = (s.match(/filename="([^"]+)"/) || [])[1]; const i = s.indexOf('\r\n\r\n', s.indexOf('filename=')) + 4;
      calls.stt.push({ file: fn, ftyp: s.slice(i + 4, i + 8), ct: (s.match(/name="file"[^\r]*\r\nContent-Type: ([^\r]+)/) || [])[1] });
      return send({ text: LANG === 'en' ? 'a pirate hat' : 'шляпа пирата', usage: { input_tokens: 50, input_token_details: { audio_tokens: 40, text_tokens: 10 }, output_tokens: 5 } });
    }
    if (req.url === '/v1/images/edits') { calls.edit.push(1); return send({ data: [{ b64_json: GOOD }], usage: { total_tokens: 10 } }); }
    send({ error: { message: 'nope' } }, 404);
  });
});
// --- статическая раздача mobile/www на другом порту (как файлы внутри приложения)
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.json': 'application/json', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.jpg': 'image/jpeg' };
const app = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p === '/') p = '/index.html';
  const f = path.join(WWW, p); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
// --- поддельный мост Capacitor (вместо capacitor.js)
const FAKE_CAP = (adtsB64) => `(function(){
  var log = window.__cap = { calls: [], notes: [], gum: 0 };
  var rec = function (n, m, a) { log.calls.push(n + '.' + m); };
  function mk(n, impl) { return new Proxy(impl || {}, { get: function (t, m) { if (m in t) return function () { rec(n, m); return t[m].apply(t, arguments); }; if (m === 'then') return undefined; return function () { rec(n, m); return Promise.resolve({}); }; } }); }
  var P = {
    VoiceRecorder: mk('VoiceRecorder', {
      hasAudioRecordingPermission: function () { return Promise.resolve({ value: !!log.granted }); },
      requestAudioRecordingPermission: function () { log.granted = true; return Promise.resolve({ value: true }); },
      startRecording: function () { log.recording = true; return Promise.resolve({ value: true }); },
      stopRecording: function () { log.recording = false; return Promise.resolve({ value: { recordDataBase64: '${adtsB64}', msDuration: 3000, mimeType: 'audio/aac' } }); } }),
    LocalNotifications: mk('LocalNotifications', {
      checkPermissions: function () { return Promise.resolve({ display: log.notes_ok ? 'granted' : 'prompt' }); },
      requestPermissions: function () { log.notes_ok = true; return Promise.resolve({ display: 'granted' }); },
      schedule: function (o) { log.notes.push(o.notifications); return Promise.resolve({ notifications: o.notifications.map(function (n) { return { id: n.id }; }) }); } }),
    Haptics: mk('Haptics'), KeepAwake: mk('KeepAwake'), StatusBar: mk('StatusBar'), SplashScreen: mk('SplashScreen'),
    App: mk('App', { addListener: function (e, cb) { log.back = cb; return Promise.resolve({ remove: function () {} }); } }),
  };
  window.Capacitor = { isNativePlatform: function () { return true; }, getPlatform: function () { return 'ios'; }, isPluginAvailable: function (n) { return n in P; }, registerPlugin: function (n) { return P[n]; }, Plugins: P };
  var g = navigator.mediaDevices && navigator.mediaDevices.getUserMedia; if (g) navigator.mediaDevices.getUserMedia = function () { log.gum++; return g.apply(navigator.mediaDevices, arguments); };
})();`;
(async () => {
  execSync('node mobile/scripts/prepare-web.js', { cwd: ROOT, stdio: 'ignore' });
  check(fs.existsSync(path.join(WWW, 'capacitor.js')) && !fs.existsSync(path.join(WWW, 'sw.js')), 'mobile/www собран: capacitor.js есть, sw.js нет');
  const idx = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  check(idx.includes('CAPY_NATIVE_BUILD') && idx.includes('capybara-keeper-app.onrender.com'), 'в www задан адрес сервера API');
  execSync('ffmpeg -loglevel error -y -f lavfi -i "sine=frequency=440:duration=2" -ac 1 -ar 44100 -c:a aac -b:a 64k -f adts /tmp/v0929.aac');
  const adts = fs.readFileSync('/tmp/v0929.aac').toString('base64');
  await new Promise(r => mock.listen(MOCK_PORT, '127.0.0.1', r)); await new Promise(r => app.listen(APP_PORT, 'localhost', r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'capy-nat-')), logs = [];
  const srv = spawn('node', ['server/server.js'], { cwd: ROOT, env: Object.assign({}, process.env, { PORT: String(SRV_PORT), DATA_DIR: dir, OPENAI_API_KEY: KEY, OPENAI_BASE_URL: 'http://127.0.0.1:' + MOCK_PORT, REDIS_URL: '', APP_ORIGINS: 'http://localhost:' + APP_PORT, GEN_PER_DAY: '50', GEN_PER_MIN: '50' }) });
  srv.stdout.on('data', d => logs.push(String(d))); srv.stderr.on('data', d => logs.push(String(d)));
  const S = 'http://127.0.0.1:' + SRV_PORT;
  for (let i = 0; i < 60; i++) { try { if ((await fetch(S + '/healthz')).ok) break; } catch (e) {} await sleep(150); }
  try {
    // ---- сервер: CORS, /privacy, /terms, модерация фото игрушки
    let r = await fetch(S + '/api/config', { method: 'OPTIONS', headers: { origin: 'capacitor://localhost', 'access-control-request-method': 'POST' } });
    check(r.status === 204 && r.headers.get('access-control-allow-origin') === 'capacitor://localhost', 'CORS: предзапрос из приложения iOS (capacitor://localhost) → 204');
    r = await fetch(S + '/api/config', { headers: { origin: 'https://localhost' } });
    check(r.headers.get('access-control-allow-origin') === 'https://localhost', 'CORS: Android (https://localhost) разрешён');
    r = await fetch(S + '/api/config', { headers: { origin: 'https://evil.example' } });
    check(!r.headers.get('access-control-allow-origin'), 'CORS: чужой сайт не получает разрешения');
    for (const [u, re] of [['/privacy?lang=en', /Privacy policy/], ['/privacy?lang=ru', /Политика конфиденциальности/], ['/terms?lang=en', /Terms of use/], ['/terms/ru', /Условия использования/]]) {
      const q = await fetch(S + u); const t = await q.text(); check(q.status === 200 && re.test(t) && /class="ph"/.test(t), 'страница ' + u + ' открывается, заглушки помечены');
    }
    const ra = await fetch(S + '/privacy', { headers: { 'accept-language': 'ru-RU,ru;q=0.9' } }); check(/Политика/.test(await ra.text()), '/privacy без ?lang выбирает язык по телефону (ru)');
    const post = (p, b) => fetch(S + '/api' + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(async x => ({ status: x.status, j: await x.json().catch(() => ({})) }));
    const restyle = async (img) => { const s0 = await post('/restyle', { deviceId: 'devnative0001', image: img }); if (s0.status !== 200) return s0; for (let i = 0; i < 50; i++) { await sleep(100); const q = await fetch(S + '/api/restyle?id=' + s0.j.id + '&deviceId=devnative0001').then(x => x.json()); if (q.status !== 'pending') return q; } return { status: 'timeout' }; };
    const flagged = 'data:image/png;base64,' + BADB64;
    const e0 = calls.edit.length; const bad = await restyle(flagged);
    check(bad.error === 'blocked' && calls.edit.length === e0, 'фото игрушки, отмеченное модерацией, не уходит в рисование (' + JSON.stringify(bad).slice(0, 60) + ')');
    const good = await restyle('data:image/png;base64,' + GOOD);
    check(good.status === 'done' && calls.moderation.length >= 3, 'обычное фото: модерация до и после рисования, картинка готова');
    // ---- приложение
    const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
    const ctx = await b.newContext({ ...devices['iPhone 14'], locale: LANG === 'ru' ? 'ru-RU' : 'en-US' });
    await ctx.route('**/capacitor.js', rt => rt.fulfill({ contentType: 'text/javascript', body: FAKE_CAP(adts) }));
    // в тесте сервер API — локальный (в настоящем приложении — Render)
    await ctx.addInitScript(port => { Object.defineProperty(window, 'CAPY_API_BASE', { get: () => 'http://127.0.0.1:' + port, set: () => {} }); }, SRV_PORT);
    const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebGL|GPU stall|GroupMarkerNotSet/.test(m.text())) errs.push(m.text()); });
    const ev = (f, a) => p.evaluate(f, a);
    await p.goto('http://localhost:' + APP_PORT + '/'); try { await p.waitForSelector('#scr-welcome.active', { timeout: 20000 }); } catch (e) { console.log('ERRS', errs); throw e; }
    check(await ev(() => window.CAPY_NATIVE === true && document.documentElement.classList.contains('native')), 'приложение видит нативную оболочку');
    check(await ev(() => !navigator.serviceWorker || !navigator.serviceWorker.controller), 'service worker в приложении не регистрируется');
    await p.click('#btn-welcome-next'); await p.click('#btn-how-start'); await p.click('#btn-demo');
    await p.waitForSelector('#scr-name.active'); await p.fill('#pet-name', LANG === 'ru' ? 'Капа' : 'Capy'); await p.click('#btn-name-next');
    await p.waitForSelector('#scr-setup.active'); await p.click('#btn-setup-next'); await p.click('#btn-whom-next');
    await p.waitForSelector('#scr-notify.active');
    check(!(await p.locator('#scr-install.active').count()), 'экран «Добавь на экран Домой» в приложении не нужен');
    await p.click('#btn-notify-next'); await p.waitForSelector('#scr-home.active');
    await sleep(500); if (await p.locator('#how-modal').isVisible()) { await p.click('#btn-how-ok'); await sleep(200); }
    check(await ev(() => S.settings.lbShow === false), 'мировая таблица рекордов в приложении выключена по умолчанию');
    // запросы к API идут на сервер (CORS) — /api/config
    await sleep(1500);
    check(await ev(() => api('/config').then(c => !!c.publicKey, () => false)), 'приложение с другого адреса достучалось до сервера API (CORS)');
    // родительский замок
    const hold = async sel => { const bb = await p.locator(sel).boundingBox(); await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await sleep(2300); await p.mouse.up(); await sleep(300); };
    await hold('#btn-open-parent');
    check(await p.locator('#pgate').isVisible(), 'после удержания кнопки взрослого — пример на умножение');
    const q = await p.textContent('#pgate-q'); check(/\d+ × \d+/.test(q), 'вопрос замка: «' + q + '»');
    await p.screenshot({ path: OUT + LANG + '-01-parental-gate.png' });
    await p.fill('#pgate-in', '1'); await p.click('#pgate-ok'); await sleep(1100);
    check(!(await p.locator('#scr-parent.active').count()) && !(await p.locator('#pgate').isVisible()), 'неверный ответ: взрослый раздел не открылся');
    await hold('#btn-open-parent'); await p.fill('#pgate-in', String(await ev(() => pgateAns))); await p.click('#pgate-ok'); await sleep(400);
    check(await p.locator('#scr-parent.active').count() === 1, 'верный ответ открывает взрослый раздел');
    // ссылки на политику в настройках
    await ev(() => show('scr-settings')); await sleep(300);
    const href = await p.getAttribute('#lnk-privacy', 'href'); check(href === 'http://127.0.0.1:' + SRV_PORT + '/privacy?lang=' + LANG, 'в настройках ссылка на политику конфиденциальности: ' + href);
    // местные уведомления
    const tp = await ev(() => sendTestPush());
    const notes = await ev(() => window.__cap.notes);
    check(tp === true && notes.length === 1 && notes[0][0].title, 'проверочное уведомление запланировано на телефоне (LocalNotifications)');
    await ev(() => nativeSchedule({ id: 'x', warnAt: Date.now() + 60000, end: Date.now() + 120000 }, { warn: { title: 'W', body: 'b' }, end: { title: 'E', body: 'b' }, ticks: [{ at: Date.now() + 30000, title: 'T', body: 'b' }] }));
    await sleep(200); const n2 = await ev(() => window.__cap.notes.slice(-1)[0].map(n => n.title));
    check(JSON.stringify(n2) === '["T","W","E"]', 'сеанс: напоминания «скоро конец» и «время вышло» запланированы на телефоне: ' + JSON.stringify(n2));
    // Преврати меня: согласие взрослого → нативный диктофон
    await ev(() => show('scr-home')); await sleep(200);
    await ev(() => openMakeover('outfit')); await sleep(300);
    check(await p.locator('#pgate').isVisible() && /OpenAI/.test(await p.textContent('#pgate-lead')), 'перед первым «Преврати меня» — согласие взрослого с объяснением про OpenAI');
    await p.screenshot({ path: OUT + LANG + '-02-ai-consent.png' });
    await p.fill('#pgate-in', String(await ev(() => pgateAns))); await p.click('#pgate-ok'); await p.waitForSelector('#scr-makeover.active'); await sleep(400);
    const bb = await p.locator('#btn-mk-mic').boundingBox();
    await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await sleep(1600); await p.mouse.up();
    for (let i = 0; i < 60 && (await p.getAttribute('#scr-makeover', 'data-state')) !== 'transcript'; i++) await sleep(150);
    const stt = calls.stt.slice(-1)[0] || {};
    check((await p.getAttribute('#scr-makeover', 'data-state')) === 'transcript', 'нативный диктофон: запись → расшифровка «' + (await p.textContent('#mk-text')) + '»');
    check(stt.file === 'speech.m4a' && stt.ftyp === 'ftyp', 'сервер переложил AAC (ADTS) из диктофона в M4A для OpenAI (' + JSON.stringify(stt) + ')');
    const cl = await ev(() => window.__cap.calls);
    check(cl.includes('VoiceRecorder.startRecording') && cl.includes('VoiceRecorder.stopRecording') && (await ev(() => window.__cap.gum)) === 0, 'используется VoiceRecorder, браузерный getUserMedia не вызывается');
    check(cl.includes('Haptics.impact'), 'вибрация при нажатии микрофона (Haptics)');
    check(cl.includes('KeepAwake.keepAwake'), 'экран не гаснет на экране превращений (KeepAwake)');
    check(cl.includes('StatusBar.setStyle') && cl.includes('SplashScreen.hide'), 'статус-бар и заставка настроены');
    check(await ev(() => { const r = document.querySelector('#play-hint .app-row'); return !r || getComputedStyle(r).display === 'none'; }), 'ссылки на YouTube/Roblox в версии из магазина убраны');
    check(errs.length === 0, 'нет ошибок страницы: ' + errs.join(' | '));
    await b.close();
  } finally { srv.kill(); mock.close(); app.close(); }
  console.log(fails ? 'FAILED ' + fails : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
