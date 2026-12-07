/* v0.9.9: «Капибара ловит» — меню из 5 плиток, ловля текущей игрушкой ребёнка, зайка, рекорды.
 *   TEST_LANG=ru BASE_URL=http://localhost:8765/ node tests/e2e-v099.js */
const { chromium } = require('playwright-core');
const fs = require('fs');
const LANG = process.env.TEST_LANG || 'ru', ROOT = process.env.BASE_URL || 'http://localhost:8765/', PFX = LANG + '-';
const OUT = process.env.OUT_DIR || '/workspace/capybara-pet/screenshots-review/v099/';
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

  // подставляем «перерисованную» игрушку (своя картинка, не демо-линия)
  const toySrc = await p.evaluate(async () => {
    const im = new Image(); im.crossOrigin = 'anonymous';
    await new Promise((ok, no) => { im.onload = ok; im.onerror = no; im.src = 'capybara-plush.png'; });
    const cv = document.createElement('canvas'); cv.width = cv.height = 512; const g = cv.getContext('2d');
    g.drawImage(im, 0, 0, 512, 512);
    // заметный «образ»: оранжевый шарф и синие очки, чтобы было видно, что это игрушка ребёнка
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
  const tiles = await p.locator('#arc-menu .arc-tile').count();
  const order = await p.evaluate(() => [...document.querySelectorAll('#arc-menu .arc-tile')].map(b => b.dataset.game));
  check(tiles === 5, 'в меню 5 плиток');
  check(order.join(',') === 'race,catch,walk,goal,makeover', 'порядок плиток: ' + order);
  check(await p.locator('.arc-tile.arc-wide[data-game="makeover"]').isVisible(), '«Преврати меня!» — широкая плитка внизу');
  await shot('01-menu');

  await p.click('.arc-tile[data-game="catch"]');
  await p.waitForSelector('#scr-game.active');
  await waitArc();
  await p.waitForSelector('.race-pick .race-go', { timeout: 5000 });
  const title = await p.textContent('#game-title');
  check(title.includes(LANG === 'ru' ? 'ловит' : 'Catch') || title.toLowerCase().includes('catch') || title.includes('Ловит'), 'заголовок игры: ' + title);
  await p.click('.race-ava[data-id="kid"]');
  await p.click('.race-go');
  await p.waitForFunction(() => window.__arc && window.__arc.st && window.__arc.st.phase === 'run', null, { timeout: 5000 });
  await sleep(400);
  const hero = await arc(() => ({ src: window.__arc.heroSrc(), ready: window.__arc.petReady(), pet: S.pet.img, kind: S.pet.kind, restyled: !!S.pet.restyled }));
  check(hero.kind === 'look' && hero.restyled, 'питомец — образ/фото игрушки, не стандартная отрисовка');
  check(hero.src === hero.pet && hero.src === toySrc, 'в игре используется текущая картинка питомца');
  check(hero.ready, 'картинка игрушки загрузилась для отрисовки');

  // ловля и промах, зайка
  await arc(() => { const it = window.__arc.spawn('carrot', 0); window.__arc.catchNow(it); });
  await sleep(200);
  check((await arc(() => window.__arc.st.fruits)) === 1, 'поймали морковку');
  await arc(() => { const it = window.__arc.spawn('star', 2); window.__arc.catchNow(it); });
  await sleep(200);
  check((await arc(() => window.__arc.st.stars)) === 1, 'поймали золотую звезду');
  check((await arc(() => window.__arc.st.fruits * 15 + window.__arc.st.stars * 40)) === 55, 'счёт 15+40=55');
  await shot('02-midplay');

  await arc(() => window.__arc.showBunny(true));
  await sleep(300);
  check((await arc(() => window.__arc.st.bunny)) > 0, 'зайка выглянул из окошка');
  await shot('03-bunny');
  const heartsBefore = await arc(() => window.__arc.st.hearts);
  await arc(() => { window.__arc.spawn('orange', 1); window.__arc.missNow(); });
  await sleep(300);
  const heartsAfter = await arc(() => window.__arc.st.hearts);
  check(Math.abs(heartsAfter - (heartsBefore - 0.5)) < 0.05, 'промах при зайке снял половину сердца: ' + heartsBefore + ' → ' + heartsAfter);

  await arc(() => { window.__arc.st.bunny = 0; window.__arc.spawn('tangerine', 3); window.__arc.missNow(); window.__arc.spawn('carrot', 0); window.__arc.missNow(); window.__arc.spawn('orange', 2); window.__arc.missNow(); });
  await sleep(1200);
  await p.waitForFunction(() => window.__arc && window.__arc.st && window.__arc.st.phase === 'end', null, { timeout: 5000 });
  const end = await arc(() => {
    const pl = S.race.players.find(x => x.id === 'kid');
    const runs = (S.race.boards && S.race.boards.catch) || [];
    return {
      phase: window.__arc.st.phase,
      score: window.__arc.st.endInfo && window.__arc.st.endInfo.score,
      isPB: window.__arc.st.endInfo && window.__arc.st.endInfo.isPB,
      rec: !!(document.querySelector('.race-newrec')),
      best: pl && pl.bests && pl.bests.catch,
      runs: runs.length,
      raceBest: pl && pl.best,
      overlay: !!(document.querySelector('.race-end')),
    };
  });
  check(end.phase === 'end' && end.overlay, 'экран финиша');
  check(end.isPB && end.rec && end.best === end.score, 'новый рекорд ловли записан отдельно от гонок');
  check(!end.raceBest, 'рекорд гонок не затронут');
  await shot('04-finish-record');

  // LCD-вид на новой партии
  await p.click('.race-again');
  await p.waitForFunction(() => window.__arc && window.__arc.st && window.__arc.st.phase === 'run', null, { timeout: 5000 });
  await arc(() => { const layer = document.getElementById('fx-layer'); if (layer) layer.innerHTML = ''; window.__arc.setLcd(true); window.__arc.spawn('carrot', 0); const t = document.querySelector('.arc-toast'); if (t) t.classList.remove('show'); });
  await sleep(400);
  check(await arc(() => window.__arc.st.lcd), 'включён ЖК-вид');
  await shot('05-lcd');

  const left = await p.textContent('#game-left');
  check(/^\d+:\d\d$/.test(left), 'таймер сессии на экране игры: ' + left);

  check(errs.length === 0, 'нет JS ошибок' + (errs.length ? ': ' + errs.slice(0, 3).join(' || ') : ''));
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
})().catch(e => { console.error(e); process.exit(1); });
