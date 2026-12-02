const { chromium } = require('playwright-core');
const fs = require('fs');
const OUT = '/workspace/capybara-pet/screenshots-review/';
const LANG = process.env.TEST_LANG || 'ru';
const BASE = (process.env.BASE_URL || 'http://localhost:8765/') + 'index.html?speed=60&nofs=1';
const PFX = LANG === 'ru' ? '' : LANG + '-';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: false, isMobile: false, acceptDownloads: true, locale: LANG === 'ru' ? 'ru-RU' : 'en-US' });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  const shot = async n => { await p.screenshot({ path: OUT + PFX + n + '.png' }); console.log('shot', n); };
  const hold = async (sel, ms = 2200) => { const bb = await p.locator(sel).boundingBox(); await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await sleep(ms); await p.mouse.up(); await sleep(300); };
  const vis = async sel => p.locator(sel).isVisible();
  const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };

  await p.goto(BASE); await p.waitForSelector("h1", { timeout: 20000 }); await sleep(500);
  const T = (k, v) => p.evaluate(([k, v]) => t(k, v), [k, v]);
  check((await p.evaluate(() => I18N.lang)) === LANG, 'язык по умолчанию из navigator.language: ' + LANG);
  check((await p.textContent('h1')) === (await T('app.name')), 'заголовок на нужном языке: ' + (await p.textContent('h1')));
  check((await p.getAttribute('html', 'lang')) === LANG, 'html lang = ' + LANG);
  // переключатель языка на первом экране туда и обратно
  const other = LANG === 'ru' ? 'en' : 'ru';
  await p.click(`#lang-pick-welcome button[data-lang="${other}"]`); await sleep(200);
  const h1o = await p.textContent('h1');
  await p.click(`#lang-pick-welcome button[data-lang="${LANG}"]`); await sleep(200);
  check(h1o !== (await p.textContent('h1')), 'переключатель языка меняет текст: ' + h1o);
  await shot('01-welcome');
  await p.click('#btn-demo'); await sleep(600);
  check(await vis('#scr-name'), 'demo → экран имени');
  await p.fill('#pet-name', LANG === 'ru' ? 'Капа' : 'Cappy'); await p.click('#btn-name-next'); await sleep(400);
  check(await vis('#scr-mode'), 'экран выбора режима'); await shot('02-mode');
  await p.click('#btn-mode-baseline'); await sleep(500);
  check(await vis('#panel-baseline'), 'главная в режиме базовой недели');
  await p.click('#btn-req-plus'); await p.click('#btn-req-plus'); await p.click('#btn-req-plus'); await p.click('#btn-tan-plus');
  await p.click('#home-int-scale button:nth-child(4)'); await sleep(400);
  check((await p.textContent('#req-today')) === '3', 'счётчик просьб = 3');
  await shot('03-home-baseline');
  // Короткое нажатие не открывает замок
  await p.click('#btn-go-test'); await sleep(300);
  await p.click('#gate-hold'); await sleep(300);
  check(await vis('#gate'), 'короткое нажатие не открывает замок');
  await hold('#gate-hold');
  check(await vis('#panel-test'), 'долгое нажатие: перешли в тест');
  await sleep(2600);
  await p.click('#pet-home-host'); await sleep(700);
  await shot('04-home-test-awake');
  // Сеанс
  await hold('#btn-start');
  check(await vis('#scr-session'), 'сеанс начался');
  await sleep(800);
  // кормление: тянем морковку на питомца
  const food = await p.locator('.food').first().boundingBox(); const pet = await p.locator('#pet-session-host').boundingBox();
  await p.mouse.move(food.x + 35, food.y + 35); await p.mouse.down();
  for (let i = 1; i <= 10; i++) { await p.mouse.move(food.x + 35 + (pet.x + pet.width / 2 - food.x - 35) * i / 10, food.y + 35 + (pet.y + pet.height * .55 - food.y - 35) * i / 10); await sleep(30); }
  await shot('05-session-feed-drag');
  await p.mouse.up(); await sleep(300);
  check((await p.locator('#pet-session-host .pet-body').getAttribute('class')).includes('chomp'), 'питомец жуёт после кормления');
  await sleep(600);
  await p.click('.act-btn[data-act="hats"]'); await sleep(200); await p.click('.hat-pick:nth-child(2)'); await sleep(500);
  check(await p.locator('#pet-session-host .hat svg').count() === 1, 'надели корону (SVG-шапка)');
  await p.click('.act-btn[data-act="bubbles"]'); await sleep(1800);
  const nb = await p.locator('.soap').count(); check(nb > 0, 'пузыри появляются: ' + nb);
  await shot('06-session-bubbles');
  await p.click('.act-btn[data-act="ball"]'); await sleep(900); await p.click('#ball', { force: true }); await sleep(300);
  // ждём предупреждения за 2 минуты (на 8-й секунде при speed=60)
  await p.waitForFunction(() => JSON.parse(localStorage.getItem('capy.v1')).active.w2 === true, null, { timeout: 15000 });
  await sleep(400); await shot('07-session-tired-warning');
  await p.waitForSelector('#scr-end.active', { timeout: 20000 });
  check(true, 'сеанс закончился, экран сна');
  await p.waitForSelector('#handover:not(.hidden)', { timeout: 10000 }); await sleep(700);
  check(await vis('#mission-card'), 'карточка задания с настоящей игрушкой');
  await shot('08-end-sleep-mission-handover');
  await hold('#btn-confirm');
  check(await vis('#scr-result'), 'экран итога');
  check((await p.textContent('#result-title')) === (await T('result.star')), 'звезда выдана при возврате вовремя');
  await sleep(1200); await shot('09-result-star');
  await p.click('#res-tantrum button:nth-child(2)'); await p.click('#res-mission button[data-v="1"]'); await p.fill('#res-notes', LANG === 'ru' ? 'Отдал сам, пошёл укрывать капибару' : 'Gave it back himself, went to tuck in the capybara');
  await p.click('#btn-res-save'); await sleep(400);
  check((await p.textContent('#home-stars')) === '1', 'звёзд на главной: 1');
  // Копилка
  await p.click('#btn-open-jar'); await sleep(500);
  await shot('10-jar');
  // Второй сеанс с опозданием: ставим грейс 30 с через localStorage-логику настроек
  await p.click('[data-back="scr-home"] >> nth=0').catch(()=>{}); await p.evaluate(() => show('scr-home'));
  await p.click('#btn-open-settings'); await hold('#gate-hold'); await sleep(300);
  check(await vis('#scr-settings'), 'настройки открылись');
  check((await p.inputValue('#p0-dat')) === (LANG === 'ru' ? 'маме' : 'Mom'), 'родитель по умолчанию: ' + (await p.inputValue('#p0-dat')));
  // смена языка в настройках и обратно
  await p.click(`#lang-pick-settings button[data-lang="${other}"]`); await sleep(200);
  const st1 = await p.textContent('#scr-settings h2'); const pd = await p.inputValue('#p0-dat');
  await p.click(`#lang-pick-settings button[data-lang="${LANG}"]`); await sleep(200);
  check(st1 !== (await p.textContent('#scr-settings h2')) && pd !== (await p.inputValue('#p0-dat')), `язык в настройках: ${st1} / ${pd}`);
  await p.click('#set-grace button[data-v="30"]');
  await shot('11-settings');
  await p.evaluate(() => show('scr-home')); await sleep(300);
  await p.click('#dur-chips button:nth-child(1)'); await sleep(200);
  await hold('#btn-start');
  // перезагрузка посреди сеанса — сеанс продолжается
  await sleep(1000); await p.reload(); await sleep(800);
  check(await vis('#scr-session'), 'после перезагрузки сеанс продолжается');
  await p.waitForSelector('#handover:not(.hidden)', { timeout: 20000 });
  await sleep(31000);
  await hold('#btn-confirm');
  check((await p.textContent('#result-title')) !== (await T('result.star')), 'при опоздании звезды нет');
  await shot('12-result-late-no-star');
  await p.click('#btn-res-skip'); await sleep(300);
  check((await p.textContent('#home-stars')) === '1', 'звёзды не сгорели: 1');
  // ещё звёзды для проверки награды
  await p.evaluate(() => { S.stars = 3; S.starsEarned = 3; save(); show('scr-jar'); }); await sleep(400);
  check(await p.locator('.reward .btn').count() === 1, 'кнопка «Получить» для награды за 3 ⭐');
  await p.click('.reward .btn'); await hold('#gate-hold'); await sleep(500);
  check((await p.textContent('#jar-count')) === '0', 'награда списала 3 звезды');
  await p.click('#btn-edit-rewards'); await hold('#gate-hold'); await sleep(300);
  await p.click('#btn-add-reward'); await sleep(200);
  await shot('13-rewards-edit');
  await p.click('#btn-rewards-done'); await sleep(200);
  // Дневник
  await p.evaluate(() => show('scr-home'));
  await p.click('#btn-open-diary'); await hold('#gate-hold'); await sleep(400);
  check(await vis('#scr-diary'), 'дневник открылся');
  await p.click('#day-interest button:nth-child(4)');
  await shot('14-diary');
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#btn-csv-sessions')]);
  const path = OUT + '../test-sessions.csv'; await dl.saveAs('/tmp/test-sessions.csv');
  const csv = fs.readFileSync('/tmp/test-sessions.csv', 'utf8'); console.log(csv.slice(0, 400));
  check(csv.split('\n').length === 3, 'CSV: заголовок + 2 сеанса'); check(csv.replace('\ufeff','').startsWith((await p.evaluate(() => tv('diary.csvS')[0]))), 'CSV-заголовки на нужном языке');
  // офлайн: service worker
  const sw = await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return !!(r && (r.active || r.installing || r.waiting)); });
  check(sw, 'service worker зарегистрирован');
  const cyr = await p.evaluate(() => /[а-яё]/i.test(document.body.innerText));
  if (LANG === 'en') { await p.evaluate(() => show('scr-home')); await sleep(300); const txt = await p.evaluate(() => document.body.innerText); const m = txt.replace(/Русский/g, '').match(/.{0,20}[а-яё]+.{0,20}/gi); check(!m, 'в английском интерфейсе нет кириллицы ' + (m ? JSON.stringify(m.slice(0,5)) : '')); }
  console.log('ERRORS:', errs.length ? errs.join('\n') : 'none');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
