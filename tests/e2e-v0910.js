/* v0.9.10: «Капибара ловит» — корзинка вверх/вниз касанием, без наклона, фрукт залетает в корзину.
 *   TEST_LANG=ru BASE_URL=http://localhost:8765/ node tests/e2e-v0910.js */
const { chromium } = require('playwright-core');
const fs = require('fs');
const LANG = process.env.TEST_LANG || 'ru', ROOT = process.env.BASE_URL || 'http://localhost:8765/', PFX = LANG + '-';
const OUT = process.env.OUT_DIR || '/workspace/capybara-pet/screenshots-review/v0910/';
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
  const arc = f => p.evaluate(f);
  const waitArc = () => p.waitForFunction(() => window.__arc && window.__arc.game === 'catch', null, { timeout: 8000 });

  await p.goto(ROOT + '?hold=300'); await p.waitForSelector('#scr-welcome.active', { timeout: 20000 });
  await p.click('#btn-welcome-next'); await p.click('#btn-how-start'); await p.click('#btn-demo'); await p.waitForSelector('#scr-name.active'); await p.fill('#pet-name', LANG === 'ru' ? 'Мандаринка' : 'Capy'); await p.click('#btn-name-next');
  await p.waitForSelector('#scr-setup.active'); await p.click('#btn-setup-next'); await p.click('#btn-whom-next'); await p.waitForSelector('#scr-notify.active'); await p.click('#btn-notify-next');
  await p.waitForSelector('#scr-home.active'); await sleep(300);
  if (await p.locator('#how-modal').isVisible()) { await p.click('#btn-how-ok'); await sleep(150); }

  const toySrc = await p.evaluate(async () => {
    const im = new Image(); im.crossOrigin = 'anonymous';
    await new Promise((ok, no) => { im.onload = ok; im.onerror = no; im.src = 'capybara-plush.png'; });
    const cv = document.createElement('canvas'); cv.width = cv.height = 512; const g = cv.getContext('2d');
    g.drawImage(im, 0, 0, 512, 512);
    g.fillStyle = '#E85D2A';
    g.beginPath(); g.ellipse(256, 340, 150, 28, 0, 0, 7); g.fill();
    g.fillStyle = '#2B4C7E';
    g.beginPath(); g.ellipse(183, 160, 38, 28, -.15, 0, 7); g.ellipse(317, 161, 38, 28, .15, 0, 7); g.fill();
    g.strokeStyle = '#2B4C7E'; g.lineWidth = 8; g.beginPath(); g.moveTo(221, 160); g.lineTo(279, 161); g.stroke();
    const img = cv.toDataURL('image/png');
    const name = S.pet.name;
    S.pet = Object.assign({}, S.pet, { img, kind: 'look', restyled: true, lookId: 'test-look', name });
    S.looks = (S.looks || []).concat([{ id: 'test-look', pet: Object.assign({}, S.pet), at: Date.now() }]);
    save();
    return img;
  });
  check(!!toySrc && toySrc.startsWith('data:image/png'), 'подставили образ игрушки ребёнка');

  await p.evaluate(() => { S.settings.minutes = 20; startSession(); });
  await p.waitForSelector('#scr-play.active');
  await p.evaluate(() => { if (typeof openArcade === 'function') openArcade(); });
  await p.waitForSelector('#scr-arcade.active');
  await p.click('.arc-tile[data-game="catch"]');
  await p.waitForSelector('#scr-game.active');
  await waitArc();
  await p.waitForSelector('.race-pick .race-go', { timeout: 5000 });
  await p.click('.race-ava[data-id="kid"]');
  await p.click('.race-go');
  await p.waitForFunction(() => window.__arc && window.__arc.st && window.__arc.st.phase === 'run', null, { timeout: 5000 });
  await sleep(250);

  const noTilt = await arc(() => ({
    tilt: !!window.__arc.st.tilt,
    rec: !!document.querySelector('#arc-host .race-flat:not(.hidden)'),
    hint: (document.querySelector('#arc-host .arc-toast') || {}).textContent || '',
    listeners: !window.__arc.st.cal && window.__arc.st.tilt !== true
  }));
  check(!noTilt.tilt, 'наклон в этой игре выключен (st.tilt)');
  check(!noTilt.rec, 'нет кнопки «Ровно» от датчика наклона');
  const hintLow = (noTilt.hint || '').toLowerCase();
  check(!/наклон|tilt the phone|tilt the/.test(hintLow), 'подсказка без наклона: ' + noTilt.hint);

  const hero = await arc(() => ({ src: window.__arc.heroSrc(), ready: window.__arc.petReady(), pet: S.pet.img, kind: S.pet.kind }));
  check(hero.kind === 'look' && hero.src === hero.pet && hero.ready, 'ловит игрушка ребёнка');

  // очистить подсказку и случайные фрукты, чтобы кадры были чистыми
  await arc(() => { window.__arc.st.items = []; window.__arc.st.spawn = 30; const t = document.querySelector('#arc-host .arc-toast'); if (t) t.classList.remove('show'); });

  await p.click('.catch-pad.tl');
  await sleep(450);
  const tl = await arc(() => window.__arc.basketPos());
  check(tl.want === 0, 'кнопка верх-лево: want=0 (факт ' + tl.want + ')');
  await shot('01-basket-tl');

  await p.click('.catch-pad.br');
  await sleep(450);
  const br = await arc(() => window.__arc.basketPos());
  check(br.want === 3, 'кнопка низ-право: want=3 (факт ' + br.want + ')');
  check(br.bx > tl.bx + 40, 'корзинка уехала вправо: ' + Math.round(tl.bx) + ' → ' + Math.round(br.bx));
  check(br.by > tl.by + 40, 'корзинка уехала вниз: ' + Math.round(tl.by) + ' → ' + Math.round(br.by));
  check(br.cy > tl.cy + 30, 'игрушка тоже опустилась: ' + Math.round(tl.cy) + ' → ' + Math.round(br.cy));
  await shot('02-basket-br');

  // тап по четвертям холста, не по кнопкам
  const box = await p.locator('.arc-cv').boundingBox();
  await p.mouse.click(box.x + box.width * 0.28, box.y + box.height * 0.42);
  await sleep(450);
  const qtl = await arc(() => window.__arc.basketPos());
  check(qtl.want === 0, 'тап по верхней левой четверти: want=0 (факт ' + qtl.want + ')');
  check(qtl.by < br.by - 40, 'после тапа вверх корзинка выше, чем справа внизу: ' + Math.round(qtl.by) + ' vs ' + Math.round(br.by));

  await p.mouse.click(box.x + box.width * 0.72, box.y + box.height * 0.70);
  await sleep(450);
  const qbr = await arc(() => window.__arc.basketPos());
  check(qbr.want === 3, 'тап по нижней правой четверти: want=3 (факт ' + qbr.want + ')');
  check(qbr.bx > qtl.bx + 40 && qbr.by > qtl.by + 40, 'тап по четверти сдвигает корзинку по x и по y');

  // визуальный залёт фрукта в корзину (верх-лево)
  await arc(() => {
    window.__arc.st.items = [];
    window.__arc.snapPos(0);
    window.__arc.st.spawn = 30;
    const it = window.__arc.spawn('carrot', 0);
    it.u = 0.86;
    window.__arc.st.speed = 0.55;
    const t = document.querySelector('#arc-host .arc-toast'); if (t) t.classList.remove('show');
  });
  await p.waitForFunction(() => {
    const items = window.__arc && window.__arc.st && window.__arc.st.items;
    if (!items) return false;
    return items.some(it => it.phase === 'in' && it.fly > 0.35 && it.fly < 0.95) || (window.__arc.st.fruits >= 1);
  }, null, { timeout: 4000 });
  const mid = await arc(() => {
    const it = (window.__arc.st.items || []).find(x => x.phase === 'in') || (window.__arc.st.items || [])[0];
    const b = window.__arc.basketPos();
    return { fruits: window.__arc.st.fruits, phase: it && it.phase, fly: it && it.fly, fx: it && it.fx, fy: it && it.fy, bx: b.bx, by: b.by };
  });
  await shot('03-fruit-in-basket');
  // ждём, пока ловля засчитается, если кадр был в полёте
  if (mid.fruits < 1) {
    await p.waitForFunction(() => window.__arc.st.fruits >= 1, null, { timeout: 3000 });
  }
  const fruits = await arc(() => window.__arc.st.fruits);
  check(fruits >= 1, 'фрукт засчитан после залёта в корзину (fruits=' + fruits + ', mid=' + JSON.stringify(mid) + ')');
  if (mid.phase === 'in' && mid.fx != null) {
    check(Math.abs(mid.fx - mid.bx) < 80 && Math.abs(mid.fy - mid.by) < 80, 'в кадре фрукт рядом с корзинкой');
  }

  const left = await p.textContent('#game-left');
  check(/^\d+:\d{2}$/.test((left || '').trim()), 'таймер сессии на экране: ' + left);
  check(errs.length === 0, 'нет JS ошибок' + (errs.length ? ': ' + errs.join(' | ') : ''));

  await b.close();
  console.log(fails ? ('\nFAILED ' + fails) : '\nALL PASS');
})().catch(e => { console.error(e); process.exit(1); });
