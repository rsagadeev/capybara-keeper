/* v0.9.4: «Преврати меня!» убрано с главной, пятая плитка в меню игр, оплата звёздами.
 * Сервер подменён — платных вызовов OpenAI нет.
 *   TEST_LANG=ru BASE_URL=http://localhost:8765/ node tests/e2e-v094.js */
const { chromium } = require('playwright-core');
const fs = require('fs');
const LANG = process.env.TEST_LANG || 'ru', ROOT = process.env.BASE_URL || 'http://localhost:8765/', PFX = LANG + '-';
const OUT = process.env.OUT_DIR || '/workspace/capybara-pet/screenshots-review/v094/';
const SHOTS = process.env.SHOTS !== '0';
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) { fails++; process.exitCode = 1; } };

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, locale: LANG === 'ru' ? 'ru-RU' : 'en-US', serviceWorkers: 'block' });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebGL/.test(m.text())) errs.push(m.text()); });
  const T = (k, v) => p.evaluate(([k, v]) => t(k, v), [k, v]);
  const shot = async n => { if (!SHOTS) return; const f = OUT + PFX + n + '.png'; await p.screenshot({ path: f }); console.log('shot', f); };
  const hold = async (sel, ms = 500) => { const bb = await p.locator(sel).boundingBox(); await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await sleep(ms); await p.mouse.up(); await sleep(200); };
  const st = () => p.evaluate(() => JSON.parse(localStorage.getItem('capy.v1')));
  const plush = 'data:image/png;base64,' + fs.readFileSync('/workspace/capybara-pet/capybara-plush.png').toString('base64');
  let mkPolls = 0, mkMode = 'ok';
  await p.route('**/api/transcribe', r => r.fulfill({ json: { text: LANG === 'ru' ? 'в рокерской одежде' : 'dressed as a rocker', cost: 0 } }));
  await p.route('**/api/makeover**', r => {
    if (r.request().method() === 'POST') {
      mkPolls = 0;
      if (mkMode === 'refused') return r.fulfill({ status: 422, json: { error: 'refused' } });
      if (mkMode === 'limit') return r.fulfill({ status: 429, json: { error: 'limit' } });
      return r.fulfill({ json: { ok: true, id: 'mmock', left: 2 } });
    }
    mkPolls++;
    r.fulfill({ json: mkPolls < 2 ? { status: 'pending' } : { status: 'done', image: plush, cost: 0, title: 'Рокер', scene: false } });
  });

  await p.goto(ROOT + '?hold=300'); await p.waitForSelector('#scr-welcome.active', { timeout: 20000 });
  await p.click('#btn-demo'); await p.waitForSelector('#scr-name.active'); await p.fill('#pet-name', LANG === 'ru' ? 'Мандаринка' : 'Mandarin'); await p.click('#btn-name-next');
  await p.waitForSelector('#scr-setup.active'); await p.click('#btn-setup-next'); await p.waitForSelector('#scr-notify.active'); await p.click('#btn-notify-next'); await p.waitForSelector('#scr-home.active');
  await sleep(400); if (await p.locator('#how-modal').isVisible()) { await p.click('#btn-how-ok'); await sleep(150); }

  // ---------- 1. главная без кнопки ----------
  check((await p.locator('#btn-makeover').count()) === 0, 'на главной нет «Преврати меня!»');
  check(await p.locator('#btn-give').isVisible(), 'кнопка «Дать телефон» на месте');
  check((await p.textContent('#home-stars')).trim() === '0', 'на старте 0 звёзд');
  await shot('01-home');

  // ---------- 2. меню игр — пятая плитка ----------
  await p.click('#btn-give'); await p.waitForSelector('#sheet-give', { state: 'visible' }); await hold('#btn-start');
  await p.waitForSelector('#play-choice:not(.hidden)', { timeout: 8000 });
  await p.click('#btn-choice-capy'); await p.waitForSelector('#scr-arcade.active'); await sleep(800);
  const tiles = p.locator('#arc-menu .arc-tile');
  check((await tiles.count()) === 4, 'в меню 4 плитки');
  const mkTile = p.locator('.arc-tile[data-game="makeover"]');
  check(await mkTile.isVisible(), 'есть плитка превращения');
  check((await mkTile.locator('.arc-name').textContent()).trim() === await T('arcade.games.makeover.name'), 'название: «' + await T('arcade.games.makeover.name') + '»');
  check((await mkTile.locator('.arc-sub').textContent()).trim() === await T('arcade.games.makeover.sub', { name: LANG === 'ru' ? 'Мандаринка' : 'Mandarin' }), 'подзаголовок про голос');
  check((await mkTile.locator('.arc-cost').textContent()).trim() === '3 ⭐', 'на плитке цена 3 ⭐');
  await shot('02-menu');

  // ---------- 3. не хватает звёзд ----------
  await mkTile.click(); await p.waitForSelector('#scr-makeover.active'); await sleep(400);
  check(await p.locator('#mk-need').isVisible(), 'показан текст «нужно ещё N ⭐»');
  const need = (await p.textContent('#mk-need')).trim();
  check(need.includes('3') && (need.includes('⭐') || need.includes('звёзд') || /star/i.test(need) || /earn|заработай/i.test(need)), 'текст нужды: «' + need + '»');
  check(await p.evaluate(() => $('#btn-mk-mic').disabled === true), 'микрофон выключен');
  const left = await p.textContent('#mk-session-left');
  check(await p.locator('#mk-session-pill').isVisible() && /^\d+:\d\d$/.test(left), 'таймер сессии на экране превращения: ' + left);
  check((await p.textContent('#mk-star-n')).trim() === '0', 'баланс 0 ⭐ на экране');
  await shot('03-need');

  // ---------- 4. подарить звёзды (2 с, в тесте hold=300) и стоимость в настройках ----------
  await p.click('#btn-mk-back'); await p.waitForSelector('#scr-arcade.active');
  await hold('#btn-arc-adult'); await p.waitForSelector('#scr-parent.active');
  await p.click('#btn-p-settings'); await p.waitForSelector('#scr-settings.active');
  check(await p.locator('#set-mk-cost').isVisible(), 'в настройках выбор стоимости 1–5');
  check(await p.evaluate(() => $('#set-mk-cost [data-v="3"]').classList.contains('sel')), 'по умолчанию 3 ⭐');
  await p.click('#set-mk-cost [data-v="5"]'); await sleep(150);
  check((await st()).settings.makeoverCost === 5, 'можно поставить 5 ⭐');
  await p.click('#set-mk-cost [data-v="3"]'); await sleep(150);
  await p.locator('#btn-gift-stars').scrollIntoViewIfNeeded();
  const beforeGift = (await st()).stars;
  await hold('#btn-gift-stars'); await sleep(300);
  const afterGift = (await st()).stars;
  check(afterGift === beforeGift + 3, 'подарили 3 ⭐ (было ' + beforeGift + ', стало ' + afterGift + ')');
  await p.locator('#btn-gift-stars').scrollIntoViewIfNeeded();
  await shot('04-settings-gift');

  // ---------- 5. хватает звёзд: кнопка «Превратить за 3 ⭐» ----------
  await p.evaluate(() => { show('scr-arcade'); renderArcadeMenu(); });
  await p.waitForSelector('#scr-arcade.active');
  check((await p.textContent('.arc-tile[data-game="makeover"] .arc-cost')).trim() === '3 ⭐', 'плитка снова 3 ⭐');
  await p.click('.arc-tile[data-game="makeover"]'); await p.waitForSelector('#scr-makeover.active'); await sleep(400);
  check(await p.evaluate(() => $('#btn-mk-mic').disabled === false), 'микрофон включён, когда звёзд хватает');
  check(!(await p.locator('#mk-need').isVisible()), 'баннер нехватки скрыт');
  check((await p.textContent('#mk-star-n')).trim() === '3', 'баланс 3 ⭐');
  await p.evaluate(() => { const t = document.getElementById('toast'); if (t) t.classList.add('hidden'); });
  await p.click('#mk-chips .chip:nth-child(2)'); await sleep(250);
  await p.waitForSelector('#scr-makeover[data-state="transcript"]');
  const go = (await p.textContent('#btn-mk-go')).trim();
  check(go.includes('3') && go.includes('⭐'), 'кнопка подтверждения: «' + go + '»');
  await shot('05-confirm');

  // ---------- 6. успешная генерация списывает звёзды; отказ — нет ----------
  await p.click('#btn-mk-go');
  await p.waitForSelector('#scr-makeover[data-state="result"]', { timeout: 20000 }); await sleep(400);
  let s = await st();
  check(s.stars === 0, 'после успеха списали 3 ⭐, осталось 0');
  check(s.looks && s.looks.filter(l => !l.orig).length === 1, 'образ лежит в гардеробе');
  check((await p.textContent('#mk-star-n')).trim() === '0', 'баланс на экране 0');
  await shot('06-spent');

  // отказ модерации не списывает
  await p.evaluate(() => { S.stars = 3; save(); mkSyncPay(); }); await sleep(200);
  mkMode = 'refused';
  await p.click('#btn-mk-again'); await p.waitForSelector('#scr-makeover[data-state="ask"]'); await sleep(200);
  await p.click('#mk-chips .chip:nth-child(1)'); await sleep(200);
  await p.click('#btn-mk-go'); await sleep(700);
  check((await st()).stars === 3, 'при отказе модерации звёзды не списались');
  check((await p.getAttribute('#scr-makeover', 'data-state')) === 'ask', 'после отказа вернулись к началу');

  mkMode = 'limit';
  await p.click('#mk-chips .chip:nth-child(1)'); await sleep(200);
  await p.click('#btn-mk-go'); await sleep(700);
  check((await st()).stars === 3, 'при лимите звёзды не списались');

  // ---------- 7. время сессии выходит, пока открыто превращение ----------
  mkMode = 'ok';
  await p.evaluate(() => { S.active.end = Date.now() + 800; S.active.warnAt = Date.now() - 1000; S.active.phase = 'play'; save(); startTick(); });
  await p.waitForSelector('#scr-mission.active', { timeout: 8000 });
  check(true, 'время вышло на экране превращения — открылась финальная миссия');
  await shot('07-session-end');

  check(errs.length === 0, 'нет JS ошибок' + (errs.length ? ': ' + errs.slice(0, 3).join(' || ') : ''));
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
})().catch(e => { console.error(e); process.exit(1); });
