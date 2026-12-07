/* v0.9.1: гонки — ступени скорости, сердца/финиш, выбор игрока, рекорды.
 * Мобильный экран iPhone (390×844). Запуск:
 *   TEST_LANG=ru BASE_URL=http://localhost:8765/ node tests/e2e-race.js
 *   TEST_LANG=en SHOTS=0 … */
const { chromium } = require('playwright-core');
const fs = require('fs');
const OUT = '/workspace/capybara-pet/screenshots-review/v091/';
const LANG = process.env.TEST_LANG || 'ru', ROOT = process.env.BASE_URL || 'http://localhost:8765/', PFX = LANG + '-';
const SHOTS = process.env.SHOTS !== '0';
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) { fails++; process.exitCode = 1; } };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: false, locale: LANG === 'ru' ? 'ru-RU' : 'en-US' });
  await ctx.addInitScript(() => { window.__spoken = []; if (window.speechSynthesis) speechSynthesis.speak = u => { window.__spoken.push(u.text); }; });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebGL|GPU stall|GroupMarkerNotSet/.test(m.text())) errs.push('console: ' + m.text()); });
  const T = (k, v) => p.evaluate(([k, v]) => t(k, v), [k, v]);
  const shot = async n => { if (!SHOTS) return; await p.screenshot({ path: OUT + PFX + n + '.png' }); console.log('shot', OUT + PFX + n + '.png'); };
  const arc = f => p.evaluate(f);
  const vis = s => p.locator(s).isVisible();
  const hold = async (sel, ms = 600) => { const bb = await p.locator(sel).boundingBox(); await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await sleep(ms); await p.mouse.up(); await sleep(250); };

  await p.goto(ROOT + '?hold=300'); await p.waitForSelector('#scr-welcome.active', { timeout: 20000 });
  await p.click('#btn-welcome-next'); await p.click('#btn-how-start'); await p.click('#btn-demo'); await p.waitForSelector('#scr-name.active'); await p.fill('#pet-name', LANG === 'ru' ? 'Капа' : 'Capy'); await p.click('#btn-name-next');
  await p.waitForSelector('#scr-setup.active'); await p.click('#btn-setup-next'); await p.click('#btn-whom-next'); await p.waitForSelector('#scr-notify.active'); await p.click('#btn-notify-next'); await p.waitForSelector('#scr-home.active');
  await sleep(400); if (await vis('#how-modal')) { await p.click('#btn-how-ok'); await sleep(200); }

  await p.click('#btn-give'); await p.waitForSelector('#sheet-give', { state: 'visible' }); await hold('#btn-start');
  await p.waitForSelector('#play-choice:not(.hidden)', { timeout: 6000 });
  await p.click('#btn-choice-capy'); await p.waitForSelector('#scr-arcade.active');
  const left0 = await p.textContent('#arc-left'); check(/^\d+:\d\d$/.test(left0), 'таймер сессии в меню: ' + left0);

  await p.click('.arc-tile[data-game="race"]'); await p.waitForSelector('#scr-game.active');
  await p.waitForSelector('.race-pick', { timeout: 5000 });
  const dad = await T('arcade.race.dad'), kid = await T('arcade.race.kid');
  const names = await p.locator('.race-ava[data-id] .race-nm').allTextContents();
  check(names.includes(kid) && !names.includes(dad) && names.length === 1, 'в выборе только «' + kid + '», без «' + dad + '»: ' + names.join(', '));
  check(await p.locator('.race-ava.add').isVisible(), 'есть «+», чтобы добавить игрока');
  const ava = await p.locator('.race-ava[data-id="kid"]').boundingBox();
  check(ava && ava.width >= 130 && ava.height >= 110, 'кнопки игроков большие: ' + Math.round(ava.width) + '×' + Math.round(ava.height));
  check(await p.locator('.race-ava[data-id="kid"]').evaluate(el => el.classList.contains('sel')), 'выбран ребёнок');
  await shot('01-picker');

  // добавить и переименовать игрока
  await p.click('.race-ava.add'); await p.waitForSelector('.race-form input.race-name');
  await p.fill('.race-name', LANG === 'ru' ? 'Мама' : 'Mom');
  await p.click('.race-emo-pick[data-em="👩"]'); await p.click('[data-save]');
  await p.waitForSelector('.race-ava[data-id]:has-text("' + (LANG === 'ru' ? 'Мама' : 'Mom') + '")');
  check((await p.locator('.race-ava[data-id]').count()) === 2, 'второго игрока добавили');
  const momId = await arc(() => S.race.players.find(x => x.custom).id);

  await p.click('.race-ava[data-id="kid"]'); await p.click('.race-go');
  await sleep(500);
  check((await arc(() => window.__arc.st.phase)) === 'run', 'заезд начался');
  check((await arc(() => window.__arc.st.level)) === 1 && (await arc(() => window.__arc.st.hearts)) === 3, 'старт: уровень 1, 3 сердца');
  check((await arc(() => Math.abs(window.__arc.st.speed - window.__arc.speeds[0]) < .001)), 'стартовая скорость спокойная: ' + (await arc(() => window.__arc.st.speed)));
  check(await vis('#game-left'), 'таймер сессии виден во время гонки');

  // уровень 2 — тост и заметный рост скорости
  await arc(() => { window.__arc.levelSecs = 0.8; window.__arc.st.driveT = 0.8; });
  await p.waitForFunction(() => window.__arc.st.level >= 2, null, { timeout: 4000 });
  const lv2 = await arc(() => ({ l: window.__arc.st.level, sp: window.__arc.st.speed, toast: document.querySelector('.arc-toast') && document.querySelector('.arc-toast').textContent, toastOn: document.querySelector('.arc-toast').classList.contains('show') }));
  check(lv2.l === 2, 'уровень повысился до 2');
  check(Math.abs(lv2.sp - (await arc(() => window.__arc.speeds[1]))) < .001, 'скорость ступени 2: ' + lv2.sp);
  const upText = await T('arcade.race.levelUp', { n: 2 });
  check(lv2.toastOn && lv2.toast === upText, 'тост повышения: «' + lv2.toast + '» (ждали «' + upText + '»)');
  await shot('02-levelup');

  // до максимума за короткое «время», столкновение не сбрасывает уровень
  await arc(() => { window.__arc.levelSecs = 0.3; window.__arc.st.driveT = 2; });
  await p.waitForFunction(() => window.__arc.st.level === window.__arc.speeds.length, null, { timeout: 4000 });
  const maxL = await arc(() => ({ l: window.__arc.st.level, sp: window.__arc.st.speed, n: window.__arc.speeds.length }));
  check(maxL.l === maxL.n && Math.abs(maxL.sp - (await arc(() => window.__arc.speeds[window.__arc.speeds.length - 1]))) < .001, 'достигнут максимум: ур. ' + maxL.l + ', скорость ' + maxL.sp);
  await arc(() => { window.__arc.st.dist = 180; window.__arc.st.carrots = 8; window.__arc.st.stars = 2; });
  const before = await arc(() => ({ l: window.__arc.st.level, h: window.__arc.st.hearts }));
  check(await arc(() => window.__arc.crash()), 'столкновение снимает сердце');
  await sleep(200);
  const afterHit = await arc(() => ({ l: window.__arc.st.level, h: window.__arc.st.hearts, bump: window.__arc.st.bump }));
  check(afterHit.h === before.h - 1 && afterHit.l === before.l, 'уровень не сброшен после удара (' + afterHit.l + '), сердец ' + afterHit.h);
  check(afterHit.bump > 0, 'короткое замедление после удара');

  // два удара подряд нельзя, пока действует неуязвимость
  check(!(await arc(() => window.__arc.crash())), 'во время замедления повторный удар не считается');
  await p.waitForFunction(() => window.__arc.st.bump <= 0 && !window.__arc.st.ended, null, { timeout: 3000 });
  await arc(() => window.__arc.crash());
  await p.waitForFunction(() => window.__arc.st.bump <= 0 && !window.__arc.st.ended, null, { timeout: 3000 });
  await arc(() => window.__arc.crash()); // третье — финиш
  await p.waitForSelector('.race-end', { timeout: 5000 });
  const end = await arc(() => {
    const s = window.__arc.st, info = s.endInfo;
    return { phase: s.phase, hearts: s.hearts, score: info.score, isPB: info.isPB, isChamp: info.isChamp, text: document.querySelector('.race-end-title').textContent, rec: (document.querySelector('.race-newrec') || {}).textContent, shown: document.querySelector('.race-end-score').textContent };
  });
  check(end.phase === 'end' && end.hearts === 0, 'финиш после 3 столкновений');
  check(end.text === (await T('arcade.race.finish')), 'заголовок: «' + end.text + '»');
  const expectScore = await arc(() => Math.round(window.__arc.st.dist) + window.__arc.st.carrots * 15 + window.__arc.st.stars * 40);
  check(end.score === expectScore && end.shown === String(expectScore), 'счёт = путь + морковки×15 + звёзды×40: ' + end.score);
  check(end.isPB && end.isChamp && end.rec === (await T('arcade.race.newBest')), 'первый заезд — «Новый рекорд!»: ' + end.rec);
  await sleep(2400); await shot('03-finish-record');

  // таблица
  await p.click('[data-board]'); await p.waitForSelector('.race-board');
  const board = await arc(() => {
    const rows = Array.from(document.querySelectorAll('.race-top li')).map(li => li.innerText);
    const pbs = Array.from(document.querySelectorAll('.rb-pb')).map(x => x.innerText);
    return { rows, pbs, n: document.querySelectorAll('.race-top li').length };
  });
  check(board.n >= 1 && board.rows[0].includes(String(end.score)), 'топ-10 содержит счёт ' + end.score);
  check(board.pbs.some(x => x.includes(kid) && x.includes(String(end.score))), 'личный рекорд малыша в таблице');
  await sleep(2000); await shot('04-leaderboard');
  await p.click('[data-close]'); await p.waitForSelector('.race-end');

  // ещё раз — тот же игрок, меньший счёт не бьёт рекорд
  await p.click('.race-again'); await sleep(400);
  check((await arc(() => window.__arc.st.phase)) === 'run', '«Ещё раз» стартует новый заезд');
  await arc(() => { const s = window.__arc.st; s.dist = 20; s.carrots = 1; s.stars = 0; s.hearts = 1; s.bump = 0; });
  await arc(() => window.__arc.crash());
  await p.waitForSelector('.race-end', { timeout: 5000 });
  const end2 = await arc(() => window.__arc.st.endInfo);
  check(!end2.isPB && !end2.isChamp, 'меньший счёт не новый рекорд (' + end2.score + ')');
  check(await vis('.race-vs'), 'показан лучший результат');

  // перезагрузка — рекорды на месте
  await p.reload(); await p.waitForSelector('#scr-arcade.active', { timeout: 8000 });
  const saved = await arc(() => ({ runs: (S.race.runs || []).length, kid: (S.race.players.find(x => x.id === 'kid') || {}).best, mom: (S.race.players.find(x => x.custom) || {}).name, n: (S.race.players || []).length }));
  check(saved.runs >= 2 && saved.kid === end.score, 'после перезагрузки рекорд малыша сохранён: ' + saved.kid);
  check(saved.n === 2 && saved.mom === (LANG === 'ru' ? 'Мама' : 'Mom'), 'добавленный игрок сохранился: ' + saved.mom);

  await p.click('.arc-tile[data-game="race"]'); await p.waitForSelector('.race-pick');
  const kidBest = await p.locator('.race-ava[data-id="kid"] .race-pb').textContent();
  check(kidBest.includes(String(end.score)), 'на кнопке малыша виден рекорд: ' + kidBest);

  // добавленная мама выбивает общий рекорд
  await p.click('.race-ava[data-id="' + momId + '"]'); await p.click('.race-go'); await sleep(400);
  await arc(() => { const s = window.__arc.st; s.dist = 400; s.carrots = 12; s.stars = 3; s.hearts = 1; s.bump = 0; });
  const momScore = await arc(() => Math.round(window.__arc.st.dist) + window.__arc.st.carrots * 15 + window.__arc.st.stars * 40);
  await arc(() => window.__arc.crash());
  await p.waitForSelector('.race-end', { timeout: 5000 });
  const end3 = await arc(() => window.__arc.st.endInfo);
  const momName = LANG === 'ru' ? 'Мама' : 'Mom';
  check(end3.isChamp && end3.isPB && end3.score === momScore && momScore > end.score, 'мама бьёт общий рекорд: ' + end3.score);
  check((await p.textContent('.race-newrec')) === (await T('arcade.race.newBest')), 'снова «Новый рекорд!»');
  await p.click('[data-board]'); await p.waitForSelector('.race-board');
  const top1 = await p.locator('.race-top li').first().innerText();
  check(top1.includes(momName) && top1.includes(String(momScore)), 'в топе первая — мама: ' + top1.replace(/\s+/g, ' '));
  await shot('05-mom-record');

  check(errs.length === 0, 'нет ошибок JS' + (errs.length ? ': ' + errs.slice(0, 4).join(' || ') : ''));
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
})().catch(e => { console.error(e); process.exit(1); });
