/* v0.9.2: гонки — руль наклоном по умолчанию, калибровка, запасной тап.
 * Мобильный экран iPhone (390×844). Запуск:
 *   TEST_LANG=ru BASE_URL=http://localhost:8765/ node tests/e2e-race-tilt.js */
const { chromium } = require('playwright-core');
const fs = require('fs');
const OUT = '/workspace/capybara-pet/screenshots-review/v092/';
const LANG = process.env.TEST_LANG || 'ru', ROOT = process.env.BASE_URL || 'http://localhost:8765/', PFX = LANG + '-';
const SHOTS = process.env.SHOTS !== '0';
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) { fails++; process.exitCode = 1; } };

async function onboard(p, hold) {
  await p.goto(ROOT + '?hold=300'); await p.waitForSelector('#scr-welcome.active', { timeout: 20000 });
  await p.click('#btn-welcome-next'); await p.click('#btn-how-start'); await p.click('#btn-demo'); await p.waitForSelector('#scr-name.active'); await p.fill('#pet-name', LANG === 'ru' ? 'Капа' : 'Capy'); await p.click('#btn-name-next');
  await p.waitForSelector('#scr-setup.active'); await p.click('#btn-setup-next'); await p.click('#btn-whom-next'); await p.waitForSelector('#scr-notify.active'); await p.click('#btn-notify-next'); await p.waitForSelector('#scr-home.active');
  await sleep(300); if (await p.locator('#how-modal').isVisible()) { await p.click('#btn-how-ok'); await sleep(150); }
  await p.click('#btn-give'); await p.waitForSelector('#sheet-give', { state: 'visible' });
  const bb = await p.locator('#btn-start').boundingBox(); await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await sleep(hold || 600); await p.mouse.up();
  await p.waitForSelector('#play-choice:not(.hidden)', { timeout: 6000 });
  await p.click('#btn-choice-capy'); await p.waitForSelector('#scr-arcade.active');
  await p.click('.arc-tile[data-game="race"]'); await p.waitForSelector('.race-pick .race-go', { timeout: 5000 });
}

