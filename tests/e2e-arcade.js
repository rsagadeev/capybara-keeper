/* v0.8.0: выбор после «Дать телефон» (Капибара или YouTube/Roblox) и 4 игры: гонки, кубический мир (3D), наряды, футбол.
 * Мобильный экран iPhone (390×844), ввод пальцем/мышью симулируется. Напоминание приходит во время игры — игра останавливается.
 * Запуск: TEST_LANG=ru BASE_URL=http://localhost:8765/ node tests/e2e-arcade.js   (и TEST_LANG=en) */
const { chromium } = require('playwright-core');
const fs = require('fs');
const OUT = '/workspace/capybara-pet/screenshots-review/v08/';
const LANG = process.env.TEST_LANG || 'ru', ROOT = process.env.BASE_URL || 'http://localhost:8765/', PFX = LANG + '-';
const SHOTS = process.env.SHOTS !== '0';
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) { fails++; process.exitCode = 1; } };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: false, locale: LANG === 'ru' ? 'ru-RU' : 'en-US' });
  await ctx.addInitScript(() => { window.__spoken = []; if (window.speechSynthesis) speechSynthesis.speak = u => { window.__spoken.push(u.text); }; });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebGL|GPU stall|GroupMarkerNotSet/.test(m.text())) errs.push('console: ' + m.text()); });
  const T = (k, v) => p.evaluate(([k, v]) => t(k, v), [k, v]);
  const shot = async n => { if (!SHOTS) return; await p.screenshot({ path: OUT + PFX + n + '.png' }); console.log('shot', OUT + PFX + n + '.png'); };
  const arc = f => p.evaluate(f);
  const vis = s => p.locator(s).isVisible();
  const hold = async (sel, ms = 600) => { const bb = await p.locator(sel).boundingBox(); await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await sleep(ms); await p.mouse.up(); await sleep(250); };

  // ---------- быстрый вход ----------
  await p.goto(ROOT + '?hold=300'); await p.waitForSelector('#scr-welcome.active', { timeout: 20000 });
  await p.click('#btn-demo'); await p.waitForSelector('#scr-name.active'); await p.fill('#pet-name', LANG === 'ru' ? 'Капа' : 'Capy'); await p.click('#btn-name-next');
  await p.waitForSelector('#scr-setup.active'); await p.click('#btn-setup-next'); await p.waitForSelector('#scr-notify.active'); await p.click('#btn-notify-next'); await p.waitForSelector('#scr-home.active');
  await sleep(500); if (await vis('#how-modal')) { await p.click('#btn-how-ok'); await sleep(200); }
  check(!(await vis('#btn-choice-capy')) && !(await p.locator('#scr-home .arc-tile').count()), 'главный экран не изменился: игр там нет');

  // ---------- «Дать телефон» → выбор ----------
  await p.click('#btn-give'); await p.waitForSelector('#sheet-give', { state: 'visible' }); await hold('#btn-start');
  await p.waitForSelector('#scr-play.active', { timeout: 5000 });
  const t0 = Date.now(); await p.waitForSelector('#play-choice:not(.hidden)', { timeout: 6000 });
  check(Date.now() - t0 < 4000, 'выбор появляется быстро (' + (Date.now() - t0) + ' мс)');
  check((await p.textContent('#btn-choice-capy .choice-t')) === (await T('arcade.choiceCapy')), 'кнопка 1: «' + (await T('arcade.choiceCapy')) + '»');
  check((await p.textContent('#btn-go-play .choice-t')) === (await T('arcade.choiceApps')), 'кнопка 2: «' + (await T('arcade.choiceApps')) + '»');
  const bb1 = await p.locator('#btn-choice-capy').boundingBox(), bb2 = await p.locator('#btn-go-play').boundingBox();
  check(bb1.height >= 90 && bb2.height >= 90 && bb1.width > 300, 'кнопки большие: ' + Math.round(bb1.width) + '×' + Math.round(bb1.height));
  await sleep(500); await shot('01-choice');

  // ---------- меню ----------
  await p.click('#btn-choice-capy'); await p.waitForSelector('#scr-arcade.active');
  check((await p.locator('#arc-menu .arc-tile').count()) === 5, 'в меню 5 плиток, включая «Преврати меня!»');
  check(await p.locator('.arc-tile[data-game="makeover"]').isVisible(), 'пятая плитка — превращение голосом');
  check((await arc(() => S.active.stage)) === 'arcade', 'сессия помнит, что ребёнок в играх');
  const left1 = await p.textContent('#arc-left'); check(/^\d+:\d\d$/.test(left1), 'таймер сессии виден в меню: ' + left1);
  await sleep(400); await shot('02-menu');
  // перезагрузка возвращает в меню, таймер продолжается
  await p.reload(); await p.waitForSelector('#scr-arcade.active', { timeout: 8000 });
  check(true, 'после перезагрузки — снова меню игр');

  // ---------- a) гонки ----------
  await p.click('.arc-tile[data-game="race"]'); await p.waitForSelector('#scr-game.active'); await sleep(400);
  await p.waitForSelector('.race-pick .race-go', { timeout: 5000 });
  await p.click('.race-ava[data-id="kid"]'); await p.click('.race-go');
  await p.waitForFunction(() => window.__arc && window.__arc.st && window.__arc.st.phase === 'run', null, { timeout: 5000 });
  await p.waitForFunction(() => window.__arc.st.tap, null, { timeout: 2500 });
  check(true, 'гонки запущены');
  check(!(await vis('.race-tilt')), 'кнопки «Наклон» больше нет');
  check((await arc(() => window.__arc.st.tap && !window.__arc.st.tilt)) === true, 'без датчика наклона — управление пальцем');
  check((await arc(() => { const b = document.querySelector('.arc-toast'); return b && b.classList.contains('show') && b.textContent; })) === (await T('arcade.race.hintTap')), 'тост: рули пальцем');
  const box = await p.locator('#arc-host').boundingBox();
  const lane0 = await arc(() => window.__arc.st.target);
  await p.mouse.click(box.x + box.width * .85, box.y + box.height * .6); await sleep(300);
  const lane1 = await arc(() => window.__arc.st.target);
  check(lane1 === lane0 + 1, 'нажатие справа — руль вправо (' + lane0 + ' → ' + lane1 + ')');
  await p.mouse.click(box.x + box.width * .15, box.y + box.height * .6); await p.mouse.click(box.x + box.width * .15, box.y + box.height * .6); await sleep(300);
  check((await arc(() => window.__arc.st.target)) === lane1 - 2, 'нажатие слева — руль влево');
  await p.keyboard.press('ArrowRight');
  // едем: подруливаем к ближайшей морковке
  for (let i = 0; i < 40; i++) {
    await arc(() => { const s = window.__arc.st, o = (s.objs || []).filter(o => o.k === 'carrot' && !o.done && o.z > 0).sort((a, b) => a.z - b.z)[0]; if (o) s.target = o.lane; });
    await sleep(250);
    if (i === 18) await shot('03-race');
  }
  const rs = await arc(() => { const s = window.__arc.st; return { d: s.dist, c: s.carrots, st: s.stars, h: s.hits }; });
  check(rs.d > 5, 'машинка едет (дистанция ' + rs.d.toFixed(1) + ')');
  check(rs.c >= 1, 'собраны морковки: ' + rs.c + ', звёзды: ' + rs.st + ', столкновений: ' + rs.h);
  await p.click('#btn-game-back'); await p.waitForSelector('#scr-arcade.active');
  check((await arc(() => ARC.id)) == null, 'кнопка «Меню» останавливает игру');

  // ---------- d) футбол ----------
  await p.click('.arc-tile[data-game="goal"]'); await p.waitForSelector('#scr-game.active'); await sleep(700);
  const gb = await p.locator('#arc-host').boundingBox();
  // настоящий свайп пальцем от мяча вверх
  await p.mouse.move(gb.x + gb.width / 2, gb.y + gb.height * .8); await p.mouse.down();
  for (let k = 1; k <= 6; k++) { await p.mouse.move(gb.x + gb.width / 2 - k * 12, gb.y + gb.height * (.8 - k * .06)); await sleep(16); }
  await p.mouse.up(); await sleep(300);
  check((await arc(() => window.__arc.st.shots)) === 1, 'свайп — удар по мячу');
  await sleep(1200); await shot('04-goal');
  await sleep(1200);
  for (let i = 0; i < 7; i++) { await p.evaluate(fx => window.__arc.st.shootAt(fx, .55), i % 2 ? .12 : .88); await sleep(2600); if (i === 1) await shot('04b-goal-score'); }
  const gs = await arc(() => { const s = window.__arc.st; return { shots: s.shots, goals: s.goals, saves: s.saves }; });
  check(gs.shots >= 5 && gs.goals >= 3, 'голы забиваются часто: ' + gs.goals + ' из ' + gs.shots + ' (сейвов ' + gs.saves + ')');
  check((await p.textContent('#goal-n')) === String(gs.goals), 'счёт на экране: ' + gs.goals);
  await p.click('#btn-game-back'); await p.waitForSelector('#scr-arcade.active');

  // ---------- c) наряды ----------
  await p.click('.arc-tile[data-game="dress"]'); await p.waitForSelector('#scr-game.active'); await sleep(800);
  check((await p.locator('.dr-tab').count()) === 6, '6 вкладок одежды');
  await p.click('.dr-tab[data-slot="hat"]'); await p.click('.dr-item[data-id="crown"]');
  await p.click('.dr-tab[data-slot="glasses"]'); await p.click('.dr-item[data-id="stars"]');
  await p.click('.dr-tab[data-slot="body"]'); await p.click('.dr-item[data-id="rocker"]');
  await p.click('.dr-tab[data-slot="hand"]'); await p.click('.dr-item[data-id="guitar"]');
  let of = await arc(() => Object.assign({}, window.__arc.outfit));
  check(of.hat === 'crown' && of.glasses === 'stars' && of.body === 'rocker' && of.hand === 'guitar', 'слои надеваются вместе: ' + JSON.stringify(of));
  await sleep(300); await shot('05-dress-rocker');
  await p.click('.dr-actions [data-a="reset"]'); await p.click('.dr-tab[data-slot="hat"]'); await p.click('.dr-item[data-id="cap"]');
  await p.click('.dr-tab[data-slot="hand"]'); await p.click('.dr-item[data-id="balloon"]');
  await p.click('.dr-tab[data-slot="costume"]'); await p.click('.dr-item[data-id="dino"]');
  of = await arc(() => Object.assign({}, window.__arc.outfit));
  check(of.costume === 'dino' && !of.hat, 'костюм динозавра снимает шапку');
  await sleep(300); await shot('05b-dress-dino');
  await p.click('.dr-actions [data-a="save"]'); await sleep(200);
  check((await p.locator('.dr-saved-item').count()) === 1, 'наряд сохранён');
  const looks0 = await arc(() => (S.looks || []).length);
  await p.click('.dr-actions [data-a="wear"]'); await sleep(600);
  const ws = await arc(() => ({ id: S.pet.lookId, n: (S.looks || []).length, img: (S.pet.img || '').slice(0, 20) }));
  check(!!ws.id && ws.n > looks0 && /^data:image/.test(ws.img), 'наряд надет на питомца (образ ' + ws.id + ')');
  await p.click('#btn-game-back'); await p.waitForSelector('#scr-arcade.active');

  // ---------- b) кубический мир ----------
  await p.click('.arc-tile[data-game="walk"]'); await p.waitForSelector('#scr-game.active');
  await p.waitForFunction(() => window.__arc && window.__arc.game === 'walk' && window.__arc.st, null, { timeout: 20000 }).catch(() => {});
  const gl = await arc(() => !!(window.__arc && window.__arc.st));
  check(gl, '3D-мир загрузился (three.js)');
  if (gl) {
    await sleep(1200);
    const j = await p.locator('.joy').boundingBox(); const jc = { x: j.x + j.width / 2, y: j.y + j.height / 2 };
    await p.mouse.move(jc.x, jc.y); await p.mouse.down(); await p.mouse.move(jc.x + 40, jc.y - 30, { steps: 4 }); await sleep(900);
    await p.mouse.up(); await sleep(200);
    const mv = await arc(() => window.__arc.st.moved);
    check(mv > .5, 'джойстик двигает персонажа (' + mv.toFixed(2) + ')');
    await p.click('.jump-btn'); await sleep(120);
    const jy = await arc(() => ({ j: window.__arc.st.jumps, g: window.__arc.st.onGround }));
    check(jy.j === 1 && !jy.g, 'кнопка «Прыг!» — прыжок');
    await sleep(800);
    await p.keyboard.down('ArrowUp'); await sleep(600); await p.keyboard.up('ArrowUp');
    // подбираем монетку: ставим персонажа рядом с ней
    await arc(() => { const s = window.__arc.st, c = s.coinList()[0]; s.pos.set(c[0], c[1] - .8, c[2]); s.vy = 0; });
    await sleep(500);
    const wc = await arc(() => ({ c: window.__arc.st.coins, t: window.__arc.st.total }));
    check(wc.c >= 1 && wc.t >= 8, 'монетка собрана: ' + wc.c + ' / ' + wc.t);
    await arc(() => { const s = window.__arc.st; s.pos.set(-8.5, 1, -1.5); s.face = .35; });
    await sleep(900); await p.click('.jump-btn').catch(() => {}); await sleep(220); await shot('06-walk');
  } else console.log('WebGL недоступен в этом Chrome:', await p.textContent('#arc-host'));

  // ---------- напоминание приходит прямо во время игры ----------
  await p.click('#btn-game-back'); await p.waitForSelector('#scr-arcade.active');
  await p.click('.arc-tile[data-game="race"]'); await p.waitForSelector('#scr-game.active'); await sleep(400);
  await arc(() => { S.active.warnAt = Date.now() + 1200; save(); });
  await p.waitForSelector('#scr-remind.active', { timeout: 6000 });
  check((await arc(() => ARC.id)) == null, 'напоминание закрывает игру — дальше обычный финал');
  await arc(() => { S.active.end = Date.now() + 1000; save(); });
  await p.waitForSelector('#scr-mission.active', { timeout: 8000 });
  check(true, 'время вышло — открыта финальная миссия (Я готов → взрослый → звезда)');

  // ---------- кнопка «YouTube / Roblox» — прежний путь ----------
  await arc(() => { S.active = null; save(); show('scr-home'); });
  await p.click('#btn-give'); await p.waitForSelector('#sheet-give', { state: 'visible' }); await hold('#btn-start');
  await p.waitForSelector('#play-choice:not(.hidden)', { timeout: 6000 }); await p.click('#btn-go-play');
  await p.waitForSelector('#play-hint:not(.hidden)'); check(await vis('#btn-open-yt') && await vis('#btn-open-roblox'), 'YouTube / Roblox — прежняя подсказка с кнопками приложений');
  await p.click('#btn-hint-ok'); await p.waitForSelector('#play-wait:not(.hidden)');
  check(await vis('#btn-wait-capy'), 'на экране ожидания можно передумать и поиграть с Капибарой');
  await p.click('#btn-wait-capy'); await p.waitForSelector('#scr-arcade.active'); check(true, '… и открывается меню игр');
  await p.click('#btn-arc-back'); await p.waitForSelector('#play-choice:not(.hidden)'); check(true, '«Назад» из меню — снова выбор');

  check(errs.length === 0, 'нет ошибок JS' + (errs.length ? ': ' + errs.slice(0, 4).join(' || ') : ''));
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
})().catch(e => { console.error(e); process.exit(1); });
