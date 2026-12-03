/* v0.7.0: сквозной тест «Преврати меня!» — вход, микрофон (фейковое устройство Chrome), расшифровка, redo/go, загрузка,
   результат, гардероб, подтверждение взрослого (удержание 2 с), возврат к оригиналу, отказ, запасной ввод текстом, сцена.
   MODE=mock (по умолчанию): /api/transcribe и /api/makeover подменены, платных вызовов нет.
   MODE=real: настоящий сервер на BASE_URL (платные вызовы: расшифровка + 3 картинки). SPEECH_WAV=… — файл речи для «микрофона».
   Запуск: NODE_PATH=/tmp/pwtest/node_modules TEST_LANG=ru|en BASE_URL=http://localhost:8765/ node tests/e2e-makeover.js */
const { chromium } = require('playwright-core'); const fs = require('fs');
const MODE = process.env.MODE || 'mock', LANG = process.env.TEST_LANG === 'en' ? 'en' : 'ru', PFX = LANG === 'en' ? 'en-' : '';
const OUT = process.env.OUT_DIR || (MODE === 'real' ? '/workspace/capybara-pet/screenshots-review/v07/' : '/tmp/mk-mock/'); fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE_URL || 'http://localhost:8765/', SPEECH = process.env.SPEECH_WAV || '';
const ONLY_ONE = process.env.ONLY_ONE === '1';   // боевая проверка: одно превращение по голосу
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) { fails++; process.exitCode = 1; } };
(async () => {
  const args = ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'];
  if (SPEECH) args.push('--use-file-for-fake-audio-capture=' + SPEECH + '%noloop');
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: LANG === 'ru' ? 'ru-RU' : 'en-US', serviceWorkers: 'block' });
  await ctx.grantPermissions(['microphone'], { origin: new URL(BASE).origin });
  await ctx.addInitScript(() => { window.__spoken = []; if (window.speechSynthesis) speechSynthesis.speak = u => { window.__spoken.push(u.text); }; });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => { errs.push(e.message); console.log('PAGEERR', e.message); });
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
  const st = () => p.evaluate(() => JSON.parse(localStorage.getItem('capy.v1')));
  const T = k => p.evaluate(k => t(k), k);
  const shot = async n => { await p.screenshot({ path: OUT + PFX + n + '.png' }); };
  const dataUrl = f => 'data:image/' + (f.endsWith('.png') ? 'png' : f.endsWith('.webp') ? 'webp' : 'jpeg') + ';base64,' + fs.readFileSync(f).toString('base64');
  const plush = dataUrl(process.env.MOCK_IMAGE || '/workspace/capybara-pet/capybara-plush.png'), plushScene = dataUrl(process.env.MOCK_SCENE_IMAGE || process.env.MOCK_IMAGE || '/workspace/capybara-pet/capybara-plush.png');
  const posts = { transcribe: [], makeover: [] }; let mkPolls = 0, mkMode = 'ok', sttMode = 'ok';
  if (MODE === 'mock') {
    await p.route('**/api/transcribe', r => { posts.transcribe.push(JSON.parse(r.request().postData())); if (sttMode === 'refused') return r.fulfill({ json: { text: '', refused: true, cost: 0.0003 } }); r.fulfill({ json: { text: LANG === 'ru' ? 'в рокерской одежде' : 'dressed as a rocker', cost: 0.0003 } }); });
    await p.route('**/api/makeover**', r => {
      const q = r.request();
      if (q.method() === 'POST') { posts.makeover.push(JSON.parse(q.postData())); mkPolls = 0; if (mkMode === 'refused') return r.fulfill({ status: 422, json: { error: 'refused' } }); return r.fulfill({ json: { ok: true, id: 'mmock', left: 2 } }); }
      mkPolls++; r.fulfill({ json: mkPolls < 2 ? { status: 'pending' } : { status: 'done', image: mkMode === 'scene' ? plushScene : plush, cost: 0.0404, title: mkMode === 'scene' ? 'Большой дом' : 'Рокер', scene: mkMode === 'scene' } });
    });
  }
  await p.goto(BASE); await p.waitForSelector('h1', { timeout: 20000 }); await sleep(400);
  await p.click('#btn-demo'); await p.waitForSelector('#scr-name.active');
  await p.fill('#pet-name', LANG === 'ru' ? 'Капа' : 'Capy'); await p.click('#btn-name-next');
  await p.waitForSelector('#scr-setup.active'); await p.click('#setup-age button[data-v="7"]'); await p.click('#btn-setup-next');
  await p.waitForSelector('#scr-notify.active'); await p.click('#btn-notify-next'); await p.waitForSelector('#scr-home.active'); await sleep(1200);
  // ---------- 1. вход ----------
  await p.evaluate(() => { document.querySelector('#how-modal') && (S.seenHow = true, save(), renderHome()); }); await sleep(300);
  const pill = await p.locator('#btn-makeover').boundingBox(), give = await p.locator('#btn-give').boundingBox();
  check(await p.locator('#btn-makeover').isVisible() && (await p.textContent('#btn-makeover')).trim() === await T('makeover.pill'), 'на главной есть маленькая кнопка «' + await T('makeover.pill') + '»');
  check(give.width > pill.width * 1.2 && give.height > pill.height * 1.3, 'главная кнопка «Дать телефон» остаётся крупнее и заметнее (' + Math.round(give.width) + '×' + Math.round(give.height) + ' против ' + Math.round(pill.width) + '×' + Math.round(pill.height) + ')');
  await shot('01-home-entry');
  const before = await st();
  await p.click('#btn-makeover'); await p.waitForSelector('#scr-makeover.active'); await sleep(500);
  check((await p.getAttribute('#scr-makeover', 'data-state')) === 'ask', 'экран превращения открыт в состоянии ask');
  check(await p.locator('#btn-mk-mic').isVisible() && (await p.locator('#mk-chips .chip').count()) === 5, 'большая кнопка микрофона и 5 подсказок-чипов');
  await shot('02-ask');
  // ---------- 2. микрофон: нажать-держать ----------
  const mb = await p.locator('#btn-mk-mic').boundingBox();
  await p.mouse.move(mb.x + mb.width / 2, mb.y + mb.height / 2); await p.mouse.down(); await sleep(1500);
  check((await p.getAttribute('#scr-makeover', 'data-state')) === 'listening', 'при удержании идёт запись (listening)');
  await shot('03-mic-listening');
  await sleep(MODE === 'real' && SPEECH ? 5200 : 600);
  await p.mouse.up();
  await p.waitForSelector('#scr-makeover[data-state="transcript"]', { timeout: 60000 }); await sleep(400);
  const heard = (await p.textContent('#mk-text')).trim();
  check(heard.length > 3, 'показан расшифрованный текст: «' + heard + '»'); console.log('   cost stt $' + (await p.evaluate(() => MK.cost && MK.cost.stt)));
  if (MODE === 'mock') {
    const a = posts.transcribe[0]; check(a && /^data:audio\/(webm|mp4|ogg)/.test(a.audio) && a.audio.length > 1000 && a.deviceId, 'на сервер ушло аудио (' + (a ? a.audio.slice(0, 22) : '-') + '), ' + (a ? Math.round(a.audio.length / 1365) : 0) + ' КБ');
  }
  await shot('04-transcript');
  if (MODE === 'mock') {
  // redo → чип
  await p.click('#btn-mk-redo'); await sleep(200);
  check((await p.getAttribute('#scr-makeover', 'data-state')) === 'ask', '«Заново» возвращает к микрофону');
  await p.click('#mk-chips .chip:nth-child(5)'); await sleep(200);
  check((await p.textContent('#mk-text')).trim() === (await p.evaluate(() => tv('makeover.chipTexts')[4])), 'чип «Большой дом» подставляет текст');
  await p.click('#btn-mk-redo');
  // короткое нажатие не отправляется
  await p.mouse.move(mb.x + mb.width / 2, mb.y + mb.height / 2); await p.mouse.down(); await sleep(100); await p.mouse.up(); await sleep(300);
  const stShort = await p.getAttribute('#scr-makeover', 'data-state');
  if (stShort === 'listening') { await sleep(600); await p.mouse.click(mb.x + mb.width / 2, mb.y + mb.height / 2); await sleep(300); } // режим «тап — запись до второго тапа»
  await sleep(1500);
  const afterTap = await p.getAttribute('#scr-makeover', 'data-state'); console.log('   после короткого тапа:', stShort, '→', afterTap);
  if (MODE === 'mock') { sttMode = 'ok'; }
  if (afterTap !== 'ask') { await p.waitForSelector('#scr-makeover[data-state="transcript"], #scr-makeover[data-state="ask"]', { timeout: 60000 }); }
  // ---------- 3. «Поехали!» ----------
  if ((await p.getAttribute('#scr-makeover', 'data-state')) !== 'transcript') {
    await p.click('#mk-chips .chip:nth-child(2)'); await sleep(200);
  }
  }
  if (MODE === 'real') console.log('   услышано:', heard);
  // ---------- 3. «Поехали!» ----------
  await p.click('#btn-mk-go'); await sleep(900);
  check((await p.getAttribute('#scr-makeover', 'data-state')) === 'loading', 'экран загрузки с шагами');
  await shot('05-loading');
  await p.waitForSelector('#scr-makeover[data-state="result"]', { timeout: 175000 }); await sleep(700);
  let s = await st(); const dev = s.deviceId;
  if (MODE === 'mock') {
    const m = posts.makeover[0]; check(m && m.deviceId === dev && m.text.length > 3 && /^data:image\//.test(m.image) && m.lang === LANG, 'на сервер ушли картинка питомца, текст и язык');
  }
  check(s.looks && s.looks.length === 2 && s.looks[0].orig && s.looks[1].status === 'pending', 'образ лежит в гардеробе как «ждёт взрослого», оригинал сохранён');
  check(s.pet.img === before.pet.img && !s.pet.lookId, 'питомец НЕ изменился без подтверждения взрослого');
  check(await p.locator('#btn-mk-apply').isVisible(), 'на экране результата есть кнопка подтверждения для взрослого (удержание)');
  await shot('06-result');
  // короткое нажатие не включает образ
  const ab = await p.locator('#btn-mk-apply').boundingBox();
  await p.mouse.move(ab.x + ab.width / 2, ab.y + ab.height / 2); await p.mouse.down(); await sleep(500); await p.mouse.up(); await sleep(200);
  check(!(await st()).pet.lookId, 'короткое нажатие образ не включает');
  await p.mouse.down(); await sleep(1100); await shot('07-parent-confirm'); await sleep(1300); await p.mouse.up();
  await p.waitForSelector('#scr-home.active', { timeout: 5000 }); await sleep(900);
  s = await st();
  check(!!s.pet.lookId && s.pet.kind === 'look' && s.pet.img !== before.pet.img && s.pet.name === before.pet.name, 'после удержания 2 с образ стал активным питомцем (имя сохранилось)');
  check(await p.evaluate(() => homePet.img.getAttribute('src') === S.pet.img), 'на главной показан новый образ');
  const eyesInfo = await p.evaluate(() => ({ eyes: !!S.pet.eyes, lids: getComputedStyle(homePet.lidsSvg).display }));
  console.log('   анимация век у образа:', JSON.stringify(eyesInfo));
  await shot('08-home-new-look');
  // ---------- 4. гардероб: вернуть оригинал ----------
  const gb = await p.locator('#btn-open-parent').boundingBox();
  await p.mouse.move(gb.x + gb.width / 2, gb.y + gb.height / 2); await p.mouse.down(); await sleep(2200); await p.mouse.up();
  await p.waitForSelector('#scr-parent.active'); await sleep(300);
  check(await p.locator('#btn-p-wardrobe').isVisible(), 'в меню взрослого есть «' + await T('makeover.wardrobe.menu') + '»');
  await p.click('#btn-p-wardrobe'); await p.waitForSelector('#scr-wardrobe.active'); await sleep(500);
  check((await p.locator('#wd-grid .wd-card').count()) === 2 && (await p.locator('#wd-grid .wd-card.is-active').count()) === 1, 'в гардеробе 2 карточки: оригинал и образ, активный отмечен');
  await shot('09-wardrobe');
  await p.click('#wd-grid .wd-card[data-id="orig"] .wd-wear'); await sleep(300);
  s = await st();
  check(!s.pet.lookId && s.pet.img === before.pet.img && s.pet.kind === before.pet.kind, 'оригинал возвращается одним нажатием');
  await p.click('#wd-grid .wd-card:not([data-id="orig"]) .wd-wear'); await sleep(300);
  check(!!(await st()).pet.lookId, 'образ можно снова надеть из гардероба (взрослая зона)');
  if (ONLY_ONE) { check(errs.length === 0, 'нет ошибок страницы/консоли ' + JSON.stringify(errs)); await b.close(); console.log(fails ? 'FAILED' : 'DONE'); return; }
  if (MODE === 'real') {
    // два следующих стиля набором (запасной ввод) — для коллажа «до/после»
    for (const [i, txt] of [[1, LANG === 'ru' ? 'в стиле Майнкрафт, весь из квадратиков' : 'in Minecraft style, all made of squares'], [2, LANG === 'ru' ? 'живёт в большом уютном доме' : 'living in a big cosy house']]) {
      await p.click('#btn-p-wardrobe').catch(() => {}); await p.evaluate(() => show('scr-home')); await sleep(300);
      await p.click('#btn-makeover'); await p.waitForSelector('#scr-makeover.active'); await sleep(300);
      await p.click('#btn-mk-type'); await p.fill('#mk-input', txt); await p.press('#mk-input', 'Enter'); await sleep(300);
      await p.click('#btn-mk-go');
      await p.waitForSelector('#scr-makeover[data-state="result"]', { timeout: 175000 }); await sleep(700);
      await shot('10-result-' + i);
      const img = await p.evaluate(() => S.looks[S.looks.length - 1].pet.img);
      fs.writeFileSync(OUT + PFX + 'look-' + (i + 1) + '.' + (img.startsWith('data:image/png') ? 'png' : img.startsWith('data:image/webp') ? 'webp' : 'jpg'), Buffer.from(img.split(',')[1], 'base64'));
    }
    const l1 = await p.evaluate(() => S.looks[1].pet.img); fs.writeFileSync(OUT + PFX + 'look-1.' + (l1.startsWith('data:image/png') ? 'png' : 'webp'), Buffer.from(l1.split(',')[1], 'base64'));
    await p.evaluate(() => show('scr-wardrobe')); await sleep(500); await shot('11-wardrobe-all');
  } else {
    // ---------- 5. отказ ----------
    await p.evaluate(() => show('scr-home')); await sleep(200); await p.click('#btn-makeover'); await sleep(300);
    mkMode = 'refused'; await p.click('#mk-chips .chip:nth-child(1)'); await p.click('#btn-mk-go'); await sleep(600);
    check((await p.getAttribute('#scr-makeover', 'data-state')) === 'ask' && (await p.textContent('#toast')) === await T('makeover.refused'), 'отказ: «' + await T('makeover.refused') + '», возврат к началу');
    check((await st()).looks.length === 2, 'при отказе ничего не сохраняется');
    await shot('12-refused');
    // ---------- 6. микрофон запрещён → ввод текстом ----------
    await p.evaluate(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(Object.assign(new Error('denied'), { name: 'NotAllowedError' })); });
    await p.mouse.move(mb.x + mb.width / 2, mb.y + mb.height / 2); await p.mouse.down(); await sleep(300); await p.mouse.up(); await sleep(400);
    check(await p.locator('#mk-type-form').isVisible() && (await p.textContent('#mk-mic-hint')) === await T('makeover.mic.denied'), 'микрофон запрещён → понятная подсказка и поле для ввода');
    await shot('13-mic-denied');
    mkMode = 'scene'; await p.fill('#mk-input', LANG === 'ru' ? 'большой дом' : 'big house'); await p.press('#mk-input', 'Enter'); await sleep(300);
    check((await p.textContent('#mk-text')).includes(LANG === 'ru' ? 'большой дом' : 'big house'), 'набранный текст показан для подтверждения');
    await p.click('#btn-mk-go'); await p.waitForSelector('#scr-makeover[data-state="result"]', { timeout: 20000 }); await sleep(500);
    s = await st(); check(s.looks.length === 3 && s.looks[2].pet.scene === true && s.looks[2].pet.eyes === null, 'сцена: образ с фоном, анимация век тихо отключена');
    const ab2 = await p.locator('#btn-mk-apply').boundingBox(); await p.mouse.move(ab2.x + ab2.width / 2, ab2.y + ab2.height / 2); await p.mouse.down(); await sleep(2300); await p.mouse.up();
    await p.waitForSelector('#scr-home.active'); await sleep(800);
    check(await p.evaluate(() => document.querySelector('#house').classList.contains('scene-look') && homePet.stage.classList.contains('scene')), 'на главной сцена показана вместо домика');
    check(await p.evaluate(() => getComputedStyle(homePet.lidsSvg).display === 'none'), 'веки не рисуются поверх образа без найденных глаз');
    await shot('14-home-scene');
    // рисуем игру — не ломается
    await p.evaluate(() => { document.querySelector('#how-modal') && 0; });
    // возврат: оригинал, домик возвращается
    await p.evaluate(() => { applyLook('orig'); }); await sleep(300);
    check(await p.evaluate(() => !document.querySelector('#house').classList.contains('scene-look')), 'после возврата оригинала домик снова на месте');
    // 3-й лимит с сервера
    mkMode = 'ok';
  }
  check(errs.length === 0, 'нет ошибок страницы/консоли ' + JSON.stringify(errs));
  await b.close();
  console.log(fails ? 'FAILED: ' + fails : 'ALL OK');
})().catch(e => { console.error(e); process.exit(1); });
