/* v0.9.5: в меню 4 плитки, «Преврати меня!» на месте «Нарядов», игры «Наряды» нет.
 *   TEST_LANG=ru BASE_URL=http://localhost:8765/ node tests/e2e-v095.js */
const { chromium } = require('playwright-core');
const fs = require('fs');
const LANG = process.env.TEST_LANG || 'ru', ROOT = process.env.BASE_URL || 'http://localhost:8765/', PFX = LANG + '-';
const OUT = process.env.OUT_DIR || '/workspace/capybara-pet/screenshots-review/v095/';
const SHOTS = process.env.SHOTS !== '0';
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) { fails++; process.exitCode = 1; } };

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, locale: LANG === 'ru' ? 'ru-RU' : 'en-US', serviceWorkers: 'block' });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  const T = (k, v) => p.evaluate(([k, v]) => t(k, v), [k, v]);
  const shot = async n => { if (!SHOTS) return; const f = OUT + PFX + n + '.png'; await p.screenshot({ path: f }); console.log('shot', f); };
  const hold = async (sel, ms = 500) => { const bb = await p.locator(sel).boundingBox(); await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await sleep(ms); await p.mouse.up(); await sleep(200); };

  await p.goto(ROOT + '?hold=300'); await p.waitForSelector('#scr-welcome.active', { timeout: 20000 });
  await p.click('#btn-welcome-next'); await p.click('#btn-how-start'); await p.click('#btn-demo'); await p.waitForSelector('#scr-name.active'); await p.fill('#pet-name', LANG === 'ru' ? 'Мандаринка' : 'Mandarin'); await p.click('#btn-name-next');
  await p.waitForSelector('#scr-setup.active'); await p.click('#btn-setup-next'); await p.click('#btn-whom-next'); await p.waitForSelector('#scr-notify.active'); await p.click('#btn-notify-next'); await p.waitForSelector('#scr-home.active');
  await sleep(400); if (await p.locator('#how-modal').isVisible()) { await p.click('#btn-how-ok'); await sleep(150); }

  await p.click('#btn-give'); await p.waitForSelector('#sheet-give', { state: 'visible' }); await hold('#btn-start');
  await p.waitForSelector('#play-choice:not(.hidden)', { timeout: 8000 });
  await p.click('#btn-choice-capy'); await p.waitForSelector('#scr-arcade.active'); await sleep(900);

  const order = await p.evaluate(() => [...document.querySelectorAll('#arc-menu .arc-tile')].map(b => b.dataset.game));
  check(order.length === 4 && order.join(',') === 'race,walk,makeover,goal', '4 плитки в порядке гонки — кубики — превращение — футбол: ' + order);
  check((await p.locator('.arc-tile[data-game="dress"]').count()) === 0, 'игры «Наряды» нет');
  const mk = p.locator('.arc-tile[data-game="makeover"]');
  check((await mk.locator('.arc-name').textContent()).trim() === await T('arcade.games.makeover.name'), 'название «Преврати меня!»');
  check((await mk.locator('.arc-sub').textContent()).trim().length > 8, 'есть подзаголовок про голос');
  check((await mk.locator('.arc-cost').count()) === 0, 'на плитке нет цены в звёздах');
  const box = await mk.boundingBox(), race = await p.locator('.arc-tile[data-game="race"]').boundingBox();
  check(Math.abs(box.width - race.width) < 40, 'плитка превращения того же размера, что и остальные (не на всю ширину)');
  await shot('01-menu');

  await mk.click(); await p.waitForSelector('#scr-makeover.active'); await sleep(300);
  check(true, 'плитка открывает «Преврати меня!»');
  check(await p.locator('#mk-session-pill').isVisible(), 'таймер сессии на месте');
  await p.click('#btn-mk-back'); await p.waitForSelector('#scr-arcade.active');

  check(errs.length === 0, 'нет JS ошибок' + (errs.length ? ': ' + errs[0] : ''));
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
})().catch(e => { console.error(e); process.exit(1); });
