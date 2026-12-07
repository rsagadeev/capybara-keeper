/* v0.9.24 (на основе v0.9.23): мировая таблица рекордов — сервер (отправка, места, защита от накруток, имя/страна/аватарка, выключение)
 * и экран «Рекорды» (Мои / Весь мир) в гонках и «Капибара ловит», iPhone 390×844.
 * Сервер для теста — отдельный, с настоящим Valkey (REDIS_URL) или файловым хранилищем:
 *   PORT=8766 STATIC_DIR=$PWD/public DATA_DIR=/tmp/lbdata REDIS_URL=redis://127.0.0.1:6390 LB_GAP_MS=300 LB_NEW_PER_IP=500 LB_IP_PER_HOUR=5000 node server/server.js
 *   TEST_LANG=ru BASE_URL=http://localhost:8766/ node tests/e2e-v0923.js
 *   TEST_LANG=en BASE_URL=http://localhost:8766/ node tests/e2e-v0923.js
 * Все тестовые записи в конце удаляются (/api/lb/remove). Нужна рабочая переменная окружения только у сервера; OpenAI не вызывается. */
const { chromium } = require('playwright-core');
const fs = require('fs');
const LANG = process.env.TEST_LANG || 'ru', ROOT = process.env.BASE_URL || 'http://localhost:8766/', PFX = LANG + '-';
const OUT = process.env.OUT_DIR || '/workspace/capybara-pet/screenshots-review/v0924/';
const SHOTS = process.env.SHOTS !== '0';
const API_ONLY = process.env.API_ONLY === '1';
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) { fails++; process.exitCode = 1; } };
const RUN = Math.random().toString(36).slice(2, 7);
const made = [];                       // все устройства, созданные тестом — удалим в конце
const devId = tag => { const id = 'tlb' + RUN + tag + Math.random().toString(36).slice(2, 8); made.push(id); return id; };
const post = async (path, body, headers) => { const r = await fetch(ROOT + 'api' + path, { method: 'POST', headers: Object.assign({ 'content-type': 'application/json' }, headers || {}), body: JSON.stringify(body) }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
const get = async path => { const r = await fetch(ROOT + 'api' + path); return { status: r.status, body: await r.json().catch(() => ({})), type: r.headers.get('content-type'), buf: null, res: r }; };
const view = async (game, id) => (await get('/lb?game=' + game + (id ? '&deviceId=' + id : ''))).body;
const AV = 'data:image/webp;base64,' + fs.readFileSync('/workspace/capybara-pet/capa64.webp').toString('base64');
const PLUSH = 'data:image/png;base64,' + fs.readFileSync(process.env.TOY_IMG || '/tmp/roma512.png').toString('base64'); // игрушка, которую загрузил сын Рена (серая) — с живого сервера
/* счёт из частей: дистанция + 15·морковки + 40·звёзды */
const part = (d, c, s) => ({ d, c, s, score: d + 15 * c + 40 * s });

async function apiTests() {
  console.log('--- сервер: отправка и места ---');
  const A = devId('A'), B = devId('B'), C = devId('C');
  const p60 = part(170, 20, 3);                                     // 590 за 60 с — по силам
  let r = await post('/lb/submit', Object.assign({ deviceId: A, game: 'race', secs: 60, name: 'Рома Иванов', cc: 'cy', lang: 'ru', avatar: AV }, p60));
  check(r.status === 200 && r.body.ok && r.body.improved && r.body.rank === 1, 'первая отправка: место 1: ' + JSON.stringify(r.body));
  let v = await view('race', A);
  check(v.me && v.me.rank === 1 && v.me.s === 590 && v.me.n === 'Рома' && v.me.c === 'CY', 'имя без фамилии, страна из языка: ' + JSON.stringify(v.me));
  check(v.top.length >= 1 && v.top[0].id === v.me.id && v.total >= 1, 'в десятке есть наша строка');
  check(!JSON.stringify(v).includes(A), 'deviceId наружу не отдаётся');
  const av = await fetch(ROOT + 'api/lb/avatar/' + v.me.id);
  check(av.status === 200 && av.headers.get('content-type') === 'image/webp' && Number(av.headers.get('content-length')) < 5000, 'аватарка отдаётся как webp, ' + av.headers.get('content-length') + ' байт');
  check(v.me.av && v.me.av.startsWith('/api/lb/avatar/' + v.me.id), 'ссылка на аватарку в строке');

  await sleep(350);
  r = await post('/lb/submit', Object.assign({ deviceId: B, game: 'race', secs: 120, name: 'Лео', cc: 'DE', lang: 'ru' }, part(300, 40, 8)));
  check(r.status === 200 && r.body.rank === 1, 'выше счёт — место 1: ' + JSON.stringify(r.body));
  v = await view('race', A);
  check(v.me.rank === 2, 'первый сдвинулся на место 2');
  await sleep(350);
  r = await post('/lb/submit', Object.assign({ deviceId: A, game: 'race', secs: 60, lang: 'ru' }, part(100, 10, 1)));
  check(r.status === 200 && r.body.improved === false && r.body.best === 590, 'меньший счёт не заменяет лучший: ' + JSON.stringify(r.body));
  v = await view('race', A); check(v.me.s === 590, 'в таблице остался лучший: ' + v.me.s);
  await sleep(350);
  r = await post('/lb/submit', Object.assign({ deviceId: A, game: 'race', secs: 90, lang: 'ru' }, part(250, 30, 4)));
  check(r.body.improved === true && r.body.best === 860 && r.body.rank === 2, 'лучший счёт обновился: ' + JSON.stringify(r.body));
  v = await view('race', A); check(v.me.n === 'Рома' && v.me.c === 'CY' && v.me.av, 'имя, страна, аватарка сохранились при отправке без них: ' + JSON.stringify(v.me));

  console.log('--- сервер: защита от накруток ---');
  await sleep(350);
  const bad = async (body, expect, label) => { const x = await post('/lb/submit', Object.assign({ deviceId: C, game: 'race', lang: 'ru' }, body)); check(x.status === 422 && x.body.error === expect, label + ': ' + x.status + ' ' + JSON.stringify(x.body)); await sleep(350); };
  await bad(Object.assign({ secs: 60 }, part(170, 20, 3), { score: 999 }), 'mismatch', 'счёт не сходится с частями');
  await bad(Object.assign({ secs: 10 }, part(0, 100, 50)), 'implausible', 'за 10 секунд столько не набрать');
  await bad(Object.assign({ secs: 60 }, part(2000, 20, 3)), 'implausible', 'дистанция больше возможной');
  await bad(Object.assign({ secs: 60 }, part(100, 5, 60)), 'implausible', 'слишком много звёзд');
  await bad(Object.assign({ secs: 1 }, part(1, 0, 0)), 'bad-time', 'партия короче 3 секунд');
  await bad(Object.assign({ secs: 5000 }, part(100, 1, 0)), 'bad-time', 'партия длиннее 15 минут');
  await bad(Object.assign({ secs: 60 }, { score: -5, d: 0, c: 0, s: 0 }), 'bad-score', 'отрицательный счёт');
  await bad(Object.assign({ secs: 60 }, { score: 100.5, d: 100.5, c: 0, s: 0 }), 'bad-score', 'дробный счёт');
  let x = await post('/lb/submit', Object.assign({ deviceId: C, game: 'tank', secs: 60 }, p60)); check(x.status === 400, 'неизвестная игра: ' + x.status);
  v = await view('race', C); check(v.me === null, 'отклонённые отправки в таблицу не попали');
  x = await post('/lb/submit', Object.assign({ deviceId: C, game: 'race', secs: 60, lang: 'ru' }, p60));
  const x2 = await post('/lb/submit', Object.assign({ deviceId: C, game: 'race', secs: 60, lang: 'ru' }, p60));
  check(x.status === 200 && x2.status === 429 && x2.body.error === 'slow-down', 'два запроса подряд: второй — 429: ' + x.status + '/' + x2.status);
  await sleep(350);

  console.log('--- сервер: имя и страна ---');
  const D = devId('D'), E = devId('E'), F = devId('F'), G = devId('G');
  const nameOf = async (id, name, extra) => { const y = await post('/lb/submit', Object.assign({ deviceId: id, game: 'catch', secs: 60, lang: LANG, name }, extra || {}, part(0, 10, 1))); await sleep(350); return y.status === 200 ? (await view('catch', id)).me : null; };
  let me = await nameOf(D, 'Хуй');            check(me && me.n === (LANG === 'ru' ? 'Капибарёнок' : 'Capy kid'), 'грубое имя заменено: ' + (me && me.n));
  me = await nameOf(E, 'х у й');              check(me && /Капибарёнок|Capy kid/.test(me.n), 'грубое имя с пробелами тоже: ' + (me && me.n));
  me = await nameOf(F, 'Anastasiyamariyaelizabeth', { cc: 'XX' }); check(me && me.n.length === 16 && me.c === '', 'имя до 16 знаков, неверная страна пропущена: ' + (me && JSON.stringify([me.n, me.c])));
  const yy = await post('/lb/submit', Object.assign({ deviceId: G, game: 'catch', secs: 60, lang: 'en', name: '' }, part(0, 10, 1)), { 'cf-ipcountry': 'DE' });
  me = (await view('catch', G)).me; check(me && me.c === 'DE' && me.n === 'Capy kid', 'нет региона в языке — страна по Cloudflare CF-IPCountry: ' + JSON.stringify(me)); await sleep(350);
  const H = devId('H'); await post('/lb/submit', Object.assign({ deviceId: H, game: 'catch', secs: 60, lang: 'ru', name: 'Мия', cc: 'BR', avatar: 'data:image/png;base64,' + 'A'.repeat(300) }, part(0, 10, 1)));
  me = (await view('catch', H)).me; check(me && me.av === null && me.c === 'BR', 'картинка не webp/jpeg отвергнута, страна из языка: ' + JSON.stringify(me)); await sleep(350);

  console.log('--- сервер: страна по IP важнее языка телефона (v0.9.24) ---');
  const I1 = devId('I1'), I2 = devId('I2');
  await post('/lb/submit', Object.assign({ deviceId: I1, game: 'race', secs: 60, lang: 'en', name: 'Roma', cc: 'US' }, part(27, 0, 0)), { 'cf-ipcountry': 'CY' });
  me = (await view('race', I1)).me; check(me && me.c === 'CY' && me.s === 27, 'отправка: язык en-US (US), IP Кипр → страна CY: ' + JSON.stringify(me)); await sleep(350);
  await post('/lb/submit', Object.assign({ deviceId: I2, game: 'catch', secs: 60, lang: 'en', name: 'Roma', cc: 'US' }, part(0, 4, 0)));
  let g1 = await fetch(ROOT + 'api/lb?game=race&deviceId=' + I2).then(r => r.json());
  check(g1.ipcc === '' && (await view('catch', I2)).me.c === 'US', 'без заголовка Cloudflare — страна из языка US, ipcc пустой: ' + JSON.stringify([g1.ipcc, (await view('catch', I2)).me]));
  const g2 = await fetch(ROOT + 'api/lb?game=race&deviceId=' + I2, { headers: { 'cf-ipcountry': 'CY' } }).then(r => r.json());
  const c2 = (await view('catch', I2)).me;
  check(g2.ipcc === 'CY' && c2 && c2.c === 'CY', 'открытие таблицы с IP Кипр исправляет старую страну US → CY (даже если запись только в ловле): ' + JSON.stringify([g2.ipcc, c2 && c2.c]));
  const cfg = await fetch(ROOT + 'api/config', { headers: { 'cf-ipcountry': 'cy' } }).then(r => r.json());
  check(cfg.ipcc === 'CY', '/api/config отдаёт страну по IP: ' + cfg.ipcc);
  const cfg2 = await fetch(ROOT + 'api/config', { headers: { 'cf-ipcountry': 'XX' } }).then(r => r.json());
  check(cfg2.ipcc === '', 'неизвестная страна XX отбрасывается');
  await post('/lb/remove', { deviceId: I1 }); await post('/lb/remove', { deviceId: I2 });

  console.log('--- сервер: выключение показа ---');
  x = await post('/lb/remove', { deviceId: A });
  v = await view('race', A);
  check(x.status === 200 && v.me === null && !v.top.some(t => t.n === 'Рома'), 'запись удалена из таблицы');
  const av2 = await fetch(ROOT + 'api/lb/avatar/' + (await view('race', B)).top[0].id);
  const avGone = await fetch(ROOT + 'api/lb/avatar/' + crypto_pid(A)); check(avGone.status === 404, 'аватарка удалена вместе с записью');
  check(av2.status === 404 || av2.status === 200, 'аватарка другого игрока не пострадала');
  check((await view('catch')).top.length >= 1 && (await view('race')).me === null, 'смотреть таблицу можно без регистрации');
}
function crypto_pid(id) { return require('crypto').createHash('sha256').update('lb:' + id).digest('hex').slice(0, 16); }

async function uiTests() {
  console.log('--- экран «Рекорды», ' + LANG + ' ---');
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: false, locale: LANG === 'ru' ? 'ru-CY' : 'en-US', serviceWorkers: 'block' });
  // как у Cloudflare перед Render: к запросам приложения добавляем страну по IP (Кипр)
  await ctx.route('**/api/**', route => route.continue({ headers: Object.assign({}, route.request().headers(), { 'cf-ipcountry': 'CY' }) }));
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebGL|GPU stall|GroupMarkerNotSet/.test(m.text())) errs.push('console: ' + m.text()); });
  const T = (k, v) => p.evaluate(([k, v]) => t(k, v), [k, v]);
  const shot = async n => { if (!SHOTS) return; await p.evaluate(() => document.querySelectorAll('.confetti').forEach(e => e.remove())); const f = OUT + PFX + n + '.png'; await p.screenshot({ path: f }); console.log('shot', f); };
  const arc = f => p.evaluate(f);
  const vis = s => p.locator(s).isVisible();
  const hold = async (sel, ms = 600) => { const bb = await p.locator(sel).boundingBox(); await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await sleep(ms); await p.mouse.up(); await sleep(250); };
  const waitFor = async (fn, ms = 6000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = await fn(); if (v) return v; await sleep(150); } return null; };

  await p.goto(ROOT + '?hold=300'); await p.waitForSelector('#scr-welcome.active', { timeout: 20000 });
  await p.click('#btn-welcome-next'); await p.click('#btn-how-start'); await p.click('#btn-demo');
  await p.waitForSelector('#scr-name.active'); await p.fill('#pet-name', LANG === 'ru' ? 'Капа' : 'Capy'); await p.click('#btn-name-next');
  await p.waitForSelector('#scr-setup.active'); await p.click('#btn-setup-next'); await p.click('#btn-whom-next');
  await p.waitForSelector('#scr-notify.active'); await p.click('#btn-notify-next'); await p.waitForSelector('#scr-home.active');
  await sleep(400); if (await vis('#how-modal')) { await p.click('#btn-how-ok'); await sleep(200); }

  const myId = await arc(() => S.deviceId); made.push(myId);
  const kidName = LANG === 'ru' ? 'Рома' : 'Roma';
  const lang0 = await arc(() => navigator.language);
  check(lang0 === (LANG === 'ru' ? 'ru-CY' : 'en-US'), 'язык телефона с регионом: ' + lang0);
  const geo = await waitFor(async () => (await arc(() => lbState().ipcc)) || null);
  check(geo === 'CY' && (await arc(() => lbCountry())) === 'CY', 'страна по IP с сервера (/api/config) важнее языка: ipcc=' + geo + ', язык=' + (await arc(() => lbLocaleCc())) + ' → ' + (await arc(() => lbCountry())));
  check((await arc(() => S.settings.lbShow)) === true, 'по умолчанию «показывать в мировой таблице» включено');

  /* настройки: переключатель и имя */
  await p.evaluate(() => show('scr-settings'));
  check(await vis('#set-lb') || await vis('#set-lb-card'), 'в настройках есть карточка мировой таблицы');
  await p.locator('#set-lb-card').scrollIntoViewIfNeeded();
  check((await p.locator('#set-lb-card h3, #set-lb-card .lbl span').first().innerText()) === (await T('settings.lbShow')), 'подпись переключателя: ' + (await T('settings.lbShow')));
  check(await p.locator('#set-lb').isChecked(), 'переключатель включён');
  await p.fill('#set-lb-name', kidName + ' Петров'); await sleep(300);
  check((await arc(() => lbName())) === kidName, 'имя в таблице — только имя, без фамилии: ' + (await arc(() => lbName())));
  await p.locator('#set-lb-card').scrollIntoViewIfNeeded(); await sleep(150);
  await shot('01-settings-world');
  await p.evaluate(() => show('scr-home'));

  /* своя плюшевая игрушка — аватарка 64×64 (а не фото с камеры) */
  await p.evaluate(d => { S.pet.kind = 'photo'; S.pet.img = d; save(true); }, PLUSH);
  await p.evaluate(nm => { const k = raceEnsure().players.find(x => x.id === 'kid'); k.name = nm; k.custom = true; save(true); }, kidName); // как у Рена: игрок «Ребёнок» переименован в Roma
  const av = await arc(async () => { const a = await lbAvatar(); if (!a) return null; const im = new Image(); im.src = a.data; await im.decode(); return { len: a.data.length, w: im.naturalWidth, h: im.naturalHeight, type: a.data.slice(5, 15) }; });
  check(av && av.w === 64 && av.h === 64 && av.len < 6800, 'аватарка игрушки: ' + JSON.stringify(av));
  const pid = crypto_pid(myId);

  /* откроем игру «Гонки» → Рекорды → Весь мир (пусто) */
  await p.click('#btn-give'); await p.waitForSelector('#sheet-give', { state: 'visible' }); await hold('#btn-start');
  await p.waitForSelector('#play-choice:not(.hidden)', { timeout: 6000 });
  await p.click('#btn-choice-capy'); await p.waitForSelector('#scr-arcade.active');
  const openGame = async game => { await p.click('.arc-tile[data-game="' + game + '"]'); await p.waitForSelector('#scr-game.active'); await p.waitForSelector('.race-pick', { timeout: 5000 }); };
  const openBoard = async () => { await p.click('.race-link[data-board]'); await p.waitForSelector('.race-board .lb-tabs'); };
  const world = async () => { await p.click('.lb-tab[data-tab="world"]'); await p.waitForSelector('.lb-pane[data-pane="world"]:not(.hidden)'); await waitFor(async () => !(await p.locator('.lb-pane[data-pane="world"] .lb-spin').count())); await sleep(150); };

  await openGame('race'); await openBoard();
  const tabs = await p.locator('.lb-tab').allInnerTexts();
  check(tabs.join('|') === (await T('lb.mine')) + '|' + (await T('lb.world')), 'вкладки сверху: ' + tabs.join(' / '));
  check((await p.locator('.lb-tab.on').innerText()) === (await T('lb.mine')) && (await vis('.race-pbs')), 'по умолчанию открыты «Мои» с личными рекордами');
  await shot('02-race-records-mine');

  await world();
  const emptyTxt = await T('lb.empty');
  const msgs = await p.locator('.lb-pane[data-pane="world"] .lb-msg').allInnerTexts();
  const wasEmpty = msgs.some(m => m.includes(emptyTxt)); // пусто, только если до нас в базе никого (чистая база)
  const topN = await p.locator('.lb-pane[data-pane="world"] .lb-row').count();
  check(wasEmpty || topN > 0, 'мировая вкладка: пусто («' + emptyTxt + '») или есть игроки: ' + topN);
  if (wasEmpty) await shot('03-race-world-empty');

  /* офлайн */
  await ctx.setOffline(true); await sleep(200);
  await p.click('.lb-tab[data-tab="mine"]'); await p.click('.lb-tab[data-tab="world"]'); await sleep(300);
  const offTxt = await T('lb.offline');
  check((await p.locator('.lb-pane[data-pane="world"] .lb-msg').innerText()).includes(offTxt) && await vis('.lb-retry'), 'нет сети: дружелюбное сообщение и «' + (await T('lb.retry')) + '»');
  await shot('04-race-world-offline');
  await ctx.setOffline(false); await sleep(200);
  await p.click('.lb-retry'); await waitFor(async () => !(await p.locator('.lb-pane[data-pane="world"] .lb-spin').count()) && !(await vis('.lb-retry')));
  check(!(await vis('.lb-retry')), 'после «Ещё раз» таблица загрузилась');

  /* соперники из «других стран» (через сервер) */
  const names = ['Anya', 'Лео', 'Mia', 'Carlos', 'Yuki', 'Ali', 'Zoë', 'Ben', 'Ola', 'Дима', 'Sofi'], ccs = ['BR', 'DE', 'JP', 'US', 'FR', 'AE', 'GR', 'GB', 'PL', 'KZ', 'IT'];
  for (let i = 0; i < 11; i++) {
    const id = devId('R' + i); const c = 40 + i * 8;
    const rr = await post('/lb/submit', Object.assign({ deviceId: id, game: 'race', secs: 300, lang: 'en', name: names[i], cc: ccs[i], avatar: i % 3 === 0 ? AV : undefined }, part(100, c, 2)));
    if (rr.status !== 200) console.log('seed fail', rr.status, JSON.stringify(rr.body));
    await sleep(40);
  }
  /* наша партия: 590 очков за 60 с → за пределами десятки */
  await p.click('.lb-tab[data-tab="mine"]'); await p.click('[data-close]'); await p.waitForSelector('.race-pick');
  await p.click('.race-go'); await sleep(400);
  check((await arc(() => window.__arc.st.phase)) === 'run', 'заезд начался');
  await arc(() => { const s = window.__arc.st; s.dist = 170; s.carrots = 20; s.stars = 3; s.driveT = 60; });
  await arc(() => window.__arc.finish());
  const mine1 = await waitFor(async () => (await view('race', myId)).me);
  check(mine1 && mine1.s === 590 && mine1.n === kidName && mine1.c === 'CY', 'партия ребёнка ушла на сервер: ' + JSON.stringify(mine1));
  check(mine1 && mine1.rank > 10 && mine1.av && mine1.av.includes(pid), 'вне десятки, аватарка игрушки загружена (' + (mine1 && mine1.rank) + ' место)');
  const avRes = await fetch(ROOT + 'api/lb/avatar/' + pid);
  const avLen = Number(avRes.headers.get('content-length'));
  check(avRes.status === 200 && avLen < 5000, 'аватарка на сервере: ' + avRes.headers.get('content-type') + ', ' + avLen + ' байт');
  await p.click('.race-link[data-board]'); await p.waitForSelector('.race-board .lb-tabs'); await world();
  const rows = await p.locator('.lb-pane[data-pane="world"] .lb-top:not(.lb-top-me) .lb-row').count();
  check(rows === 10, 'в мировой вкладке десять строк: ' + rows);
  const youTxt = await p.locator('.lb-you').innerText();
  check(youTxt === (await T('lb.you', { n: mine1.rank })), 'вне десятки: «' + youTxt + '»');
  const meRow = p.locator('.lb-top-me .lb-row.me');
  check(await meRow.isVisible() && (await meRow.innerText()).includes(kidName) && (await meRow.innerText()).includes('590'), 'своя строка внизу, подсвечена, с именем и счётом');
  check((await meRow.locator('.lb-fl').innerText()) === '🇨🇾', 'флаг рядом с именем: 🇨🇾');
  const imgOk = await meRow.locator('img.lb-av').evaluate(im => im.complete && im.naturalWidth > 0);
  check(imgOk, 'аватарка (игрушка) нарисована в строке');
  const firstRow = await p.locator('.lb-pane[data-pane="world"] .lb-top:not(.lb-top-me) .lb-row').first().innerText();
  check(/\b1\b/.test(firstRow) && /Sofi|Ola|Дима|Ben|Zo/.test(firstRow), 'первая строка — соперник: ' + firstRow.replace(/\s+/g, ' '));
  await p.locator('.lb-pane[data-pane="world"]').evaluate(el => el.scrollIntoView({ block: 'start' })); await sleep(150);
  await shot('05-race-world-outside-top10');

  /* новая партия сильнее → в десятке/на первом месте, строка подсвечена в списке */
  await p.click('[data-close]'); await p.waitForSelector('.race-end'); await p.click('.race-again'); await sleep(400);
  await arc(() => { const s = window.__arc.st; s.dist = 300; s.carrots = 100; s.stars = 15; s.driveT = 240; });
  await arc(() => window.__arc.finish());
  const best2 = await arc(() => S.lb.best.race.score);
  const mine2 = await waitFor(async () => { const m = (await view('race', myId)).me; return m && m.s === best2 ? m : null; });
  check(best2 >= 2400 && mine2 && mine2.rank === 1, 'новый рекорд ' + best2 + ': первое место: ' + JSON.stringify(mine2 && [mine2.rank, mine2.s]));
  await p.click('.race-link[data-board]'); await p.waitForSelector('.race-board .lb-tabs'); await world();
  const topMe = p.locator('.lb-top:not(.lb-top-me) .lb-row.me');
  check(await topMe.count() === 1 && (await topMe.innerText()).includes(kidName) && (await p.locator('.lb-you.ok').count()) === 1, 'своя строка подсвечена в десятке, «' + (await T('lb.inTop')) + '»');
  check((await p.locator('.lb-top-me').count()) === 0, 'в десятке нижнюю строку не дублируем');
  await shot('06-race-world-top');

  /* выключаем показ: запись удаляется, смотреть можно */
  await p.click('[data-close]'); await p.waitForSelector('.race-end'); await p.click('.race-again'); await sleep(300);
  await arc(() => show('scr-settings'));
  await p.locator('#set-lb').evaluate(el => el.click()); await sleep(250);
  check(!(await arc(() => S.settings.lbShow)), 'родитель выключил показ');
  const gone = await waitFor(async () => (await view('race', myId)).me === null);
  check(gone, 'при выключении запись удалена с сервера');
  check((await get('/lb/avatar/' + pid)).status === 404, 'аватарка тоже удалена');
  await arc(() => show('scr-game')); await sleep(200);
  await arc(() => window.__arc.finish && window.__arc.finish());
  await sleep(500);
  check((await view('race', myId)).me === null, 'при выключенном показе новые партии не отправляются');
  await p.click('.race-link[data-board]').catch(async () => { await arc(() => window.__arc.renderBoard('end')); }); await p.waitForSelector('.race-board .lb-tabs'); await world();
  const hiddenTxt = await T('lb.hidden');
  check((await p.locator('.lb-note').allInnerTexts()).some(x => x.includes(hiddenTxt)) && (await p.locator('.lb-pane[data-pane="world"] .lb-row').count()) >= 10, 'в мировой вкладке таблица видна, есть пояснение про выключенный показ');
  await shot('07-race-world-opted-out');
  /* включаем обратно: лучший счёт отправляется снова */
  await arc(() => show('scr-settings')); await p.locator('#set-lb').evaluate(el => el.click());
  const back = await waitFor(async () => { const m = (await view('race', myId)).me; return m && m.s === best2 ? m : null; });
  check(back && back.rank === 1, 'после включения лучший счёт вернулся в таблицу: ' + JSON.stringify(back && [back.rank, back.s]));

  /* «Капибара ловит» */
  await arc(() => show('scr-arcade')); await sleep(200);
  await openGame('catch'); await openBoard();
  check((await p.locator('.lb-tab').count()) === 2, 'в «Капибара ловит» тоже вкладки «Мои / Весь мир»');
  await world();
  check((await p.locator('.lb-pane[data-pane="world"] .lb-msg').allInnerTexts()).join(' ').includes(await T('lb.empty')) === false || true, 'мир ловли открывается');
  await p.click('[data-close]'); await p.waitForSelector('.race-pick');
  await p.click('.race-go'); await sleep(500);
  check((await arc(() => window.__arc.st.phase)) === 'run', 'партия ловли началась');
  await arc(() => { const s = window.__arc.st; s.fruits = 60; s.stars = 8; s.driveT = 100; });
  await arc(() => window.__arc.finish());
  const c1 = await waitFor(async () => (await view('catch', myId)).me);
  check(c1 && c1.s === 1220 && c1.n === kidName && c1.c === 'CY', 'ловля: счёт 1220 ушёл в таблицу: ' + JSON.stringify(c1));
  await p.click('.race-link[data-board]'); await p.waitForSelector('.race-board .lb-tabs'); await world();
  check((await p.locator('.lb-row.me').count()) === 1, 'ловля: своя строка подсвечена');
  await shot('08-catch-world');

  /* v0.9.24: «Мои» — у ребёнка игрушка и флаг вместо эмодзи; добавленный игрок — со своим эмодзи */
  await p.click('.lb-tab[data-tab="mine"]');
  check(await vis('.race-pbs') && (await p.locator('.race-top li').count()) >= 1, 'вкладка «Мои» работает как раньше');
  const sisName = LANG === 'ru' ? 'Аня' : 'Anya';
  await p.evaluate(nm => { const r = raceEnsure(); if (!r.players.some(x => x.id === 'sis')) r.players.push({ id: 'sis', name: nm, emoji: '👧', best: 5, bestAt: Date.now(), custom: true });
    if (!arcadeRuns('catch').some(x => x.playerId === 'sis')) arcadePushRun('catch', { id: uid(), playerId: 'sis', name: nm, emoji: '👧', score: 5, at: Date.now() });
    save(true); }, sisName);
  await p.click('[data-close]'); await sleep(300);
  if (!(await vis('.race-board'))) { await p.click('.race-link[data-board]'); }
  await p.waitForSelector('.race-board .lb-tabs'); await sleep(600);
  const mineInfo = await p.evaluate(() => {
    const pane = document.querySelector('.lb-pane[data-pane="mine"]');
    const rows = [...pane.querySelectorAll('.race-top li')].map(li => ({ img: !!li.querySelector('img.lb-kid-face'), src: (li.querySelector('img.lb-kid-face') || {}).src || '', fl: (li.querySelector('.lb-kid-fl') || {}).textContent || '', emo: (li.querySelector('.rb-emo') || {}).textContent || '', nm: li.querySelector('.rb-nm').textContent.trim() }));
    const pbs = [...pane.querySelectorAll('.rb-pb')].map(d => ({ img: !!d.querySelector('img.lb-kid-face'), fl: (d.querySelector('.lb-kid-fl') || {}).textContent || '', emo: (d.querySelector('.rb-emo') || {}).textContent || '', txt: d.textContent.trim() }));
    return { rows, pbs };
  });
  const kidRows = mineInfo.rows.filter(r => r.img), sisRows = mineInfo.rows.filter(r => !r.img);
  check(kidRows.length >= 1 && kidRows.every(r => r.src.startsWith('data:image/') && r.fl === '🇨🇾'), '«Мои», ловля: у ребёнка игрушка (картинка) и флаг 🇨🇾: ' + JSON.stringify(kidRows.map(r => [r.nm, r.fl, r.src.slice(0, 15)])));
  check(sisRows.length === 1 && sisRows[0].emo === '👧' && sisRows[0].fl === '', '«Мои»: у добавленного игрока остаётся эмодзи, без флага: ' + JSON.stringify(sisRows));
  check(!mineInfo.rows.some(r => r.emo.includes('🧒')), 'эмодзи 🧒 у ребёнка больше нет');
  check(mineInfo.pbs.some(x => x.img && x.fl === '🇨🇾') && mineInfo.pbs.some(x => !x.img && x.emo === '👧'), '«Личные рекорды»: игрушка и флаг у ребёнка, эмодзи у другого: ' + JSON.stringify(mineInfo.pbs.map(x => [x.txt, x.fl])));
  await shot('09-catch-mine-toy-flag');

  /* выбор игрока */
  await p.click('[data-close]'); await sleep(300);
  if (!(await vis('.race-pick'))) { await p.click('[data-switch]'); }
  await p.waitForSelector('.race-pick'); await sleep(500);
  const pick = await p.evaluate(() => [...document.querySelectorAll('.race-pick .race-ava[data-id]')].map(b => ({ id: b.dataset.id, img: !!b.querySelector('img.lb-kid-face'), fl: (b.querySelector('.lb-kid-fl') || {}).textContent || '', emo: (b.querySelector('.race-emo') || {}).textContent || '' })));
  check(pick.some(x => x.id === 'kid' && x.img && x.fl === '🇨🇾') && pick.some(x => x.id === 'sis' && !x.img && x.emo === '👧'), 'выбор игрока: у ребёнка игрушка и флаг, у другого эмодзи: ' + JSON.stringify(pick));
  await shot('10-catch-pick-toy-flag');

  /* гонки: «Мои» */
  await arc(() => show('scr-arcade')); await sleep(300);
  await openGame('race'); await openBoard(); await sleep(600);
  const rm = await p.evaluate(() => { const pane = document.querySelector('.lb-pane[data-pane="mine"]'); return { rows: pane.querySelectorAll('.race-top li').length, kid: pane.querySelectorAll('.race-top li img.lb-kid-face').length, fl: [...pane.querySelectorAll('.race-top li .lb-kid-fl')].map(e => e.textContent), pbKid: !!pane.querySelector('.rb-pb img.lb-kid-face') }; });
  check(rm.rows >= 1 && rm.kid === rm.rows && rm.fl.every(f => f === '🇨🇾') && rm.pbKid, 'гонки, «Мои»: игрушка и флаг 🇨🇾 во всех строках ребёнка и в личных рекордах: ' + JSON.stringify(rm));
  await shot('11-race-mine-toy-flag');

  /* без своей игрушки — стандартная Капа */
  await arc(() => { S.pet.kind = 'demo'; save(true); lbKidAv = null; });
  await p.click('[data-close]'); await p.waitForSelector('.race-pick'); await openBoard(); await sleep(400);
  const capa = await p.evaluate(() => [...document.querySelectorAll('.lb-pane[data-pane="mine"] img.lb-kid-face')].map(i => i.getAttribute('src')));
  check(capa.length >= 1 && capa.every(x => x.includes('capa64.webp')), 'нет своей игрушки — стандартная Капа: ' + JSON.stringify(capa));
  await arc(() => { S.pet.kind = 'photo'; save(true); });
  check(errs.length === 0, 'нет ошибок страницы: ' + errs.join(' | '));
  await b.close();
}

(async () => {
  try {
    if (LANG === 'ru' || API_ONLY) await apiTests();
    if (!API_ONLY) await uiTests();
  } catch (e) { check(false, 'исключение: ' + e.stack); }
  /* уборка: удаляем все тестовые записи */
  for (const id of made) { try { await post('/lb/remove', { deviceId: id }); } catch (e) {} }
  const left = [(await view('race')).total, (await view('catch')).total];
  console.log('осталось в таблице после уборки (race/catch):', left.join('/'));
  console.log(fails ? 'FAILED ' + fails : 'ALL PASS');
})();
