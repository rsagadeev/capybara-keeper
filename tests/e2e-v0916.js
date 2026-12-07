/* v0.9.16: после «Получить» награда исчезает из списка, звёзды списываются один раз.
 *   TEST_LANG=ru BASE_URL=http://localhost:8765/ node tests/e2e-v0916.js */
const { chromium } = require('playwright-core');
const fs = require('fs');
const LANG = process.env.TEST_LANG || 'ru', ROOT = process.env.BASE_URL || 'http://localhost:8765/', PFX = LANG + '-';
const OUT = process.env.OUT_DIR || '/workspace/capybara-pet/screenshots-review/v0916/';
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

  await p.evaluate(() => {
    S.stars = 24;
    S.rewards = [
      { id: 'ice', icon: '🍦', title: 'Мороженое', cost: 3 },
      { id: 'car', icon: '🚗', title: 'Машинка HotWheels', cost: 5 },
      { id: 'lego', icon: '🎁', title: 'Лего Звездные войны', cost: 30 },
    ];
    S.redemptions = [];
    save();
    show('scr-jar');
  });
  await p.waitForSelector('#scr-jar.active');
  await sleep(250);

  const cards = p.locator('#rewards-list .reward');
  check((await cards.count()) === 3, 'в списке 3 награды');
  const ice = cards.filter({ hasText: 'Мороженое' });
  check(await ice.locator('.btn.primary').isVisible(), 'у Мороженого есть «Получить»');
  const fit = await ice.evaluate(el => {
    const btn = el.querySelector('.btn.primary');
    const er = el.getBoundingClientRect(), br = btn.getBoundingClientRect();
    const style = getComputedStyle(el);
    return {
      overflow: style.overflow,
      btnInside: br.top >= er.top - 0.5 && br.bottom <= er.bottom + 0.5 && br.left >= er.left - 0.5 && br.right <= er.right + 0.5,
      padBottom: parseFloat(style.paddingBottom),
      gapBottom: er.bottom - br.bottom,
    };
  });
  check(fit.btnInside, 'кнопка «Получить» внутри карточки (низ карточки − низ кнопки = ' + fit.gapBottom.toFixed(1) + 'px)');
  check(fit.overflow === 'hidden', 'карточка обрезает выступ (overflow hidden)');
  await shot('01-before');

  const starsBefore = await p.evaluate(() => S.stars);
  await ice.locator('.btn.primary').click();
  await p.waitForSelector('#gate:not(.hidden)');
  await unlock();
  // сразу после удержания звёзды уже списаны, повторный redeem не должен списать ещё раз
  const mid = await p.evaluate(() => {
    const r = S.rewards.find(x => x.id === 'ice');
    redeem(S.redemptions[0] && { id: 'ice', cost: 3, title: 'Мороженое', icon: '🍦' });
    return { stars: S.stars, stillInList: !!r, history: S.redemptions.length, hist: S.redemptions[0] };
  });
  check(mid.stars === starsBefore - 3, 'звёзды списаны один раз: 24 → ' + mid.stars);
  check(!mid.stillInList, 'награда уже убрана из S.rewards');
  check(mid.history === 1 && mid.hist && mid.hist.title === 'Мороженое' && mid.hist.cost === 3 && mid.hist.icon === '🍦' && mid.hist.at, 'запись в истории: имя, значок, цена, дата');

  await sleep(650);
  check((await cards.count()) === 2, 'после анимации в списке 2 карточки');
  check((await p.locator('#rewards-list .reward').filter({ hasText: 'Мороженое' }).count()) === 0, 'карточки «Мороженое» больше нет');
  check((await p.textContent('#jar-count')).trim() === '21', 'на банке 21 звезда');
  check(!(await p.locator('#rewards-empty').isVisible()), 'пока список не пуст, пустое состояние скрыто');
  await shot('02-after');

  // ещё раз redeem той же награды из кода — звёзды не должны уменьшиться
  const again = await p.evaluate(() => { const s = S.stars; redeem({ id: 'ice', cost: 3, title: 'Мороженое', icon: '🍦' }); return S.stars === s && S.redemptions.length === 1; });
  check(again, 'повторное получение той же награды не списывает звёзды');

  // последняя доступная награда, затем пустой список
  await p.evaluate(() => {
    S.stars = 5;
    S.rewards = [{ id: 'only', icon: '🎲', title: 'Семейная игра', cost: 5 }];
    save(); renderJar();
  });
  await sleep(150);
  await p.locator('#rewards-list .reward .btn.primary').click();
  await p.waitForSelector('#gate:not(.hidden)');
  await unlock();
  await sleep(650);
  check((await p.locator('#rewards-list .reward').count()) === 0, 'список пуст после последней награды');
  check(await p.locator('#rewards-empty').isVisible(), 'пустое состояние видно');
  check(await p.locator('#btn-add-reward-empty').isVisible(), 'большой плюс «Добавьте первую награду»');
  const emptyTxt = await p.locator('#rewards-empty').textContent();
  check(/Добавьте первую награду|Add the first reward/.test(emptyTxt), 'подпись пустого состояния: ' + emptyTxt.replace(/\s+/g, ' ').trim());

  check(errs.length === 0, 'нет JS ошибок' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? ('\nFAILED ' + fails) : '\nALL PASS');
})().catch(e => { console.error(e); process.exit(1); });
