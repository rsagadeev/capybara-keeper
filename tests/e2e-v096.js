/* v0.9.6: превращения бесплатны, без дневного лимита на устройство.
 *   TEST_LANG=ru BASE_URL=http://localhost:8765/ node tests/e2e-v096.js */
const { chromium } = require('playwright-core');
const fs = require('fs');
const LANG = process.env.TEST_LANG || 'ru', ROOT = process.env.BASE_URL || 'http://localhost:8765/', PFX = LANG + '-';
const OUT = process.env.OUT_DIR || '/workspace/capybara-pet/screenshots-review/v096/';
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
      if (mkMode === 'limit') return r.fulfill({ status: 429, json: { error: 'limit-global' } });
      return r.fulfill({ json: { ok: true, id: 'mmock' } });
    }
    mkPolls++;
    r.fulfill({ json: mkPolls < 2 ? { status: 'pending' } : { status: 'done', image: plush, cost: 0, title: 'Рокер', scene: false } });
  });

  await p.goto(ROOT + '?hold=300'); await p.waitForSelector('#scr-welcome.active', { timeout: 20000 });
  await p.click('#btn-welcome-next'); await p.click('#btn-how-start'); await p.click('#btn-demo'); await p.waitForSelector('#scr-name.active'); await p.fill('#pet-name', LANG === 'ru' ? 'Мандаринка' : 'Mandarin'); await p.click('#btn-name-next');
  await p.waitForSelector('#scr-setup.active'); await p.click('#btn-setup-next'); await p.click('#btn-whom-next'); await p.waitForSelector('#scr-notify.active'); await p.click('#btn-notify-next'); await p.waitForSelector('#scr-home.active');
  await sleep(400); if (await p.locator('#how-modal').isVisible()) { await p.click('#btn-how-ok'); await sleep(150); }

  await p.click('#btn-give'); await p.waitForSelector('#sheet-give', { state: 'visible' }); await hold('#btn-start');
  await p.waitForSelector('#play-choice:not(.hidden)', { timeout: 8000 });
  await p.click('#btn-choice-capy'); await p.waitForSelector('#scr-arcade.active'); await sleep(800);

  const mk = p.locator('.arc-tile[data-game="makeover"]');
  check((await p.locator('#arc-menu .arc-tile').count()) === 4, 'в меню 4 плитки');
  check((await mk.locator('.arc-cost').count()) === 0, 'на плитке нет цены в звёздах');
  check((await mk.locator('.arc-sub').textContent()).trim().length > 8, 'есть подзаголовок про голос');
  await shot('01-menu');

  await mk.click(); await p.waitForSelector('#scr-makeover.active'); await sleep(400);
  check((await st()).stars === 0, 'на старте 0 звёзд');
  check(await p.evaluate(() => $('#btn-mk-mic').disabled === false), 'микрофон включён без звёзд');
  check((await p.locator('#mk-need').count()) === 0 || !(await p.locator('#mk-need').isVisible()), 'нет текста «нужно ещё звёзд»');
  await p.click('#mk-chips .chip:nth-child(2)'); await sleep(250);
  await p.waitForSelector('#scr-makeover[data-state="transcript"]');
  const go = (await p.textContent('#btn-mk-go')).trim();
  check(go === (await T('makeover.go')) && !go.includes('⭐'), 'кнопка: «' + go + '»');
  await shot('02-confirm');

  await p.evaluate(() => { S.stars = 15; save(); mkSyncUi(); }); await sleep(150);
  check((await p.textContent('#mk-star-n')).trim() === '15', 'баланс 15 ⭐ виден');
  await p.click('#btn-mk-go');
  await p.waitForSelector('#scr-makeover[data-state="result"]', { timeout: 20000 }); await sleep(400);
  check((await st()).stars === 15, 'после превращения звёзды не списались');
  check(!(await p.textContent('#mk-left') || '').trim(), 'нет «осталось сегодня»');
  await shot('03-result');

  mkMode = 'limit';
  await p.click('#btn-mk-again'); await p.waitForSelector('#scr-makeover[data-state="ask"]'); await sleep(200);
  await p.click('#mk-chips .chip:nth-child(1)'); await sleep(200);
  await p.click('#btn-mk-go'); await sleep(800);
  const toast = (await p.textContent('#toast').catch(() => '')) || '';
  const expected = await T('makeover.err.limit');
  check(toast.includes(expected) || /позже|later|минутку|minute|busy|много/i.test(toast), 'предохранитель: мягкое сообщение «' + toast + '»');
  check((await st()).stars === 15, 'при предохранителе звёзды на месте');
  check(!/завтра|tomorrow|закончились|no more makeovers for today/i.test(toast), 'нет текста «приходи завтра»');
  await shot('04-safety-cap');

  await p.evaluate(() => { show('scr-settings'); });
  await p.waitForSelector('#scr-settings.active');
  check((await p.locator('#set-mk-cost, #btn-gift-stars').count()) === 0, 'в настройках нет цены и подарка звёзд');
  await shot('05-settings');

  check(errs.length === 0, 'нет JS ошибок' + (errs.length ? ': ' + errs.slice(0, 3).join(' || ') : ''));
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
})().catch(e => { console.error(e); process.exit(1); });
