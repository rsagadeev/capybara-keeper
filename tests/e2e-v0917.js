/* v0.9.17: новый онбординг — приветствие → анимация → выбор игрушки → (плюшевая | своя игрушка) → имя → ребёнок (возраст, пол) → кому возвращает телефон → уведомления.
 *   TEST_LANG=ru BASE_URL=http://localhost:8765/ node tests/e2e-v0917.js
 * Для «своей игрушки» запросы /restyle подменяются (ключ OpenAI в тестах не используется). */
const { chromium } = require('playwright-core');
const fs = require('fs');
const LANG = process.env.TEST_LANG || 'ru', ROOT = process.env.BASE_URL || 'http://localhost:8765/', PFX = LANG + '-';
const OUT = process.env.OUT_DIR || '/workspace/capybara-pet/screenshots-review/v0917/';
const SHOTS = process.env.SHOTS !== '0';
const TOY = process.env.TOY_PHOTO || '/workspace/capybara-pet/screenshots-review/capybara-plush-source.jpg';
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) { fails++; process.exitCode = 1; } };
const T = {
  ru: { next: 'Далее', start: 'Начать', boy: 'Мальчик', girl: 'Девочка', both: 'обоим родителям', demo: 'Начать с плюшевой Капой', camera: 'Сфотографировать свою игрушку', steps: ['Кадр', 'Лицо', 'Волшебство'] },
  en: { next: 'Next', start: 'Start', boy: 'Boy', girl: 'Girl', both: 'Mom & Dad', demo: 'Start with plush Capy', camera: 'Take a photo of your own toy', steps: ['Frame', 'Face', 'Magic'] },
}[LANG];

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const mk = async () => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, locale: LANG === 'ru' ? 'ru-RU' : 'en-US', serviceWorkers: 'block' });
    const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push(e.message));
    p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebGL/.test(m.text())) errs.push(m.text()); });
    return { ctx, p, errs };
  };
  const text = (p, sel) => p.locator(sel).innerText();
  const bgOf = (p, sel) => p.evaluate(s => getComputedStyle(document.querySelector(s)).backgroundColor + '|' + getComputedStyle(document.querySelector(s)).backgroundImage.slice(0, 60), sel);
  let p, errs, ctx, tag = '';
  const shot = async n => { if (!SHOTS) return; const f = OUT + PFX + tag + n + '.png'; await p.screenshot({ path: f }); console.log('shot', f); };
  const nameStep = async nm => { await p.waitForSelector('#scr-name.active'); await p.fill('#pet-name', nm); };

  /* ===== Путь 1: плюшевая Капа, мальчик ===== */
  ({ ctx, p, errs } = await mk()); tag = 'plush-';
  await p.goto(ROOT + '?hold=300'); await p.waitForSelector('#scr-welcome.active', { timeout: 20000 }); await sleep(500);
  check(await p.evaluate(() => I18N.lang) === LANG, `язык определился по телефону: ${LANG}`);
  check(await p.locator('#scr-welcome .lang-pick').count() === 0, 'на приветствии нет выбора языка');
  check((await text(p, '#btn-welcome-next')).trim() === T.next, `кнопка «${T.next}» на приветствии`);
  check(await p.locator('#scr-welcome .hero-img').isVisible(), 'фото капибары на месте');
  check(await p.evaluate(() => { const r = document.querySelector('#btn-welcome-next').getBoundingClientRect(); return r.bottom <= innerHeight && r.top > 0; }), 'кнопка «Далее» видна без прокрутки');
  await shot('01-welcome');
  await p.click('#btn-welcome-next'); await p.waitForSelector('#scr-how.active'); await sleep(300);
  check((await text(p, '#btn-how-start')).trim() === T.start, `кнопка «${T.start}» внизу анимации`);
  for (let i = 0; i < 4; i++) { await p.evaluate(k => howStep(k, true), i); await sleep(i === 3 ? 3400 : i === 2 ? 3000 : 2500); await shot('02-how-' + (i + 1)); }
  await p.evaluate(() => howStart()); await sleep(300);
  const s0 = await p.evaluate(() => $('#how-stage').dataset.step); await sleep(4300);
  const s1 = await p.evaluate(() => $('#how-stage').dataset.step);
  check(s0 !== s1, `анимация идёт по кругу (шаг ${s0} → ${s1})`);
  await p.click('#btn-how-start'); await p.waitForSelector('#scr-toy.active'); await sleep(300);
  check(await p.locator('#btn-demo').isVisible() && await p.locator('#scr-toy label.toy-card').isVisible(), 'на экране выбора две игрушки');
  check(await p.evaluate(() => !howT), 'анимация остановлена после ухода с экрана');
  await shot('03-toy');
  await p.click('#btn-demo'); await nameStep(LANG === 'ru' ? 'Мандаринка' : 'Capy'); await sleep(300);
  check(await p.locator('#scr-name .onb-dots .od').count() === 4, 'на имени индикатор из 4 шагов'); await shot('04-name');
  await p.click('#btn-name-next'); await p.waitForSelector('#scr-setup.active'); await sleep(300);
  const bgGirl = await bgOf(p, '#scr-setup');
  await shot('05-child-girl');
  await p.click('#setup-gender button[data-v="boy"]'); await sleep(250);
  const bgBoy = await bgOf(p, '#scr-setup');
  check(await p.evaluate(() => document.documentElement.dataset.theme) === 'boy' && bgBoy !== bgGirl, `выбор «${T.boy}» меняет фон (${bgGirl} → ${bgBoy})`);
  await p.click('#setup-age button[data-v="7"]'); await shot('06-child-boy');
  await p.click('#btn-setup-next'); await p.waitForSelector('#scr-whom.active'); await sleep(250);
  check(await p.locator('#setup-parents .whom-btn').count() === 3, 'три варианта: мама / папа / оба'); await shot('07-whom-default');
  await p.click('#setup-parents .whom-btn:nth-child(3)'); await sleep(200); await shot('08-whom-both');
  await p.click('#btn-whom-next'); await p.waitForSelector('#scr-notify.active'); await sleep(300); await shot('09-notify');
  const st = await p.evaluate(() => ({ g: S.settings.gender, a: S.settings.age, pi: S.settings.parentIdx, on: S.onboarded, dat: S.settings.parents[2].dat, theme: document.documentElement.dataset.theme }));
  check(st.g === 'boy' && st.a === 7 && st.pi === 2 && st.on === true && st.theme === 'boy', `настройки сохранены: ${JSON.stringify(st)}`);
  check(st.dat === T.both, `третий вариант называется «${st.dat}»`);
  await p.click('#btn-notify-next'); await p.waitForSelector('#scr-home.active'); await sleep(500);
  if (await p.locator('#how-modal').isVisible()) { await p.click('#btn-how-ok'); await sleep(200); }
  check(await p.evaluate(() => document.documentElement.dataset.theme) === 'boy', 'главный экран в мальчиковой теме'); await shot('10-home-boy');
  /* настройки */
  await p.evaluate(() => show('scr-settings')); await sleep(400);
  check(await p.locator('#set-gender button.sel').getAttribute('data-v') === 'boy', 'в настройках выбран «мальчик»');
  check(await p.locator('#set-whom button.sel').getAttribute('data-v') === '2', 'в настройках выбран «оба родителя»');
  await p.locator('#set-gender').scrollIntoViewIfNeeded(); await shot('11-settings-boy');
  await p.click('#set-gender button[data-v="girl"]'); await sleep(200);
  check(await p.evaluate(() => document.documentElement.dataset.theme + S.settings.gender) === 'girlgirl', 'в настройках можно вернуть «девочку»');
  await p.click('#set-whom button[data-v="0"]'); check(await p.evaluate(() => S.settings.parentIdx) === 0, 'в настройках можно выбрать «маму»');
  await p.evaluate(() => show('scr-home')); await sleep(300); await shot('12-home-girl');
  /* возврат телефона: текст про обоих */
  await p.evaluate(() => { S.settings.parentIdx = 2; save(); });
  check((await p.evaluate(() => t('handover.text', { to: S.settings.parents[S.settings.parentIdx].dat }))).includes(T.both), 'текст про возврат телефона использует выбранных родителей');
  /* существующий пользователь: сохранение из v0.9.16 без пола и с двумя родителями */
  const old = await p.evaluate(() => { const o = JSON.parse(JSON.stringify(S)); delete o.settings.gender; o.settings.parents = o.settings.parents.slice(0, 2); o.settings.parentIdx = 1; return JSON.stringify(o); });
  check(errs.length === 0, 'ошибок в консоли нет (плюшевый путь): ' + errs.join(' | ')); await ctx.close();
  ({ ctx, p, errs } = await mk()); tag = 'old-';
  await p.goto(ROOT); await p.evaluate(s => localStorage.setItem('capy.v1', s), old); await p.goto(ROOT + '?hold=300'); await sleep(900);
  check(await p.locator('#scr-home.active').count() === 1, 'существующий пользователь сразу попадает на главный экран, без онбординга');
  const mig = await p.evaluate(() => ({ g: S.settings.gender, n: S.settings.parents.length, pi: S.settings.parentIdx, theme: document.documentElement.dataset.theme }));
  check(mig.g === 'girl' && mig.n === 3 && mig.pi === 1 && mig.theme === 'girl', `старое сохранение дополнено: ${JSON.stringify(mig)}`);
  await ctx.close();

  /* ===== Путь 2: своя игрушка, девочка ===== */
  ({ ctx, p, errs } = await mk()); tag = 'own-';
  let polls = 0;
  await p.route('**/restyle**', async route => {
    const rq = route.request(); const j = c => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(c) });
    if (rq.method() === 'POST') return j({ id: 'test1', left: 3 });
    polls++;
    if (polls < 2) return j({ status: 'pending' });
    const img = 'data:image/png;base64,' + fs.readFileSync('/workspace/capybara-pet/capybara-plush.png').toString('base64');
    return j({ status: 'done', image: img });
  });
  await p.goto(ROOT + '?hold=300'); await p.waitForSelector('#scr-welcome.active', { timeout: 20000 });
  await p.click('#btn-welcome-next'); await p.click('#btn-how-start'); await p.waitForSelector('#scr-toy.active');
  await p.setInputFiles('#file-camera', TOY); await p.waitForSelector('#scr-crop.active'); await sleep(500);
  const stepsTxt = async () => (await p.locator('.screen.active .onb-steps .os b').allInnerTexts()).join('|');
  check(await stepsTxt() === T.steps.join('|'), `шаг 1: индикатор «${T.steps.join(' · ')}»`);
  check(await p.locator('.screen.active .onb-steps .os.cur b').innerText() === T.steps[0], `текущий шаг — ${T.steps[0]}`); await shot('01-step1-frame');
  await p.click('#btn-crop-next'); await p.waitForSelector('#scr-marks.active'); await sleep(400);
  check(await p.locator('.screen.active .onb-steps .os.cur b').innerText() === T.steps[1], `текущий шаг — ${T.steps[1]}`);
  const bb = await p.locator('#marks-stage').boundingBox();
  for (const [x, y] of [[.36, .42], [.64, .42], [.5, .55], [.5, .66]]) { await p.mouse.click(bb.x + bb.width * x, bb.y + bb.height * y); await sleep(120); }
  await shot('02-step2-face');
  await p.click('#btn-marks-next'); await p.waitForSelector('#scr-magic.active'); await sleep(500);
  check(await p.locator('.screen.active .onb-steps .os.cur b').innerText() === T.steps[2], `текущий шаг — ${T.steps[2]}`); await shot('03-step3-magic-loading');
  await p.waitForSelector('#scr-magic[data-state="done"]', { timeout: 20000 }); await sleep(400); await shot('04-step3-magic-done');
  await p.click('#btn-magic-keep'); await p.waitForSelector('#scr-eyes.active'); await sleep(500);
  check(await p.locator('.screen.active .onb-steps .os.cur b').innerText() === T.steps[2], 'проверка глазок — внутри шага «' + T.steps[2] + '»'); await shot('05-step3-eyes');
  if (await p.locator('#btn-eyes-next').isDisabled()) { const eb = await p.locator('#eyes-stage').boundingBox(); await p.mouse.click(eb.x + eb.width * .4, eb.y + eb.height * .4); await p.mouse.click(eb.x + eb.width * .6, eb.y + eb.height * .4); }
  await p.click('#btn-eyes-next'); await nameStep(LANG === 'ru' ? 'Бусинка' : 'Biscuit'); await sleep(300);
  check(await p.locator('#scr-name .onb-dots .od.cur b').innerText() === (LANG === 'ru' ? 'Имя' : 'Name'), 'после фото те же вопросы: имя'); await shot('06-name');
  await p.click('#btn-name-next'); await p.waitForSelector('#scr-setup.active'); await p.click('#setup-gender button[data-v="girl"]'); await p.click('#setup-age button[data-v="3"]'); await sleep(200); await shot('07-child-girl');
  check(await p.evaluate(() => document.documentElement.dataset.theme) === 'girl', 'для девочки остаётся прежний фон');
  await p.click('#btn-setup-next'); await p.waitForSelector('#scr-whom.active'); await p.click('#setup-parents .whom-btn:nth-child(2)'); await sleep(200); await shot('08-whom-dad');
  await p.click('#btn-whom-next'); await p.waitForSelector('#scr-notify.active'); await p.click('#btn-notify-next'); await p.waitForSelector('#scr-home.active'); await sleep(500);
  if (await p.locator('#how-modal').isVisible()) { await p.click('#btn-how-ok'); await sleep(200); }
  const o = await p.evaluate(() => ({ kind: S.pet.kind, name: S.pet.name, g: S.settings.gender, pi: S.settings.parentIdx, on: S.onboarded }));
  check(o.kind === 'photo' && o.g === 'girl' && o.pi === 1 && o.on, `своя игрушка: сохранено ${JSON.stringify(o)}`); await shot('09-home-girl');
  check(errs.length === 0, 'ошибок в консоли нет (своя игрушка): ' + errs.join(' | ')); await ctx.close();
  await b.close();
  console.log(fails ? `FAILED: ${fails}` : 'ALL PASS');
})().catch(e => { console.error('CRASH', e); process.exit(1); });
