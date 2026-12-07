/* v0.9.14: своё время сразу меняет плитку и кнопку «Дать телефон», без «Готово».
 *   TEST_LANG=ru BASE_URL=http://localhost:8765/ node tests/e2e-v0914.js */
const { chromium } = require('playwright-core');
const fs = require('fs');
const LANG = process.env.TEST_LANG || 'ru', ROOT = process.env.BASE_URL || 'http://localhost:8765/', PFX = LANG + '-';
const OUT = process.env.OUT_DIR || '/workspace/capybara-pet/screenshots-review/v0914/';
const SHOTS = process.env.SHOTS !== '0';
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) { fails++; process.exitCode = 1; } };

async function onboard(p, lang) {
  await p.click('#btn-welcome-next'); await p.click('#btn-how-start'); await p.click('#btn-demo'); await p.waitForSelector('#scr-name.active');
  await p.fill('#pet-name', lang === 'ru' ? 'Мандаринка' : 'Capy'); await p.click('#btn-name-next');
  await p.waitForSelector('#scr-setup.active'); await p.click('#btn-setup-next'); await p.click('#btn-whom-next');
  await p.waitForSelector('#scr-notify.active'); await p.click('#btn-notify-next');
  await p.waitForSelector('#scr-home.active'); await sleep(200);
  if (await p.locator('#how-modal').isVisible()) { await p.click('#btn-how-ok'); await sleep(100); }
}

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, locale: LANG === 'ru' ? 'ru-RU' : 'en-US', serviceWorkers: 'block' });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebGL/.test(m.text())) errs.push(m.text()); });
  const shot = async n => { if (!SHOTS) return; const f = OUT + PFX + n + '.png'; await p.screenshot({ path: f }); console.log('shot', f); };

  await p.goto(ROOT + '?hold=300'); await p.waitForSelector('#scr-welcome.active', { timeout: 20000 });
  await p.evaluate(lang => { try { const S = JSON.parse(localStorage.getItem('capy.v1') || '{}'); S.settings = Object.assign({}, S.settings, { lang }); localStorage.setItem('capy.v1', JSON.stringify(S)); } catch (e) {} }, LANG);
  await p.goto(ROOT + '?hold=300'); await p.waitForSelector('#scr-welcome.active', { timeout: 20000 });
  await onboard(p, LANG);

  // как у Рена: было выбрано 20, своё время уже 30
  await p.evaluate(() => { S.settings.minutes = 20; S.settings.customMinutes = 30; save(); });
  await p.click('#btn-give');
  await p.waitForSelector('#sheet-give:not(.hidden)');
  await sleep(200);
  check(/20/.test(await p.textContent('#btn-start .hold-text')), 'сначала кнопка на 20 мин');
  check(await p.locator('#give-mins .give-min[data-min="20"]').evaluate(el => el.classList.contains('sel')), 'плитка 20 выбрана');

  await p.click('#give-mins .give-min[data-min="c"]');
  await p.waitForSelector('#give-custom:not(.hidden)');
  await sleep(200);
  const afterOpen = await p.evaluate(() => ({
    btn: document.querySelector('#btn-start .hold-text').textContent,
    minutes: S.settings.minutes,
    customSel: document.querySelector('#give-mins .give-min[data-min="c"]').classList.contains('sel'),
    twentySel: document.querySelector('#give-mins .give-min[data-min="20"]').classList.contains('sel'),
    tile: document.querySelector('#give-mins .give-min[data-min="c"]').innerText,
    draft: document.querySelector('#give-custom-val').textContent.trim(),
  }));
  check(afterOpen.draft === '30', 'выбор открылся на 30 (факт ' + afterOpen.draft + ')');
  check(afterOpen.customSel, 'плитка «Своё» сразу выбрана');
  check(!afterOpen.twentySel, 'плитка 20 больше не выбрана');
  check(afterOpen.minutes === 30 && /30/.test(afterOpen.btn), 'кнопка сразу: 30 мин, без «Готово» (' + afterOpen.btn + ')');
  check(/30/.test(afterOpen.tile), 'плитка показывает 30: ' + afterOpen.tile.replace(/\s+/g, ' '));

  // если было 20 без сохранённого своего — дефолт 25, чип 30 тоже сразу меняет кнопку
  await p.click('#give-mins .give-min[data-min="20"]');
  await sleep(80);
  await p.evaluate(() => { S.settings.minutes = 20; delete S.settings.customMinutes; save(); });
  await p.evaluate(() => renderGiveSheet());
  await p.click('#give-mins .give-min[data-min="c"]');
  await p.waitForSelector('#give-custom:not(.hidden)');
  await sleep(120);
  const def = await p.textContent('#btn-start .hold-text');
  check(/25/.test(def), 'без сохранённого своего кнопка сразу 25 мин (' + def + ')');
  await p.click('#give-custom-chips button[data-min="30"]');
  await sleep(150);
  const live = await p.evaluate(() => ({
    btn: document.querySelector('#btn-start .hold-text').textContent,
    minutes: S.settings.minutes,
    custom: S.settings.customMinutes,
    tile: document.querySelector('#give-mins .give-min[data-min="c"]').innerText,
    customSel: document.querySelector('#give-mins .give-min[data-min="c"]').classList.contains('sel'),
    twentySel: document.querySelector('#give-mins .give-min[data-min="20"]').classList.contains('sel'),
    picker: !document.querySelector('#give-custom').classList.contains('hidden'),
  }));
  check(live.picker, 'выбор ещё открыт — «Готово» не нажимали');
  check(live.minutes === 30 && live.custom === 30, 'настройки уже 30 мин без «Готово»');
  check(/30/.test(live.btn), 'кнопка обновилась на 30 мин без «Готово» (' + live.btn + ')');
  check(/30/.test(live.tile) && live.customSel && !live.twentySel, 'плитка «Своё» 30 выбрана, 20 нет');
  await shot('01-picker-30');

  await p.evaluate(() => startSession());
  await p.waitForSelector('#scr-play.active');
  const sess = await p.evaluate(() => S.active && S.active.minutes);
  check(sess === 30, 'сессия стартовала на 30 мин, хотя «Готово» не нажимали (факт ' + sess + ')');

  check(errs.length === 0, 'нет JS ошибок' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? ('\nFAILED ' + fails) : '\nALL PASS');
})().catch(e => { console.error(e); process.exit(1); });
