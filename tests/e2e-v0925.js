/* v0.9.25: «Преврати домик» — режим «Домик» в игре превращений, нейросетевой домик на главном экране, игрушка в проёме.
 * Без платных вызовов: сервер приложения ходит в МОК-OpenAI (OPENAI_BASE_URL), который отдаёт готовую картинку замка с пурпурным проёмом.
 * Тест сам поднимает мок и серверы приложения. Запуск:
 *   TEST_LANG=ru node tests/e2e-v0925.js     TEST_LANG=en node tests/e2e-v0925.js
 * Экран 390×844, скриншоты в screenshots-review/v0925/ (ru-/en-). */
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const { chromium } = require('playwright-core');
const LANG = process.env.TEST_LANG === 'en' ? 'en' : 'ru', PFX = LANG + '-';
const ROOT = path.join(__dirname, '..'), OUT = process.env.OUT_DIR || path.join(ROOT, 'screenshots-review/v0925/') ;
fs.mkdirSync(OUT, { recursive: true });
const KEY = 'sk-mock-' + 'h0u5e0123456789abcdef', MOCK_PORT = 9925 + (LANG === 'en' ? 1 : 0) * 10, APP_PORT = 8795 + (LANG === 'en' ? 1 : 0) * 10, CAP_PORT = APP_PORT + 1;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) { fails++; process.exitCode = 1; } };
const CASTLE = fs.readFileSync(path.join(__dirname, 'mock-house-castle.png')), NODOOR = fs.readFileSync(path.join(__dirname, 'mock-house-nodoor.png'));
const REF = fs.readFileSync(path.join(ROOT, 'server/house-ref.png'));
const calls = { edit: [], chat: [], mod: [] }; let editHold = 0;

/* ---- мок OpenAI ---- */
const mock = http.createServer((req, res) => {
  const ch = []; req.on('data', c => ch.push(c)); req.on('end', () => {
    const raw = Buffer.concat(ch), send = (o, st = 200) => { res.writeHead(st, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (req.headers.authorization !== 'Bearer ' + KEY) return send({ error: { message: 'bad key' } }, 401);
    if (req.url === '/v1/moderations') { const b = JSON.parse(raw); calls.mod.push(b.input); return send({ results: [{ flagged: JSON.stringify(b.input).includes('FLAGME'), categories: {} }] }); }
    if (req.url === '/v1/chat/completions') {
      const b = JSON.parse(raw); calls.chat.push(b); const wish = (b.messages[1].content.match(/<wish>([\s\S]*)<\/wish>/) || [])[1] || '';
      let o = { verdict: 'ok', reason: '', title: 'Замок с флажками', house: 'a cute castle with two round towers and little pink flags' + (/FAILME/.test(wish) ? ' FAILME' : '') };
      if (/REFUSEPLAN/.test(wish)) o = { verdict: 'refuse', reason: 'scary' };
      return send({ choices: [{ message: { content: JSON.stringify(o) } }], usage: { prompt_tokens: 500, completion_tokens: 50 } });
    }
    if (req.url === '/v1/images/edits') {
      const b = JSON.parse(raw); calls.edit.push(b);
      if (/FAILME/.test(b.prompt)) return send({ error: { message: 'boom' } }, 500);
      const payload = { data: [{ b64_json: CASTLE.toString('base64') }], usage: { total_tokens: 5000, input_tokens_details: { text_tokens: 500, image_tokens: 900 }, output_tokens_details: { image_tokens: 1056 } } };
      return editHold ? setTimeout(() => send(payload), editHold) : send(payload);
    }
    send({ error: { message: 'nope' } }, 404);
  });
});
const procs = [];
function startApp(port, env) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'capy-house-'));
  const p = spawn('node', ['server/server.js'], { cwd: ROOT, env: Object.assign({}, process.env, { PORT: String(port), DATA_DIR: dir, STATIC_DIR: path.join(ROOT, 'public'), OPENAI_API_KEY: KEY, OPENAI_BASE_URL: 'http://127.0.0.1:' + MOCK_PORT, REDIS_URL: '' }, env || {}) });
  p.stdout.on('data', () => {}); p.stderr.on('data', () => {}); procs.push(p); return p;
}
const waitUp = async port => { for (let i = 0; i < 50; i++) { try { const r = await fetch('http://127.0.0.1:' + port + '/healthz'); if (r.ok) return; } catch (e) {} await sleep(150); } throw new Error('server did not start'); };
const post = async (port, p, body) => { const r = await fetch('http://127.0.0.1:' + port + '/api' + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, j: await r.json().catch(() => ({})) }; };
const getj = async (port, p) => { const r = await fetch('http://127.0.0.1:' + port + '/api' + p); return { status: r.status, j: await r.json().catch(() => ({})) }; };
const poll = async (port, id, dev) => { for (let i = 0; i < 60; i++) { const q = await getj(port, '/house?id=' + id + '&deviceId=' + dev); if (q.j.status !== 'pending') return q.j; await sleep(150); } return { status: 'timeout' }; };

