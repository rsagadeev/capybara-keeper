/* Скриншоты для магазинов (Playwright, Chromium, без OpenAI): iPhone 6.7" 1290×2796, iPhone 6.5" 1242×2688, Android 1080×1920; RU и EN.
   Запуск: (из корня репо, сервер приложения запущен) BASE_URL=http://localhost:8880/ node mobile/store/make-screenshots.js */
const { chromium } = require('playwright-core');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE_URL || 'http://localhost:8880/';
const OUT = path.join(__dirname, 'screenshots');
const SIZES = [
  { id: 'iphone-6.7', vw: 430, vh: 932, dpr: 3, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' },  // 1290×2796
  { id: 'iphone-6.5', vw: 414, vh: 896, dpr: 3, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' },  // 1242×2688
  { id: 'android-phone', vw: 360, vh: 640, dpr: 3, ua: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36' },             // 1080×1920
];
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  for (const lang of ['ru', 'en']) for (const sz of SIZES) {
    const dir = path.join(OUT, lang, sz.id); fs.mkdirSync(dir, { recursive: true });
    const ctx = await b.newContext({ viewport: { width: sz.vw, height: sz.vh }, deviceScaleFactor: sz.dpr, isMobile: true, hasTouch: true, userAgent: sz.ua, locale: lang === 'ru' ? 'ru-RU' : 'en-US' });
    await ctx.addInitScript(() => { try { sessionStorage.setItem('capy-skip-install', '1'); } catch (e) {} window.speechSynthesis && (speechSynthesis.speak = () => {}); });
    const p = await ctx.newPage();
    const shot = async n => { await sleep(700); await p.screenshot({ path: path.join(dir, n + '.png') }); };
    const hold = async (sel, ms = 600) => { const bb = await p.locator(sel).boundingBox(); await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await sleep(ms); await p.mouse.up(); await sleep(300); };
    await p.goto(BASE + '?hold=300&standalone=1'); await p.waitForSelector('#scr-welcome.active', { timeout: 20000 });
    await sleep(1500); await shot('01-welcome');
    await p.click('#btn-welcome-next'); await p.click('#btn-how-start'); await p.click('#btn-demo');
    await p.waitForSelector('#scr-name.active'); await p.fill('#pet-name', lang === 'ru' ? 'Капа' : 'Capy'); await p.click('#btn-name-next');
    await p.waitForSelector('#scr-setup.active'); await p.click('#btn-setup-next'); await p.click('#btn-whom-next');
    await p.waitForSelector('#scr-notify.active'); await p.click('#btn-notify-next'); await p.waitForSelector('#scr-home.active');
    await sleep(600); if (await p.locator('#how-modal').isVisible()) { await p.click('#btn-how-ok'); await sleep(300); }
    await p.addStyleTag({ content: '#push-nudge{display:none!important}' });
    await shot('02-home');
    await p.click('#btn-give'); await p.waitForSelector('#sheet-give', { state: 'visible' }); await shot('03-screen-time');
    await hold('#btn-start'); await p.waitForSelector('#play-choice:not(.hidden)', { timeout: 6000 });
    await p.click('#btn-choice-capy'); await p.waitForSelector('#scr-arcade.active'); await shot('04-games');
    await p.click('.arc-tile[data-game="race"]'); await p.waitForSelector('.race-pick'); await p.click('.race-ava[data-id="kid"]'); await p.click('.race-go');
    await sleep(500); await p.evaluate(() => { window.__arc.levelSecs = 9999; window.__arc.setLevel(5); window.__arc.st.carrots = 12; window.__arc.st.stars = 3; }); await sleep(2600); await shot('05-race');
    await p.click('#btn-game-back'); await p.waitForSelector('#scr-arcade.active'); await sleep(300);
    await p.click('.arc-tile[data-game="catch"]'); await p.waitForSelector('.race-pick'); await p.click('.race-ava[data-id="kid"]'); await p.click('.race-go');
    await sleep(500); await p.evaluate(() => { window.__arc.setLevel(3); window.__arc.st.fruits = 9; window.__arc.spawn('orange', 1); }); await sleep(1500); await shot('06-catch');
    await p.click('#btn-game-back'); await p.waitForSelector('#scr-arcade.active');
    await p.evaluate(() => openMakeover('outfit')); await p.waitForSelector('#scr-makeover.active'); await shot('07-makeover');
    await ctx.close();
    console.log('done', lang, sz.id);
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
