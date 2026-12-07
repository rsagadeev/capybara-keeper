/* v0.9.26: микрофон в «Преврати меня!» (Костюм и Домик) — регрессия бага «нажимаю на микрофон, ничего не происходит».
 * Chromium (фейковый микрофон) и WebKit (iPhone-эмуляция; поток из AudioContext — фейковый микрофон WebKit не умеет).
 * Расшифровка подменена на уровне сети (маршрут api/transcribe) — платных вызовов нет.
 *   ENGINE=chromium TEST_LANG=ru node tests/e2e-v0926-mic.js      ENGINE=webkit TEST_LANG=en node tests/e2e-v0926-mic.js */
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const pw = require('/tmp/pwtest/node_modules/playwright-core');
const ENGINE = process.env.ENGINE === 'webkit' ? 'webkit' : 'chromium', LANG = process.env.TEST_LANG === 'en' ? 'en' : 'ru';
const PFX = ENGINE + '-' + LANG + '-';
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'screenshots-review/v0926/'); fs.mkdirSync(OUT, { recursive: true });
const PORT = 8826 + (ENGINE === 'webkit' ? 2 : 0) + (LANG === 'en' ? 1 : 0);
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) { fails++; process.exitCode = 1; } };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'capy-mic-'));
const srv = spawn('node', ['server/server.js'], { cwd: ROOT, env: Object.assign({}, process.env, { PORT: String(PORT), DATA_DIR: dir, STATIC_DIR: path.join(ROOT, 'public'), REDIS_URL: '' }) });
srv.stdout.on('data', () => {}); srv.stderr.on('data', () => {});