async function serverTests() {
  console.log('--- сервер: заказ домика, лимиты ---');
  const dev = 'dev-house-aaaa1111', dev2 = 'dev-house-bbbb2222';
  let r = await post(CAP_PORT, '/house', { deviceId: dev, theme: 'castle', lang: 'ru' });
  check(r.status === 200 && /^h/.test(r.j.id), 'тема «замок»: заказ принят: ' + JSON.stringify(r.j));
  const q = await poll(CAP_PORT, r.j.id, dev);
  check(q.status === 'done' && q.image.startsWith('data:image/png;base64,') && q.cost > 0 && q.theme === 'castle', 'готово: картинка, цена $' + q.cost + ', тема ' + q.theme);
  const e = calls.edit[calls.edit.length - 1];
  check(e.images.length === 1 && e.images[0].image_url === 'data:image/png;base64,' + REF.toString('base64'), 'в нейросеть уходит эталон домика (не фото ребёнка)');
  check(e.background === 'transparent' && e.output_format === 'png' && e.size === '1024x1024' && e.quality === 'medium', 'прозрачный фон, 1024×1024, качество ' + e.quality);
  check(/#FF00FF/.test(e.prompt) && /arched doorway/.test(e.prompt) && /castle/i.test(e.prompt) && /Nobody is in the picture/.test(e.prompt) && /safe for small children/.test(e.prompt), 'промпт: проём #FF00FF, арка, замок, без людей, безопасно для детей');
  check(calls.chat.length === 0, 'для готовой темы «планировщик» не вызывался (дешевле и безопаснее)');
  check((await getj(CAP_PORT, '/house?id=' + r.j.id + '&deviceId=' + dev2)).status === 404, 'чужое устройство не видит заказ');
  r = await post(CAP_PORT, '/house', { deviceId: dev, theme: 'nope', text: '' });
  check(r.status === 400 && r.j.error === 'text', 'неизвестная тема без текста — отказ 400');
  r = await post(CAP_PORT, '/house', { deviceId: dev, text: 'домик с пистолетами' });
  check(r.status === 422 && r.j.error === 'refused', 'грубый список отсекает «пистолет»');
  r = await post(CAP_PORT, '/house', { deviceId: dev, text: 'REFUSEPLAN домик' });
  const q2 = r.status === 200 ? await poll(CAP_PORT, r.j.id, dev) : {};
  check(q2.status === 'error' && q2.error === 'refused', 'планировщик отказал — отказ без картинки');
  const editsBefore = calls.edit.length;
  r = await post(CAP_PORT, '/house', { deviceId: dev, text: 'FAILME пряничный домик' });
  const q3 = await poll(CAP_PORT, r.j.id, dev);
  check(q3.status === 'error' && q3.error !== 'refused', 'сбой нейросети: ошибка ' + q3.error);
  /* суточный потолок общий (GEN_PER_DAY=2): удачный №1 был выше; сбой и отказ планировщика не списываются */
  r = await post(CAP_PORT, '/house', { deviceId: dev2, theme: 'rocket' }); const q4 = await poll(CAP_PORT, r.j.id, dev2);
  check(q4.status === 'done', 'сбой не списал попытку: второй удачный заказ принят');
  r = await post(CAP_PORT, '/house', { deviceId: dev, theme: 'igloo' });
  check(r.status === 429 && r.j.error === 'limit-global', 'третий удачный за сутки — потолок GEN_PER_DAY: ' + r.status + ' ' + r.j.error);
  editHold = 1200;
  const CAP2 = 'dev-house-cccc3333';
  const a = await post(APP_PORT, '/house', { deviceId: CAP2, theme: 'sea' }), b = await post(APP_PORT, '/house', { deviceId: CAP2, theme: 'candy' });
  check(a.status === 200 && b.status === 429 && b.j.error === 'busy-device', 'одно устройство — один заказ за раз: ' + a.status + '/' + b.status + ' ' + b.j.error);
  await poll(APP_PORT, a.j.id, CAP2); editHold = 0;
}

async function uiTests() {
  console.log('--- экран, ' + LANG + ' ---');
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, locale: LANG === 'ru' ? 'ru-RU' : 'en-US', serviceWorkers: 'block' });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebGL|GPU stall|GroupMarkerNotSet/.test(m.text())) errs.push('console: ' + m.text()); });
  const base = 'http://127.0.0.1:' + APP_PORT + '/';
  const T = (k, v) => p.evaluate(([k, v]) => t(k, v), [k, v]);
  const ev = (f, a) => p.evaluate(f, a);
  const vis = s => p.locator(s).isVisible();
  const shot = async n => { await p.screenshot({ path: OUT + PFX + n + '.png' }); console.log('shot ' + OUT + PFX + n + '.png'); };
  const hold = async (sel, ms = 600) => { const bb = await p.locator(sel).boundingBox(); await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await sleep(ms); await p.mouse.up(); await sleep(300); };
  const waitFor = async (fn, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = await fn(); if (v) return v; await sleep(150); } return null; };
  const posts = []; await p.route('**/api/house', r => { if (r.request().method() === 'POST') posts.push(JSON.parse(r.request().postData())); r.continue(); });

  await p.goto(base + '?hold=300'); await p.waitForSelector('#scr-welcome.active', { timeout: 20000 });
  await p.click('#btn-welcome-next'); await p.click('#btn-how-start'); await p.click('#btn-demo');
  await p.waitForSelector('#scr-name.active'); await p.fill('#pet-name', LANG === 'ru' ? 'Капа' : 'Capy'); await p.click('#btn-name-next');
  await p.waitForSelector('#scr-setup.active'); await p.click('#btn-setup-next'); await p.click('#btn-whom-next');
  await p.waitForSelector('#scr-notify.active'); await p.click('#btn-notify-next'); await p.waitForSelector('#scr-home.active');
  await sleep(500); if (await vis('#how-modal')) { await p.click('#btn-how-ok'); await sleep(200); }

  /* 1. стандартный домик */
  check((await p.locator('#house.house-art').count()) === 0 && await vis('#house .house-svg'), 'по умолчанию на главном экране нарисованный домик');
  await shot('01-home-default');

  /* 2. режим «Домик» */
  await ev(() => openMakeover());
  await p.waitForSelector('#scr-makeover.active');
  const modes = await p.locator('.mk-mode').allInnerTexts();
  check(modes.join('|') === (await T('makeover.mode.outfit')) + '|' + (await T('makeover.mode.house')), 'переключатель режимов: ' + modes.join(' / '));
  check((await p.locator('.mk-mode.on').innerText()) === (await T('makeover.mode.outfit')) && await vis('.mk-stage') && (await p.locator('#mk-chips .chip').count()) === 5, 'по умолчанию «Костюм»: питомец и 5 подсказок как раньше');
  await p.click('.mk-mode[data-mode="house"]'); await sleep(400);
  const tiles = await p.locator('.mk-tile .mk-tile-nm').allInnerTexts();
  const wantTiles = await ev(() => tv('makeover.house.chips'));
  check(tiles.length === 6 && tiles.join('|') === wantTiles.join('|'), 'в режиме «Домик» 6 плиток-тем: ' + tiles.join(', '));
  check(!(await vis('.mk-stage')) && await vis('#mk-house-stage') && await vis('#mk-house .house-svg') && await vis('#btn-mk-mic') && await vis('#btn-mk-type'), 'питомец заменён домиком с игрушкой в проёме; микрофон и «написать словами» на месте');
  check((await p.locator('#mk-lead').innerText()) === (await T('makeover.house.lead')), 'подпись: ' + (await p.locator('#mk-lead').innerText()));
  check((await p.locator('.mk-hbtn').count()) === 1 && !(await vis('#btn-mk-house-reset')), 'в «Моих домиках» только обычный; кнопки сброса нет');
  const petInDoor = await ev(() => { const h = document.querySelector('#mk-house').getBoundingClientRect(), pe = document.querySelector('#pet-mkh-host').getBoundingClientRect(); return { cx: (pe.left + pe.width / 2 - h.left) / h.width, b: (pe.bottom - h.top) / h.height }; });
  check(Math.abs(petInDoor.cx - .5) < .03 && petInDoor.b > .95, 'игрушка стоит в проёме обычного домика: ' + JSON.stringify(petInDoor));
  await shot('02-house-mode');

  /* 3. тема «Замок» → мок-нейросеть → результат */
  await p.click('.mk-tile[data-theme="castle"]');
  await p.waitForSelector('#scr-makeover[data-state="transcript"]');
  check((await p.locator('#mk-text').innerText()) === wantTiles[0], 'шаг «Я услышал»: ' + wantTiles[0]);
  check((await p.locator('#btn-mk-go span').innerText()) === (await T('makeover.house.go')), 'кнопка: ' + (await p.locator('#btn-mk-go span').innerText()));
  await p.click('#btn-mk-go'); await p.waitForSelector('#scr-makeover[data-state="loading"]');
  check((await p.locator('#mk-load-title').innerText()) === (await T('makeover.house.loadingTitle')), 'экран ожидания: «' + (await p.locator('#mk-load-title').innerText()) + '»');
  await p.waitForSelector('#scr-makeover[data-state="result"]', { timeout: 30000 });
  check(posts.length === 1 && posts[0].theme === 'castle' && !posts[0].image && !posts[0].text, 'на сервер ушла только тема (фото ребёнка не отправляется): ' + JSON.stringify(Object.keys(posts[0])));
  const H1 = await ev(() => JSON.parse(JSON.stringify(houseState())));
  const h1 = H1.list[0];
  check(H1.list.length === 1 && h1.status === 'pending' && H1.cur === null, 'домик сохранён в «Моих домиках», ждёт взрослого, обычный ещё стоит');
  check(/^data:image\/(webp|png);base64,/.test(h1.img) && h1.img.length < 120000, 'картинка сжата: ' + Math.round(h1.img.length / 1024) + ' КБ (' + h1.img.slice(5, 15) + ')');
  const d = h1.door;
  check(!h1.guess && Math.abs(d.cx - .462) < .035 && Math.abs(d.w - .258) < .035 && Math.abs(d.bottom - .974) < .035 && Math.abs(d.top - .549) < .04, 'проём найден по цвету: ' + JSON.stringify(d) + ' (ожидали cx≈.46 w≈.26 низ≈.97)');
  const filled = await ev(async () => { const im = new Image(); im.src = houseCur() ? houseCur().img : houseState().list[0].img; await im.decode(); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext('2d'); g.drawImage(im, 0, 0); const d0 = houseState().list[0].door; const px = g.getImageData(Math.round(d0.cx * c.width), Math.round((d0.top + d0.h * .6) * c.height), 1, 1).data; return [px[0], px[1], px[2], px[3]]; });
  check(filled[3] === 255 && !(filled[0] > 150 && filled[2] > 150 && filled[1] < 100), 'пурпурный проём закрашен мягким цветом «внутри дома»: rgba(' + filled.join(',') + ')');
  check(await vis('#mk-house-stage') && await vis('#mk-house img.house-img') && !(await vis('#mk-res-stage')), 'результат: новый домик с игрушкой в проёме (не картинка на шашечках)');
  const resGeo = await ev(() => { const h = document.querySelector('#mk-house').getBoundingClientRect(), pe = document.querySelector('#pet-mkh-host').getBoundingClientRect(); return { cx: (pe.left + pe.width / 2 - h.left) / h.width, b: (pe.bottom - h.top) / h.height }; });
  check(Math.abs(resGeo.cx - d.cx) < .03, 'превью: игрушка по центру проёма (cx ' + resGeo.cx.toFixed(3) + ' против ' + d.cx + ')');
  check((await p.locator('#mk-res-title').innerText()) === (await T('makeover.house.resultTitle')) && (await p.locator('#mk-res-hint').innerText()) === (await T('makeover.house.resultHint')), 'тексты результата для домика');
  await shot('03-house-result');

  /* 4. взрослый включает домик → главный экран */
  await hold('#btn-mk-apply', 700);
  await p.waitForSelector('#scr-home.active', { timeout: 6000 });
  await sleep(500);
  check((await ev(() => houseState().cur)) === h1.id && await vis('#house.house-art img.house-img'), 'домик включён: на главном экране картинка вместо рисунка');
  check(!(await vis('#house .house-svg')), 'нарисованный домик скрыт');
  const home = await ev(async () => { const im = document.querySelector('#house img.house-img'); await im.decode().catch(() => {}); const h = document.querySelector('#house').getBoundingClientRect(), pe = document.querySelector('#pet-home-host').getBoundingClientRect(); return { nat: im.naturalWidth, w: h.width, hh: h.height, cx: (pe.left + pe.width / 2 - h.left) / h.width, b: (pe.bottom - h.top) / h.height, pw: pe.width / h.width, left: h.left, right: h.right }; });
  check(home.nat > 0 && home.left >= 0 && home.right <= 390.5, 'картинка нарисовалась и влезает в экран 390 px: ' + Math.round(home.w) + '×' + Math.round(home.hh));
  check(Math.abs(home.cx - d.cx) < .02 && home.b <= 1.001 && home.b >= (d.bottom - .02), 'игрушка в проёме: центр ' + home.cx.toFixed(3) + ' (проём ' + d.cx + '), низ ' + home.b.toFixed(3) + ' (проём ' + d.bottom + ')');
  check(home.pw > .15 && home.pw < .7, 'размер игрушки сопоставим с проёмом: ' + home.pw.toFixed(2) + ' ширины домика (проём ' + d.w + ')');
  check(await ev(() => document.querySelector('#wait-house').classList.contains('house-art')) , 'тот же домик на экране ожидания во время игры');
  await shot('04-home-castle');

  /* 5. тема мальчик / девочка вокруг домика */
  const bg = async g => { await ev(g => { S.settings.gender = g; applyTheme(); }, g); await sleep(250); return ev(() => ({ th: document.documentElement.dataset.theme, bg: getComputedStyle(document.querySelector('#scr-home')).backgroundImage, ok: !!document.querySelector('#house.house-art img.house-img') })); };
  const boy = await bg('boy'), girl = await bg('girl');
  check(boy.th === 'boy' && girl.th === 'girl' && boy.ok && girl.ok, 'тема мальчик/девочка переключается, домик остаётся: ' + boy.th + '/' + girl.th);
  await bg('boy'); await shot('05-home-castle-boy'); await bg('girl');

  /* 6. возврат к обычному домику */
  await ev(() => openMakeover('house')); await p.waitForSelector('#scr-makeover.active'); await sleep(300);
  check(await vis('#btn-mk-house-reset') && (await p.locator('#btn-mk-house-reset').innerText()) === (await T('makeover.house.reset')) && (await p.locator('.mk-hbtn.on').count()) === 1, 'есть кнопка «' + (await T('makeover.house.reset')) + '», в галерее подсвечен текущий');
  await shot('06-house-gallery');
  await p.click('#btn-mk-house-reset'); await sleep(300);
  check((await ev(() => houseState().cur)) === null && (await ev(() => houseState().list.length)) === 1, 'сброс: обычный домик, домик остался в галерее');
  await ev(() => show('scr-home')); await sleep(300);
  check((await p.locator('#house.house-art').count()) === 0 && await vis('#house .house-svg'), 'на главном экране снова нарисованный домик');
  await shot('07-home-reset');
  // снова надеть из галереи (уже одобрен — без взрослого)
  await ev(() => openMakeover('house')); await p.waitForSelector('#scr-makeover.active'); await sleep(300);
  await p.locator('.mk-hbtn:not(.def)').first().click(); await sleep(300);
  check((await ev(() => houseState().cur)) === h1.id, 'одобренный домик из галереи надевается касанием');

  /* 7. свой домик словами */
  await p.click('#btn-mk-type'); await p.fill('#mk-input', LANG === 'ru' ? 'замок с флажками' : 'a castle with flags'); await p.press('#mk-input', 'Enter');
  await p.waitForSelector('#scr-makeover[data-state="transcript"]');
  await p.click('#btn-mk-go'); await p.waitForSelector('#scr-makeover[data-state="result"]', { timeout: 30000 });
  check(posts.length === 2 && !posts[1].theme && posts[1].text && posts[1].lang === LANG, 'свой текст ушёл как text (а не тема): ' + JSON.stringify(posts[1]));
  const planCall = calls.chat[calls.chat.length - 1];
  check(planCall && /HOUSE/i.test(planCall.messages[0].content) && /<wish>/.test(planCall.messages[1].content), 'для своего текста вызван «планировщик» домиков');
  const lastEdit = calls.edit[calls.edit.length - 1];
  check(/two round towers and little pink flags/.test(lastEdit.prompt), 'в картинку попало описание от планировщика');
  const H2 = await ev(() => JSON.parse(JSON.stringify(houseState())));
  check(H2.list.length === 2 && H2.list[1].title && H2.cur === h1.id, 'второй домик в галерее (название «' + H2.list[1].title + '»), текущий не сменился без взрослого');
  await shot('08-house-custom-result');
  await p.click('#btn-mk-later'); await sleep(300);

  /* 8. отказ планировщика и грубого списка */
  await ev(() => openMakeover('house')); await p.waitForSelector('#scr-makeover.active');
  await p.click('#btn-mk-type'); await p.fill('#mk-input', LANG === 'ru' ? 'домик с пистолетами' : 'house with guns'); await p.press('#mk-input', 'Enter');
  await p.waitForSelector('#scr-makeover[data-state="transcript"]'); await p.click('#btn-mk-go');
  await p.waitForSelector('#scr-makeover[data-state="ask"]', { timeout: 15000 });
  check((await ev(() => houseState().list.length)) === 2, 'отказ: новых домиков нет, возвращаемся к выбору');

  /* 9. галерея на 3 домика */
  await ev(async () => { for (let i = 0; i < 3; i++) { const c = document.createElement('canvas'); c.width = 64; c.height = 64; houseAdd({ img: c.toDataURL('image/png'), ar: 1, door: { cx: .5, w: .3, top: .5, bottom: .95, h: .45 } }, 'T' + i, ''); } });
  const H3 = await ev(() => houseState());
  check(H3.list.length === 3 && H3.list.some(x => x.id === h1.id) && H3.cur === h1.id, 'в галерее не больше 3 домиков, текущий не вытеснен: ' + H3.list.length);
  const ls = await ev(() => localStorage.getItem('capy.v1').length);
  check(ls < 1500000, 'localStorage: ' + Math.round(ls / 1024) + ' КБ');

  /* 10. нет проёма в картинке → безопасный запасной вариант */
  const nd = await p.evaluate(async b64 => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); return houseProcess(im, 512); }, NODOOR.toString('base64'));
  check(nd && nd.guess === true && Math.abs(nd.door.cx - .5) < .001 && nd.door.bottom > .9, 'нет пурпурного проёма: игрушка по центру внизу (запасной вариант)');
  check(errs.length === 0, 'нет ошибок страницы: ' + errs.join(' | '));
  await b.close();
}

(async () => {
  try {
    await new Promise(r => mock.listen(MOCK_PORT, '127.0.0.1', r));
    startApp(CAP_PORT, { GEN_PER_DAY: '2' }); startApp(APP_PORT, {});
    await Promise.all([waitUp(CAP_PORT), waitUp(APP_PORT)]);
    await serverTests();
    await uiTests();
  } catch (e) { check(false, 'исключение: ' + e.stack); }
  procs.forEach(p => p.kill()); mock.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
