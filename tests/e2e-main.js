/* Главный сквозной тест v0.4.2: сон → сессия → напоминание → миссия → «Я готов!» → подтверждение взрослым → звезда.
 * Запуск: сервер `PORT=8765 node server/server.js` (после `sh build.sh`), затем
 *   TEST_LANG=ru BASE_URL=http://localhost:8765/ node tests/e2e-main.js   (и TEST_LANG=en) */
const { chromium } = require('playwright-core');
const fs = require('fs');
const OUT = '/workspace/capybara-pet/screenshots-review/v04/';
const LANG = process.env.TEST_LANG || 'ru';
const ROOT = process.env.BASE_URL || 'http://localhost:8765/';
const BASE = ROOT + '?speed=60';
const PFX = LANG + '-';
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });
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
  const hold = async (sel, ms = 2200) => { const bb = await p.locator(sel).boundingBox(); await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await sleep(ms); await p.mouse.up(); await sleep(250); };
  const vis = sel => p.locator(sel).isVisible();
  const st = () => p.evaluate(() => JSON.parse(localStorage.getItem('capy.v1')));
  const T = (k, v) => p.evaluate(([k, v]) => t(k, v), [k, v]);
  const unlock = async () => { await sleep(200); await hold('#gate-hold'); };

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
  await p.click('#btn-demo'); await p.waitForSelector('#scr-name.active');
  await p.fill('#pet-name', LANG === 'ru' ? 'Капа' : 'Capy'); await p.click('#btn-name-next');
  await p.waitForSelector('#scr-setup.active'); await p.click('#setup-age button[data-v="7"]'); await sleep(200);
  await shot('02-setup');
  await p.click('#btn-setup-next'); await p.waitForSelector('#scr-notify.active'); await sleep(400);
  check((await p.textContent('#notify-status')) === (await T('notify.off')), 'уведомления ещё не включены');
  await shot('03-notify');
  await p.click('#btn-notify-next'); await p.waitForSelector('#scr-home.active'); await sleep(1400);
  let s = await st();
  check(s.onboarded && s.settings.age === 7, 'онбординг сохранён, возраст 7');
  check(s.rewards.map(r => r.cost).join(',') === '3,5,10,15', 'награды по умолчанию 3/5/10/15');
  check(await p.evaluate(() => homePet.stage.classList.contains('sleep')), 'на главной капибара спит');
  check(await p.locator('#how-it-works').getAttribute('open') !== null, 'на первом запуске развёрнуто «Как это работает»');
  const howTxt = await p.textContent('#how-it-works');
  check(howTxt.includes(await T('home.how1')) && howTxt.includes(await T('home.how3')), 'три шага: запустить, играть в любом приложении, капибара позовёт');
  await p.click('#pet-home-host'); await sleep(700);
  check(await p.evaluate(() => homePet.stage.classList.contains('sleep')), 'нажатие не будит (без зазывания)');
  await sleep(2000);
  await shot('04-home-sleeping');
  // длительность и напоминание
  await p.click('#dur-rings .ring-btn[data-min="20"]'); await sleep(150);
  check((await p.textContent('#btn-start .hold-text')).includes('20'), 'выбрали 20 минут');
  await p.click('#dur-rings .ring-btn[data-min="c"]'); await sleep(150); await p.click('#dur-plus'); await sleep(150);
  check((await st()).settings.minutes === 30 && await vis('#custom-dur'), 'своя длительность: 30');
  await p.click('#dur-rings .ring-btn[data-min="10"]'); await sleep(150);
  await p.click('#warn-seg button[data-v="2"]'); await p.click('#ctx-chips .chip[data-ctx="restaurant"]'); await sleep(150);
  // ---------- сессия ----------
  await p.click('#btn-start'); await sleep(300);
  check(await vis('#scr-home'), 'короткое нажатие не запускает сессию');
  await hold('#btn-start');
  check(await vis('#scr-play') && await vis('#play-greet'), 'сессия началась: ритуал приветствия, не список игр');
  s = await st(); const a = s.active;
  check(a && a.minutes === 10 && a.ctx === 'restaurant' && Math.abs((a.end - a.warnAt) - 120000 / 60) < 5, 'сессия: 10 мин, напоминание за 2 мин, контекст «в кафе»');
  await sleep(600);
  check(await p.evaluate(() => playPet.stage.classList.contains('m-joy')), 'состояние «радость» при приветствии');
  const greet = await p.textContent('#greet-bubble');
  const greetT = await T('play.greet', { n: 10 });
  check(greet === greetT, 'большое облачко приветствия: ' + greet.slice(0, 80));
  check(await vis('#stroke-hint'), 'подсказка «Погладь меня!»');
  await p.click('#pet-play-host'); await sleep(200);
  check(await p.evaluate(() => !!document.querySelector('#pet-play-host .heart, #pet-play-host .pet-body.squish')), 'поглаживание: сердечки или сжимание');
  await p.waitForSelector('#btn-go-play:not(.hidden)', { timeout: 5000 });
  // радость: глаза открыты, веки не видны (не плоские пятна поверх зрачков)
  const lids = await p.evaluate(() => {
    pets.forEach(x => { x.stage.classList.remove('blink'); clearTimeout(x._bt); });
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
  check(spoken.includes((await T('remind.voice')).slice(0, 20)), 'голосовое напоминание прозвучало');
  await shot('06-remind');
  // ждём конец — автоматически экран миссии
  await p.waitForSelector('#scr-mission.active', { timeout: 15000 }); await sleep(600);
  check(await p.evaluate(() => missionPet.stage.classList.contains('m-help')), 'состояние «просьба о помощи»');
  await p.click('#letter'); const t0 = Date.now();
  await p.waitForSelector('#btn-ready:not(.hidden)', { timeout: 10000 }); const dt = Date.now() - t0;
  check(dt > 3000 && dt < 8000, '«Я готов!» появляется через ' + dt + ' мс (экран миссии 10–20 с)');
  s = await st(); const mid = s.active.mission.id;
  const ctxOk = await p.evaluate(id => MISSIONS.find(m => m.id === id).ctx.includes('restaurant'), mid);
  check(ctxOk, 'миссия подходит для кафе: ' + mid);
  check((await p.textContent('#mission-text')).length > 10, 'текст миссии: ' + (await p.textContent('#mission-text')));
  await sleep(700); await shot('07-mission');
  await p.click('#btn-ready'); await p.waitForSelector('#scr-handover.active');
  check((await st()).stars === 0, 'звезды нет, пока взрослый не подтвердил');
  await shot('08-handover');
  await p.click('#btn-confirm'); await sleep(300);
  check(await vis('#scr-handover') && (await st()).stars === 0, 'короткое нажатие не подтверждает');
  await hold('#btn-confirm');
  check(await vis('#scr-result'), 'экран благодарности');
  check(await p.evaluate(() => resPet.stage.classList.contains('m-thanks')), 'состояние «благодарность»');
  check((await st()).stars === 1, 'звезда после подтверждения взрослым: 1');
  check((await p.textContent('#play-idea')).length > 5, 'предложение настоящей игры: ' + (await p.textContent('#play-idea')));
  await sleep(1400); await shot('09-result-star');
  await p.click('#res-tantrum button:nth-child(2)'); await p.click('#res-mission button[data-v="1"]'); await p.fill('#res-notes', 'ok');
  await p.click('#btn-res-save'); await p.waitForSelector('#scr-home.active'); await sleep(500);
  check(await p.evaluate(() => homePet.stage.classList.contains('m-rest') || homePet.moodName === 'rest'), 'состояние «отдых»');
  await sleep(2800);
  check(await p.evaluate(() => homePet.stage.classList.contains('sleep')), 'после отдыха — снова сон');
  check((await st()).seenHow === true, 'подсказка «как это работает» больше не навязывается');
  check(await p.locator('#how-it-works').getAttribute('open') === null, 'на следующих заходах шаги свёрнуты');
  s = await st();
  check(s.sessions.length === 1 && s.sessions[0].missionDone === true && s.sessions[0].tantrum === 1 && s.sessions[0].ctx === 'restaurant', 'запись сессии в истории');
  // ---------- тестовый режим: 2 мин, напоминание через 1 мин ----------
  await p.click('#btn-test-session'); await unlock();
  check(await vis('#scr-play'), 'тестовая сессия началась');
  s = await st();
  check(s.active.test && s.active.minutes === 2 && Math.abs((s.active.warnAt - s.active.start) - 60000 / 60) < 5 && Math.abs((s.active.end - s.active.start) - 120000 / 60) < 5, 'тест: 2 мин, напоминание через 1 мин');
  // родитель заканчивает раньше
  await p.evaluate(() => show('scr-parent')); await sleep(300);
  check((await p.textContent('#parent-session')).length > 5, 'в родительской части видна активная сессия');
  await p.click('#parent-session .btn.primary'); await p.waitForSelector('#scr-mission.active');
  await p.click('#letter'); await p.waitForSelector('#btn-ready:not(.hidden)', { timeout: 10000 }); await p.click('#btn-ready');
  await hold('#btn-confirm'); await p.click('#btn-res-save'); await sleep(300);
  check((await st()).stars === 2, 'вторая звезда: 2');
  // ---------- отмена сессии ----------
  await hold('#btn-start'); await sleep(500);
  await p.evaluate(() => show('scr-parent')); await sleep(300);
  await p.click('#parent-session .btn.danger'); await unlock(); await sleep(300);
  s = await st(); check(!s.active && s.sessions.length === 2 && s.stars === 2, 'отмена: без записи и без потери звёзд');
  // ---------- восстановление с сервера, если локальные данные потерялись ----------
  await p.evaluate(() => show('scr-home')); await hold('#btn-start');
  await p.waitForFunction(() => S.active && S.active.server != null, null, { timeout: 10000 });
  const sid = (await st()).active.id;
  await p.evaluate(() => { const x = JSON.parse(localStorage.getItem('capy.v1')); x.active = null; localStorage.setItem('capy.v1', JSON.stringify(x)); });
  await p.goto(ROOT + '?speed=60'); await sleep(2500);
  s = await st(); check(s.active && s.active.id === sid && await vis('#scr-play'), 'сессия восстановлена с сервера');
  await p.evaluate(() => cancelSession()); await sleep(300);
  // ---------- уведомление → экран миссии ----------
  await hold('#btn-start'); await sleep(300);
  await p.goto(ROOT + '?speed=60&go=mission&from=warn'); await p.waitForSelector('#scr-mission.active', { timeout: 8000 });
  check(true, 'ссылка из уведомления (?go=mission) открывает миссию');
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
  await p.click(`#lang-pick-settings button[data-lang="${other}"]`); await sleep(150); const h2o = await p.textContent('#scr-settings h2');
  await p.click(`#lang-pick-settings button[data-lang="${LANG}"]`); await sleep(150);
  check(h2o !== (await p.textContent('#scr-settings h2')), 'язык меняется в настройках');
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