(async () => {
  for (let i = 0; i < 60; i++) { try { if ((await fetch('http://127.0.0.1:' + PORT + '/healthz')).ok) break; } catch (e) {} await sleep(150); }
  const args = ENGINE === 'chromium' ? ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] : [];
  const b = await pw[ENGINE].launch(Object.assign({ args }, ENGINE === 'chromium' ? { executablePath: '/usr/bin/google-chrome' } : {}));
  const dev = Object.assign({}, pw.devices['iPhone 14'], { locale: LANG === 'ru' ? 'ru-RU' : 'en-US', serviceWorkers: 'block' });
  if (ENGINE === 'chromium') { delete dev.defaultBrowserType; }
  const ctx = await b.newContext(dev);
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebGL|GPU stall|GroupMarkerNotSet/.test(m.text())) errs.push('console: ' + m.text()); });
  const posts = [];
  await p.route('**/api/transcribe', r => { posts.push(JSON.parse(r.request().postData())); r.fulfill({ json: { text: LANG === 'ru' ? 'замок с башнями' : 'a castle with towers', cost: 0 } }); });

  // обёртка над getUserMedia: задержка (как системное окно разрешения на iOS) и «зависание»
  await p.addInitScript(engine => {
    window.__gum = { delay: 0, hang: false, calls: 0 }; window.__eng = engine;
    const md = navigator.mediaDevices; if (!md) return;
    const orig = md.getUserMedia.bind(md);
    md.getUserMedia = async c => {
      window.__gum.calls++;
      if (window.__gum.hang) return new Promise(() => {});
      if (window.__gum.delay) await new Promise(r => setTimeout(r, window.__gum.delay));
      if (engine === 'webkit') {   // синтетический «голос»: осциллятор → MediaStreamDestination
        const ac = new (window.AudioContext || window.webkitAudioContext)(); try { await ac.resume(); } catch (e) {}
        const o = ac.createOscillator(), d = ac.createMediaStreamDestination(); o.frequency.value = 220; o.connect(d); o.start();
        return d.stream;
      }
      return orig(c);
    };
  }, ENGINE);
  if (ENGINE === 'webkit') await p.addInitScript(() => {   // в Linux-сборке WebKit нет MediaRecorder (в Safari на iPhone он есть с 14.3) — минимальная заглушка
    if (window.MediaRecorder) return;
    class FakeMR {
      constructor(stream, opts) { this.stream = stream; this.mimeType = (opts && opts.mimeType) || 'audio/mp4'; this.state = 'inactive'; }
      static isTypeSupported(t) { return /^audio\/(mp4|webm)/.test(t); }
      start() { this.state = 'recording'; }
      stop() { this.state = 'inactive'; const b = new Blob([new Uint8Array(4000)], { type: this.mimeType }); setTimeout(() => { this.ondataavailable && this.ondataavailable({ data: b }); this.onstop && this.onstop(); }, 10); }
    }
    window.MediaRecorder = FakeMR;
  });

  const ev = (f, a) => p.evaluate(f, a);
  const state = () => p.getAttribute('#scr-makeover', 'data-state');
  const hint = () => p.locator('#mk-mic-hint').innerText();
  const shot = async n => { await p.screenshot({ path: OUT + PFX + n + '.png' }); console.log('shot ' + OUT + PFX + n + '.png'); };
  const tap = async (holdMs = 80) => { const bb = await p.locator('#btn-mk-mic').boundingBox(); await p.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); };
  const down = async () => { const bb = await p.locator('#btn-mk-mic').boundingBox(); await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); };
  const up = async () => { await p.mouse.up(); };
  const waitState = async (s, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if ((await state()) === s) return true; await sleep(100); } return false; };
  const backToAsk = async () => { if ((await state()) === 'transcript') await p.click('#btn-mk-redo'); await sleep(200); };

  await p.addInitScript(() => { try { sessionStorage.setItem('capy-skip-install', '1'); } catch (e) {} });
  await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('#scr-welcome.active', { timeout: 20000 });
  await p.click('#btn-welcome-next'); await p.click('#btn-how-start'); await p.click('#btn-demo');
  await p.waitForSelector('#scr-name.active'); await p.fill('#pet-name', LANG === 'ru' ? 'Капа' : 'Capy'); await p.click('#btn-name-next');
  await p.waitForSelector('#scr-setup.active'); await p.click('#btn-setup-next'); await p.click('#btn-whom-next');
  await p.waitForSelector('#scr-notify.active'); await p.click('#btn-notify-next'); await p.waitForSelector('#scr-home.active');
  await sleep(500); if (await p.locator('#how-modal').isVisible()) { await p.click('#btn-how-ok'); await sleep(200); }
  await ev(() => openMakeover()); await p.waitForSelector('#scr-makeover.active'); await sleep(400);
  if (ENGINE === 'webkit') await ev(() => {   // WebKit сбрасывает патч из init-скрипта после выбора игрушки — ставим синтетический поток заново
    navigator.mediaDevices.getUserMedia = async () => {
      window.__gum.calls++;
      if (window.__gum.hang) return new Promise(() => {});
      if (window.__gum.delay) await new Promise(r => setTimeout(r, window.__gum.delay));
      const ac = new (window.AudioContext || window.webkitAudioContext)(); try { await ac.resume(); } catch (e) {}
      const o = ac.createOscillator(), d = ac.createMediaStreamDestination(); o.frequency.value = 220; o.connect(d); o.start();
      return d.stream;
    };
  });
  console.log('engine', ENGINE, 'ua', await ev(() => navigator.userAgent), 'MediaRecorder', await ev(() => typeof MediaRecorder), 'mp4', await ev(() => { try { return MediaRecorder.isTypeSupported('audio/mp4'); } catch (e) { return 'err'; } }), 'gumWrapped', await ev(() => !!window.__gum), 'engineArg', await ev(() => window.__eng));

  const rewrap = async () => { if (ENGINE === 'webkit') await ev(() => {   // на случай, если WebKit снова вернул родной getUserMedia
    navigator.mediaDevices.getUserMedia = async () => {
      window.__gum.calls++;
      if (window.__gum.hang) return new Promise(() => {});
      if (window.__gum.delay) await new Promise(r => setTimeout(r, window.__gum.delay));
      const ac = new (window.AudioContext || window.webkitAudioContext)(); try { await ac.resume(); } catch (e) {}
      const o = ac.createOscillator(), d = ac.createMediaStreamDestination(); o.frequency.value = 220; o.connect(d); o.start();
      return d.stream;
    };
  }); };
  for (const mode of ['outfit', 'house']) {
    console.log('--- режим ' + mode + ' ---');
    await rewrap();
    if (mode === 'house') { await p.click('.mk-mode[data-mode="house"]'); await sleep(300); }
    check((await ev(() => MK.mode)) === mode, 'режим ' + mode);

    // 1. iPhone: разрешение на микрофон занимает 1,6 с, касание отменено системой (pointercancel) → запись всё равно начинается
    await ev(() => { window.__gum.delay = 1600; });
    await down(); await sleep(120);
    await ev(() => window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1 })));
    await up();
    check((await hint()) === (await ev(() => t('makeover.micStarting'))), 'сразу после нажатия видно «' + (await hint()) + '»');
    check(await waitState('listening', 6000), 'после задержки разрешения 1,6 с и pointercancel запись НАЧАЛАСЬ (раньше поток выбрасывался)');
    await sleep(1300);
    const h1 = await hint(); check(/0:0[1-9]/.test(h1), 'идёт запись с таймером: «' + h1 + '»');
    if (mode === 'outfit') await shot('01-recording-after-permission');
    const n0 = posts.length;
    await tap();   // второй тап — закончить
    check(await waitState('transcript', 15000), 'второй тап остановил запись → расшифровка → «Я услышал»');
    const a = posts[n0]; check(a && /^data:audio\/(mp4|webm|ogg)/.test(a.audio) && a.audio.length > 800, 'на /api/transcribe ушло аудио (' + (a ? a.audio.slice(0, 24) : '-') + ', ' + (a ? Math.round(a.audio.length / 1365) : 0) + ' КБ)');
    await backToAsk();

    // 2. нажать и держать (без задержки)
    await rewrap(); await ev(() => { window.__gum.delay = 0; });
    await down(); check(await waitState('listening', 5000), 'удержание: запись идёт');
    await sleep(1500);
    const h2 = await hint(); check(h2.includes((await ev(() => t('makeover.recHold', { s: '' }))).trim().split(' ')[0]), 'подсказка удержания: «' + h2 + '»');
    const n1 = posts.length; await up();
    check(await waitState('transcript', 15000) && posts.length === n1 + 1, 'отпустил — запись отправлена на расшифровку');
    await backToAsk();

    // 3. короткий тап → запись до второго тапа; автостоп через 10 с
    await tap(); check(await waitState('listening', 5000), 'короткий тап: запись началась');
    await sleep(300);
    check((await hint()).includes('0:0'), 'таймер показан');
    const n2 = posts.length;
    await sleep(10500);
    check(await waitState('transcript', 15000) && posts.length === n2 + 1, 'автостоп через ~10 с и отправка на расшифровку');
    await backToAsk();

    // 4. getUserMedia завис → через 2,5 с повторное нажатие начинает заново; сторож 20 с → ввод текстом
    await rewrap(); await ev(() => { window.__gum.hang = true; });
    await tap(); await sleep(300);
    check((await ev(() => !!MK.mic && !MK.mic.rec)) && (await hint()) === (await ev(() => t('makeover.micStarting'))), 'зависший getUserMedia: показано «включаю микрофон»');
    await sleep(2500);
    await ev(() => { window.__gum.hang = false; });
    await tap();
    const re = await waitState('listening', 5000);
    if (!re) console.log('   diag retry:', await ev(() => ({ state: document.querySelector('#scr-makeover').dataset.state, hint: document.querySelector('#mk-mic-hint').textContent, mic: MK.mic ? { rec: !!MK.mic.rec, tap: MK.mic.tap, pressed: MK.mic.pressed } : null, gum: window.__gum, patched: navigator.mediaDevices.getUserMedia.toString().includes('__gum') })));
    check(re, 'повторное нажатие после зависания начинает запись заново (кнопка не «мертва»)');
    await sleep(1200); await tap(); await waitState('transcript', 15000); await backToAsk();

    await rewrap(); await ev(() => { window.__gum.hang = true; });
    await tap(); await sleep(20500);
    check((await ev(() => MK.mic === null)) && await p.locator('#mk-type-form').isVisible() && (await hint()) === (await ev(() => t('makeover.mic.slow'))), 'сторож 20 с: кнопка свободна, открыт ввод словами: «' + (await hint()) + '»');
    if (mode === 'house') await shot('02-mic-timeout-text-fallback');
    await ev(() => { window.__gum.hang = false; });
    await p.locator('#mk-type-form').evaluate(f => f.classList.add('hidden')); await p.locator('#btn-mk-type').evaluate(x => x.classList.remove('hidden'));
  }
  check(errs.length === 0, 'нет ошибок страницы/консоли ' + JSON.stringify(errs));
  await b.close();
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => { srv.kill(); console.log(fails ? 'FAILED ' + fails : 'ALL PASS'); });
