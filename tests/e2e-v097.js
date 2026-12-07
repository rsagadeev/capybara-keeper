/* v0.9.7: на экране завершения нет карточки «Идея игры без телефона».
 *   TEST_LANG=ru BASE_URL=http://localhost:8765/ node tests/e2e-v097.js */
const { chromium } = require('playwright-core');
const fs = require('fs');
const LANG = process.env.TEST_LANG || 'ru', ROOT = process.env.BASE_URL || 'http://localhost:8765/', PFX = LANG + '-';
const OUT = process.env.OUT_DIR || '/workspace/capybara-pet/screenshots-review/v097/';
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
  const T = (k, v) => p.evaluate(([k, v]) => t(k, v), [k, v]);
  const shot = async n => { if (!SHOTS) return; const f = OUT + PFX + n + '.png'; await p.screenshot({ path: f }); console.log('shot', f); };
  const st = () => p.evaluate(() => JSON.parse(localStorage.getItem('capy.v1')));

  await p.goto(ROOT + '?hold=300'); await p.waitForSelector('#scr-welcome.active', { timeout: 20000 });
  await p.click('#btn-welcome-next'); await p.click('#btn-how-start'); await p.click('#btn-demo'); await p.waitForSelector('#scr-name.active'); await p.fill('#pet-name', LANG === 'ru' ? 'Капа' : 'Capy'); await p.click('#btn-name-next');
  await p.waitForSelector('#scr-setup.active'); await p.click('#btn-setup-next'); await p.click('#btn-whom-next'); await p.waitForSelector('#scr-notify.active'); await p.click('#btn-notify-next'); await p.waitForSelector('#scr-home.active');
  await sleep(400); if (await p.locator('#how-modal').isVisible()) { await p.click('#btn-how-ok'); await sleep(150); }

  await p.evaluate(() => {
    S.stars = 16; S.starsEarned = 16; save();
    const rec = {
      id: 't097', date: todayKey(), start: new Date().toISOString(), minutes: 15, actualMin: 15,
      handedAt: new Date().toISOString(), delaySec: 0, onTime: true, star: true, ctx: 'home', test: false,
      tantrum: null, notes: '',
    };
    S.sessions = S.sessions || [];
    if (!S.sessions.some(x => x.id === rec.id)) S.sessions.push(rec);
    save();
    openResult(rec);
  });
  await p.waitForSelector('#scr-result.active'); await sleep(900);

  const title = (await p.textContent('#result-title')).trim();
  check(title === (await T('result.thanks')), 'заголовок: «' + title + '»');
  const sub = (await p.textContent('#result-sub')).trim();
  check(/16/.test(sub), 'счётчик звёзд: «' + sub + '»');
  check((await p.locator('#play-idea, .play-card, #play-ico').count()) === 0, 'карточки «идея игры без телефона» нет');
  const body = await p.locator('#scr-result').innerText();
  check(!/идея игры без телефона|off-phone play idea|нарисуй капибару|draw a capybara/i.test(body), 'в тексте экрана нет офлайн-задания');
  check(await p.locator('#res-tantrum').isVisible(), 'карточка «для взрослого» с шкалой 0–5 на месте');
  check((await p.locator('#res-tantrum button').count()) === 6, 'шкала 0–5: 6 кнопок');
  const done = (await p.textContent('#btn-res-save')).trim();
  check(done === (await T('result.done')), 'кнопка: «' + done + '»');
  check((await st()).stars === 16, 'звёзды не изменились от открытия экрана');
  await p.evaluate(() => { const t = document.getElementById('toast'); if (t) t.classList.add('hidden'); });
  await sleep(200);
  await shot('01-result');

  await p.click('#btn-res-save'); await p.waitForSelector('#scr-home.active');
  check(true, '«Готово» возвращает на главную');

  check(errs.length === 0, 'нет JS ошибок' + (errs.length ? ': ' + errs.slice(0, 3).join(' || ') : ''));
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
})().catch(e => { console.error(e); process.exit(1); });
