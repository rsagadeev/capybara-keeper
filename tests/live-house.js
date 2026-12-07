/* Боевая проверка v0.9.25: ОДНА настоящая генерация домика на живом сайте. THEME=castle|rocket|... LABEL=real1 */
const fs = require('fs'), path = require('path'); const { chromium } = require('playwright-core');
const BASE = process.env.BASE_URL || 'https://capybara-keeper-app.onrender.com/', THEME = process.env.THEME || 'castle', LABEL = process.env.LABEL || 'real1';
const OUT = path.join(__dirname, '../screenshots-review/v0925/'); const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, locale: 'ru-RU', serviceWorkers: 'block' });
  const p = await ctx.newPage();
  p.on('response', async r => { if (/\/api\/house\?id=/.test(r.url())) { try { const j = await r.json(); if (j.status === 'done') { fs.writeFileSync(OUT + LABEL + '-raw.png', Buffer.from(j.image.split(',')[1], 'base64')); console.log('RAW saved; cost', j.cost, 'title', j.title); } else if (j.status === 'error') console.log('ERROR', JSON.stringify(j)); } catch (e) {} } });
  await p.goto(BASE + '?hold=300'); await p.waitForSelector('#scr-welcome.active', { timeout: 30000 });
  await p.click('#btn-welcome-next'); await p.click('#btn-how-start'); await p.click('#btn-demo');
  await p.waitForSelector('#scr-name.active'); await p.fill('#pet-name', 'Капа'); await p.click('#btn-name-next');
  await p.waitForSelector('#scr-setup.active'); await p.click('#btn-setup-next'); await p.click('#btn-whom-next');
  await p.waitForSelector('#scr-notify.active'); await p.click('#btn-notify-next'); await p.waitForSelector('#scr-home.active');
  await sleep(500); if (await p.locator('#how-modal').isVisible()) { await p.click('#btn-how-ok'); await sleep(200); }
  console.log('version', await p.evaluate(() => window.APP_VERSION));
  await p.evaluate(() => openMakeover()); await p.waitForSelector('#scr-makeover.active');
  await p.click('.mk-mode[data-mode="house"]'); await sleep(400);
  await p.click('.mk-tile[data-theme="' + THEME + '"]');
  await p.click('#btn-mk-go');
  console.log('generating…'); const t0 = Date.now();
  await p.waitForFunction(() => document.querySelector('#scr-makeover').dataset.state === 'result' || document.querySelector('#scr-makeover').dataset.state === 'ask', null, { timeout: 200000, polling: 500 }).catch(() => {});
  await sleep(1500);
  console.log('state', await p.evaluate(() => document.querySelector('#scr-makeover').dataset.state), 'secs', Math.round((Date.now() - t0) / 1000));
  await p.screenshot({ path: OUT + LABEL + '-result.png' });
  const info = await p.evaluate(() => { const H = houseState(); const h = H.list[H.list.length - 1]; return h ? { door: h.door, ar: h.ar, len: h.img.length, status: h.status } : null; }); console.log('house', JSON.stringify(info));
  const bb = await p.locator('#btn-mk-apply').boundingBox(); await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await sleep(700); await p.mouse.up(); await sleep(1500);
  await p.waitForSelector('#scr-home.active', { timeout: 10000 }).catch(() => {}); await sleep(1200);
  await p.screenshot({ path: OUT + LABEL + '-home.png' });
  const geo = await p.evaluate(() => { const h = document.querySelector('#house').getBoundingClientRect(), pe = document.querySelector('#pet-home-host').getBoundingClientRect(); return { cx: (pe.left + pe.width / 2 - h.left) / h.width, b: (pe.bottom - h.top) / h.height, art: !!document.querySelector('#house.house-art') }; });
  console.log('home geom', JSON.stringify(geo)); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
