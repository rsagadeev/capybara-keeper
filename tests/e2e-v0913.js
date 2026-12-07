/* v0.9.13: в листе «Сколько минут?» плитка «Своё» и выбор 5–120 мин.
 *   TEST_LANG=ru BASE_URL=http://localhost:8765/ node tests/e2e-v0913.js */
const { chromium } = require('playwright-core');
const fs = require('fs');
const LANG = process.env.TEST_LANG || 'ru', ROOT = process.env.BASE_URL || 'http://localhost:8765/', PFX = LANG + '-';
const OUT = process.env.OUT_DIR || '/workspace/capybara-pet/screenshots-review/v0913/';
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
  const shot = async n => { if (!SHOTS) return; const f = OUT + PFX + n + '.png'; await p.screenshot({ path: f }); console.log('shot', f); };
  const hold = async (sel, ms = 2200) => { const bb = await p.locator(sel).boundingBox(); await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await sleep(ms); await p.mouse.up(); await sleep(250); };

  await p.goto(ROOT + '?hold=300'); await p.waitForSelector('#scr-welcome.active', { timeout: 20000 });
  await p.click('#btn-welcome-next'); await p.click('#btn-how-start'); await p.click('#btn-demo'); await p.waitForSelector('#scr-name.active'); await p.fill('#pet-name', LANG === 'ru' ? 'Мандаринка' : 'Capy'); await p.click('#btn-name-next');
  await p.waitForSelector('#scr-setup.active'); await p.click('#btn-setup-next'); await p.click('#btn-whom-next'); await p.waitForSelector('#scr-notify.active'); await p.click('#btn-notify-next');
  await p.waitForSelector('#scr-home.active'); await sleep(200);
  if (await p.locator('#how-modal').isVisible()) { await p.click('#btn-how-ok'); await sleep(100); }

  await p.evaluate(() => { S.settings.minutes = 15; delete S.settings.customMinutes; save(); });
  await p.click('#btn-give');
  await p.waitForSelector('#sheet-give:not(.hidden)');
  await sleep(200);
  const tiles = p.locator('#give-mins .give-min');
  check((await tiles.count()) === 4, 'в листе 4 плитки');
  const labels = await tiles.allTextContents();
  check(labels.some(x => /Своё|Custom/.test(x)), 'есть плитка «Своё»: ' + labels.map(x => x.replace(/\s+/g, ' ').trim()).join(' | '));
  check((await p.textContent('#btn-start .hold-text')).includes('15'), 'кнопка: 15 мин');
  check(!(await p.locator('#give-custom').isVisible()), 'выбор своего времени закрыт');
  await shot('01-sheet');

  await p.click('#give-mins .give-min[data-min="c"]');
  await p.waitForSelector('#give-custom:not(.hidden)');
  await sleep(200);
  const draft = await p.textContent('#give-custom-val');
  check(draft.trim() === '25', 'по умолчанию 25 минут (факт ' + draft + ')');
  check((await p.locator('#give-custom-chips button').count()) === 4, 'четыре быстрых варианта');
  await shot('02-picker');

  await p.click('#give-custom-chips button[data-min="30"]');
  await sleep(100);
  check((await p.textContent('#give-custom-val')).trim() === '30', 'чип 30 выставляет значение');
  await p.click('#give-custom-ok');
  await sleep(250);
  check(!(await p.locator('#give-custom').isVisible()), 'выбор закрылся после «Готово»');
  const customTile = await p.textContent('#give-mins .give-min[data-min="c"]');
  check(/30/.test(customTile) && /мин|min/i.test(customTile), 'плитка показывает 30 мин: ' + customTile.replace(/\s+/g, ' '));
  check(await p.locator('#give-mins .give-min[data-min="c"]').evaluate(el => el.classList.contains('sel')), 'плитка «Своё» выбрана');
  const btn = await p.textContent('#btn-start .hold-text');
  check(/30/.test(btn), 'кнопка: «Дать телефон на 30 мин» (' + btn + ')');
  const stored = await p.evaluate(() => ({ m: S.settings.minutes, c: S.settings.customMinutes }));
  check(stored.m === 30 && stored.c === 30, 'запомнено 30 мин в настройках');
  await shot('03-custom-selected');

  // пресеты не сбрасывают память своего времени
  await p.click('#give-mins .give-min[data-min="10"]');
  await sleep(100);
  check((await p.evaluate(() => S.settings.minutes)) === 10, 'можно вернуться к 10');
  await p.click('#give-mins .give-min[data-min="c"]');
  await p.waitForSelector('#give-custom:not(.hidden)');
  check((await p.textContent('#give-custom-val')).trim() === '30', 'снова открывается с последним своим временем 30');
  await p.click('#give-custom-ok');
  await sleep(150);

  // сессия берёт произвольные минуты
  await p.evaluate(() => startSession());
  await p.waitForSelector('#scr-play.active');
  const sess = await p.evaluate(() => S.active && S.active.minutes);
  check(sess === 30, 'сессия запущена на 30 минут (факт ' + sess + ')');

  check(errs.length === 0, 'нет JS ошибок' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? ('\nFAILED ' + fails) : '\nALL PASS');
})().catch(e => { console.error(e); process.exit(1); });
