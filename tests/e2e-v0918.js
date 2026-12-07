/* v0.9.18: в выборе игрока по умолчанию только ребёнок; «+» чтобы добавить родителя;
 * у старых сохранений неиспользуемый «Папа» убирается, с рекордами — остаётся.
 *   TEST_LANG=ru BASE_URL=http://localhost:8765/ node tests/e2e-v0918.js
 *   TEST_LANG=en BASE_URL=http://localhost:8765/ node tests/e2e-v0918.js */
const { chromium } = require('playwright-core');
const fs = require('fs');
const LANG = process.env.TEST_LANG || 'ru', ROOT = process.env.BASE_URL || 'http://localhost:8765/', PFX = LANG + '-';
const OUT = process.env.OUT_DIR || '/workspace/capybara-pet/screenshots-review/v0918/';
const SHOTS = process.env.SHOTS !== '0';
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) { fails++; process.exitCode = 1; } };

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: false, locale: LANG === 'ru' ? 'ru-RU' : 'en-US', serviceWorkers: 'block' });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebGL|GPU stall|GroupMarkerNotSet/.test(m.text())) errs.push('console: ' + m.text()); });
  const T = (k, v) => p.evaluate(([k, v]) => t(k, v), [k, v]);
  const shot = async n => { if (!SHOTS) return; const f = OUT + PFX + n + '.png'; await p.screenshot({ path: f }); console.log('shot', f); };
  const arc = f => p.evaluate(f);
  const vis = s => p.locator(s).isVisible();
  const hold = async (sel, ms = 600) => { const bb = await p.locator(sel).boundingBox(); await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await sleep(ms); await p.mouse.up(); await sleep(250); };
  const ids = () => p.locator('.race-ava[data-id]').evaluateAll(els => els.map(e => e.getAttribute('data-id')));
  const names = () => p.locator('.race-ava[data-id] .race-nm').allTextContents();
  const openArcade = async () => {
    await p.click('#btn-give'); await p.waitForSelector('#sheet-give', { state: 'visible' }); await hold('#btn-start');
    await p.waitForSelector('#play-choice:not(.hidden)', { timeout: 6000 });
    await p.click('#btn-choice-capy'); await p.waitForSelector('#scr-arcade.active');
  };
  const openGame = async game => {
    await p.click('.arc-tile[data-game="' + game + '"]');
    await p.waitForSelector('#scr-game.active');
    await p.waitForSelector('.race-pick', { timeout: 5000 });
  };

  await p.goto(ROOT + '?hold=300'); await p.waitForSelector('#scr-welcome.active', { timeout: 20000 });
  await p.click('#btn-welcome-next'); await p.click('#btn-how-start'); await p.click('#btn-demo');
  await p.waitForSelector('#scr-name.active'); await p.fill('#pet-name', LANG === 'ru' ? 'Капа' : 'Capy'); await p.click('#btn-name-next');
  await p.waitForSelector('#scr-setup.active'); await p.click('#btn-setup-next'); await p.click('#btn-whom-next');
  await p.waitForSelector('#scr-notify.active'); await p.click('#btn-notify-next'); await p.waitForSelector('#scr-home.active');
  await sleep(400); if (await vis('#how-modal')) { await p.click('#btn-how-ok'); await sleep(200); }

  await openArcade();
  await openGame('race');
  const dad = await T('arcade.race.dad'), kid = await T('arcade.race.kid'), add = await T('arcade.race.add');
  let idList = await ids(), nm = await names();
  check(idList.length === 1 && idList[0] === 'kid' && nm.includes(kid) && !nm.includes(dad),
    'гонки, новая установка: только «' + kid + '», без «' + dad + '»: ' + nm.join(', '));
  check(await vis('.race-ava.add') && (await p.locator('.race-ava.add .race-nm').innerText()) === add, 'гонки: есть плитка «' + add + '»');
  check(await p.locator('.race-ava[data-id="kid"]').evaluate(el => el.classList.contains('sel')), 'гонки: выбран ребёнок');
  const st0 = await arc(() => ({ ids: S.race.players.map(x => x.id), current: S.race.current, n: S.race.players.length }));
  check(st0.ids.join(',') === 'kid' && st0.current === 'kid' && st0.n === 1, 'в сохранении только kid: ' + JSON.stringify(st0));
  await shot('01-race-pick');

  await p.click('#btn-game-back'); await p.waitForSelector('#scr-arcade.active');
  await openGame('catch');
  idList = await ids(); nm = await names();
  check(idList.length === 1 && idList[0] === 'kid' && nm.includes(kid) && !nm.includes(dad),
    'ловля, новая установка: только «' + kid + '»: ' + nm.join(', '));
  check(await vis('.race-ava.add'), 'ловля: есть «+»');
  await shot('02-catch-pick');

  await p.click('.race-ava.add'); await p.waitForSelector('.race-form input.race-name');
  const parentName = LANG === 'ru' ? 'Папа' : 'Dad';
  await p.fill('.race-name', parentName);
  await p.click('.race-emo-pick[data-em="👨"]'); await p.click('[data-save]');
  await p.waitForSelector('.race-ava[data-id]:has-text("' + parentName + '")');
  idList = await ids(); nm = await names();
  check(idList.length === 2 && nm.includes(kid) && nm.includes(parentName), 'через «+» добавили родителя: ' + nm.join(', '));
  check(!idList.includes('dad'), 'добавленный родитель — новый игрок, не системный dad');
  await shot('03-added-parent');

  /* старое сохранение: папа без рекордов — убрать */
  await p.click('#btn-game-back'); await p.waitForSelector('#scr-arcade.active');
  await arc(() => {
    S.race = {
      players: [
        { id: 'dad', name: t('arcade.race.dad'), emoji: '👨', best: 0, bestAt: 0 },
        { id: 'kid', name: t('arcade.race.kid'), emoji: '🧒', best: 0, bestAt: 0 }
      ],
      current: 'dad', runs: []
    };
    save(true);
  });
  await openGame('race');
  idList = await ids(); nm = await names();
  const pruned = await arc(() => ({ ids: S.race.players.map(x => x.id), current: S.race.current }));
  check(!idList.includes('dad') && idList.includes('kid') && !nm.includes(dad),
    'старое сохранение без рекордов: «' + dad + '» убран, остался «' + kid + '»: ' + nm.join(', '));
  check(pruned.current === 'kid' && !pruned.ids.includes('dad'), 'current переключён на kid: ' + JSON.stringify(pruned));
  await shot('04-unused-dad-pruned');

  /* старое сохранение: папа с рекордом в гонках — оставить */
  await p.click('#btn-game-back'); await p.waitForSelector('#scr-arcade.active');
  await arc(() => {
    S.race = {
      players: [
        { id: 'dad', name: t('arcade.race.dad'), emoji: '👨', best: 420, bestAt: Date.now() },
        { id: 'kid', name: t('arcade.race.kid'), emoji: '🧒', best: 100, bestAt: Date.now() }
      ],
      current: 'dad',
      runs: [{ id: 'r1', playerId: 'dad', name: t('arcade.race.dad'), emoji: '👨', score: 420, dist: 420, carrots: 0, stars: 0, level: 1, at: Date.now() }]
    };
    save(true);
  });
  await openGame('race');
  idList = await ids(); nm = await names();
  check(idList.includes('dad') && idList.includes('kid') && nm.includes(dad) && nm.includes(kid),
    'старое сохранение с рекордом гонок: «' + dad + '» остался: ' + nm.join(', '));
  const pb = await p.locator('.race-ava[data-id="dad"] .race-pb').innerText();
  check(pb.includes('420'), 'на карточке папы виден рекорд: ' + pb);
  await shot('05-dad-with-record');

  /* старое сохранение: папа без очков в гонках, но есть рекорд в ловле — оставить */
  await p.click('#btn-game-back'); await p.waitForSelector('#scr-arcade.active');
  await arc(() => {
    S.race = {
      players: [
        { id: 'dad', name: t('arcade.race.dad'), emoji: '👨', best: 0, bestAt: 0, bests: { catch: 80 } },
        { id: 'kid', name: t('arcade.race.kid'), emoji: '🧒', best: 0, bestAt: 0 }
      ],
      current: 'kid', runs: [],
      boards: { catch: [{ id: 'c1', playerId: 'dad', name: t('arcade.race.dad'), emoji: '👨', score: 80, fruits: 8, stars: 0, level: 1, at: Date.now() }] }
    };
    save(true);
  });
  await openGame('catch');
  idList = await ids();
  check(idList.includes('dad') && idList.includes('kid'), 'рекорд в ловле тоже сохраняет «Папу»: ' + idList.join(', '));

  check(errs.length === 0, 'нет ошибок JS' + (errs.length ? ': ' + errs.slice(0, 4).join(' || ') : ''));
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
})().catch(e => { console.error(e); process.exit(1); });
