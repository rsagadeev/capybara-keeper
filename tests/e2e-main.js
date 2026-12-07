/* Главный сквозной тест v0.8.0: сон → сессия → напоминание → игра с капибарой (покорми / мяч / купание / расчёска) → засыпает → «Отдать телефон» → подтверждение взрослым → звезда.
 * Запуск: сервер `PORT=8765 node server/server.js` (после `sh build.sh`), затем
 *   TEST_LANG=ru BASE_URL=http://localhost:8765/ node tests/e2e-main.js   (и TEST_LANG=en) */
const { chromium } = require('playwright-core');
const fs = require('fs');
const H = require('./game-helpers.js');
const OUT = '/workspace/capybara-pet/screenshots-review/v04/';
const OUT6 = '/workspace/capybara-pet/screenshots-review/v06/';
const OUT061 = '/workspace/capybara-pet/screenshots-review/v061/';
const LANG = process.env.TEST_LANG || 'ru';
const ROOT = process.env.BASE_URL || 'http://localhost:8765/';
const BASE = ROOT + '?speed=60';
const PFX = LANG + '-';
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(OUT6, { recursive: true });
fs.mkdirSync(OUT061, { recursive: true });
let fails = 0;
const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) { fails++; process.exitCode = 1; } };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true, locale: LANG === 'ru' ? 'ru-RU' : 'en-US' });
  // голос: записываем, что капибара говорит (фолбэк без уведомлений)
  await ctx.addInitScript(() => { window.__spoken = []; if (window.speechSynthesis) speechSynthesis.speak = u => { window.__spoken.push(u.text); }; });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push('console: ' + m.text()); });
  const shot = async n => { await p.screenshot({ path: OUT + PFX + n + '.png' }); console.log('shot', OUT + PFX + n + '.png'); };
  const shot6 = async n => { await p.screenshot({ path: OUT6 + PFX + n + '.png' }); console.log('shot', OUT6 + PFX + n + '.png'); };
  const shot061 = async n => { await p.screenshot({ path: OUT061 + PFX + n + '.png' }); console.log('shot', OUT061 + PFX + n + '.png'); };
  const hold = async (sel, ms = 2200) => { const bb = await p.locator(sel).boundingBox(); await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await sleep(ms); await p.mouse.up(); await sleep(250); };
  const vis = sel => p.locator(sel).isVisible();
  const st = () => p.evaluate(() => JSON.parse(localStorage.getItem('capy.v1')));
  const T = (k, v) => p.evaluate(([k, v]) => t(k, v), [k, v]);
  const unlock = async () => { await sleep(200); await hold('#gate-hold'); };
  const dismissHow = async () => { if (await vis('#how-modal')) { await p.click('#btn-how-ok'); await sleep(200); } };
  const openGive = async () => {
    if (!(await vis('#sheet-give'))) { await p.click('#btn-give'); await p.waitForSelector('#sheet-give', { state: 'visible' }); }
  };
  const startFromHome = async () => { await openGive(); await hold('#btn-start'); };
  const openSettings = async () => {
    await hold('#btn-open-parent'); await p.waitForSelector('#scr-parent.active');
    await p.click('#btn-p-settings'); await p.waitForSelector('#scr-settings.active');
  };
  const backHome = async () => {
    if (await vis('#scr-settings')) { await p.click('#scr-settings [data-back]'); await p.waitForSelector('#scr-parent.active'); }
    if (await vis('#scr-parent')) { await p.click('#scr-parent [data-back]'); await p.waitForSelector('#scr-home.active'); }
    await sleep(200);
  };


  // ---------- приветствие и язык ----------
  await p.goto(BASE); await p.waitForSelector('#scr-welcome.active', { timeout: 20000 }); await sleep(700);
  check((await p.evaluate(() => I18N.lang)) === LANG, 'язык по умолчанию: ' + LANG);
  check((await p.textContent('h1')) === (await T('app.name')), 'заголовок: ' + (await p.textContent('h1')));
  const other = LANG === 'ru' ? 'en' : 'ru';
  await p.click(`#lang-pick-welcome button[data-lang="${other}"]`); await sleep(150); const lead2 = await p.textContent('#scr-welcome .lead');
  await p.click(`#lang-pick-welcome button[data-lang="${LANG}"]`); await sleep(150);
  check(lead2 !== (await p.textContent('#scr-welcome .lead')), 'переключатель языка работает');
  check(!(await p.locator('#scr-session, #home-rings, .act-btn, #ball, #tray').count()), 'мини-игр и колец ухода больше нет');
  await shot('01-welcome');
  // ---------- онбординг ----------
  await p.click('#btn-welcome-next'); await p.click('#btn-how-start'); await p.click('#btn-demo'); await p.waitForSelector('#scr-name.active');
  await p.fill('#pet-name', LANG === 'ru' ? 'Капа' : 'Capy'); await p.click('#btn-name-next');
  await p.waitForSelector('#scr-setup.active'); await p.click('#setup-age button[data-v="7"]'); await sleep(200);
  await shot('02-setup');
  await p.click('#btn-setup-next'); await p.click('#btn-whom-next'); await p.waitForSelector('#scr-notify.active'); await sleep(400);
  check((await p.textContent('#notify-status')) === (await T('notify.off')), 'уведомления ещё не включены');
  await shot('03-notify');
  await p.click('#btn-notify-next'); await p.waitForSelector('#scr-home.active'); await sleep(1400);
  let s = await st();
  check(s.onboarded && s.settings.age === 7, 'онбординг сохранён, возраст 7');
  check(s.rewards.map(r => r.cost).join(',') === '3,5,10,15', 'награды по умолчанию 3/5/10/15');
  check(await p.evaluate(() => homePet.stage.classList.contains('sleep')), 'на главной капибара спит');
  check(await vis('#how-modal'), 'на первом запуске показано «Как это работает»');
  const howTxt = await p.textContent('#how-modal');
  check(howTxt.includes(await T('home.how1')) && howTxt.includes(await T('home.how3')), 'три шага: запустить, играть в любом приложении, капибара позовёт');
  await dismissHow();
  check(!(await vis('#how-modal')), 'после «Понятно» подсказка закрывается');
  check(await vis('#btn-give') && await vis('#btn-open-parent'), 'на главной только «Дать телефон» и вход для взрослого');
  check(!(await vis('#dur-rings')) && !(await vis('#ctx-chips')) && !(await vis('#btn-home-photo')), 'длительность, контекст и фото на главной не показываются');
  await p.click('#pet-home-host'); await sleep(700);
  check(await p.evaluate(() => homePet.stage.classList.contains('sleep')), 'нажатие не будит (без зазывания)');
  await sleep(2000);
  await shot('04-home-sleeping');
  await shot6('home');
  await hold('#btn-open-parent'); await p.waitForSelector('#scr-parent.active');
  check(await vis('#btn-parent-photo'), 'в родительской части есть кнопка сфотографировать игрушку');
  check((await p.textContent('#btn-parent-photo-t')) === (await T('settings.photo')), 'кнопка фото: «' + (await p.textContent('#btn-parent-photo-t')) + '»');
  await p.click('#btn-parent-photo'); await p.waitForSelector('#scr-photo.active'); await sleep(300);
  check(await vis('#btn-photo-camera') && await vis('#btn-photo-gallery'), 'на экране фото есть и камера, и галерея');
  check((await p.textContent('#scr-photo .lead')).length > 10 && (await p.textContent('#photo-tips')).length > 20, 'есть подсказка про свет и ровный фон');
  check(!(await vis('#btn-photo-restore')), 'у демо-капибары нет кнопки «вернуть плюшевую»');
  await shot('13-photo-entry');
  await p.click('#btn-photo-back'); await p.waitForSelector('#scr-parent.active');
  await p.click('#scr-parent [data-back]'); await p.waitForSelector('#scr-home.active');
  check((await st()).stars === 0 && (await st()).pet.kind === 'demo', 'назад из фото: звёзды и питомец на месте');
  // длительность, напоминание и контекст — в настройках
  await openSettings();
  await p.click('#dur-rings .ring-btn[data-min="20"]'); await sleep(150);
  check((await st()).settings.minutes === 20, 'в настройках выбрали 20 минут');
  await p.click('#dur-rings .ring-btn[data-min="c"]'); await sleep(150); await p.click('#dur-plus'); await sleep(150);
  check((await st()).settings.minutes === 30 && await vis('#custom-dur'), 'своя длительность: 30');
  await p.click('#dur-rings .ring-btn[data-min="10"]'); await sleep(150);
  await p.click('#set-warn button[data-v="2"]'); await p.click('#ctx-chips .chip[data-ctx="restaurant"]'); await sleep(150);
  check((await st()).settings.minutes === 10 && (await st()).settings.warnMin === 2 && (await st()).settings.ctx === 'restaurant', 'настройки сессии: 10 мин, напоминание 2, кафе');
  await shot6('settings');
  await backHome();
  // ---------- сессия ----------
  await p.click('#btn-give'); await p.waitForSelector('#sheet-give', { state: 'visible' });
  check((await p.textContent('#btn-start .hold-text')).includes('10'), 'в листе выбраны последние 10 минут');
  await sleep(400);
  await shot6('sheet');
  await p.click('#give-mins .give-min[data-min="15"]'); await sleep(150);
  check((await p.textContent('#btn-start .hold-text')).includes('15'), 'в листе можно сменить на 15');
  await p.click('#give-mins .give-min[data-min="10"]'); await sleep(150);
  await p.click('#btn-start'); await sleep(300);
  check(await vis('#scr-home') && await vis('#sheet-give'), 'короткое нажатие не запускает сессию');
  await startFromHome();
  check(await vis('#scr-play') && await vis('#play-greet'), 'сессия началась: ритуал приветствия, не список игр');
  s = await st(); const a = s.active;
  check(a && a.minutes === 10 && a.ctx === 'restaurant' && Math.abs((a.end - a.warnAt) - 120000 / 60) < 5, 'сессия: 10 мин, напоминание за 2 мин, контекст «в кафе»');
  const gid = a.game;
  check(['feed', 'ball', 'bath', 'brush'].includes(gid), 'игра выбрана заранее, при старте сессии: ' + gid);
  const name = LANG === 'ru' ? 'Капа' : 'Capy';
  const variants = await p.evaluate(g => {
    const n = (tv('games.' + g + '.warn') || []).length, out = [];
    for (let i = 0; i < n; i++) { S.active.pushVar = i; out.push(pushTexts()); }
    return out;
  }, gid);
  check(variants.length === 4, 'у каждой игры 4 варианта пуша: ' + variants.length);
  check(new Set(variants.map(x => x.warn.title)).size === variants.length, 'варианты предупреждения не повторяются');
  const starRe = LANG === 'ru' ? /звёздочк/ : /star/i;
  const endRe = LANG === 'ru' ? /Время вышло/ : /Time's up/;
  check(variants.every(x => x.warn.title.includes(name) && x.end.title.includes(name)), 'в заголовках есть имя питомца');
  check(variants.every(x => starRe.test(x.warn.body) && starRe.test(x.end.body)), 'и предупреждение, и финал упоминают звёздочку');
  check(variants.every(x => endRe.test(x.end.title)), 'финальный пуш: «Время вышло — … ждёт тебя»');
  const pt = variants[0];
  check(pt.warn.title.length > 8 && pt.end.body.length > 10, 'тексты пушей называют настроение и игру: «' + pt.warn.title + '» / «' + pt.end.title + '»');
  // вернём случайный вариант, как при живом запуске
  await p.evaluate(() => { S.active.pushVar = pickPushVar(S.active.game); });
  await sleep(600);
  check(await p.evaluate(() => playPet.stage.classList.contains('m-joy')), 'состояние «радость» при приветствии');
  const greet = await p.textContent('#greet-bubble');
  const greetT = await T('play.greet', { n: 10 });
  check(greet === greetT, 'большое облачко приветствия: ' + greet.slice(0, 80));
  check(await vis('#stroke-hint'), 'подсказка «Погладь меня!»');
  await p.click('#pet-play-host'); await sleep(200);
  check(await p.evaluate(() => !!document.querySelector('#pet-play-host .heart, #pet-play-host .pet-body.squish')), 'поглаживание: сердечки или сжимание');
  await p.waitForSelector('#play-choice:not(.hidden) #btn-go-play', { timeout: 5000 });
  // радость: глаза открыты, веки не видны (не плоские пятна поверх зрачков)
  const lids = await p.evaluate(async () => {
    pets.forEach(x => { x.stage.classList.remove('blink'); clearTimeout(x._bt); });
    await new Promise(r => setTimeout(r, 250));
    const sh = document.querySelector('#pet-play-host .lid-shape');
    if (!sh) return { ok: false };
    const cs = getComputedStyle(sh);
    return { ok: true, opacity: parseFloat(cs.opacity), joy: playPet.stage.classList.contains('m-joy') };
  });
  check(lids.ok && lids.joy && lids.opacity === 0, 'в радости веки скрыты, глаза открыты (opacity ' + lids.opacity + ')');
  await sleep(80);
  await shot('05-greet-ritual');
  await p.click('#btn-go-play');
  await p.waitForSelector('#play-hint:not(.hidden)', { timeout: 5000 });
  check((await p.textContent('#hint-title')) === (await T('play.hintVoice')), 'подсказка «закрой меня и играй»');
  const spokenGo = await p.evaluate(() => window.__spoken.join(' | '));
  check(spokenGo.includes((await T('play.hintVoice')).slice(0, 16)), 'голос: «Закрывай меня и играй»');
  check(await vis('#btn-open-yt') && await vis('#btn-open-roblox'), 'дополнительно можно открыть YouTube и Roblox');
  await sleep(400); await shot('05b-go-play-hint');
  await p.click('#btn-hint-ok');
  await p.waitForSelector('#play-wait:not(.hidden)', { timeout: 5000 });
  check((await p.textContent('#wait-title')) === (await T('play.wait')), 'экран ожидания: «Я жду тебя»');
  check(!(await p.locator('#btn-stop, .lock-btn').count()), 'замка в углу больше нет');
  check(await vis('#btn-play-adult'), 'есть кнопка «Для взрослого»');
  check(await p.evaluate(() => waitPet.stage.classList.contains('m-wait')), 'состояние «ожидание» в домике');
  await sleep(300); await shot('05c-waiting');
  await p.waitForFunction(() => S.active && S.active.server != null, null, { timeout: 10000 });
  s = await st(); check(s.active.server === 'nopush', 'сервер принял расписание (без подписки — nopush): ' + s.active.server);
  const srv = await p.evaluate(() => fetch('/api/session?deviceId=' + S.deviceId).then(r => r.json()));
  check(srv.session && srv.session.sid === s.active.id && srv.session.warnAt && srv.session.endAt, 'на сервере есть сессия с warnAt и endAt');
  // перезагрузка посреди сессии — снова ожидание, не ритуал и не игры
  await p.reload(); await p.waitForSelector('#scr-play.active', { timeout: 10000 });
  check(await vis('#play-wait'), 'после перезагрузки — экран ожидания');
  check(await p.evaluate(() => waitPet.stage.classList.contains('m-wait')), 'состояние «ожидание»');
  // напоминание в приложении (фолбэк без пушей) + голос
  await p.waitForSelector('#scr-remind.active', { timeout: 15000 }); await sleep(500);
  check(await p.evaluate(() => remindPet.stage.classList.contains('m-remind')), 'состояние «напоминание»');
  const spoken = await p.evaluate(() => window.__spoken.join(' | '));
  check(spoken.includes((await T('remind.title')).slice(0, 20)), 'голосовое напоминание прозвучало');
  check((await p.textContent('#remind-text')) === (await T(`games.${gid}.remind`)), 'напоминание называет игру: ' + (await p.textContent('#remind-text')));
  await shot('06-remind');
  // ждём конец — автоматически экран игры
  await p.waitForSelector('#scr-mission.active', { timeout: 15000 }); await sleep(900);
  check(await p.evaluate(() => missionPet.stage.classList.contains('m-help')), 'состояние «просьба о помощи»');
  check(await vis('#btn-game-start') && !(await vis('#btn-ready')), 'сначала приглашение поиграть, кнопки «Отдать телефон» ещё нет');
  check(!(await p.locator('#letter, #mission-text, .mission-open').count()), 'письма и офлайн-задания (придумай/нарисуй) больше нет');
  await shot('07-game-intro');
  await p.click('#btn-game-start'); await sleep(700);
  check(await vis('#game-tray') && !(await vis('#btn-ready')), 'игра идёт, кнопки передачи пока нет');
  const tg = Date.now();
  for (let i = 0; i < 5; i++) await H.playStep(p, gid, i, { mid: async k => { if (k === 1) await shot('07b-game-' + gid); } });
  await p.waitForSelector('#btn-ready', { state: 'visible', timeout: 15000 }); const dg = Date.now() - tg;
  check(dg > 8000 && dg < 70000, 'игра заняла ' + Math.round(dg / 1000) + ' с (30–45 с у ребёнка; тест быстрее)');
  check(await p.evaluate(() => missionPet.state === 'sleep' && missionPet.stage.classList.contains('sleep')), 'в конце капибара спит');
  const spokenEnd = await p.evaluate(() => window.__spoken.join(' | '));
  check(spokenEnd.includes((await T(`games.${gid}.thanks`, { to: '{to}' })).slice(0, 14)), 'голос: спасибо и «хочу спать»');
  check(!(await vis('#btn-game-start')) && (await p.textContent('#btn-ready')).trim() === (await T('mission.ready')), 'большая кнопка: «' + (await p.textContent('#btn-ready')).trim() + '»');
  s = await st(); check(s.active.gameDone === true, 'игра отмечена завершённой');
  await sleep(500); await shot('07c-game-sleepy-end');
  await p.click('#btn-ready'); await p.waitForSelector('#scr-handover.active');
  check((await st()).stars === 0, 'звезды нет, пока взрослый не подтвердил');
  await shot('08-handover');
  await p.click('#btn-confirm'); await sleep(300);
  check(await vis('#scr-handover') && (await st()).stars === 0, 'короткое нажатие не подтверждает');
  await hold('#btn-confirm');
  check(await vis('#scr-result'), 'экран благодарности');
  check(await p.evaluate(() => !document.querySelector('#res-mission, #btn-play-other')), 'без вопроса «задание выполнено?» и кнопки «другая идея»');
  check(await p.evaluate(() => resPet.stage.classList.contains('m-thanks')), 'состояние «благодарность»');
  check((await st()).stars === 1, 'звезда после подтверждения взрослым: 1');
  check((await p.locator('#play-idea, .play-card').count()) === 0, 'карточки «идея игры без телефона» нет');
  check(await p.locator('#res-tantrum').isVisible() && await p.locator('#btn-res-save').isVisible(), 'оценка 0–5 и кнопка «Готово» на месте');
  await sleep(1400); await shot('09-result-star');
  await p.click('#res-tantrum button:nth-child(2)'); await p.fill('#res-notes', 'ok');
  await p.click('#btn-res-save'); await p.waitForSelector('#scr-home.active'); await sleep(500);
  check(await p.evaluate(() => homePet.stage.classList.contains('m-rest') || homePet.moodName === 'rest'), 'состояние «отдых»');
  await sleep(2800);
  check(await p.evaluate(() => homePet.stage.classList.contains('sleep')), 'после отдыха — снова сон');
  check((await st()).seenHow === true, 'подсказка «как это работает» больше не навязывается');
  check(!(await vis('#how-modal')), 'на следующих заходах «Как это работает» не показывается');
  s = await st();
  check(s.sessions.length === 1 && s.sessions[0].missionDone === true && s.sessions[0].game === gid && s.sessions[0].missionCat === gid && s.sessions[0].tantrum === 1 && s.sessions[0].ctx === 'restaurant', 'запись сессии в истории');
  // ---------- тестовый режим: 2 мин, напоминание через 1 мин ----------
  await openSettings();
  await p.click('#btn-test-session'); await unlock();
  check(await vis('#scr-play'), 'тестовая сессия началась');
  s = await st();
  check(s.active.test && s.active.minutes === 2 && Math.abs((s.active.warnAt - s.active.start) - 60000 / 60) < 5 && Math.abs((s.active.end - s.active.start) - 120000 / 60) < 5, 'тест: 2 мин, напоминание через 1 мин');
  // родитель заканчивает раньше
  await p.evaluate(() => show('scr-parent')); await sleep(300);
  check((await p.textContent('#parent-session')).length > 5, 'в родительской части видна активная сессия');
  await p.click('#parent-session .btn.primary'); await p.waitForSelector('#scr-mission.active');
  await p.waitForSelector('#btn-game-start', { state: 'visible' });
  await hold('#btn-mission-adult'); await p.waitForSelector('#scr-handover.active');
  check((await st()).active.gameDone === false, 'взрослый пропустил игру: она не засчитана');
  await hold('#btn-confirm'); await p.click('#btn-res-save'); await sleep(300);
  check((await st()).stars === 2, 'вторая звезда: 2');
  // ---------- отмена сессии ----------
  await startFromHome(); await sleep(500);
  await p.evaluate(() => show('scr-parent')); await sleep(300);
  await p.click('#parent-session .btn.danger'); await unlock(); await sleep(300);
  s = await st(); check(!s.active && s.sessions.length === 2 && s.stars === 2, 'отмена: без записи и без потери звёзд');
  // ---------- восстановление с сервера, если локальные данные потерялись ----------
  await p.evaluate(() => show('scr-home')); await startFromHome();
  await p.waitForFunction(() => S.active && S.active.server != null, null, { timeout: 10000 });
  const sid = (await st()).active.id;
  await p.evaluate(() => { const x = JSON.parse(localStorage.getItem('capy.v1')); x.active = null; localStorage.setItem('capy.v1', JSON.stringify(x)); });
  await p.goto(ROOT + '?speed=60'); await sleep(2500);
  s = await st(); check(s.active && s.active.id === sid && await vis('#scr-play'), 'сессия восстановлена с сервера');
  await p.evaluate(() => cancelSession()); await sleep(300);
  // ---------- уведомление → экран миссии ----------
  await startFromHome(); await sleep(300);
  await p.goto(ROOT + '?speed=60&go=mission&from=warn'); await p.waitForSelector('#scr-mission.active', { timeout: 8000 });
  check(await vis('#btn-game-start'), 'ссылка из уведомления (?go=mission) открывает игру');
  await p.evaluate(() => cancelSession()); await sleep(300);
  // ---------- награды ----------
  await p.evaluate(() => { S.stars = 3; save(); show('scr-jar'); }); await sleep(400);
  check(await p.locator('.reward .btn').count() === 1, 'можно получить награду за 3 ★');
  await shot('10-rewards');
  await p.click('.reward .btn'); await unlock(); await sleep(400);
  check((await p.textContent('#jar-count')) === '0', 'награда списала 3 звезды');
  // ---------- родитель: аналитика ----------
  await p.evaluate(() => show('scr-home')); await hold('#btn-open-parent');
  check(await vis('#scr-parent'), 'родительская часть открылась через «Для взрослого»');
  await shot('11-parent');
  await p.click('#btn-p-diary'); await sleep(400);
  check((await p.textContent('#scr-diary .strong-note')) === (await T('analytics.only')), 'подпись: только сессии Капибары, не всё экранное время');
  check(await p.locator('#weeks .wk').count() === 6, 'тренд по неделям (6 недель)');
  const statsTxt = await p.textContent('#stats'); check(statsTxt.includes('100%') || statsTxt.includes('50%') || statsTxt.includes('0%'), 'доля «вовремя» посчитана');
  await shot('12-analytics');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#btn-csv-sessions')]);
  await dl.saveAs('/tmp/test-sessions-' + LANG + '.csv'); const csv = fs.readFileSync('/tmp/test-sessions-' + LANG + '.csv', 'utf8');
  check(csv.trim().split('\n').length === 3, 'CSV: заголовок + 2 сессии');
  // ---------- настройки ----------
  await p.evaluate(() => show('scr-settings')); await sleep(300);
  check(await vis('#set-pet-card') && await vis('#btn-new-photo') && await vis('#btn-set-gallery'), 'в настройках сверху блок «Питомец»: фото, галерея');
  check((await p.textContent('#btn-set-photo-t')) === (await T('settings.photo')), 'в настройках кнопка «сфотографировать» на виду');
  check(await vis('#set-interim-push + span') && await p.locator('#set-interim-push').isChecked(), 'в настройках включены промежуточные напоминания');
  const cps = await p.evaluate(() => ({
    m10: interimCheckpoints(10, 2).map(x => x.key + '@' + x.leftMin),
    m15: interimCheckpoints(15, 2).map(x => x.key + '@' + x.leftMin),
    m20: interimCheckpoints(20, 2).map(x => x.key + ':' + x.leftMin),
    m2: interimCheckpoints(2, 1).map(x => x.key + '@' + x.leftMin),
  }));
  check(cps.m10.join() === 'left5@5', '10 мин / напоминание 2: только «осталось 5» (2 мин — это предупреждение)');
  check(cps.m15.join() === 'left5@5', '15 мин: только «осталось 5»');
  check(cps.m20[0] === 'half:10' && cps.m20[1] === 'left5:5', '20 мин: середина и «осталось 5»');
  check(cps.m2.length === 1 && cps.m2[0].startsWith('left1@'), 'тест 2 мин: одно «осталась 1 минута» до задания');
  await p.locator('#set-interim-push').scrollIntoViewIfNeeded(); await sleep(200);
  await shot061('settings');
  await shot('13b-settings-pet');
  await p.click('#btn-new-photo'); await p.waitForSelector('#scr-photo.active');
  check(true, 'из настроек открывается тот же экран фото, а не приветствие');
  await p.click('#btn-photo-back'); await p.waitForSelector('#scr-settings.active');
  // список примеров пушей (для ревью)
  await p.evaluate(lang => {
    const wrap = document.createElement('div'); wrap.id = 'push-examples'; wrap.className = 'screen active';
    Object.assign(wrap.style, { position: 'fixed', inset: 0, zIndex: 99, overflow: 'auto', background: '#FAFBFC', padding: '18px 16px', font: '700 13.5px Nunito,sans-serif', color: '#2B3340' });
    const games = GAMES.map(g => g.id);
    const v0 = { name: N(), n: 10 };
    const inter = ['left5', 'left2', 'left1', 'half'].map(k => (tv('push.' + k) || []).map(row => '<div class="fake-push" style="margin:8px 0"><img src="icons/icon-192.png" alt=""><div><b>' + fmt(row.title, v0) + '</b><span>' + fmt(row.body, v0) + '</span></div></div>').join('')).join('');
    wrap.innerHTML = '<h2 style="margin:0 0 10px;font-size:20px">' + (lang === 'ru' ? 'Как выглядят уведомления' : 'What the notifications say') + '</h2>' +
      '<div style="margin:0 0 18px"><b style="font-size:15px">' + (lang === 'ru' ? 'Промежуточный отсчёт' : 'Mid-session countdown') + '</b>' + inter + '</div>' +
      games.map(id => {
        const warn = tv('games.' + id + '.warn'), end = tv('games.' + id + '.end'), v = { name: N() };
        return '<div style="margin:0 0 14px"><b style="font-size:15px">' + t('games.' + id + '.name') + '</b>' +
          warn.map((w, i) => '<div style="margin:8px 0;padding:10px 12px;background:#fff;border-radius:16px;box-shadow:0 4px 14px rgba(54,64,75,.08)"><div>⏳ ' + fmt(w.title, v) + '</div><div style="color:#5B6573;font-weight:600;margin:2px 0 8px">' + fmt(w.body, v) + '</div><div>💌 ' + fmt(end[i].title, v) + '</div><div style="color:#5B6573;font-weight:600">' + fmt(end[i].body, v) + '</div></div>').join('') + '</div>';
      }).join('');
    document.body.appendChild(wrap);
  }, LANG);
  await sleep(200); await shot('14-push-examples');
  await p.evaluate(() => { const el = document.getElementById('push-examples'); if (el) el.remove(); });
  await p.evaluate(lang => {
    const wrap = document.createElement('div'); wrap.id = 'push-v061'; wrap.className = 'screen active';
    Object.assign(wrap.style, { position: 'fixed', inset: 0, zIndex: 99, overflow: 'auto', background: '#EEF1FA', padding: '22px 16px', font: '700 14px Nunito,sans-serif', color: '#2B3340' });
    const v = { name: N(), n: 10 };
    const rows = [
      ['push.left5', 0], ['push.left2', 0], ['push.left1', 0], ['push.half', 0],
      ['games.feed.warn', 0], ['games.feed.end', 0],
    ];
    const item = (title, body) => '<div class="fake-push" style="margin:0 0 12px"><img src="icons/icon-192.png" alt=""><div><b>' + title + '</b><span>' + body + '</span></div></div>';
    const blocks = rows.map(([k, i]) => {
      const arr = tv(k) || []; const row = arr[i] || arr[0] || {};
      return item(fmt(row.title, v), fmt(row.body, v));
    }).join('');
    wrap.innerHTML = '<h2 style="margin:0 0 14px;font-size:20px">' + (lang === 'ru' ? 'Уведомления во время сессии' : 'Notifications during a session') + '</h2>' + blocks;
    document.body.appendChild(wrap);
  }, LANG);
  await sleep(250); await shot061('notify-examples');
  await p.evaluate(() => { const el = document.getElementById('push-v061'); if (el) el.remove(); });
  await p.click(`#lang-pick-settings button[data-lang="${other}"]`); await sleep(150); const h2o = await p.textContent('#scr-settings h2');
  await p.click(`#lang-pick-settings button[data-lang="${LANG}"]`); await sleep(150);
  check(h2o !== (await p.textContent('#scr-settings h2')), 'язык меняется в настройках');
  check(await p.locator('#set-games .game-chip').count() === 4, 'в настройках 4 игры, которые можно включать и выключать');
  for (const id of ['ball', 'bath']) await p.click(`#set-games .game-chip:nth-child(${['feed', 'ball', 'bath', 'brush'].indexOf(id) + 1})`);
  await p.click('#set-games .game-chip:nth-child(1)'); await p.click('#set-games .game-chip:nth-child(4)'); await sleep(200);
  check(Object.values((await st()).settings.games).filter(x => x !== false).length === 1, 'нельзя выключить последнюю игру: остаётся ровно одна');
  await p.evaluate(() => { S.settings.games = { feed: false, ball: true, bath: false, brush: false }; save(); });
  const picks = await p.evaluate(() => Array.from({ length: 12 }, () => pickGame()));
  check(picks.every(x => x === 'ball'), 'выбираются только разрешённые игры');
  await p.evaluate(() => { S.settings.games = { feed: true, ball: true, bath: true, brush: true }; save(); });
  const seq = await p.evaluate(() => { const r = []; for (let i = 0; i < 20; i++) r.push(pickGame()); return r; });
  check(seq.every((x, i) => i === 0 || x !== seq[i - 1]), 'игры не повторяются подряд');
  await p.click('#set-warn button[data-v="1"]'); check((await st()).settings.warnMin === 1, 'напоминание за 1 мин в настройках');
  // service worker
  const sw = await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return !!(r && (r.active || r.installing || r.waiting)); });
  check(sw, 'service worker зарегистрирован');
  if (LANG === 'en') { await p.evaluate(() => show('scr-home')); await sleep(300); const txt = await p.evaluate(() => document.querySelector('.screen.active').innerText); check(!/[а-яё]/i.test(txt), 'EN: на главной нет кириллицы'); }
  // ---------- iPhone в Safari: сначала установка на экран «Домой» ----------
  const ios = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: LANG === 'ru' ? 'ru-RU' : 'en-US', userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' });
  const ip = await ios.newPage(); await ip.goto(ROOT); await ip.waitForSelector('#scr-install.active', { timeout: 10000 }); await sleep(600);
  check(true, 'iPhone Safari: экран установки на экран «Домой»');
  await ip.screenshot({ path: OUT + PFX + '00-ios-install.png' });
  await ip.click('#btn-install-skip'); await ip.waitForSelector('#scr-welcome.active'); check(true, 'можно продолжить без установки');
  const ip2 = await ios.newPage(); await ip2.goto(ROOT + '?standalone=1'); await ip2.waitForSelector('#scr-welcome.active', { timeout: 10000 }); check(true, 'iPhone с экрана «Домой»: сразу приветствие');
  await ios.close();
  console.log('ERRORS:', errs.length ? errs.join('\n') : 'none');
  check(!errs.length, 'нет ошибок в консоли');
  console.log(fails ? `FAILED: ${fails}` : 'ALL PASSED');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
