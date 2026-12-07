/* v0.9.8: большая шкала прогресса над питомцем в финальной игре.
 *   TEST_LANG=ru BASE_URL=http://localhost:8765/ node tests/e2e-v098.js */
const { chromium } = require('playwright-core');
const fs = require('fs');
const H = require('./game-helpers.js');
const LANG = process.env.TEST_LANG || 'ru', ROOT = process.env.BASE_URL || 'http://localhost:8765/', PFX = LANG + '-';
const OUT = process.env.OUT_DIR || '/workspace/capybara-pet/screenshots-review/v098/';
const SHOTS = process.env.SHOTS !== '0';
const sleep = H.sleep;
fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) { fails++; process.exitCode = 1; } };

function overlap(a, b) {
  if (!a || !b || a.w < 4 || a.h < 4 || b.w < 4 || b.h < 4) return false;
  return !(a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y);
}
const box = r => r && ({ x: r.x, y: r.y, w: r.width, h: r.height, bottom: r.y + r.height, top: r.y });

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, locale: LANG === 'ru' ? 'ru-RU' : 'en-US', serviceWorkers: 'block' });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebGL/.test(m.text())) errs.push(m.text()); });
  const shot = async n => { if (!SHOTS) return; const f = OUT + PFX + n + '.png'; await p.screenshot({ path: f }); console.log('shot', f); };
  const open = id => p.evaluate(id => { show('scr-home'); if (!S.active) startSession({ test: true }); S.active.game = id; S.active.gameDone = false; S.active.phase = 'mission'; save(); openMission(true); }, id);
  const geom = () => p.evaluate(() => {
    const rect = sel => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, bottom: r.bottom, top: r.top }; };
    const bub = document.querySelector('#pet-mission-host .bubble');
    const bubOn = bub && bub.classList.contains('show') && getComputedStyle(bub).opacity !== '0';
    return {
      vw: innerWidth, vh: innerHeight,
      progress: rect('#game-progress'),
      track: rect('#game-progress .game-bar-track'),
      fill: rect('#game-bar-fill'),
      star: rect('#game-bar-star'),
      pet: rect('#game-pet'),
      bubble: bubOn ? rect('#pet-mission-host .bubble') : null,
      dots: document.querySelectorAll('.game-dots, #game-dots').length,
      done: !!(document.querySelector('#game-progress') && document.querySelector('#game-progress').classList.contains('is-done')),
      steps: Number((document.querySelector('#game-progress') || {}).getAttribute?.('aria-valuenow') || 0),
    };
  });
  const checkBar = async (label, stepsExpect, { done } = {}) => {
    const g = await geom();
    check(g.dots === 0, label + ': старых точек нет');
    check(!!g.progress && !!g.track && !!g.star, label + ': шкала и звёздочка на месте');
    check(g.track.h >= 22 && g.track.h <= 30, label + ': высота дорожки ' + (g.track && g.track.h) + 'px');
    const frac = g.progress.w / g.vw;
    check(frac >= 0.68 && frac <= 0.86, label + ': ширина шкалы ' + Math.round(frac * 100) + '% экрана');
    check(g.progress.bottom <= g.pet.top + 2, label + ': шкала над питомцем (bar.bottom=' + Math.round(g.progress.bottom) + ', pet.top=' + Math.round(g.pet.top) + ')');
    if (g.bubble) check(!overlap(g.progress, g.bubble) && !overlap(g.track, g.bubble), label + ': облачко не пересекается со шкалой');
    check(g.steps === stepsExpect, label + ': шагов ' + g.steps);
    const fillFrac = g.track.w ? g.fill.w / g.track.w : 0;
    const expect = stepsExpect / 5;
    check(Math.abs(fillFrac - expect) < 0.12, label + ': заполнение ' + Math.round(fillFrac * 100) + '% (ожидали ' + Math.round(expect * 100) + '%)');
    if (done) check(g.done, label + ': шкала в состоянии завершения');
    return g;
  };

  await p.goto(ROOT + '?hold=300&speed=60'); await p.waitForSelector('#scr-welcome.active', { timeout: 20000 });
  await p.click('#btn-welcome-next'); await p.click('#btn-how-start'); await p.click('#btn-demo'); await p.waitForSelector('#scr-name.active'); await p.fill('#pet-name', LANG === 'ru' ? 'Капа' : 'Capy'); await p.click('#btn-name-next');
  await p.waitForSelector('#scr-setup.active'); await p.click('#btn-setup-next'); await p.click('#btn-whom-next'); await p.waitForSelector('#scr-notify.active'); await p.click('#btn-notify-next'); await p.waitForSelector('#scr-home.active');
  await sleep(300); if (await p.locator('#how-modal').isVisible()) { await p.click('#btn-how-ok'); await sleep(150); }

  // --- купание, 390×844, 3 из 5, затем полностью ---
  await open('bath'); await p.waitForSelector('#scr-mission.active'); await sleep(600);
  await p.click('#btn-game-start'); await sleep(700);
  for (let i = 0; i < 3; i++) await H.playStep(p, 'bath', i);
  await sleep(700);
  await checkBar('bath 390 частичная', 3);
  await shot('01-bath-390-partial');
  for (let i = 3; i < 5; i++) await H.playStep(p, 'bath', i);
  await sleep(700);
  await checkBar('bath 390 полная', 5, { done: true });
  await shot('02-bath-390-full');

  // --- кормление, 430×932 ---
  await p.setViewportSize({ width: 430, height: 932 });
  await open('feed'); await p.waitForSelector('#scr-mission.active'); await sleep(600);
  await p.click('#btn-game-start'); await sleep(700);
  for (let i = 0; i < 2; i++) await H.playStep(p, 'feed', i);
  await sleep(700);
  await checkBar('feed 430 частичная', 2);
  await shot('03-feed-430-partial');
  for (let i = 2; i < 5; i++) await H.playStep(p, 'feed', i);
  await sleep(700);
  await checkBar('feed 430 полная', 5, { done: true });
  await shot('04-feed-430-full');

  check(errs.length === 0, 'нет JS ошибок' + (errs.length ? ': ' + errs.slice(0, 3).join(' || ') : ''));
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
})().catch(e => { console.error(e); process.exit(1); });
