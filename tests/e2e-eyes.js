/* v0.9.3: веки и очки должны попадать в настоящие глаза, в том числе у фото-игрушки
 * с «ошибочными» отметками на лбу/шапке. Экраны 390×844 и 430×932, DPR 3.
 *   TEST_LANG=ru BASE_URL=http://localhost:8765/ node tests/e2e-eyes.js */
const { chromium } = require('playwright-core');
const fs = require('fs');
const OUT = '/workspace/capybara-pet/screenshots-review/v093/';
const LANG = process.env.TEST_LANG || 'ru', ROOT = process.env.BASE_URL || 'http://localhost:8765/', PFX = LANG + '-';
const SHOTS = process.env.SHOTS !== '0';
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) { fails++; process.exitCode = 1; } };

const MAKE_PLUSH = () => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 512; const g = cv.getContext('2d');
  g.clearRect(0, 0, 512, 512);
  g.fillStyle = '#B9895C';
  g.beginPath(); g.ellipse(256, 360, 180, 175, 0, 0, 7); g.fill(); // туловище
  g.beginPath(); g.ellipse(256, 215, 148, 130, 0, 0, 7); g.fill(); // голова — глаза будут в нижней её половине
  g.fillStyle = '#A6774A'; // ушки
  g.beginPath(); g.ellipse(150, 115, 36, 48, -.4, 0, 7); g.fill();
  g.beginPath(); g.ellipse(362, 115, 36, 48, .4, 0, 7); g.fill();
  const decoy = [{ x: .37, y: .24 }, { x: .61, y: .24 }], truth = [{ x: .36, y: .50 }, { x: .62, y: .50 }];
  g.fillStyle = '#22160F'; // тёмные пятна на лбу — старый детектор их любил (y < 0.36)
  decoy.forEach(e => { g.beginPath(); g.ellipse(e.x * 512, e.y * 512, 15, 13, 0, 0, 7); g.fill(); });
  g.fillStyle = '#0C0806';
  truth.forEach(e => { g.beginPath(); g.ellipse(e.x * 512, e.y * 512, 18, 16, 0, 0, 7); g.fill(); });
  g.fillStyle = 'rgba(255,255,255,.85)';
  truth.forEach(e => { g.beginPath(); g.ellipse(e.x * 512 - 5, e.y * 512 - 4, 4, 3.5, 0, 0, 7); g.fill(); });
  g.fillStyle = '#8A5A3A';
  g.beginPath(); g.ellipse(256, 268, 28, 18, 0, 0, 7); g.fill(); // нос
  return { img: cv.toDataURL('image/png'), truth, decoy, headTop: 80 / 512 };
};

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });

  async function boot(page) {
    await page.goto(ROOT + '?hold=300'); await page.waitForSelector('#scr-welcome.active', { timeout: 20000 });
    await page.click('#btn-demo'); await page.waitForSelector('#scr-name.active'); await page.fill('#pet-name', LANG === 'ru' ? 'Мандаринка' : 'Mandarin'); await page.click('#btn-name-next');
    await page.waitForSelector('#scr-setup.active'); await page.click('#btn-setup-next'); await page.waitForSelector('#scr-notify.active'); await page.click('#btn-notify-next'); await page.waitForSelector('#scr-home.active');
    await sleep(400); if (await page.locator('#how-modal').isVisible()) { await page.click('#btn-how-ok'); await sleep(150); }
  }

  const installWrong = async page => page.evaluate(fn => {
    const { img, truth, decoy, headTop } = (0, eval)('(' + fn + ')')();
    const pet = { name: S.pet.name, img, headTop, eyes: decoy.map(e => ({ x: e.x, y: e.y })), eyeR: .04, hatX: .5, lidColor: ['#C88E5A', '#9B673A'], kind: 'photo', asset: null, restyled: true, hat: 'beanie', mouth: { x: .5, y: .55 } };
    S.pet = pet;
    S.looks = [{ id: 'orig', orig: true, status: 'ok', at: Date.now(), pet: JSON.parse(JSON.stringify(pet)) }];
    S.pet._eyesChecked = true; // не чинить сразу — сначала «до»
    window.__eyeTruth = truth; window.__eyeDecoy = decoy;
    save(true); refreshPets();
    return { truth, decoy, headTop };
  }, MAKE_PLUSH.toString());

  const lidCenters = page => page.evaluate(() => {
    const svg = document.querySelector('#pet-home-host svg.lids'); if (!svg) return [];
    return [...svg.querySelectorAll('.lid-shape .lid-fill')].map(p => { const b = p.getBBox(); return { x: (b.x + b.width / 2) / 512, y: (b.y + b.height / 2) / 512 }; });
  });
  const nearEye = (pt, eyes, r = .07) => eyes.some(e => Math.hypot(pt.x - e.x, pt.y - e.y) < r);
  const allNear = (pts, eyes, r) => pts.length === 2 && pts.every(p => nearEye(p, eyes, r));

  // ---------- 1) авто-починка + сон в шапке, два размера экрана ----------
  const sizes = [[390, 844, '390'], [430, 932, '430']];
  let repaired = null;
  for (const [w, h, tag] of sizes) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 3, locale: LANG === 'ru' ? 'ru-RU' : 'en-US' });
    const p = await ctx.newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await boot(p);
    const meta = await installWrong(p);
    await p.evaluate(() => homePet.mood('sleep'));
    await sleep(400);
    const beforeEyes = await p.evaluate(() => S.pet.eyes.map(e => ({ x: e.x, y: e.y })));
    check(allNear(beforeEyes, meta.decoy, .04), tag + ': до починки якорь на лбу (y=' + beforeEyes[0].y.toFixed(2) + ')');
    const lidsBefore = await lidCenters(p);
    if (lidsBefore.length) check(allNear(lidsBefore, meta.decoy, .08), tag + ': до починки веки тоже на лбу');
    if (SHOTS) { await p.screenshot({ path: OUT + PFX + '00-wrong-sleep-' + tag + '.png' }); console.log('shot', OUT + PFX + '00-wrong-sleep-' + tag + '.png'); }

    await p.evaluate(() => { delete S.pet._eyesChecked; save(true); refreshPets(); });
    await p.waitForFunction(() => {
      const t = window.__eyeTruth; if (!t || !S.pet.eyes) return false;
      const mid = (S.pet.eyes[0].y + S.pet.eyes[1].y) / 2;
      return Math.abs(mid - (t[0].y + t[1].y) / 2) < 0.06;
    }, null, { timeout: 8000 });
    repaired = await p.evaluate(() => S.pet.eyes.map(e => ({ x: +e.x.toFixed(3), y: +e.y.toFixed(3) })));
    check(allNear(repaired, meta.truth, .06), tag + ': после открытия отметки пересчитались на настоящие глаза ' + JSON.stringify(repaired));
    check(!repaired.some(e => nearEye(e, meta.decoy, .06)), tag + ': лобные пятна больше не якорь');

    await p.evaluate(() => homePet.mood('sleep'));
    await sleep(350);
    const lids = await lidCenters(p);
    check(lids.length === 2, tag + ': во сне рисуются два века');
    check(allNear(lids, meta.truth, .07), tag + ': центры век в глазницах ' + JSON.stringify(lids.map(a => ({ x: +a.x.toFixed(2), y: +a.y.toFixed(2) }))));
    check(!lids.some(e => nearEye(e, meta.decoy, .07)), tag + ': веки НЕ на шапке/лбу');
    if (SHOTS) { await p.screenshot({ path: OUT + PFX + '01-sleep-' + tag + '.png' }); console.log('shot', OUT + PFX + '01-sleep-' + tag + '.png'); }
    check(errs.length === 0, tag + ': нет JS ошибок' + (errs.length ? ': ' + errs[0] : ''));
    if (tag === '390') {
      // детектор без подсказки на этом же рисунке
      const raw = await p.evaluate(() => {
        const im = document.querySelector('#pet-home-host img.pi');
        const cv = document.createElement('canvas'); cv.width = cv.height = 512; cv.getContext('2d').drawImage(im, 0, 0, 512, 512);
        return detectPlushEyes(cv, null);
      });
      check(raw && raw.eyes && allNear(raw.eyes, meta.truth, .06), 'detectPlushEyes без подсказки находит настоящие глаза, а не лоб');

      // кнопка в настройках
      await p.evaluate(() => show('scr-settings'));
      await p.waitForSelector('#scr-settings.active');
      check(await p.locator('#btn-remake-eyes').isVisible(), 'в настройках есть «Отметить глазки заново»');
      await p.locator('#btn-remake-eyes').scrollIntoViewIfNeeded(); await sleep(400);
      if (SHOTS) { await p.screenshot({ path: OUT + PFX + '05-settings-remake.png' }); console.log('shot', OUT + PFX + '05-settings-remake.png'); }
      await p.click('#btn-remake-eyes');
      await p.waitForSelector('#scr-eyes.active', { timeout: 5000 });
      await sleep(800);
      const marks = await p.locator('#eyes-marks .eye-mark').count();
      check(marks === 2, 'экран отметок открылся с двумя текущими точками');
      if (SHOTS) { await p.screenshot({ path: OUT + PFX + '03-remake-eyes.png' }); console.log('shot', OUT + PFX + '03-remake-eyes.png'); }
      await p.click('#btn-eyes-skip'); await p.waitForSelector('#scr-settings.active');
    }
    await ctx.close();
  }

  // ---------- 2) демо-капибара: веки по-прежнему на штатных глазах ----------
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, locale: LANG === 'ru' ? 'ru-RU' : 'en-US' });
    const p = await ctx.newPage();
    await boot(p);
    await p.evaluate(() => homePet.mood('sleep')); await sleep(400);
    const demo = await p.evaluate(() => ({ eyes: S.pet.eyes, asset: S.pet.asset }));
    const lids = await lidCenters(p);
    check(demo.eyes && demo.eyes.length === 2, 'у демо-капибары есть отметки глаз');
    check(allNear(lids, demo.eyes, .06), 'у демо века попадают в глаза (y≈' + (lids[0] && lids[0].y.toFixed(2)) + ')');
    if (SHOTS) { await p.screenshot({ path: OUT + PFX + '04-demo-sleep.png' }); console.log('shot', OUT + PFX + '04-demo-sleep.png'); }

    // ---------- 3) наряды: очки на глазах фото-игрушки ----------
    await p.evaluate(() => show('scr-home'));
    const meta = await installWrong(p);
    await p.evaluate(() => { delete S.pet._eyesChecked; save(true); refreshPets(); });
    await p.waitForFunction(() => window.__eyeTruth && S.pet.eyes && Math.abs((S.pet.eyes[0].y + S.pet.eyes[1].y) / 2 - (window.__eyeTruth[0].y + window.__eyeTruth[1].y) / 2) < 0.06, null, { timeout: 8000 });

    await p.evaluate(() => { S.active = { id: 't', stage: 'arcade', start: Date.now(), end: Date.now() + 20 * 60 * 1000, minutes: 20, greeted: true }; save(); openArcade(); });
    await p.waitForSelector('#scr-arcade.active');
    await p.click('.arc-tile[data-game="dress"]'); await p.waitForSelector('#scr-game.active'); await sleep(500);
    await p.click('.dr-tab[data-slot="glasses"]'); await p.click('.dr-item[data-id="round"]'); await sleep(300);
    const gpos = await p.evaluate(() => {
      const cv = document.querySelector('#arc-host .dr-cv'); const g = cv.getContext('2d'), A = window.__arc && window.__arc.st;
      // якорь, которым рисуются очки
      const p = S.pet, e = p.eyes, ey = (e[0].y + e[1].y) / 2, d = Math.abs(e[1].x - e[0].x);
      // тёмно-серый ободок очков вокруг каждого глаза: ищем непрозрачный пиксель очков в кольце
      const ctx = cv.getContext('2d');
      const near = (ex, ey) => {
        let found = 0; const R = d * 512 * .26;
        for (let a = 0; a < 360; a += 10) {
          const x = Math.round(ex * 512 + Math.cos(a * Math.PI / 180) * R), y = Math.round(ey * 512 + Math.sin(a * Math.PI / 180) * R);
          const px = ctx.getImageData(x, y, 1, 1).data;
          if (px[3] > 80 && px[0] < 90 && px[1] < 90 && px[2] < 110) found++;
        }
        return found;
      };
      return { eyes: e, ring0: near(e[0].x, e[0].y), ring1: near(e[1].x, e[1].y), decoy0: near(window.__eyeDecoy[0].x, window.__eyeDecoy[0].y) };
    });
    check(gpos.ring0 >= 4 && gpos.ring1 >= 4, 'очки нарисованы вокруг настоящих глаз (кольцо ' + gpos.ring0 + '/' + gpos.ring1 + ')');
    check(gpos.decoy0 <= 1, 'на лбу ободка очков нет (попадений ' + gpos.decoy0 + ')');
    if (SHOTS) { await p.screenshot({ path: OUT + PFX + '02-glasses-390.png' }); console.log('shot', OUT + PFX + '02-glasses-390.png'); }

    // «Надеть» — слой over тоже по тем же глазам
    await p.click('.dr-actions [data-a="wear"]'); await sleep(500);
    const worn = await p.evaluate(() => ({ eyes: S.pet.eyes, over: !!S.pet.over }));
    check(worn.over && allNear(worn.eyes, meta.truth, .06), 'после «Надеть» глаза и слой очков сохранены по настоящим глазам');

    // ---------- 4) нейро-образ: глаза переносятся/ищутся не на лбу ----------
    const look = await p.evaluate(async fn => {
      const { img, truth, headTop } = (0, eval)('(' + fn + ')')();
      // чуть другой кадр: глаза ещё ниже
      const im = new Image(); im.src = img; await new Promise(r => { im.onload = r; });
      const lookImg = img;
      const look = lookFromImage ? null : null;
      const cv = document.createElement('canvas'); cv.width = cv.height = 512;
      const g = cv.getContext('2d'); g.drawImage(im, 0, 0);
      const found = resolveEyes({ headTop, kind: 'look' }, cv);
      return found && { eyes: found.eyes, guess: found.guess, truth };
    }, MAKE_PLUSH.toString());
    check(look && look.eyes && allNear(look.eyes, look.truth, .06), 'resolveEyes на «образе» тоже попадает в глаза (guess=' + (look && look.guess) + ')');

    await ctx.close();
  }

  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
})().catch(e => { console.error(e); process.exit(1); });