function fireOrient(p, gamma, beta = 60, n = 1) {
  return p.evaluate(async ({ gamma, beta, n }) => {
    for (let i = 0; i < n; i++) {
      const e = new Event('deviceorientation');
      e.alpha = 0; e.beta = beta; e.gamma = gamma; e.absolute = false;
      window.dispatchEvent(e);
    }
  }, { gamma, beta, n });
}

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const errsOf = p => { const errs = []; p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebGL|GPU stall|GroupMarkerNotSet/.test(m.text())) errs.push('console: ' + m.text()); }); return errs; };

  // ---------- 1) разрешение дано, датчик работает ----------
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: false, locale: LANG === 'ru' ? 'ru-RU' : 'en-US' });
  await ctx.addInitScript(() => {
    window.__spoken = []; if (window.speechSynthesis) speechSynthesis.speak = u => { window.__spoken.push(u.text); };
    window.__permCalls = 0; window.__orientPerm = 'granted';
    if (typeof DeviceOrientationEvent === 'undefined') {
      window.DeviceOrientationEvent = class extends Event {
        constructor(type, init = {}) { super(type); this.alpha = init.alpha ?? null; this.beta = init.beta ?? null; this.gamma = init.gamma ?? null; this.absolute = !!init.absolute; }
      };
    }
    DeviceOrientationEvent.requestPermission = () => { window.__permCalls++; return Promise.resolve(window.__orientPerm); };
  });
  const p = await ctx.newPage(); const errs = errsOf(p);
  const T = (k, v) => p.evaluate(([k, v]) => t(k, v), [k, v]);
  const shot = async n => { if (!SHOTS) return; await p.screenshot({ path: OUT + PFX + n + '.png' }); console.log('shot', OUT + PFX + n + '.png'); };
  const arc = f => p.evaluate(f);

  await onboard(p);
  check(!(await p.locator('.race-tilt').count()), 'на выборе игрока нет кнопки «Наклон»');
  await p.click('.race-ava[data-id="kid"]'); await p.click('.race-go');
  await p.waitForFunction(() => window.__arc && window.__arc.st && window.__arc.st.phase === 'run', null, { timeout: 5000 });
  check((await arc(() => window.__permCalls)) >= 1, 'разрешение запросили по кнопке «Поехали!»');
  await fireOrient(p, 0, 60, 6); await sleep(120);
  const ready = await arc(() => ({ tilt: window.__arc.st.tilt, tap: window.__arc.st.tap, cal: window.__arc.st.cal.ready, g0: +window.__arc.st.cal.g0.toFixed(2), target: window.__arc.st.target, flat: !document.querySelector('.race-flat').classList.contains('hidden') }));
  check(ready.tilt && !ready.tap && ready.cal, 'наклон включён, тап выключен, нейтраль записана (g0=' + ready.g0 + ')');
  check(Math.abs(ready.g0) < 0.5, 'нейтраль около текущего положения (0°)');
  check(ready.flat, 'видна кнопка «Ровно»');
  const hint = await T('arcade.race.hintTilt');
  const toast = await arc(() => { const b = document.querySelector('.arc-toast'); return b && b.classList.contains('show') && b.textContent; });
  check(toast === hint, 'тост: «' + toast + '»');
  check(!(await p.locator('.race-tilt').isVisible()), 'переключателя «Наклон» нет и во время заезда');

  // мёртвая зона
  await fireOrient(p, 4, 60, 2); await sleep(50);
  check(Math.abs(await arc(() => window.__arc.st.target)) < 0.01, 'наклон 4° в мёртвой зоне — остаёмся в центре');

  // полный уход вправо
  await fireOrient(p, 22, 60, 3); await sleep(80);
  check((await arc(() => window.__arc.st.target)) === 1, 'наклон ~22° — правая полоса');
  await sleep(400); await shot('01-tilt-steer');

  // тап не рулит, когда работает наклон
  const box = await p.locator('#arc-host').boundingBox();
  await p.mouse.click(box.x + box.width * .15, box.y + box.height * .6); await sleep(80);
  check((await arc(() => window.__arc.st.target)) === 1, 'тап не перехватывает руль, пока работает наклон');

  // «Ровно» в текущем положении (22°)
  await p.click('.race-flat'); await sleep(200);
  check(Math.abs(await arc(() => window.__arc.st.target)) < 0.01, 'после «Ровно» цель — центр');
  check(Math.abs(await arc(() => window.__arc.st.cal.g0 - 22)) < 0.5, 'новая нейтраль ≈ 22°');
  await fireOrient(p, 22, 60, 2); await sleep(50);
  check(Math.abs(await arc(() => window.__arc.st.target)) < 0.01, 'тот же наклон после калибровки — центр');
  await fireOrient(p, 44, 60, 3); await sleep(80);
  check((await arc(() => window.__arc.st.target)) === 1, 'наклон на 22° от новой нейтрали — снова правая полоса');
  await shot('02-recenter');

  // оси портрет/альбом
  const axes = await arc(() => ({
    p: window.__arc.tiltAxis({ beta: 10, gamma: 15 }, 0),
    l90: window.__arc.tiltAxis({ beta: 15, gamma: 0 }, 90),
    l270: window.__arc.tiltAxis({ beta: 15, gamma: 0 }, 270),
    up: window.__arc.tiltAxis({ beta: 0, gamma: 15 }, 180),
  }));
  check(axes.p === 15 && axes.l90 === 15 && axes.l270 === -15 && axes.up === -15, 'ось наклона верна в портрете и альбоме: ' + JSON.stringify(axes));

  // разрешение запоминается
  check((await arc(() => S.race.tiltPerm)) === 'granted', 'разрешение сохранено как granted');

  // уровни/сердца на месте
  check((await arc(() => window.__arc.st.hearts)) === 3 && (await arc(() => window.__arc.st.level)) === 1, 'сердца и уровень не тронуты');
  check(errs.length === 0, 'нет ошибок JS (наклон)' + (errs.length ? ': ' + errs.slice(0, 3).join(' || ') : ''));
  await ctx.close();

  // ---------- 2) разрешение отказано — запасной тап ----------
  const ctx2 = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: false, locale: LANG === 'ru' ? 'ru-RU' : 'en-US' });
  await ctx2.addInitScript(() => {
    window.__spoken = []; if (window.speechSynthesis) speechSynthesis.speak = u => { window.__spoken.push(u.text); };
    window.__permCalls = 0; window.__orientPerm = 'denied';
    if (typeof DeviceOrientationEvent === 'undefined') {
      window.DeviceOrientationEvent = class extends Event { constructor(type, init = {}) { super(type); } };
    }
    DeviceOrientationEvent.requestPermission = () => { window.__permCalls++; return Promise.resolve(window.__orientPerm); };
  });
  const p2 = await ctx2.newPage(); const errs2 = errsOf(p2);
  const arc2 = f => p2.evaluate(f);
  const T2 = (k, v) => p2.evaluate(([k, v]) => t(k, v), [k, v]);
  await onboard(p2);
  await p2.click('.race-go');
  await p2.waitForFunction(() => window.__arc && window.__arc.st && window.__arc.st.phase === 'run' && window.__arc.st.tap, null, { timeout: 5000 });
  const fb = await arc2(() => ({ tap: window.__arc.st.tap, tilt: window.__arc.st.tilt, perm: S.race.tiltPerm, calls: window.__permCalls, toast: (document.querySelector('.arc-toast.show') || {}).textContent, flat: document.querySelector('.race-flat') && !document.querySelector('.race-flat').classList.contains('hidden') }));
  check(fb.tap && !fb.tilt, 'после отказа — управление пальцем');
  check(fb.perm === 'denied' && fb.calls === 1, 'отказ запомнили, запрос был один раз');
  check(fb.toast === (await T2('arcade.race.hintTap')), 'тост про пальцы: «' + fb.toast + '»');
  check(!fb.flat, 'кнопки «Ровно» нет в запасном режиме');
  const box2 = await p2.locator('#arc-host').boundingBox();
  const lane0 = await arc2(() => window.__arc.st.target);
  await p2.mouse.click(box2.x + box2.width * .85, box2.y + box2.height * .6); await sleep(200);
  const lane1 = await arc2(() => window.__arc.st.target);
  check(lane1 === lane0 + 1, 'тап справа рулит вправо (' + lane0 + ' → ' + lane1 + ')');
  await sleep(300); await p2.screenshot({ path: SHOTS ? OUT + PFX + '03-fallback.png' : '/tmp/fb.png' });
  if (SHOTS) console.log('shot', OUT + PFX + '03-fallback.png');

  // после перезагрузки повторно не спрашиваем
  await p2.reload(); await p2.waitForSelector('#scr-arcade.active', { timeout: 8000 });
  await p2.click('.arc-tile[data-game="race"]'); await p2.waitForSelector('.race-go');
  await p2.click('.race-go');
  await p2.waitForFunction(() => window.__arc && window.__arc.st && window.__arc.st.phase === 'run', null, { timeout: 5000 });
  const again = await arc2(() => ({ calls: window.__permCalls, tap: window.__arc.st.tap, perm: S.race.tiltPerm }));
  check(again.perm === 'denied' && again.calls === 0 && again.tap, 'после перезагрузки отказ помним и диалог больше не показываем');
  check(errs2.length === 0, 'нет ошибок JS (отказ)' + (errs2.length ? ': ' + errs2.slice(0, 3).join(' || ') : ''));

  await ctx2.close();
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
})().catch(e => { console.error(e); process.exit(1); });
