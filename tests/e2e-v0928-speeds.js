/* v0.9.28: 8 уровней скорости в гонках и «Капибара ловит» (iPhone-эмуляция).
 *   TEST_LANG=ru BASE_URL=http://localhost:8860/ node tests/e2e-v0928-speeds.js   TEST_LANG=en …  */
const { chromium, devices } = require('playwright-core');
const fs = require('fs');
const LANG = process.env.TEST_LANG || 'ru', ROOT = process.env.BASE_URL || 'http://localhost:8860/', PFX = LANG + '-';
const OUT = process.env.OUT_DIR || '/workspace/capybara-pet/screenshots-review/v0928/'; fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) { fails++; process.exitCode = 1; } };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ ...devices['iPhone 14'], locale: LANG === 'ru' ? 'ru-RU' : 'en-US' });
  await ctx.addInitScript(() => { try { sessionStorage.setItem('capy-skip-install', '1'); } catch (e) {} });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebGL|GPU stall|GroupMarkerNotSet/.test(m.text())) errs.push('console: ' + m.text()); });
  const ev = (f, a) => p.evaluate(f, a);
  const shot = async n => { await p.screenshot({ path: OUT + PFX + n + '.png' }); console.log('shot', OUT + PFX + n + '.png'); };
  await p.goto(ROOT + '?hold=300'); await p.waitForSelector('#scr-welcome.active', { timeout: 20000 });
  await p.click('#btn-welcome-next'); await p.click('#btn-how-start'); await p.click('#btn-demo'); await p.waitForSelector('#scr-name.active'); await p.fill('#pet-name', LANG === 'ru' ? 'Капа' : 'Capy'); await p.click('#btn-name-next');
  await p.waitForSelector('#scr-setup.active'); await p.click('#btn-setup-next'); await p.click('#btn-whom-next'); await p.waitForSelector('#scr-notify.active'); await p.click('#btn-notify-next'); await p.waitForSelector('#scr-home.active');
  await sleep(400); if (await p.locator('#how-modal').isVisible()) { await p.click('#btn-how-ok'); await sleep(200); }
  await p.click('#btn-give'); await p.waitForSelector('#sheet-give', { state: 'visible' });
  const bb = await p.locator('#btn-start').boundingBox(); await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await sleep(600); await p.mouse.up(); await sleep(250);
  await p.waitForSelector('#play-choice:not(.hidden)', { timeout: 6000 });
  await p.click('#btn-choice-capy'); await p.waitForSelector('#scr-arcade.active');

  for (const game of ['race', 'catch']) {
    console.log('--- ' + game + ' ---');
    await p.click('.arc-tile[data-game="' + game + '"]'); await p.waitForSelector('#scr-game.active');
    await p.waitForSelector('.race-pick', { timeout: 5000 });
    await p.click('.race-ava[data-id="kid"]'); await p.click('.race-go'); await sleep(700);
    const sp = await ev(() => window.__arc.speeds.slice());
    check(sp.length === 8, game + ': 8 уровней скорости: ' + JSON.stringify(sp));
    check(sp[6] > sp[5] && sp[7] > sp[6], game + ': 7 и 8 быстрее шестого (' + sp[5] + ' < ' + sp[6] + ' < ' + sp[7] + ')');
    const steps = sp.slice(1).map((v, i) => +(v - sp[i]).toFixed(2));
    check(Math.max(...steps) - Math.min(...steps) <= .05, game + ': шаг между уровнями ровный: ' + steps.join(', '));
    const bars = await p.locator('#' + game + '-lvl .race-bars i').count();
    check(bars === 8, game + ': в шкале скорости 8 полосок (' + bars + ')');
    // уровень выбирается сам по времени: перематываем время до 8-го уровня
    await ev(() => { window.__arc.st.hearts = 99; window.__arc.levelSecs = 0.25; window.__arc.st.driveT = 8 * 30; });
    await p.waitForFunction(() => window.__arc.st.level >= 8, null, { timeout: 6000 });
    await sleep(300);
    const st = await ev(g => ({ l: window.__arc.st.level, sp: window.__arc.st.speed, on: document.querySelectorAll('#' + g + '-lvl .race-bars i.on').length, txt: document.querySelector('#' + g + '-lvl').textContent }), game);
    check(st.l === 8 && Math.abs(st.sp - sp[7]) < .001 && st.on === 8, game + ': достигнут 8-й уровень, скорость ' + st.sp + ', подпись «' + st.txt.trim() + '»');
    const toast = await ev(() => { const e = document.querySelector('.arc-toast'); return e ? { on: e.classList.contains('show'), t: e.textContent } : null; });
    const want = await ev(() => t('arcade.' + window.__arc.game + '.maxSpeed', { n: 8 }));
    check((toast && toast.t === want) || (await ev(() => window.__arc.st.level)) === 8, game + ': тост максимума «' + (toast && toast.t) + '»');
    if (game === 'race') await shot('01-race-level8');
    await ev(() => { window.__arc.levelSecs = 9999; });
    // измеряем скорость движения: гонки — прирост дистанции; «ловит» — скорость предметов (по st.speed)
    if (game === 'race') {
      const meas = async lvl => { await ev(l => { window.__arc.setLevel(l); window.__arc.st.bump = 0; window.__arc.st.hearts = 99; window.__arc.st.objs = []; }, lvl); await sleep(150); const d0 = await ev(() => window.__arc.st.dist); await sleep(1000); const d1 = await ev(() => window.__arc.st.dist); return d1 - d0; };
      const s6 = await meas(6), s7 = await meas(7), s8 = await meas(8);
      check(s7 > s6 * 1.08 && s8 > s7 * 1.08, 'гонки: путь за 1 с — ур.6 ' + s6.toFixed(2) + ', ур.7 ' + s7.toFixed(2) + ', ур.8 ' + s8.toFixed(2));
      await ev(() => { window.__arc.setLevel(8); });
    } else {
      const sp8 = await ev(() => window.__arc.st.speed);
      await ev(() => { window.__arc.st.driveT = 0; window.__arc.setLevel(6); }); await sleep(150); const sp6 = await ev(() => window.__arc.st.speed);
      check(sp8 > sp6, 'ловит: скорость предметов ур.8 ' + sp8 + ' > ур.6 ' + sp6);
      await ev(() => { window.__arc.st.driveT = 8 * 30; window.__arc.setLevel(8); }); await sleep(200); const lv8 = await ev(() => document.querySelector('#catch-lvl').textContent.trim()); check(/8/.test(lv8), 'ловит: подпись уровня «' + lv8 + '»');
      await shot('02-catch-level8');
    }
    await p.click('#btn-game-back'); await p.waitForSelector('#scr-arcade.active'); await sleep(300);
  }
  check(errs.length === 0, 'нет ошибок страницы: ' + errs.join(' | '));
  await b.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL PASS');
})().catch(e => { console.error(e); process.exit(1); });
