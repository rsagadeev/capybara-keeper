// Живая проверка пушей против прод-сервера: node tests/live-push.js (нужен DISPLAY, напр. xvfb-run)
const fs = require('fs'); const { chromium } = require('playwright-core');
const BASE = (process.env.BASE_URL || 'https://capybara-keeper-app.onrender.com').replace(/\/$/, '');
const sleep = ms => new Promise(r => setTimeout(r, ms)); let fails = 0;
const check = (ok, m) => { console.log((ok ? '✓ ' : '✗ ') + m); if (!ok) fails++; };
const get = async u => (await fetch(BASE + u)).json();
(async () => {
  const prof = fs.mkdtempSync('/tmp/capy-live-prof-');
  const ctx = await chromium.launchPersistentContext(prof, { executablePath: '/usr/bin/google-chrome', headless: !process.env.DISPLAY, args: ['--no-sandbox'], viewport: { width: 390, height: 844 }, locale: 'ru-RU' });
  await ctx.grantPermissions(['notifications'], { origin: BASE });
  const p = ctx.pages()[0] || await ctx.newPage(); const errs = []; p.on('pageerror', x => errs.push(x.message));
  await p.goto(BASE + '/?speed=30&hold=300'); await p.waitForSelector('#scr-welcome.active');
  await p.click('#btn-welcome-next'); await p.click('#btn-how-start'); await p.click('#btn-demo'); await p.waitForSelector('#scr-name.active'); await p.click('#name-chips .chip'); await p.click('#btn-name-next'); await p.click('#btn-setup-next'); await p.click('#btn-whom-next');
  await p.waitForSelector('#scr-notify.active');
  const [tr] = await Promise.all([p.waitForResponse(r => r.url().includes('/api/push-test'), { timeout: 30000 }), p.click('#btn-notify-enable')]);
  let trb = await tr.json().catch(() => ({}));
  for (let i = 0; i < 3 && !(trb.ok && trb.status === 201); i++) { await sleep(6000); const ok = await p.evaluate(() => sendTestPush()); if (ok) trb = { ok: true, status: 201, retried: i + 1 }; }
  const st = await p.evaluate(() => ({ id: S.deviceId, status: pushStatus() }));
  check(st.status === 'on', 'подписка оформлена через кнопку');
  check(trb.ok && trb.status === 201, 'пробный пуш: FCM ответил ' + trb.status + (trb.retried ? ' (после переподписки)' : ''));
  check((await get('/api/session?deviceId=' + st.id)).subscribed, 'подписка сохранена на сервере (Key Value)');
  await p.click('#btn-notify-next'); await p.waitForSelector('#scr-home.active');
  if (await p.locator('#how-modal').isVisible()) { await p.click('#btn-how-ok'); await sleep(200); }
  { const g = await p.locator('#btn-open-parent').boundingBox(); await p.mouse.move(g.x + 20, g.y + 20); await p.mouse.down(); await sleep(450); await p.mouse.up(); }
  await p.waitForSelector('#scr-parent.active');
  await p.click('#btn-p-settings'); await p.waitForSelector('#scr-settings.active');
  await p.click('#btn-test-session'); const gb = await p.locator('#gate-hold').boundingBox(); await p.mouse.move(gb.x + 20, gb.y + 20); await p.mouse.down(); await sleep(450); await p.mouse.up();
  await p.waitForSelector('#scr-play.active');
  await p.waitForFunction(() => S.active && S.active.server === 'push', null, { timeout: 20000 });
  const sid = await p.evaluate(() => S.active.id); check(true, 'сессия запланирована на сервере');
  let jb; for (let i = 0; i < 20; i++) { await sleep(1000); jb = (await get('/api/session?deviceId=' + st.id)).session; if (jb && jb.endResult) break; }
  check(jb && jb.sid === sid && jb.warnResult && jb.warnResult.status === 201 && jb.endResult && jb.endResult.status === 201, 'сервер отправил оба пуша: warn ' + JSON.stringify(jb && jb.warnResult) + ', end ' + JSON.stringify(jb && jb.endResult));
  const ticksLive = (jb && jb.ticks) || [];
  check(ticksLive.length === 1 && ticksLive[0].kind === 'left1' && ticksLive[0].result && ticksLive[0].result.status === 201, 'в тест-сессии 2 мин пришёл промежуточный «осталась 1 минута»: ' + JSON.stringify(ticksLive));
  await p.evaluate(() => cancelSession()); await sleep(500);
  // отмена: новая сессия, сразу отменяем — пушей быть не должно
  await p.goto(BASE + '/?speed=1&hold=300'); await p.waitForSelector('#scr-home.active');
  if (await p.locator('#how-modal').isVisible()) { await p.click('#btn-how-ok'); await sleep(200); }
  { const g = await p.locator('#btn-open-parent').boundingBox(); await p.mouse.move(g.x + 20, g.y + 20); await p.mouse.down(); await sleep(450); await p.mouse.up(); }
  await p.waitForSelector('#scr-parent.active');
  await p.click('#btn-p-settings'); await p.waitForSelector('#scr-settings.active');
  await p.click('#btn-test-session'); const gb2 = await p.locator('#gate-hold').boundingBox(); await p.mouse.move(gb2.x + 20, gb2.y + 20); await p.mouse.down(); await sleep(450); await p.mouse.up();
  await p.waitForFunction(() => S.active && S.active.server === 'push', null, { timeout: 20000 });
  const h1 = await get('/healthz'); check(h1.pending >= 1, 'pending на сервере: ' + h1.pending + ' (keep-alive активен)');
  await p.evaluate(() => cancelSession()); await sleep(1500);
  const h2 = await get('/healthz'); const s2 = (await get('/api/session?deviceId=' + st.id)).session;
  check(!s2 || s2.cancelled || !s2.warnAt, 'отмена сессии убрала задания (pending ' + h2.pending + ')');
  await p.evaluate(async () => { const s = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); if (s) { await fetch('/api/unsubscribe', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ deviceId: S.deviceId, endpoint: s.endpoint }) }); await s.unsubscribe(); } });
  check(!errs.length, 'нет ошибок на странице ' + errs.join('; '));
  await ctx.close(); fs.rmSync(prof, { recursive: true, force: true });
  console.log(fails ? 'FAILED: ' + fails : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
