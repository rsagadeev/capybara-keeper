/* v0.9.20: мультяшный голос Капы — готовые MP3 через <audio>, запасной speechSynthesis.
 *   TEST_LANG=ru BASE_URL=http://localhost:8765/ node tests/e2e-v0920.js
 *   TEST_LANG=en BASE_URL=http://localhost:8765/ node tests/e2e-v0920.js */
const { chromium } = require('playwright-core');
const fs = require('fs');
const LANG = process.env.TEST_LANG || 'ru', ROOT = process.env.BASE_URL || 'http://localhost:8765/', PFX = LANG + '-';
const OUT = process.env.OUT_DIR || '/workspace/capybara-pet/screenshots-review/v0920/';
const SHOTS = process.env.SHOTS !== '0';
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) { fails++; process.exitCode = 1; } };

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: false, locale: LANG === 'ru' ? 'ru-RU' : 'en-US', serviceWorkers: 'block' });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebGL|GPU stall|GroupMarkerNotSet/.test(m.text())) errs.push('console: ' + m.text()); });
  const T = (k, v) => p.evaluate(([k, v]) => t(k, v), [k, v]);
  const shot = async n => { if (!SHOTS) return; const f = OUT + PFX + n + '.png'; await p.screenshot({ path: f }); console.log('shot', f); };
  const vis = s => p.locator(s).isVisible();

  await p.goto(ROOT + '?hold=300'); await p.waitForSelector('#scr-welcome.active', { timeout: 20000 });
  await p.click('#btn-welcome-next'); await p.click('#btn-how-start'); await p.click('#btn-demo');
  await p.waitForSelector('#scr-name.active'); await p.fill('#pet-name', LANG === 'ru' ? 'Капа' : 'Capy'); await p.click('#btn-name-next');
  await p.waitForSelector('#scr-setup.active'); await p.click('#btn-setup-next'); await p.click('#btn-whom-next');
  await p.waitForSelector('#scr-notify.active'); await p.click('#btn-notify-next'); await p.waitForSelector('#scr-home.active');
  await sleep(400); if (await vis('#how-modal')) { await p.click('#btn-how-ok'); await sleep(200); }

  const man = await p.evaluate(async () => {
    const r = await fetch('voices/manifest.json');
    const j = await r.json();
    return { ok: r.ok, n: (j.files || []).length, has: (j.files || []).includes((I18N.lang || 'ru') + '/testVoice.mp3') };
  });
  check(man.ok && man.n >= 120 && man.has, 'манифест голоса на месте: ' + man.n + ' файлов');

  await p.evaluate(() => show('scr-settings'));
  await p.waitForSelector('#scr-settings.active');
  await p.locator('#btn-test-voice').scrollIntoViewIfNeeded();
  await p.evaluate(() => {
    window.__voice = { src: [], synth: 0, playing: 0 };
    const proto = HTMLAudioElement.prototype;
    if (!proto.__v0920) {
      const play = proto.play;
      proto.play = function () {
        const s = this.currentSrc || this.src || '';
        if (/\/voices\//.test(s)) { window.__voice.src.push(s); window.__voice.playing++; }
        return play.apply(this, arguments);
      };
      proto.__v0920 = true;
    }
    if (window.speechSynthesis) {
      const orig = speechSynthesis.speak.bind(speechSynthesis);
      speechSynthesis.speak = function (u) { if (u && (u.volume || 1) > 0 && (u.text || '').trim()) window.__voice.synth++; return orig(u); };
    }
  });
  await p.click('#btn-test-voice');
  await p.waitForFunction(() => (window.__voice.src || []).some(s => /testVoice\.mp3/.test(s)), null, { timeout: 4000 });
  const after = await p.evaluate(() => window.__voice);
  check(after.src.some(s => s.includes('/voices/' + LANG + '/testVoice.mp3')), '«Проверить голос» играет готовый MP3: ' + after.src.slice(-1)[0]);
  check(after.synth === 0, 'при наличии файла speechSynthesis не вызывается (synth=' + after.synth + ')');
  const phrase = await T('pet.testVoice');
  check(!/\{name\}/.test(phrase) && /капибара|capybara/i.test(phrase), 'тест-фраза без имени: ' + phrase);
  await shot('01-test-voice');

  /* нет файла — запасной speechSynthesis */
  await p.evaluate(() => {
    window.__voice.synth = 0;
    const orig = voiceClipUrl;
    window.__broken = true;
    window.voiceClipUrl = key => orig('missing-' + key);
  });
  // override by replacing playVoiceClips path: speak with a bad clip name
  await p.evaluate(() => {
    window.__voice.synth = 0;
    speak('fallback-phrase-v0920', { force: true, clips: ['does-not-exist'] });
  });
  await p.waitForFunction(() => window.__voice.synth >= 1, null, { timeout: 4000 });
  check(true, 'если клипа нет, звучит запасной speechSynthesis');

  /* варианты «кому отдать телефон» */
  const toKeys = await p.evaluate(() => [voiceToKey('маме'), voiceToKey('папе'), voiceToKey('обоим родителям'), voiceToKey('Mom'), voiceToKey('Dad'), voiceToKey('Mom & Dad'), voiceToKey('Бабушке')]);
  check(toKeys.slice(0, 6).every(k => k === 'mom' || k === 'dad' || k === 'both') && toKeys[6] === 'generic',
    'voiceToKey: ' + toKeys.join(','));

  check(errs.length === 0, 'нет ошибок JS' + (errs.length ? ': ' + errs.slice(0, 4).join(' || ') : ''));
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
})().catch(e => { console.error(e); process.exit(1); });
