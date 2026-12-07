/* v0.9.22: подсказка «держите дольше» сразу под верхней панелью, ниже safe-area (~47px).
 *   TEST_LANG=ru BASE_URL=http://localhost:8765/ node tests/e2e-v0922.js
 *   TEST_LANG=en BASE_URL=http://localhost:8765/ node tests/e2e-v0922.js */
const { chromium } = require('playwright-core');
const fs = require('fs');
const LANG = process.env.TEST_LANG || 'ru', ROOT = process.env.BASE_URL || 'http://localhost:8765/', PFX = LANG + '-';
const OUT = process.env.OUT_DIR || '/workspace/capybara-pet/screenshots-review/v0922/';
const SHOTS = process.env.SHOTS !== '0';
const SAFE_TOP = 47;
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) { fails++; process.exitCode = 1; } };

const overlap = (a, b, pad = 0) => a && b && a.x < b.x + b.width - pad && a.x + a.width > b.x + pad && a.y < b.y + b.height - pad && a.y + a.height > b.y + pad;

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: false, locale: LANG === 'ru' ? 'ru-RU' : 'en-US', serviceWorkers: 'block' });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebGL|GPU stall|GroupMarkerNotSet/.test(m.text())) errs.push('console: ' + m.text()); });
  const T = (k, v) => p.evaluate(([k, v]) => t(k, v), [k, v]);
  const shot = async n => { if (!SHOTS) return; const f = OUT + PFX + n + '.png'; await p.screenshot({ path: f }); console.log('shot', f); };
  const vis = s => p.locator(s).isVisible();
  const shortHold = async sel => {
    const bb = await p.locator(sel).boundingBox();
    await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await p.mouse.down();
    await sleep(180);
    await p.mouse.up();
    await p.waitForSelector('#toast:not(.hidden)', { timeout: 2000 });
  };
  const boxes = async () => p.evaluate(() => {
    const box = el => {
      if (!el || el.classList.contains('hidden') || getComputedStyle(el).display === 'none') return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height, top: r.top, bottom: r.bottom, left: r.left, right: r.right };
    };
    const toast = document.querySelector('#toast');
    const cs = toast ? getComputedStyle(toast) : null;
    return {
      toast: box(toast),
      cls: toast ? [...toast.classList].join(' ') : '',
      text: toast ? toast.textContent : '',
      filter: cs ? (cs.filter + '|' + cs.webkitFilter + '|' + cs.backdropFilter + '|' + cs.opacity) : '',
      star: box(document.querySelector('#btn-open-jar')),
      gear: box(document.querySelector('#btn-open-parent')),
      bar: box(document.querySelector('#scr-home .home-top, #scr-home .topbar')),
      give: box(document.querySelector('#btn-give')),
      house: box(document.querySelector('#scr-home .house, #house')),
      start: box(document.querySelector('#btn-start')),
      sheet: !document.querySelector('#sheet-give')?.classList.contains('hidden')
    };
  });

  await p.goto(ROOT + '?hold=300'); await p.waitForSelector('#scr-welcome.active', { timeout: 20000 });
  await p.addStyleTag({ content: '.topbar,.session-top,.game-top{padding-top:' + SAFE_TOP + 'px !important}' });
  await p.click('#btn-welcome-next'); await p.click('#btn-how-start'); await p.click('#btn-demo');
  await p.waitForSelector('#scr-name.active'); await p.fill('#pet-name', LANG === 'ru' ? 'Капа' : 'Capy'); await p.click('#btn-name-next');
  await p.waitForSelector('#scr-setup.active'); await p.click('#btn-setup-next'); await p.click('#btn-whom-next');
  await p.waitForSelector('#scr-notify.active'); await p.click('#btn-notify-next'); await p.waitForSelector('#scr-home.active');
  await sleep(400); if (await vis('#how-modal')) { await p.click('#btn-how-ok'); await sleep(200); }

  const holdText = await T('toast.holdLonger');
  await shortHold('#btn-open-parent');
  await sleep(80);
  let m = await boxes();
  check(m.text === holdText, 'текст подсказки: ' + JSON.stringify(m.text));
  check(m.cls.includes('toast-top') && !m.cls.includes('hidden'), 'класс toast-top: ' + m.cls);
  check(m.toast && m.star && m.gear && m.bar, 'есть тост, звезда, шестерёнка и панель');
  if (m.toast && m.star && m.gear && m.bar) {
    const under = Math.max(m.star.bottom, m.gear.bottom, m.bar.bottom);
    check(m.toast.top >= under + 6, 'тост ниже панели: toastTop=' + m.toast.top.toFixed(1) + ' barBottom=' + under.toFixed(1));
    check(m.toast.top >= SAFE_TOP, 'тост ниже simulated safe-area ' + SAFE_TOP + ': y=' + m.toast.top.toFixed(1));
    check(m.star.top >= SAFE_TOP - 1, 'кнопки тоже ниже safe-area: starTop=' + m.star.top.toFixed(1));
    const mid = 390 / 2;
    const tMid = m.toast.left + m.toast.width / 2;
    check(Math.abs(tMid - mid) <= 8, 'тост по центру: mid=' + tMid.toFixed(1));
    check(!overlap(m.toast, m.star, 1), 'тост не перекрывает звезду');
    check(!overlap(m.toast, m.gear, 1), 'тост не перекрывает шестерёнку');
    check(m.toast.bottom < 260, 'тост не уходит слишком низко к домику: bottom=' + m.toast.bottom.toFixed(1));
  }
  if (m.toast && m.house) check(!overlap(m.toast, m.house, 1), 'тост не перекрывает домик');
  check(m.give && m.toast && !overlap(m.toast, m.give, 1), 'тост не перекрывает «Дать телефон»');
  const filt = (m.filter || '').toLowerCase();
  check(!/blur|opacity:\s*0/.test(filt) && /(?:^|\|)1(?:\||$)/.test(m.filter.replace(/\s/g, '')), 'нет размытия на тосте: ' + m.filter);
  await shot('01-gear-hold-hint');

  await p.click('#btn-give');
  await p.waitForSelector('#sheet-give:not(.hidden)');
  await sleep(200);
  await shortHold('#btn-start');
  await sleep(80);
  m = await boxes();
  check(m.sheet && m.start && m.toast, 'лист и кнопка старта на месте');
  check(m.cls.includes('toast-above') && !m.cls.includes('hidden'), 'класс toast-above: ' + m.cls);
  check(m.text === holdText, 'текст подсказки у нижней кнопки');
  if (m.toast && m.start) {
    check(m.toast.bottom <= m.start.y + 1, 'тост над кнопкой старта, не поверх: toastBottom=' + m.toast.bottom.toFixed(1) + ' startTop=' + m.start.y.toFixed(1));
    check(!overlap(m.toast, m.start, 1), 'тост не перекрывает кнопку удержания в листе');
  }
  await shot('02-start-hold-hint');

  check(!errs.length, 'нет ошибок страницы: ' + errs.join(' | '));
  await b.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL PASS');
})().catch(e => { console.error(e); process.exit(1); });
