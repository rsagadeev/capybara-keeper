/* v0.9.12: экран «Звёзды и награды» — плюс, карандашик на карточке, форма.
 *   TEST_LANG=ru BASE_URL=http://localhost:8765/ node tests/e2e-v0912.js */
const { chromium } = require('playwright-core');
const fs = require('fs');
const LANG = process.env.TEST_LANG || 'ru', ROOT = process.env.BASE_URL || 'http://localhost:8765/', PFX = LANG + '-';
const OUT = process.env.OUT_DIR || '/workspace/capybara-pet/screenshots-review/v0912/';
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
  const hold = async (sel, ms = 2200) => { const bb = await p.locator(sel).boundingBox(); await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await sleep(ms); await p.mouse.up(); await sleep(250); };
  const unlock = async () => { await sleep(200); await hold('#gate-hold'); };

  await p.goto(ROOT + '?hold=300'); await p.waitForSelector('#scr-welcome.active', { timeout: 20000 });
  await p.click('#btn-welcome-next'); await p.click('#btn-how-start'); await p.click('#btn-demo'); await p.waitForSelector('#scr-name.active'); await p.fill('#pet-name', LANG === 'ru' ? 'Мандаринка' : 'Capy'); await p.click('#btn-name-next');
  await p.waitForSelector('#scr-setup.active'); await p.click('#btn-setup-next'); await p.click('#btn-whom-next'); await p.waitForSelector('#scr-notify.active'); await p.click('#btn-notify-next');
  await p.waitForSelector('#scr-home.active'); await sleep(200);
  if (await p.locator('#how-modal').isVisible()) { await p.click('#btn-how-ok'); await sleep(100); }

  // пустой список — большой плюс под копилкой
  await p.evaluate(() => { S.stars = 0; S.rewards = []; save(); show('scr-jar'); });
  await p.waitForSelector('#scr-jar.active');
  await sleep(250);
  check(!(await p.locator('#btn-edit-rewards').count()), 'карандаша в шапке больше нет');
  check(await p.locator('#rewards-empty').isVisible(), 'пустое состояние видно');
  check(await p.locator('#btn-add-reward-empty').isVisible(), 'большой плюс под копилкой');
  check(!(await p.locator('#btn-add-reward').isVisible()), 'нижний плюс скрыт, пока список пуст');
  check((await p.locator('.reward').count()) === 0, 'карточек наград нет');
  await shot('01-empty');

  // список с карточками, карандашиками, «Получить» и плюсом внизу
  await p.evaluate(() => {
    S.stars = 26;
    S.rewards = [
      { id: 'r1', icon: '🎲', tkey: 'rewards.game', title: '', cost: 3 },
      { id: 'r2', icon: '📖', tkey: 'rewards.story', title: '', cost: 5 },
      { id: 'r3', icon: '🛝', tkey: 'rewards.playground', title: '', cost: 10 },
      { id: 'r4', icon: '🎁', tkey: 'rewards.gift', title: '', cost: 15 },
    ];
    save(); renderJar();
  });
  await sleep(300);
  const cards = p.locator('#rewards-list .reward');
  check((await cards.count()) === 4, 'в списке 4 награды');
  check((await p.locator('#rewards-list .reward-pencil').count()) === 4, 'карандашик на каждой карточке');
  check((await p.locator('#rewards-list .reward .btn.primary').count()) === 4, 'кнопка «Получить» на карточках, за которые хватает звёзд');
  check(await p.locator('#btn-add-reward').isVisible(), 'плюс под списком виден');
  check(!(await p.locator('#rewards-empty').isVisible()), 'пустое состояние скрыто');
  const getTxt = await p.locator('#rewards-list .reward .btn.primary').first().textContent();
  check(getTxt.trim() === (LANG === 'ru' ? 'Получить' : 'Get'), 'подпись кнопки: ' + getTxt);
  await p.evaluate(() => { const sc = document.querySelector('#scr-jar'); if (sc) sc.scrollTop = 0; });
  await sleep(150);
  await shot('02-list');

  // форма редактирования
  await p.locator('#rewards-list .reward-pencil').first().scrollIntoViewIfNeeded();
  await p.click('#rewards-list .reward-pencil');
  await p.waitForSelector('#gate:not(.hidden)', { timeout: 5000 });
  await unlock();
  await p.waitForSelector('#reward-form:not(.hidden)', { timeout: 5000 });
  const formTitle = await p.textContent('#reward-form-title');
  check(/награду|reward/i.test(formTitle || ''), 'заголовок формы: ' + formTitle);
  check(await p.locator('#reward-form-name').isVisible(), 'поле названия');
  check(await p.locator('#reward-form-cost').isVisible(), 'поле стоимости');
  check(await p.locator('#reward-form-del').isVisible(), 'кнопка «Удалить» в правке');
  await shot('03-edit');

  // сохранение правки
  await p.fill('#reward-form-name', LANG === 'ru' ? 'Семейная игра' : 'Family game');
  await p.click('#reward-form-save');
  await sleep(300);
  check(!(await p.locator('#reward-form').isVisible()), 'форма закрылась после сохранения');
  const titles = await p.locator('.reward-title').allTextContents();
  check(titles.some(x => /Семейная игра|Family game/.test(x)), 'название награды обновилось: ' + titles.join(' | '));

  // добавление через нижний плюс
  await p.click('#btn-add-reward');
  await p.waitForSelector('#gate:not(.hidden)');
  await unlock();
  await p.waitForSelector('#reward-form:not(.hidden)');
  check(!(await p.locator('#reward-form-del').isVisible()), 'у новой награды нет «Удалить»');
  await p.fill('#reward-form-name', LANG === 'ru' ? 'Поход в парк' : 'Go to the park');
  await p.evaluate(() => { document.querySelector('#reward-form-cost').value = 8; });
  await p.click('#reward-form-save');
  await sleep(300);
  check((await p.locator('#rewards-list .reward').count()) === 5, 'после плюса в списке 5 наград');

  check(errs.length === 0, 'нет JS ошибок' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? ('\nFAILED ' + fails) : '\nALL PASS');
})().catch(e => { console.error(e); process.exit(1); });
