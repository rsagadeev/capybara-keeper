/* v0.9.11: кнопки «Капибара ловит» внизу под большой палец, 390×844 и 430×932.
 *   TEST_LANG=ru BASE_URL=http://localhost:8765/ node tests/e2e-v0911.js */
const { chromium } = require('playwright-core');
const fs = require('fs');
const LANG = process.env.TEST_LANG || 'ru', ROOT = process.env.BASE_URL || 'http://localhost:8765/', PFX = LANG + '-';
const OUT = process.env.OUT_DIR || '/workspace/capybara-pet/screenshots-review/v0911/';
const SHOTS = process.env.SHOTS !== '0';
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) { fails++; process.exitCode = 1; } };

const SIZES = [
  { w: 390, h: 844, tag: '390' },
  { w: 430, h: 932, tag: '430' }
];

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });

  const onboardAndOpen = async (p) => {
    await p.goto(ROOT + '?hold=300'); await p.waitForSelector('#scr-welcome.active', { timeout: 20000 });
    await p.click('#btn-welcome-next'); await p.click('#btn-how-start'); await p.click('#btn-demo'); await p.waitForSelector('#scr-name.active'); await p.fill('#pet-name', LANG === 'ru' ? 'Мандаринка' : 'Capy'); await p.click('#btn-name-next');
    await p.waitForSelector('#scr-setup.active'); await p.click('#btn-setup-next'); await p.click('#btn-whom-next'); await p.waitForSelector('#scr-notify.active'); await p.click('#btn-notify-next');
    await p.waitForSelector('#scr-home.active'); await sleep(200);
    if (await p.locator('#how-modal').isVisible()) { await p.click('#btn-how-ok'); await sleep(100); }
    await p.evaluate(async () => {
      const im = new Image(); im.crossOrigin = 'anonymous';
      await new Promise((ok, no) => { im.onload = ok; im.onerror = no; im.src = 'capybara-plush.png'; });
      const cv = document.createElement('canvas'); cv.width = cv.height = 512; const g = cv.getContext('2d');
      g.drawImage(im, 0, 0, 512, 512);
      g.fillStyle = '#E85D2A'; g.beginPath(); g.ellipse(256, 340, 150, 28, 0, 0, 7); g.fill();
      g.fillStyle = '#2B4C7E';
      g.beginPath(); g.ellipse(183, 160, 38, 28, -.15, 0, 7); g.ellipse(317, 161, 38, 28, .15, 0, 7); g.fill();
      const img = cv.toDataURL('image/png');
      const name = S.pet.name;
      S.pet = Object.assign({}, S.pet, { img, kind: 'look', restyled: true, lookId: 'test-look', name });
      save();
    });
    await p.evaluate(() => { S.settings.minutes = 20; startSession(); });
    await p.waitForSelector('#scr-play.active');
    await p.evaluate(() => { if (typeof openArcade === 'function') openArcade(); });
    await p.waitForSelector('#scr-arcade.active');
    await p.click('.arc-tile[data-game="catch"]');
    await p.waitForSelector('#scr-game.active');
    await p.waitForFunction(() => window.__arc && window.__arc.game === 'catch', null, { timeout: 8000 });
    await p.waitForSelector('.race-pick .race-go', { timeout: 5000 });
    await p.click('.race-ava[data-id="kid"]');
    await p.click('.race-go');
    await p.waitForFunction(() => window.__arc && window.__arc.st && window.__arc.st.phase === 'run', null, { timeout: 5000 });
    await sleep(200);
    await p.evaluate(() => {
      window.__arc.st.items = []; window.__arc.st.spawn = 30;
      const t = document.querySelector('#arc-host .arc-toast'); if (t) t.classList.remove('show');
    });
  };

  const padInfo = async (p) => p.evaluate(() => {
    const host = document.querySelector('#arc-host').getBoundingClientRect();
    const viewH = window.innerHeight;
    const one = cls => {
      const el = document.querySelector('.catch-pad.' + cls);
      const r = el.getBoundingClientRect();
      return {
        w: el.offsetWidth, h: el.offsetHeight, x: r.x, y: r.y, right: r.right, bottom: r.bottom,
        relTop: (r.top - host.top) / host.height,
        relBottom: (host.bottom - r.bottom) / host.height,
        viewRelTop: r.top / viewH,
        hasArrow: !!el.querySelector('svg.catch-pad-arrow')
      };
    };
    return { host: { x: host.x, y: host.y, w: host.width, h: host.height }, tl: one('tl'), bl: one('bl'), tr: one('tr'), br: one('br') };
  });

  const noOverlap = (a, b, gap = 4) => a.right < b.x - gap || b.right < a.x - gap || a.bottom < b.y - gap || b.bottom < a.y - gap;

  for (const size of SIZES) {
    const ctx = await b.newContext({ viewport: { width: size.w, height: size.h }, deviceScaleFactor: 2, locale: LANG === 'ru' ? 'ru-RU' : 'en-US', serviceWorkers: 'block' });
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', e => errs.push(e.message));
    p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebGL/.test(m.text())) errs.push(m.text()); });
    const shot = async n => { if (!SHOTS) return; const f = OUT + PFX + n + '.png'; await p.screenshot({ path: f }); console.log('shot', f); };
    const label = size.w + '×' + size.h;
    await onboardAndOpen(p);

    check(!(await p.evaluate(() => !!window.__arc.st.tilt)), label + ': наклон выключен');
    const pads = await padInfo(p);
    const all = [pads.tl, pads.bl, pads.tr, pads.br];
    all.forEach((pad, i) => {
      const name = ['tl','bl','tr','br'][i];
      check(pad.w >= 72 && pad.h >= 72, label + ' ' + name + ' размер ≥72 (факт ' + Math.round(pad.w) + '×' + Math.round(pad.h) + ')');
      check(pad.hasArrow, label + ' ' + name + ' есть стрелка');
      check(pad.relTop >= 0.55, label + ' ' + name + ' в нижней части поля (relTop=' + pad.relTop.toFixed(2) + ')');
    });
    check(pads.tl.x < pads.tr.x && pads.bl.x < pads.br.x, label + ': левая пара слева, правая справа');
    check(Math.abs(pads.tl.x - pads.bl.x) < 8 && Math.abs(pads.tr.x - pads.br.x) < 8, label + ': пары выровнены по вертикали');
    check(pads.tl.y < pads.bl.y && pads.tr.y < pads.br.y, label + ': верхняя кнопка пары выше нижней');
    const stackGapL = pads.bl.y - pads.tl.bottom, stackGapR = pads.br.y - pads.tr.bottom;
    check(stackGapL >= 4 && stackGapL <= 28 && stackGapR >= 4 && stackGapR <= 28, label + ': пары сложены близко (зазор ' + Math.round(stackGapL) + ' / ' + Math.round(stackGapR) + ')');
    const stackTop = Math.min(pads.tl.relTop, pads.tr.relTop);
    check(stackTop >= 0.55, label + ': весь блок кнопок в нижней половине (stackTop=' + stackTop.toFixed(2) + ')');
    check(noOverlap(pads.tl, pads.bl) && noOverlap(pads.tr, pads.br) && noOverlap(pads.tl, pads.tr), label + ': кнопки не наезжают друг на друга');

    // корзинка верх-лево и низ-право не должна перекрываться с кнопками
    await p.click('.catch-pad.tl'); await sleep(400);
    const tlB = await p.evaluate(() => {
      const b = window.__arc.basketPos();
      const host = document.querySelector('#arc-host').getBoundingClientRect();
      return { x: host.x + b.bx, y: host.y + b.by, want: b.want };
    });
    check(tlB.want === 0, label + ': кнопка tl ставит корзинку вверх-влево');
    const overlapBasket = (pad, bx, by) => {
      const R = 36;
      return !(bx + R < pad.x || bx - R > pad.right || by + R < pad.y || by - R > pad.bottom);
    };
    check(!overlapBasket(pads.tl, tlB.x, tlB.y) && !overlapBasket(pads.bl, tlB.x, tlB.y), label + ': корзинка вверху-слева не под кнопкой');
    if (size.tag === '390') await shot('01-pads-tl-390');

    await p.click('.catch-pad.br'); await sleep(400);
    const brB = await p.evaluate(() => {
      const b = window.__arc.basketPos();
      const host = document.querySelector('#arc-host').getBoundingClientRect();
      return { x: host.x + b.bx, y: host.y + b.by, want: b.want, by: b.by, bx: b.bx };
    });
    check(brB.want === 3, label + ': кнопка br ставит корзинку вниз-вправо');
    check(!overlapBasket(pads.br, brB.x, brB.y) && !overlapBasket(pads.tr, brB.x, brB.y), label + ': корзинка внизу-справа не под кнопкой');
    await shot(size.tag === '390' ? '02-pads-br-390' : '03-pads-430');

    // тап по четверти (не по кнопке) всё ещё работает
    const box = await p.locator('.arc-cv').boundingBox();
    await p.mouse.click(box.x + box.width * 0.30, box.y + box.height * 0.38);
    await sleep(400);
    const q = await p.evaluate(() => window.__arc.basketPos());
    check(q.want === 0, label + ': тап по верхней левой четверти работает (want=' + q.want + ')');
    check(q.by < brB.by - 30, label + ': тап поднимает корзинку по y');

    check(errs.length === 0, label + ': нет JS ошибок' + (errs.length ? ': ' + errs.join(' | ') : ''));
    await ctx.close();
  }

  await b.close();
  console.log(fails ? ('\nFAILED ' + fails) : '\nALL PASS');
})().catch(e => { console.error(e); process.exit(1); });
