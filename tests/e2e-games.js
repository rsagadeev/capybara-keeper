/* Все четыре финальные игры по очереди: покорми, мяч, купание, расчёсывание.
 * Проверяем: ребёнок управляет пальцем, у игры есть естественный конец (капибара засыпает), после неё — большая кнопка «Отдать телефон».
 * Запуск: TEST_LANG=ru BASE_URL=http://localhost:8765/ node tests/e2e-games.js (и TEST_LANG=en) */
const { chromium } = require('playwright-core');
const fs = require('fs');
const H = require('./game-helpers.js');
const OUT = '/workspace/capybara-pet/screenshots-review/v04/';
const LANG = process.env.TEST_LANG || 'ru', ROOT = process.env.BASE_URL || 'http://localhost:8765/', PFX = LANG + '-';
const sleep = H.sleep; fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) { fails++; process.exitCode = 1; } };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: LANG === 'ru' ? 'ru-RU' : 'en-US' });
  await ctx.addInitScript(() => { window.__spoken = []; if (window.speechSynthesis) speechSynthesis.speak = u => { window.__spoken.push(u.text); }; });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push('console: ' + m.text()); });
  const T = (k, v) => p.evaluate(([k, v]) => t(k, v), [k, v]);
  const shot = async n => { await p.screenshot({ path: OUT + PFX + n + '.png' }); console.log('shot', OUT + PFX + n + '.png'); };
  await p.goto(ROOT + '?speed=60'); await p.waitForSelector('#scr-welcome.active', { timeout: 20000 });
  await p.click('#btn-welcome-next'); await p.click('#btn-how-start'); await p.click('#btn-demo'); await p.waitForSelector('#scr-name.active'); await p.fill('#pet-name', LANG === 'ru' ? 'Капа' : 'Capy'); await p.click('#btn-name-next');
  await p.waitForSelector('#scr-setup.active'); await p.click('#btn-setup-next'); await p.click('#btn-whom-next'); await p.waitForSelector('#scr-notify.active'); await p.click('#btn-notify-next'); await p.waitForSelector('#scr-home.active');
  const open = id => p.evaluate(id => { show('scr-home'); if (!S.active) startSession({ test: true }); S.active.game = id; S.active.gameDone = false; S.active.phase = 'mission'; save(); openMission(true); }, id);
  let n = 8;
  for (const id of ['feed', 'ball', 'bath', 'brush']) {
    console.log('--- игра: ' + id);
    await open(id); await p.waitForSelector('#scr-mission.active'); await sleep(1000);
    check(await p.locator('#btn-game-start').isVisible() && !(await p.locator('#btn-ready').isVisible()), id + ': приглашение поиграть');
    check((await p.locator('#game-dots, .game-dots').count()) === 0 && await p.locator('#game-progress').isVisible(), id + ': вместо точек — большая шкала над питомцем');
    check((await p.textContent('#btn-game-start-t')) === (await T(`games.${id}.start`)), id + ': кнопка «' + (await p.textContent('#btn-game-start-t')) + '»');
    await shot(`08-game-${id}-1-intro`);
    await p.click('#btn-game-start'); await sleep(800);
    const spoken = await p.evaluate(() => window.__spoken.join(' | '));
    check(spoken.includes((await T(`games.${id}.how`)).slice(0, 12)), id + ': голосовая подсказка, что делать');
    await shot(`08-game-${id}-2-start`);
    if (id === 'feed') {
      // еда, брошенная мимо рта, возвращается; в рот — съедается
      const it = p.locator('#game-tray .food').first(), bb = await it.boundingBox();
      await H.dragMouse(p, H.center(bb), { x: 40, y: 200 }); await sleep(500);
      check((await H.steps(p)) === 0 && await p.locator('#game-tray .food').count() === 3, 'feed: еда мимо рта возвращается на место');
      await it.click(); await H.waitSteps(p, 1); await sleep(300);
      check(true, 'feed: можно просто нажать на еду — она сама летит в рот');
    }
    const start = (id === 'feed') ? 1 : 0;
    for (let i = start; i < 5; i++) await H.playStep(p, id, i, { mid: async k => { if (k === 2 && id !== 'brush' || k === 1 && id === 'brush') await shot(`08-game-${id}-3-play`); if (id === 'bath' && k === 2) { /* пена на питомце */ } } });
    if (id === 'bath') check(await p.evaluate(() => G.foam.length) === 0, 'bath: пена смыта полотенцем к концу');
    await sleep(1500); await shot(`08-game-${id}-4-thanks`);
    await p.waitForSelector('#btn-ready', { state: 'visible', timeout: 15000 }); await sleep(500);
    check(await p.evaluate(() => missionPet.state === 'sleep' && missionPet.stage.classList.contains('sleep')), id + ': капибара уснула');
    check(await p.evaluate(() => S.active.gameDone === true && G.steps === 5), id + ': игра завершена (5 шагов, без очков)');
    const sp2 = await p.evaluate(() => window.__spoken.join(' | '));
    check(sp2.includes((await T(`games.${id}.thanks`, { to: 'ZZ' })).slice(0, 14)), id + ': капибара поблагодарила и сказала, что хочет спать');
    check(!(await p.locator('#btn-game-again, .again, .score').count()), id + ': нет «сыграть ещё» и очков');
    if (LANG === 'en') { const txt = await p.evaluate(() => document.querySelector('#scr-mission').innerText); check(!/[а-яё]/i.test(txt), id + ': EN без кириллицы'); }
    await shot(`08-game-${id}-5-sleepy-end`);
    // перезагрузка после игры — сразу спящая капибара и кнопка, игра не начинается заново
    if (id === 'brush') {
      await p.reload(); await p.waitForSelector('#scr-mission.active', { timeout: 10000 }); await sleep(1200);
      check(await p.locator('#btn-ready').isVisible() && !(await p.locator('#btn-game-start').isVisible()), 'после перезагрузки: спит и кнопка «Отдать телефон»');
      await p.click('#btn-ready'); await p.waitForSelector('#scr-handover.active');
      check(await p.evaluate(() => handPet.stage.classList.contains('sleep')), 'передача телефона: капибара спит');
    }
    n++;
    await p.evaluate(() => { if (S.active) { S.active.gameDone = false; } });
  }
  console.log('ERRORS:', errs.length ? errs.join('\n') : 'none'); check(!errs.length, 'нет ошибок в консоли');
  console.log(fails ? `FAILED: ${fails}` : 'ALL PASSED'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
