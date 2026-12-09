/* Капибара-хранитель / Capybara Keeper — прототип 0.2. Без сервера: всё в localStorage. Тексты — в locales/*.js */
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const KEY = 'capy.v1';
const URLP = new URLSearchParams(location.search);
const APP_VER = window.APP_VERSION || 'v0.9.29';
const assetUrl = path => path + (path.includes('?') ? '&' : '?') + 'v=' + APP_VER;
const DEMO_ASSET = 'plush-v0.3.3';
const DEMO_LAYOUT = { headTop: .1523, eyes: [{ x: 183 / 512, y: 160 / 512 }, { x: 317 / 512, y: 161 / 512 }], eyeR: 25 / 512, hatX: 250 / 512, lidColor: ['#C88E5A', '#9B673A'], kind: 'demo', asset: DEMO_ASSET };
const near = (a, b, eps = .012) => Math.abs((a || 0) - b) < eps;
const sameEyes = (p, d) => p && p.eyes && p.eyes[0] && d.eyes && near(p.headTop, d.headTop) && near(p.eyeR, d.eyeR) && near(p.eyes[0].x, d.eyes[0].x) && near(p.eyes[0].y, d.eyes[0].y) && near(p.eyes[1].x, d.eyes[1].x) && near(p.eyes[1].y, d.eyes[1].y);
const OLD_DEMO = [
  { headTop: 104 / 512, eyeR: 15 / 512, eyes: [{ x: 200 / 512, y: 186 / 512 }, { x: 312 / 512, y: 186 / 512 }] },
  { headTop: .1484, eyeR: .026, eyes: [{ x: .3683, y: .3099 }, { x: .5861, y: .3099 }] }
];
function isBuiltInDemo(p) {
  if (!p || p.kind === 'photo' || p.kind === 'look') return false;
  if (p.kind === 'demo') return p.asset !== DEMO_ASSET;
  return OLD_DEMO.some(d => sameEyes(p, d));
}
function migrateHats() {
  if (S.pet && S.pet.hat && typeof HAT === 'object' && !HAT[S.pet.hat]) { S.pet.hat = null; save(); }
}
function migrateDemoPet() {
  migrateHats();
  if (!S.pet || !isBuiltInDemo(S.pet)) return Promise.resolve();
  return new Promise(resolve => {
    const im = new Image();
    im.onload = () => {
      try {
        const cv = document.createElement('canvas'); cv.width = cv.height = 512; cv.getContext('2d').drawImage(im, 0, 0, 512, 512);
        const name = S.pet.name;
        Object.assign(S.pet, DEMO_LAYOUT, { name, img: cv.toDataURL('image/png') });
        save();
      } catch (e) {}
      resolve();
    };
    im.onerror = () => resolve();
    im.src = assetUrl('capybara-plush.png');
  });
}
const SPEED = Math.max(1, Number(URLP.get('speed')) || 1); // ?speed=60 — 1 минута сеанса = 1 секунда (для демо и тестов)
const HOLD_MS = Number(URLP.get('hold')) || 2000;
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const todayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/* ================= Состояние ================= */
function defaults() {
  return {
    version: 4, onboarded: false, deviceId: null,
    pet: null, // {name, img, eyes:[{x,y},{x,y}]|null, eyeR, lidColor:[c,c], headTop, hatX, hat}
    settings: {
      voice: true, sound: true, graceSec: 60, minutes: 15, warnMin: 2, interimPush: true, ctx: 'home', age: 5, parentIdx: 0, gender: 'girl', mode: 'test',
      parents: null, lang: null, baselineStart: null, games: { feed: true, ball: true, bath: true, brush: true },
      lbShow: !window.CAPY_NATIVE, lbName: '', // v0.9.29: в приложении из магазина мировая таблица выключена, пока взрослый её не включит // v0.9.23: мировая таблица рекордов — показ включён, имя ребёнка в таблице
    },
    push: { ok: false }, vapid: null,
    stars: 0, starsEarned: 0,
    rewards: defaultRewards(),
    redemptions: [], sessions: [], days: {}, active: null, mstats: {}, lastGame: null, seenHow: false, seenPushPrompt: false,
  };
}
function defaultRewards() {
  return [
    { id: uid(), icon: '🎲', tkey: 'rewards.game', title: '', cost: 3 },
    { id: uid(), icon: '📖', tkey: 'rewards.story', title: '', cost: 5 },
    { id: uid(), icon: '🛝', tkey: 'rewards.playground', title: '', cost: 10 },
    { id: uid(), icon: '🎁', tkey: 'rewards.gift', title: '', cost: 15 },
  ];
}
const MINUTES_PRESETS = [10, 15, 20];
const CUSTOM_CHIPS = [25, 30, 45, 60];
function clampMinutes(n) {
  const v = Math.round(Number(n) / 5) * 5;
  return Math.max(5, Math.min(120, v || 25));
}
function isCustomMinutes(n) { return !MINUTES_PRESETS.includes(Number(n)); }
function lastCustomMinutes() {
  const st = S.settings;
  if (st.customMinutes) return clampMinutes(st.customMinutes);
  if (isCustomMinutes(st.minutes)) return clampMinutes(st.minutes);
  return 25;
}
let S;
function load() {
  try { S = Object.assign(defaults(), JSON.parse(localStorage.getItem(KEY) || '{}')); }
  catch (e) { S = defaults(); }
  if (S.pet) { delete S.pet._eyesChecked; delete S.pet._eyesChecking; }
  (S.looks || []).forEach(l => { if (l.pet) { delete l.pet._eyesChecked; delete l.pet._eyesChecking; } });
  S.settings = Object.assign(defaults().settings, S.settings || {});
  S.settings.games = Object.assign({ feed: true, ball: true, bath: true, brush: true }, S.settings.games || {});
  if (!Object.values(S.settings.games).some(Boolean)) S.settings.games = { feed: true, ball: true, bath: true, brush: true };
  delete S.settings.makeoverCost;
  if (!LANGS.includes(S.settings.lang)) S.settings.lang = detectLang();
  I18N.lang = S.settings.lang;
  if (!S.settings.parents) S.settings.parents = defaultParents(S.settings.lang);
  // v0.9.17: третий вариант «обоим родителям» и пол ребёнка у старых сохранений
  if (S.settings.parents.length < 3) { const d = defaultParents(S.settings.lang); while (S.settings.parents.length < 3) S.settings.parents.push(d[S.settings.parents.length]); }
  if (S.settings.gender !== 'boy' && S.settings.gender !== 'girl') S.settings.gender = 'girl';
  if (!(S.settings.parentIdx >= 0 && S.settings.parentIdx < S.settings.parents.length)) S.settings.parentIdx = 0;
  if (!S.deviceId || !/^[A-Za-z0-9_-]{8,64}$/.test(S.deviceId)) S.deviceId = 'd' + uid() + uid() + uid();
  // v0.4: новая концепция — старые мини-игры и сеансы без сервера больше не используются
  if ((S.version || 1) < 4) {
    const oldDefaults = S.rewards.length && S.rewards.every(r => ['rewards.park', 'rewards.cookies', 'rewards.car'].includes(r.tkey));
    if (oldDefaults && !S.redemptions.length) S.rewards = defaultRewards();
    if (S.active) S.active = null;
    if (![10, 15, 20].includes(S.settings.minutes) && (S.settings.minutes < 5 || S.settings.minutes > 60)) S.settings.minutes = 15;
    if (S.settings.minutes === 5) S.settings.minutes = 10;
    S.settings.mode = 'test'; delete S.care;
    S.version = 4;
  }
  if (!S.push) S.push = { ok: false };
  if (!S.mstats) S.mstats = {};
  if (!S.seenHow) S.seenHow = false;
  if (!S.seenPushPrompt) S.seenPushPrompt = false;
  S.settings.minutes = clampMinutes(S.settings.minutes || 15);
  applyTheme();
  if (S.settings.customMinutes != null) S.settings.customMinutes = clampMinutes(S.settings.customMinutes);
  else if (isCustomMinutes(S.settings.minutes)) S.settings.customMinutes = S.settings.minutes;
  save();
}
/* Пол ребёнка → цвет фона всего приложения: девочки — прежний, мальчики — голубо-бирюзовый */
function applyTheme() {
  const boy = S.settings.gender === 'boy';
  document.documentElement.dataset.theme = boy ? 'boy' : 'girl';
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = boy ? '#EAF6F8' : '#FAFBFC';
}
function defaultParents(lang) { const p = tv('parents', lang); return [{ emoji: '👩', dat: p[0] }, { emoji: '👨', dat: p[1] }, { emoji: '👨‍👩‍👧', dat: p[2] }]; }
const rTitle = r => (r.tkey ? t(r.tkey) : r.title);
/* Смена языка: интерфейс, голос, и стандартные «маме/папе», если родитель их не менял */
function setLang(lang) {
  if (!LANGS.includes(lang)) return;
  const old = S.settings.lang, st = S.settings;
  const oldDef = tv('parents', old);
  st.parents.forEach((p, i) => { if (p.dat === oldDef[i]) p.dat = tv('parents', lang)[i]; });
  st.lang = lang; I18N.lang = lang; save(); pickVoice(); applyI18n(); markLang();
  const cur = $('.screen.active'); if (cur && onShow[cur.id]) onShow[cur.id]();
}
function markLang() { $$('.lang-pick button').forEach(b => b.classList.toggle('sel', b.dataset.lang === I18N.lang)); }
function save(quiet) {
  try { localStorage.setItem(KEY, JSON.stringify(S)); return true; }
  catch (e) { if (!quiet) toast(t('toast.storage')); return false; }
}
function day(k = todayKey()) {
  if (!S.days[k]) S.days[k] = { requests: 0, tantrums: 0, maxIntensity: null, interest: null, notes: '', phase: S.settings.mode };
  return S.days[k];
}

/* ================= Звук и голос ================= */
/* v0.9.19: разблокировка в жесте, HTML Audio для звуков на iOS (слышно в беззвучном режиме),
   речь без cancel() в том же такте, ожидание голосов, тост если молчит. */
const isiOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function useHtmlSfx() { return !!(isiOS() || window.__FORCE_HTML_SFX); }
let AC = null;
/* ---- v0.9.27: журнал диагностики микрофона. Последние 150 шагов лежат в localStorage (виден взрослому в Настройки → «Диагностика микрофона»)
   и порциями уходят на сервер (/api/diag → логи Render). Без личных данных: короткий id устройства, версия, UA, шаги записи. ---- */
const DIAG_LS = 'capy-diag', DIAG_MAX = 150;
let diagLog = []; try { diagLog = JSON.parse(localStorage.getItem(DIAG_LS) || '[]'); if (!Array.isArray(diagLog)) diagLog = []; } catch (e) { diagLog = []; }
let diagQ = [], diagTm = 0;
function diag(ev, d) {
  try {
    const e = { t: Date.now(), ev: String(ev).slice(0, 40), d: d == null ? '' : (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 300) };
    diagLog.push(e); if (diagLog.length > DIAG_MAX) diagLog.shift();
    try { localStorage.setItem(DIAG_LS, JSON.stringify(diagLog)); } catch (er) {}
    diagQ.push(e); if (diagQ.length > 40) diagQ.shift();
    clearTimeout(diagTm); diagTm = setTimeout(diagFlush, 1200);
  } catch (e) {}
}
function diagFlush(all) {
  try {
    if (all) diagQ = diagLog.slice(-40);
    if (!diagQ.length || typeof S === 'undefined' || !S || !S.deviceId) return Promise.resolve(false);
    const events = diagQ.splice(0, 40);
    return api('/diag', { deviceId: S.deviceId, v: APP_VER, standalone: isStandalone(), ua: navigator.userAgent, events }, 8000).then(() => true).catch(() => false);
  } catch (e) { return Promise.resolve(false); }
}
window.addEventListener('error', ev => diag('js-error', (ev.message || '') + ' @' + String(ev.filename || '').split('/').pop() + ':' + (ev.lineno || 0)));
window.addEventListener('unhandledrejection', ev => diag('promise-rejection', ev.reason && (ev.reason.name || '') + ' ' + (ev.reason.message || ev.reason)));
/* пока идёт запись, приложение молчит: на iPhone звук (озвучка, сигналы, Web Audio) во время записи даёт пустую запись или отказ микрофона */
/* v0.9.29: нативная оболочка (native.js). В браузере всё это — пустышки. */
const IS_NATIVE = !!window.CAPY_NATIVE;
const API_BASE = String(window.CAPY_API_BASE || '').replace(/\/$/, '');
const apiAbs = u => (API_BASE && typeof u === 'string' && u.startsWith('/')) ? API_BASE + u : u;
const nativeMic = () => (window.CapNative && CapNative.mic.available()) ? CapNative.mic : null;
const nativeHaptic = k => { try { if (window.CapNative) CapNative.haptic(k); else if (navigator.vibrate) navigator.vibrate(12); } catch (e) {} };
function micBusy() { try { return !!(MK && MK.mic); } catch (e) { return false; } }
function ac() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
  if (AC && AC.state === 'suspended') { try { AC.resume(); } catch (e) {} }
  return AC;
}
function wavFromSamples(samples, rate = 22050) {
  const n = samples.length, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}
function oscSample(type, phase) {
  const x = phase - Math.floor(phase);
  if (type === 'square') return x < .5 ? 1 : -1;
  if (type === 'triangle') return x < .5 ? 4 * x - 1 : 3 - 4 * x;
  if (type === 'sawtooth') return 2 * x - 1;
  return Math.sin(2 * Math.PI * x);
}
const wavCache = new Map();
function toneWav(f, d, type, to, vol) {
  const key = [f, d, type, to, vol].join('|');
  if (wavCache.has(key)) return wavCache.get(key);
  const rate = 22050, n = Math.max(2, Math.ceil((d + .05) * rate)), samples = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const p = i / rate, k = Math.min(1, p / Math.max(d, .001));
    const freq = to ? f * Math.pow(to / f, k) : f;
    phase += freq / rate;
    const atk = Math.min(1, p / .02), rel = p >= d ? 0 : Math.pow(.001 / Math.max(vol, .001), p / d);
    samples[i] = oscSample(type || 'sine', phase) * vol * atk * rel;
  }
  const url = wavFromSamples(samples, rate);
  wavCache.set(key, url); return url;
}
const SILENT_WAV = wavFromSamples(new Float32Array(220), 22050);
let sfxPool = [], htmlAudioUnlocked = false;
function makeSfxAudio() {
  const a = new Audio(); a.setAttribute('playsinline', ''); a.setAttribute('webkit-playsinline', '');
  a.preload = 'auto'; a.style.display = 'none'; if (document.body) document.body.appendChild(a); return a;
}
function unlockHtmlAudio() {
  if (htmlAudioUnlocked) return;
  try {
    if (!sfxPool.length) sfxPool.push(makeSfxAudio());
    const a = sfxPool[0]; a.src = SILENT_WAV; a.volume = .01; a.muted = false;
    const p = a.play();
    if (p && p.then) p.then(() => { a.pause(); a.currentTime = 0; htmlAudioUnlocked = true; }).catch(() => {});
    else htmlAudioUnlocked = true;
  } catch (e) {}
}
function playHtmlTone(f, d, type, to, vol, delay) {
  const go = () => {
    try {
      const url = toneWav(f, d, type, to, vol);
      let a = sfxPool.find(x => x.paused || x.ended);
      if (!a) { if (sfxPool.length < 8) { a = makeSfxAudio(); sfxPool.push(a); } else a = sfxPool[sfxPool.length - 1]; }
      a.src = url; a.volume = Math.min(1, vol * 2.2); a.currentTime = 0;
      const p = a.play(); if (p && p.catch) p.catch(() => playWebTone(f, d, type, to, vol, 0));
    } catch (e) { playWebTone(f, d, type, to, vol, 0); }
  };
  if (delay) setTimeout(go, delay * 1000); else go();
}
function playWebTone(f, d, type, to, vol, delay) {
  const c = ac(); if (!c) return;
  const tm = c.currentTime + (delay || 0), o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f, tm); if (to) o.frequency.exponentialRampToValueAtTime(to, tm + d);
  g.gain.setValueAtTime(0, tm); g.gain.linearRampToValueAtTime(vol, tm + .02); g.gain.exponentialRampToValueAtTime(.001, tm + d);
  o.connect(g); g.connect(c.destination); o.start(tm); o.stop(tm + d + .05);
}
function tone(f, d = .15, type = 'sine', to = null, vol = .18, delay = 0) {
  if (!S || !S.settings.sound || micBusy()) return;
  ac();
  if (useHtmlSfx()) playHtmlTone(f, d, type, to, vol, delay);
  else playWebTone(f, d, type, to, vol, delay);
}
const SFX = {
  boing: () => { tone(320, .25, 'sine', 640); },
  pop: () => { tone(900, .08, 'triangle', 1500, .15); },
  nom: () => { tone(260, .09, 'square', 200, .08); tone(300, .09, 'square', 220, .08, .14); },
  giggle: () => { [0, .09, .18].forEach((d, i) => tone(700 + i * 120, .07, 'sine', 900 + i * 120, .12, d)); },
  chime: () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, .35, 'sine', null, .14, i * .11)); },
  yawn: () => { tone(420, 1.2, 'sine', 180, .12); },
  soft: () => { tone(392, .5, 'sine', null, .1); tone(330, .6, 'sine', null, .08, .3); },
  hat: () => { tone(600, .1, 'triangle', 900, .12); tone(900, .12, 'triangle', 1200, .1, .1); },
  click: () => { tone(500, .05, 'triangle', null, .08); },
  boop: () => { tone(190, .14, 'square', 90, .1); },
};
let ruVoice = null, spokenUtterance = null, speechPrimed = false, speechWatch = null;
function pickVoice() {
  if (!('speechSynthesis' in window)) return;
  const want = (t('meta.speech') || 'ru-RU').replace('_', '-'), base = want.slice(0, 2).toLowerCase();
  const all = speechSynthesis.getVoices() || [];
  const norm = v => (v.lang || '').toLowerCase().replace('_', '-');
  const v = all.filter(x => norm(x).startsWith(base));
  ruVoice = v.find(x => norm(x) === want.toLowerCase() && /google|natural|enhanced|premium|samantha|milena|yuri|katya/i.test(x.name))
    || v.find(x => norm(x) === want.toLowerCase())
    || v[0] || null;
}
if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.addEventListener('voiceschanged', pickVoice); }
function watchSpeechQueue() {
  if (speechWatch) return;
  speechWatch = setInterval(() => { try { if (speechSynthesis.speaking && speechSynthesis.paused) speechSynthesis.resume(); } catch (e) {} }, 4000);
}
function primeSpeech() {
  try {
    if (!('speechSynthesis' in window) || speechPrimed) return;
    pickVoice();
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0; u.rate = 1; u.lang = t('meta.speech') || 'ru-RU';
    if (ruVoice) u.voice = ruVoice;
    spokenUtterance = u;
    speechSynthesis.speak(u);
    if (speechSynthesis.paused) speechSynthesis.resume();
    speechPrimed = true;
    watchSpeechQueue();
  } catch (e) {}
}
function unlockAudio() {
  ac();
  unlockHtmlAudio();
  primeSpeech();
}
const unlockAudioGesture = ev => { if (micBusy() || (ev && ev.target && ev.target.closest && ev.target.closest('#btn-mk-mic'))) return; unlockAudio(); }; // кнопку микрофона звук не трогает
document.addEventListener('pointerdown', unlockAudioGesture, { capture: true });
document.addEventListener('touchstart', unlockAudioGesture, { capture: true, passive: true });
function voiceToKey(dat) {
  const n = (dat || '').trim().toLowerCase();
  const map = { 'маме': 'mom', 'папе': 'dad', 'обоим родителям': 'both', mom: 'mom', dad: 'dad', 'mom & dad': 'both' };
  return map[n] || 'generic';
}
function voiceClipUrl(key) { return assetUrl('voices/' + (I18N.lang || 'ru') + '/' + key + '.mp3'); }
let voiceEl = null, voiceTok = 0;
function stopVoiceAudio() {
  voiceTok++;
  if (!voiceEl) return;
  try { voiceEl.onended = voiceEl.onerror = voiceEl.onplaying = null; voiceEl.pause(); voiceEl.removeAttribute('src'); voiceEl.load(); } catch (e) {}
}
function speakFallback(text, opts, done) {
  if (!('speechSynthesis' in window)) { done('no-api'); return; }
  const clean = String(text || '').replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/gu, '').trim();
  if (!clean) { done('failed'); return; }
  const start = () => {
    try {
      if (speechSynthesis.paused) speechSynthesis.resume();
      pickVoice();
      const u = new SpeechSynthesisUtterance(clean);
      u.lang = t('meta.speech') || 'ru-RU';
      if (ruVoice) u.voice = ruVoice;
      u.rate = .92; u.pitch = 1.3; u.volume = 1;
      u.onstart = () => done('ok');
      u.onerror = () => done('failed');
      spokenUtterance = u;
      speechSynthesis.speak(u);
      if (speechSynthesis.paused) speechSynthesis.resume();
      watchSpeechQueue();
      setTimeout(() => done('failed'), 2000);
    } catch (e) { done('failed'); }
  };
  const busy = speechSynthesis.speaking || speechSynthesis.pending;
  if (busy) { try { speechSynthesis.cancel(); } catch (e) {} setTimeout(start, 60); }
  else start();
}
function playVoiceClips(keys, fallbackText, opts, done) {
  const tok = ++voiceTok;
  if (!voiceEl) { voiceEl = makeSfxAudio(); voiceEl.volume = 1; }
  const urls = keys.map(voiceClipUrl);
  let i = 0, started = false;
  const fail = () => {
    if (tok !== voiceTok) return;
    stopVoiceAudio();
    speakFallback(fallbackText, opts, done);
  };
  const next = () => {
    if (tok !== voiceTok) return;
    if (i >= urls.length) { if (started) done('ok'); return; }
    const url = urls[i++];
    voiceEl.onended = next;
    voiceEl.onerror = fail;
    voiceEl.onplaying = () => { if (tok !== voiceTok) return; if (!started) { started = true; done('ok'); } };
    try {
      voiceEl.src = url;
      const p = voiceEl.play();
      if (p && p.catch) p.catch(fail);
    } catch (e) { fail(); }
  };
  next();
  setTimeout(() => { if (tok === voiceTok && !started) fail(); }, 2500);
}
function speak(text, opts = {}) {
  const done = (st => { let once = false; return s => { if (once) return; once = true; if (opts.onResult) opts.onResult(s); }; })();
  if (!opts.force && (!S || !S.settings.voice)) { done('off'); return; }
  if (micBusy()) { done('off'); return; }
  unlockAudio();
  stopVoiceAudio();
  try { if ('speechSynthesis' in window && (speechSynthesis.speaking || speechSynthesis.pending)) speechSynthesis.cancel(); } catch (e) {}
  const keys = (opts.clips || []).filter(Boolean);
  if (keys.length) { playVoiceClips(keys, text, opts, done); return; }
  speakFallback(text, opts, done);
}
function testPetVoice() {
  unlockAudio();
  speak(t('pet.testVoice'), { force: true, clips: ['testVoice'], onResult: st => {
    if (st === 'no-api') toast(t('settings.noVoice'), 3600);
    if (st === 'failed') toast(t('settings.voiceSilent'), 4000);
  } });
}

/* ================= Утилиты интерфейса ================= */
function show(id) {
  if (window.CapNative) { try { CapNative.onScreen(id); } catch (e) {} }
  if (id !== 'scr-makeover' && typeof micRelease === 'function' && typeof MK !== 'undefined') { try { micRelease(); } catch (e) {} }
  if (id !== 'scr-game' && typeof stopArcadeGame === 'function' && typeof ARC !== 'undefined' && ARC.id) stopArcadeGame(); // ушли из игры — останавливаем её
  $$('.screen').forEach(s => s.classList.toggle('active', s.id === id));
  if (id !== 'scr-how') howStop();
  const fn = onShow[id]; if (fn) fn();
}
let toastT;
function toast(msg, ms = 2400, opts) {
  if (ms && typeof ms === 'object') { opts = ms; ms = opts.ms || 2400; }
  const el = $('#toast');
  el.textContent = msg;
  placeToast(el, opts && opts.from);
  el.classList.remove('hidden');
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.add('hidden'), ms);
}
function placeToast(el, from) {
  el.classList.remove('toast-top', 'toast-above');
  el.style.top = el.style.left = el.style.right = el.style.bottom = el.style.transform = el.style.width = '';
  if (!from || typeof from.getBoundingClientRect !== 'function') return;
  const app = $('#app');
  const appR = app.getBoundingClientRect();
  const fromR = from.getBoundingClientRect();
  const bar = from.closest('.topbar, .session-top, .game-top');
  const topish = !!(bar || (fromR.top - appR.top + fromR.height / 2) < 110);
  if (topish) {
    el.classList.add('toast-top');
    let bottom = fromR.bottom;
    if (bar) bottom = Math.max(bottom, bar.getBoundingClientRect().bottom);
    const gap = 8;
    el.style.top = Math.round(bottom - appR.top + gap) + 'px';
    el.style.left = '50%';
    el.style.right = 'auto';
    el.style.width = '';
    el.style.transform = 'translateX(-50%)';
    return;
  }
  el.classList.add('toast-above');
  el.style.top = Math.max(8, fromR.top - appR.top - 10) + 'px';
}
/* v0.9.29: «родительский замок» для магазинов приложений (Apple 1.3 Kids, Google Families): после удержания —
   пример на умножение, ответ вводится цифрами. В приложении из магазина включён всегда, в браузере — по ?pgate=1. */
const PGATE_ON = IS_NATIVE || URLP.get('pgate') === '1';
let pgateCb = null, pgateAns = 0;
function parentGate(cb, leadKey) {
  if (!PGATE_ON) return cb();
  $('#pgate-lead').textContent = t(leadKey || 'pgate.lead');
  const a = 3 + (Math.random() * 6 | 0), b = 4 + (Math.random() * 6 | 0); pgateAns = a * b; pgateCb = cb;
  $('#pgate-q').textContent = t('pgate.q', { a, b }); $('#pgate-in').value = ''; $('#pgate-err').textContent = '';
  $('#pgate').classList.remove('hidden'); setTimeout(() => { try { $('#pgate-in').focus(); } catch (e) {} }, 60);
}
function pgateCheck() {
  const v = parseInt(String($('#pgate-in').value).replace(/\D/g, ''), 10);
  if (v === pgateAns) { $('#pgate').classList.add('hidden'); const cb = pgateCb; pgateCb = null; nativeHaptic('success'); cb && cb(); }
  else { $('#pgate-err').textContent = t('pgate.wrong'); nativeHaptic('error'); setTimeout(() => $('#pgate').classList.add('hidden'), 900); pgateCb = null; }
}
function holdable(el, onDone, ms = HOLD_MS) {
  let t0 = 0, raf = 0, done = false;
  const set = p => el.style.setProperty('--p', p);
  const tick = () => { const p = Math.min(1, (performance.now() - t0) / ms); set(p); if (p >= 1) { done = true; set(0); SFX.chime(); onDone(); return; } raf = requestAnimationFrame(tick); };
  el.addEventListener('pointerdown', e => { e.preventDefault(); ac(); done = false; t0 = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); try { el.setPointerCapture(e.pointerId); } catch (_) {} });
  const stop = () => { if (!t0) return; cancelAnimationFrame(raf); const held = performance.now() - t0; t0 = 0; set(0); if (!done && held > 60) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); toast(t('toast.holdLonger'), { from: el }); } };
  el.addEventListener('pointerup', stop); el.addEventListener('pointercancel', stop);
  el.addEventListener('contextmenu', e => e.preventDefault());
}
let gateCb = null;
function gate(title, cb) { $('#gate-title').textContent = title || t('common.forAdults'); gateCb = cb; $('#gate').classList.remove('hidden'); }
function scale(el, from, to, value, onPick) {
  el.innerHTML = '';
  for (let i = from; i <= to; i++) {
    const b = document.createElement('button'); b.textContent = i; if (value === i) b.classList.add('sel');
    b.onclick = () => { $$('button', el).forEach(x => x.classList.remove('sel')); b.classList.add('sel'); SFX.click(); onPick(i); };
    el.appendChild(b);
  }
}
function seg(el, value, onPick) {
  $$('button', el).forEach(b => {
    b.classList.toggle('sel', b.dataset.v === String(value));
    b.onclick = () => { $$('button', el).forEach(x => x.classList.remove('sel')); b.classList.add('sel'); SFX.click(); onPick(b.dataset.v); };
  });
}
function confetti(n = 60) {
  const layer = $('#fx-layer'); const cols = ['#F2B84B', '#9CC5E6', '#9FD3B7', '#F2A0AE', '#C9B8EE', '#3E4958'];
  for (let i = 0; i < n; i++) {
    const c = document.createElement('div'); c.className = 'confetti';
    c.style.left = Math.random() * 100 + '%'; c.style.background = cols[i % cols.length];
    c.style.animationDuration = 1.6 + Math.random() * 1.6 + 's'; c.style.animationDelay = Math.random() * .4 + 's';
    layer.appendChild(c); setTimeout(() => c.remove(), 3800);
  }
}

/* ================= Питомец ================= */
const pets = [];
class Pet {
  constructor(host) {
    this.host = host; host.innerHTML = '';
    this.stage = document.createElement('div'); this.stage.className = 'pet-stage';
    // v0.9: питомец «живой» — картинка разрезана мягкой маской на голову и туловище; голова наклоняется/кивает/поворачивается,
    // поверх глаз — «взгляд» (зрачки смещаются), веки (моргание, сон, ^^), румянец; очки из нарядов — отдельным слоем над веками
    this.stage.innerHTML = '<div class="pet-shadow"></div><div class="pet-anim idle"><div class="pet-body"><div class="pet-low"><img alt="" class="pi"></div><div class="pet-head"><img alt="" class="pi"><svg class="eyes-fx" viewBox="0 0 512 512" aria-hidden="true"></svg><svg class="lids" viewBox="0 0 512 512" aria-hidden="true"></svg><img alt="" class="pet-over hidden"><div class="mouth"></div><div class="hat"></div></div></div></div><div class="zzz hidden"><span>z</span><span>z</span><span>Z</span></div><div class="pet-badge"></div><div class="bubble"></div>';
    host.appendChild(this.stage);
    this.anim = $('.pet-anim', this.stage); this.body = $('.pet-body', this.stage); this.img = $('.pet-head img.pi', this.stage); this.imgs = $$('img.pi', this.stage);
    this.head = $('.pet-head', this.stage); this.fxSvg = $('svg.eyes-fx', this.stage); this.over = $('.pet-over', this.stage);
    this.lidsSvg = $('svg.lids', this.stage); this.hatEl = $('.hat', this.stage); this.zzz = $('.zzz', this.stage); this.bubble = $('.bubble', this.stage); this.badge = $('.pet-badge', this.stage);
    this._lidUid = 'lid' + Math.random().toString(36).slice(2, 8);
    this.state = 'idle'; this.refresh(); pets.push(this);
    this.blinkLoop();
  }
  refresh() {
    const p = S.pet; if (!p) return;
    if (typeof ensureEyes === 'function' && ensureEyes(p, () => this.refresh())) return; // глаз нет — найдём (один раз) и перерисуем
    this.imgs.forEach(im => { if (im.getAttribute('src') !== p.img) im.src = p.img; });
    this.stage.classList.toggle('scene', !!p.scene);
    this.stage.classList.toggle('guess', !!p.eyesGuess);
    if (p.over) { this.over.src = p.over; this.over.classList.remove('hidden'); } else { this.over.removeAttribute('src'); this.over.classList.add('hidden'); }
    if (typeof rigSetup === 'function') rigSetup(this, p);
    if (p.kind === 'demo' && p.asset === DEMO_ASSET) p.lidColor = ['#C88E5A', '#9B673A'];
    if (p._eyesChecking || (typeof eyesLookTooHigh === 'function' && eyesLookTooHigh(p) && !p._eyesChecked)) { if (this.lidsSvg) this.lidsSvg.style.display = 'none'; }
    else this.drawLids(p);
    this.placeMouth(p);
    this.setHat(p.hat, false);
  }
  /* Ротик для игр «покорми»: открывается под носом, между глазами по центру */
  placeMouth(p) {
    const m = $('.mouth', this.stage); if (!m) return;
    const g = mouthSpot(p);
    Object.assign(m.style, { left: g.x * 100 + '%', top: g.y * 100 + '%', width: g.w * 100 + '%' });
  }
  drawLids(p) {
    const svg = this.lidsSvg; if (!svg) return;
    if (!p.eyes) { svg.innerHTML = ''; svg.style.display = 'none'; return; }
    svg.style.display = '';
    const uid = this._lidUid, defs = [], shapes = [];
    defs.push(`<filter id="${uid}-soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur in="SourceGraphic" stdDeviation="1.5"/></filter>`);
    p.eyes.forEach((e, i) => {
      const r = (p.eyeR || .045) * 512, cx = e.x * 512, cy = e.y * 512;
      const mid = (p.lidColor && p.lidColor[i]) || '#B78456';
      const light = shadeHex(mid, .16), dark = shadeHex(mid, -.22);
      const rx = r * 1.42, ry = r * 1.22;
      defs.push(`<radialGradient id="${uid}-g${i}" cx="46%" cy="38%" r="72%"><stop offset="0%" stop-color="${light}"/><stop offset="55%" stop-color="${mid}"/><stop offset="100%" stop-color="${dark}"/></radialGradient>`);
      // миндалевидное веко: чуть шире глаза, нижний край — мягкая дуга
      const body = `M ${cx - rx} ${cy} C ${cx - rx} ${cy - ry * 1.08}, ${cx + rx} ${cy - ry * 1.08}, ${cx + rx} ${cy} C ${cx + rx} ${cy + ry * .96}, ${cx - rx} ${cy + ry * .96}, ${cx - rx} ${cy} Z`;
      const lash = `M ${cx - rx * .74} ${cy + ry * .06} Q ${cx} ${cy + ry * .66} ${cx + rx * .74} ${cy + ry * .06}`;
      const happy = `M ${cx - rx * .72} ${cy + ry * .28} Q ${cx} ${cy - ry * .62} ${cx + rx * .72} ${cy + ry * .28}`; // ^ — радостный прищур
      const sw = Math.max(2.6, r * .16);
      shapes.push(`<g class="lid-shape"><path class="lid-fill" d="${body}" fill="url(#${uid}-g${i})" filter="url(#${uid}-soft)"/><path class="lid-lash" d="${lash}" fill="none" stroke="${dark}" stroke-width="${Math.max(2.2, r * .11)}" stroke-linecap="round"/><path class="lid-sleep" d="${lash}" fill="none" stroke="${shadeHex(mid, -.5)}" stroke-width="${sw}" stroke-linecap="round"/></g>`);
      shapes.push(`<g class="lid-happy"><path d="${body}" fill="url(#${uid}-g${i})" filter="url(#${uid}-soft)"/><path d="${happy}" fill="none" stroke="${shadeHex(mid, -.5)}" stroke-width="${sw}" stroke-linecap="round"/></g>`);
    });
    svg.innerHTML = `<defs>${defs.join('')}</defs>${shapes.join('')}`;
  }
  setHat(h, anim = true) {
    const p = S.pet; this.hatEl.innerHTML = HAT[h] || ''; this.hatEl.style.display = HAT[h] ? '' : 'none';
    if (!p) return;
    const w = p.eyes ? Math.abs(p.eyes[1].x - p.eyes[0].x) : .26;
    Object.assign(this.hatEl.style, { left: (p.hatX ?? .5) * 100 + '%', top: ((p.headTop ?? .15) + .085) * 100 + '%', width: Math.max(.22, Math.min(.42, w * 1.7)) * 100 + '%' });
    if (anim && h) { this.hatEl.classList.remove('pop'); void this.hatEl.offsetWidth; this.hatEl.classList.add('pop'); }
  }
  setState(s) {
    this.state = s;
    this.anim.className = 'pet-anim ' + (s === 'sleep' ? 'sleep' : 'idle');
    this.stage.classList.toggle('sleep', s === 'sleep');
    this.zzz.classList.toggle('hidden', s !== 'sleep');
    this.body.classList.toggle('tired', s === 'tired');
  }
  play(cls, ms = 700) { this.body.classList.remove('boing', 'chomp', 'wiggle', 'yawn', 'stretch', 'squish', 'jelly'); void this.body.offsetWidth; this.body.classList.add(cls); clearTimeout(this._pt); this._pt = setTimeout(() => this.body.classList.remove(cls), ms); }
  blink(double) { if (this.state === 'sleep' || this.moodName === 'wake' || this.moodName === 'rest' || this.stage.classList.contains('blink') || this.stage.classList.contains('guess')) return; this.stage.classList.add('blink'); setTimeout(() => { this.stage.classList.remove('blink'); if (double) setTimeout(() => this.blink(false), 140); }, 150); }
  blinkLoop() { const next = () => { this._bt = setTimeout(() => { if (this.host.offsetParent) this.blink(); next(); }, 2200 + Math.random() * 3200); }; next(); }
  say(text, voiceText, ms = 3600, clips) {
    this.bubble.textContent = text; this.bubble.classList.add('show');
    clearTimeout(this._st); this._st = setTimeout(() => this.bubble.classList.remove('show'), ms);
    if (voiceText !== false) speak(voiceText || text, clips ? { clips } : {});
  }
  hearts(sym = '❤️', n = 3) {
    for (let i = 0; i < n; i++) {
      const h = document.createElement('div'); h.className = 'heart'; h.innerHTML = sym === '😋' ? '' : `<span style="color:#F2A0AE;display:block;width:26px;height:26px">${ICON.heart.replace('fill="none"', 'fill="currentColor"')}</span>`;
      h.style.left = 30 + Math.random() * 40 + '%'; h.style.top = 20 + Math.random() * 20 + '%'; h.style.animationDelay = i * .15 + 's';
      this.stage.appendChild(h); setTimeout(() => h.remove(), 1600);
    }
  }
  /* Состояния: sleep, wake, joy, wait, remind, help, thanks, rest */
  mood(m) {
    const st = this.stage; clearTimeout(this._mt); clearTimeout(this._mt2);
    st.classList.remove('m-wake', 'm-joy', 'm-wait', 'm-remind', 'm-help', 'm-thanks', 'm-rest');
    this.badge.textContent = ''; this.moodName = m;
    if (m === 'sleep') { this.setState('sleep'); return; }
    if (m === 'wake') {
      this.setState('sleep'); st.classList.add('m-wake');
      this._mt = setTimeout(() => { this.setState('idle'); this.play('stretch', 1500); this._mt2 = setTimeout(() => { if (this.moodName === 'wake') { st.classList.remove('m-wake'); this.moodName = 'idle'; } }, 1600); }, 500);
      return;
    }
    if (m === 'rest') {
      this.setState('idle'); st.classList.add('m-rest'); this.yawn();
      this._mt = setTimeout(() => { st.classList.remove('m-rest'); this.setState('sleep'); }, 2600);
      return;
    }
    this.setState('idle'); st.classList.add('m-' + m);
    if ((m === 'joy' || m === 'thanks') && this.express) { this.express('happy', 1100); this.express('blush', 1600); }
    if (m === 'joy') { this.play('boing'); this.hearts(); this._mt = setTimeout(() => { this.play('boing'); }, 900); }
    if (m === 'remind') { this.badge.textContent = '🔔'; this.play('wiggle'); }
    if (m === 'help') { this.badge.textContent = '💌'; }
    if (m === 'thanks') { this.badge.textContent = '⭐'; this.play('boing'); this.hearts('❤️', 5); this._mt = setTimeout(() => { this.play('boing'); this.hearts('❤️', 3); }, 1100); }
  }
  yawn() { this.stage.classList.add('yawning'); this.play('yawn', 2600); SFX.yawn(); setTimeout(() => this.stage.classList.remove('yawning'), 2300); }
  rect() { return this.body.getBoundingClientRect(); }
}
/* Где у питомца рот (доли картинки): по центру глаз, ниже на ~0,76 расстояния между ними */
function mouthSpot(p) {
  const e = p && p.eyes, d = e ? Math.abs(e[1].x - e[0].x) : .26;
  const x = (p && p.mouth && Number.isFinite(p.mouth.x)) ? p.mouth.x : (e ? (e[0].x + e[1].x) / 2 : .5);
  const y = (p && p.mouth && Number.isFinite(p.mouth.y)) ? p.mouth.y : (e ? (e[0].y + e[1].y) / 2 + d * .76 : .52);
  return { x, y, w: Math.max(.07, Math.min(.14, d * .42)) };
}
function refreshPets() { pets.forEach(p => p.refresh()); }
const N = () => (S.pet && S.pet.name) || t('app.defaultPet');

/* ================= Онбординг: фото и кадр ================= */
let srcImg = null, crop = { x: 0, y: 0, z: 1 }, bgHistory = [], bgOrig = null;
function onFile(e) {
  const f = e.target.files && e.target.files[0]; if (!f) return;
  const url = URL.createObjectURL(f); const im = new Image();
  im.onload = () => { srcImg = im; crop = { x: 0, y: 0, z: 1 }; $('#crop-zoom').value = 1; $('#scr-crop [data-back]').dataset.back = (photoFrom === 'scr-toy' || !S.onboarded) ? 'scr-toy' : 'scr-photo'; show('scr-crop'); drawCrop(); };
  im.onerror = () => toast(t('welcome.photoError'));
  im.src = url; e.target.value = '';
}
function baseScale() { const c = $('#crop-canvas'); return Math.max(c.width / srcImg.width, c.height / srcImg.height); }
function drawCrop() {
  const c = $('#crop-canvas'), g = c.getContext('2d'); if (!srcImg) return;
  const s = baseScale() * crop.z, w = srcImg.width * s, h = srcImg.height * s;
  const maxX = Math.max(0, (w - c.width) / 2), maxY = Math.max(0, (h - c.height) / 2);
  crop.x = Math.max(-maxX, Math.min(maxX, crop.x)); crop.y = Math.max(-maxY, Math.min(maxY, crop.y));
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(srcImg, (c.width - w) / 2 + crop.x, (c.height - h) / 2 + crop.y, w, h);
}
function initCrop() {
  const st = $('#crop-stage'), c = $('#crop-canvas'); const ptrs = new Map(); let last = null, pinch0 = null;
  st.addEventListener('pointerdown', e => { st.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); last = { x: e.clientX, y: e.clientY }; if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = { d: Math.hypot(a.x - b.x, a.y - b.y), z: crop.z }; } });
  st.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const k = c.width / st.clientWidth;
    if (ptrs.size === 2 && pinch0) { const [a, b] = [...ptrs.values()]; crop.z = Math.max(1, Math.min(4, pinch0.z * Math.hypot(a.x - b.x, a.y - b.y) / pinch0.d)); $('#crop-zoom').value = crop.z; }
    else if (last) { crop.x += (e.clientX - last.x) * k; crop.y += (e.clientY - last.y) * k; }
    last = { x: e.clientX, y: e.clientY }; drawCrop();
  });
  const up = e => { ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch0 = null; last = ptrs.size ? [...ptrs.values()][0] : null; };
  st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
  $('#crop-zoom').addEventListener('input', e => { crop.z = Number(e.target.value); drawCrop(); });
  $('#btn-crop-next').onclick = () => {
    const out = $('#bg-canvas'), g = out.getContext('2d', { willReadFrequently: true });
    g.clearRect(0, 0, 512, 512); g.drawImage(c, 0, 0, 512, 512);
    bgOrig = g.getImageData(0, 0, 512, 512); bgHistory = [];
    openMarks();
  };
}
/* Стирание фона заливкой: всё, что похоже по цвету на точку касания и связано с ней */
function floodErase(sx, sy, tol) {
  const c = $('#bg-canvas'), g = c.getContext('2d', { willReadFrequently: true });
  const im = g.getImageData(0, 0, 512, 512), d = im.data, W = 512, H = 512;
  bgHistory.push(g.getImageData(0, 0, 512, 512)); if (bgHistory.length > 15) bgHistory.shift();
  const seeds = Array.isArray(sx) ? sx : [[sx, sy]];
  const mask = new Uint8Array(W * H); const t2 = tol * tol;
  for (const [x0, y0] of seeds) {
    const i0 = (y0 * W + x0) * 4; if (d[i0 + 3] === 0) continue;
    const r0 = d[i0], g0 = d[i0 + 1], b0 = d[i0 + 2];
    const stack = [y0 * W + x0];
    while (stack.length) {
      const p = stack.pop(); if (mask[p]) continue; const i = p * 4;
      const dr = d[i] - r0, dg = d[i + 1] - g0, db = d[i + 2] - b0;
      if (d[i + 3] !== 0 && dr * dr + dg * dg + db * db > t2) continue;
      mask[p] = 1; const x = p % W, y = (p / W) | 0;
      if (x > 0) stack.push(p - 1); if (x < W - 1) stack.push(p + 1); if (y > 0) stack.push(p - W); if (y < H - 1) stack.push(p + W);
    }
  }
  for (let p = 0; p < W * H; p++) if (mask[p]) d[p * 4 + 3] = 0;
  // мягкий край: полупрозрачные пиксели на границе
  for (let p = 0; p < W * H; p++) {
    if (mask[p] || d[p * 4 + 3] === 0) continue; const x = p % W, y = (p / W) | 0;
    if ((x > 0 && mask[p - 1]) || (x < W - 1 && mask[p + 1]) || (y > 0 && mask[p - W]) || (y < H - 1 && mask[p + W])) d[p * 4 + 3] = Math.min(d[p * 4 + 3], 120);
  }
  g.putImageData(im, 0, 0);
}
function initBg() {
  const c = $('#bg-canvas');
  c.addEventListener('pointerdown', e => {
    const r = c.getBoundingClientRect(); const x = Math.round((e.clientX - r.left) / r.width * 511), y = Math.round((e.clientY - r.top) / r.height * 511);
    floodErase(x, y, Number($('#bg-tol').value)); SFX.pop();
  });
  $('#btn-bg-auto').onclick = () => {
    const pts = []; for (let i = 0; i < 512; i += 32) pts.push([i, 0], [i, 511], [0, i], [511, i]);
    floodErase(pts, 0, Number($('#bg-tol').value)); SFX.pop();
  };
  $('#btn-bg-undo').onclick = () => { const h = bgHistory.pop(); if (h) c.getContext('2d').putImageData(h, 0, 0); };
  $('#btn-bg-reset').onclick = () => { if (bgOrig) { c.getContext('2d').putImageData(bgOrig, 0, 0); bgHistory = []; } };
  $('#btn-bg-skip').onclick = () => { if (bgOrig) c.getContext('2d').putImageData(bgOrig, 0, 0); finishImage(); };
  $('#btn-bg-next').onclick = () => finishImage();
}
/* Обрезаем пустые края, кладём игрушку в квадрат 512 по центру, низом к полу */
function finishImage(srcCanvas, extra) {
  const c = srcCanvas || $('#bg-canvas'), g = c.getContext('2d', { willReadFrequently: true }); const d = g.getImageData(0, 0, 512, 512).data;
  let x0 = 512, y0 = 512, x1 = -1, y1 = -1;
  for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) if (d[(y * 512 + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) { toast(t('bg.allErased')); return; }
  const w = x1 - x0 + 1, h = y1 - y0 + 1, k = Math.min(440 / w, 400 / h);
  const out = document.createElement('canvas'); out.width = out.height = 512; const o = out.getContext('2d');
  const dw = w * k, dh = h * k, dx = (512 - dw) / 2, dy = 506 - dh;
  o.imageSmoothingQuality = 'high'; o.drawImage(c, x0, y0, w, h, dx, dy, dw, dh);
  draftPet = { img: out.toDataURL('image/png'), headTop: dy / 512, eyes: null, eyeR: .045, hatX: .5, kind: 'photo', asset: null, _canvas: out };
  if (extra && extra.restyled) draftPet.restyled = true;
  let hint = null;
  const mk = marksPayload();
  if (mk && extra && extra.restyled) { // отметки с исходного фото переносим через обрезку нового рисунка (композиция обычно та же)
    const mapX = x => (dx + (x * 512 - x0) * k) / 512, mapY = y => (dy + (y * 512 - y0) * k) / 512;
    hint = { y: (mapY(mk.leftEye.y) + mapY(mk.rightEye.y)) / 2, dx: Math.abs(mapX(mk.rightEye.x) - mapX(mk.leftEye.x)), loose: true };
  }
  autoPlaceFace(draftPet, out, hint);
  openEyes();
}

/* ================= Волшебство: сервер перерисовывает игрушку плюшевой (OpenAI) ================= */
const sleep = ms => new Promise(r => setTimeout(r, ms));
let magic = { token: 0, left: null, img: null }, magicStepT = 0;
function magicSteps(on) {
  clearInterval(magicStepT); if (!on) return;
  const steps = tv('magic.steps') || []; let i = 0; const el = $('#magic-step');
  const put = () => { el.textContent = steps[i % steps.length] || ''; i++; }; put(); magicStepT = setInterval(put, 6000);
  const bar = $('.magic-bar i'); bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = '';
}
function magicFallback(code) {
  magic.token++; magicSteps(false);
  const k = ['limit', 'limit-global', 'busy', 'busy-device', 'timeout', 'offline', 'blocked', 'too-large', 'not-configured', 'org-not-verified', 'quota'].includes(code) ? code : 'failed';
  const key = { 'limit-global': 'limit', 'busy-device': 'busy', 'org-not-verified': 'off', 'quota': 'off', 'not-configured': 'off' }[k] || k;
  show('scr-bg'); toast(t('magic.err.' + key));
}
async function startMagic() {
  const tok = ++magic.token; $('#scr-magic').dataset.state = 'loading'; magicSteps(true); show('scr-magic');
  try {
    const img = $('#bg-canvas').toDataURL('image/jpeg', .88);
    const payload = { deviceId: S.deviceId, image: img };
    const mk = marksPayload(); if (mk) { payload.marks = mk; const g = marksGuide(); if (g) payload.guide = g; }
    const r = await api('/restyle', payload, 60000);
    if (tok !== magic.token) return;
    magic.left = r.left; const t0 = Date.now();
    while (tok === magic.token) {
      await sleep(2500); if (tok !== magic.token) return;
      if (Date.now() - t0 > 160000) throw new Error('timeout');
      let q; try { q = await api('/restyle?id=' + encodeURIComponent(r.id) + '&deviceId=' + encodeURIComponent(S.deviceId), null, 30000); }
      catch (e) { if (e.status === 404) throw e; continue; } // сеть моргнула — спросим ещё раз
      if (q.status === 'error') throw new Error(q.error);
      if (q.status === 'done') { await magicShow(q.image, tok); return; }
    }
  } catch (e) { if (tok === magic.token) magicFallback(e.message); }
}
function magicShow(dataUrl, tok) {
  return new Promise((ok, no) => {
    const im = new Image();
    im.onload = () => {
      if (tok !== magic.token) return ok();
      magic.img = im; $('#magic-img').src = dataUrl; magicSteps(false); $('#scr-magic').dataset.state = 'done'; SFX.chime && SFX.chime();
      const leftEl = $('#magic-left'); if (leftEl) leftEl.textContent = '';
      const retry = $('#btn-magic-retry'); if (retry) retry.disabled = false; ok();
    };
    im.onerror = () => { magicFallback('failed'); ok(); };
    im.src = dataUrl;
  });
}
function initMagic() {
  $('#btn-magic-back').addEventListener('click', () => { magic.token++; magicSteps(false); });
  $('#btn-magic-orig').onclick = () => { magic.token++; magicSteps(false); show('scr-bg'); };
  $('#btn-magic-retry').onclick = () => startMagic();
  $('#btn-magic-keep').onclick = () => {
    if (!magic.img) return;
    const cv = document.createElement('canvas'); cv.width = cv.height = 512; const g = cv.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high'; g.drawImage(magic.img, 0, 0, 512, 512); finishImage(cv, { restyled: true });
  };
}

/* ================= Отметки лица на исходном фото (до перерисовки) ================= */
const FACE_STEPS = ['leftEye', 'rightEye', 'nose', 'mouth'];
const FACE_COLORS = { leftEye: '#3b9bff', rightEye: '#1aa89a', nose: '#f0a14a', mouth: '#e56b8a' };
let faceMarks = {};
function rgbToHex(s) {
  const m = String(s).match(/(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/); if (!m) return '#888888';
  return '#' + [+m[1], +m[2], +m[3]].map(n => n.toString(16).padStart(2, '0')).join('');
}
function openMarks() {
  faceMarks = {};
  $('#marks-img').src = $('#bg-canvas').toDataURL('image/jpeg', .92);
  renderFaceMarks(); show('scr-marks');
}
function renderFaceMarks() {
  const box = $('#marks-dots'); box.innerHTML = '';
  const order = FACE_STEPS.filter(k => faceMarks[k]);
  order.forEach(k => {
    const p = faceMarks[k], el = document.createElement('div');
    el.className = 'face-mark m-' + k; el.style.left = p.x * 100 + '%'; el.style.top = p.y * 100 + '%';
    el.innerHTML = '<span></span>'; el.querySelector('span').textContent = t('marks.labels.' + k);
    box.appendChild(el);
  });
  const next = FACE_STEPS.find(k => !faceMarks[k]);
  const hint = $('#marks-hint');
  if (hint) hint.textContent = next ? t('marks.step.' + next) : t('marks.done');
  $('#btn-marks-next').disabled = !!next;
  $('#btn-marks-undo').disabled = order.length === 0;
  const leg = $('#marks-legend'); leg.innerHTML = '';
  FACE_STEPS.forEach(k => {
    const s = document.createElement('span'); s.className = 'lg' + (faceMarks[k] ? ' on' : '');
    s.innerHTML = '<i></i>'; s.querySelector('i').style.background = FACE_COLORS[k]; s.querySelector('i').style.color = FACE_COLORS[k];
    s.appendChild(document.createTextNode(t('marks.labels.' + k)));
    leg.appendChild(s);
  });
}
function marksPayload() {
  if (FACE_STEPS.some(k => !faceMarks[k])) return null;
  const cv = $('#bg-canvas'), o = {};
  FACE_STEPS.forEach(k => { const p = faceMarks[k]; o[k] = { x: +p.x.toFixed(3), y: +p.y.toFixed(3), color: rgbToHex(sampleColor(cv, p.x, p.y)) }; });
  return o;
}
function marksGuide() {
  const mk = marksPayload(); if (!mk) return null;
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
  g.drawImage($('#bg-canvas'), 0, 0);
  const labels = { leftEye: 'L EYE', rightEye: 'R EYE', nose: 'NOSE', mouth: 'MOUTH' };
  FACE_STEPS.forEach(k => {
    const x = mk[k].x * 512, y = mk[k].y * 512;
    g.beginPath(); g.arc(x, y, 13, 0, Math.PI * 2); g.fillStyle = FACE_COLORS[k]; g.fill();
    g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke();
    g.font = 'bold 16px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'bottom';
    g.lineWidth = 4; g.strokeStyle = '#fff'; g.strokeText(labels[k], x, y - 18);
    g.fillStyle = FACE_COLORS[k]; g.fillText(labels[k], x, y - 18);
  });
  return c.toDataURL('image/jpeg', .88);
}
function goAfterMarks() {
  if (navigator.onLine === false) { show('scr-bg'); toast(t('magic.err.offline')); } else startMagic();
}
function initMarks() {
  $('#marks-stage').addEventListener('pointerdown', e => {
    const next = FACE_STEPS.find(k => !faceMarks[k]); if (!next) return;
    const r = $('#marks-stage').getBoundingClientRect();
    faceMarks[next] = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
    SFX.pop(); renderFaceMarks();
  });
  $('#btn-marks-undo').onclick = () => { const last = [...FACE_STEPS].reverse().find(k => faceMarks[k]); if (last) delete faceMarks[last]; renderFaceMarks(); };
  $('#btn-marks-reset').onclick = () => { faceMarks = {}; renderFaceMarks(); };
  $('#btn-marks-skip').onclick = () => { faceMarks = {}; goAfterMarks(); };
  $('#btn-marks-next').onclick = () => goAfterMarks();
}
/* Силуэт игрушки на холсте 512: верх, низ, ширина. Нужен, чтобы не принять шапку/лоб за глаза. */
function petSilhouette(cv) {
  const W = 512, g = cv.getContext('2d', { willReadFrequently: true }), d = g.getImageData(0, 0, W, W).data;
  let x0 = W, y0 = W, x1 = -1, y1 = -1;
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 60) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (x1 < 0) return null;
  return { top: y0 / W, bot: (y1 + 1) / W, left: x0 / W, right: (x1 + 1) / W, h: (y1 - y0 + 1) / W, w: (x1 - x0 + 1) / W, cx: (x0 + x1) / 2 / W };
}
/* Зрачок темнее кольца меха вокруг. Светлые глаза тоже проходят, если центр заметно темнее окружения. */
function eyePixelOk(cv, pt, r) {
  const W = 512, g = cv.getContext('2d', { willReadFrequently: true });
  const cx = Math.round(pt.x * W), cy = Math.round(pt.y * W), R = Math.max(6, Math.round((r || .045) * W));
  const lumAt = (px, py) => {
    if (px < 0 || py < 0 || px >= W || py >= W) return null;
    const d = g.getImageData(px, py, 1, 1).data; if (d[3] < 80) return null;
    return 0.299 * d[0] + 0.587 * d[1] + 0.114 * d[2];
  };
  let c = 0, n = 0;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const L = lumAt(cx + dx, cy + dy); if (L != null) { c += L; n++; } }
  if (!n) return false;
  const center = c / n;
  let ring = 0, rn = 0;
  for (let a = 0; a < 360; a += 20) {
    const rad = R * 1.65, L = lumAt(Math.round(cx + Math.cos(a * Math.PI / 180) * rad), Math.round(cy + Math.sin(a * Math.PI / 180) * rad));
    if (L != null) { ring += L; rn++; }
  }
  if (!rn) return center < 90;
  return center < ring / rn - 16 || center < 70;
}
/* Веки на шапке: якорь слишком близко к макушке (CSS-шапка сидит у headTop + 0.085). */
function eyesLookTooHigh(p, sil) {
  if (!p || !p.eyes || p.eyes.length !== 2) return false;
  const midy = (p.eyes[0].y + p.eyes[1].y) / 2;
  if (sil) return midy < sil.top + 0.16 * sil.h;
  return midy < (p.headTop || 0) + 0.14;
}
function eyesNeedRepair(cv, p) {
  if (!p || !p.eyes || p.eyes.length !== 2) return true;
  const midy = (p.eyes[0].y + p.eyes[1].y) / 2, dx = Math.abs(p.eyes[1].x - p.eyes[0].x), dy = Math.abs(p.eyes[1].y - p.eyes[0].y);
  if (dx < 0.06 || dx > 0.5 || dy > 0.14) return true;
  const sil = petSilhouette(cv);
  if (eyesLookTooHigh(p, sil)) return true;
  if (sil && midy > sil.top + 0.50 * sil.h) return true;
  const r = p.eyeR || .045;
  if (!eyePixelOk(cv, p.eyes[0], r) || !eyePixelOk(cv, p.eyes[1], r)) return true;
  return false;
}
/* На плюшевом рисунке ищем пару тёмных глазок. Не режем поиск по y=0.36 — у фото-игрушки глаза часто ниже.
   Пары на макушке/в шапке отбрасываем; если есть подсказка (отметки или глаза оригинала) — предпочитаем её. */
function detectPlushEyes(cv, hint) {
  const W = 512, g = cv.getContext('2d', { willReadFrequently: true }), d = g.getImageData(0, 0, W, W).data;
  const sil = petSilhouette(cv);
  const capY = sil ? sil.top + 0.16 * sil.h : 0.18, bellyY = sil ? sil.top + 0.50 * sil.h : 0.62;
  const faceY = sil ? sil.top + 0.28 * sil.h : 0.34;
  const seen = new Uint8Array(W * W), blobs = [];
  const isEye = i => d[i + 3] > 200 && (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) < 62 && d[i] < 90;
  const y0 = Math.max(16, Math.floor((sil ? sil.top : 0) * W) + 8), y1 = Math.min(450, Math.ceil((sil ? sil.bot : 1) * W) - 8);
  for (let y = y0; y < y1; y++) for (let x = 24; x < 488; x++) {
    const p = y * W + x; if (seen[p] || !isEye(p * 4)) continue;
    let minx = x, maxx = x, miny = y, maxy = y, sx = 0, sy = 0, n = 0, st = [p];
    while (st.length) {
      const q = st.pop(); if (seen[q]) continue; if (!isEye(q * 4)) continue;
      seen[q] = 1; const qx = q % W, qy = (q / W) | 0;
      sx += qx; sy += qy; n++;
      if (qx < minx) minx = qx; if (qx > maxx) maxx = qx; if (qy < miny) miny = qy; if (qy > maxy) maxy = qy;
      if (qx > 0) st.push(q - 1); if (qx < W - 1) st.push(q + 1); if (qy > 0) st.push(q - W); if (qy < W - 1) st.push(q + W);
    }
    if (n < 18 || n > 1400) continue;
    const bw = maxx - minx + 1, bh = maxy - miny + 1, asp = bw / bh;
    if (asp < 0.4 || asp > 2.3) continue;
    blobs.push({ x: (sx / n) / W, y: (sy / n) / W, n, r: Math.max(bw, bh) / 2 / W });
  }
  let best = null, bestScore = -999;
  const hintY = hint && hint.y, hintDx = hint && hint.dx, hintWin = hint && hint.loose ? 0.16 : (hint ? 0.12 : 0);
  for (let i = 0; i < blobs.length; i++) for (let j = i + 1; j < blobs.length; j++) {
    const A = blobs[i], B = blobs[j], dx = Math.abs(A.x - B.x), dy = Math.abs(A.y - B.y), midy = (A.y + B.y) / 2;
    if (dx < 0.06 || dx > 0.48 || dy > 0.14) continue;
    if (midy < capY || midy > bellyY) continue; // шапка / туловище
    if (hintY != null && Math.abs(midy - hintY) > Math.max(hintWin, 0.12)) continue;
    if (hintDx && (dx < hintDx * 0.5 || dx > hintDx * 1.8)) continue;
    const ratio = Math.max(A.n, B.n) / Math.max(Math.min(A.n, B.n), 1);
    if (ratio > 10) continue;
    let score = 1 / (dy + 0.01) + Math.min(A.n, B.n) / 200 + (0.24 - Math.abs(dx - 0.22)) * 3 - (ratio - 1) * 0.25 - Math.abs(midy - faceY) * 2;
    if (hintY != null) score += 4 * (1 - Math.min(1, Math.abs(midy - hintY) / 0.16));
    if (score > bestScore) { bestScore = score; best = [A, B]; }
  }
  if (!best) return null;
  const [a, b] = best[0].x < best[1].x ? best : [best[1], best[0]];
  return { eyes: [{ x: a.x, y: a.y }, { x: b.x, y: b.y }], eyeR: Math.max(.025, Math.min(.08, (a.r + b.r) * 0.7)) };
}
/* Общий якорь глаз для век, очков и нарядов. */
function resolveEyes(p, cv, hint) {
  const orig = ((S.looks || []).find(l => l.orig) || { pet: (p && p.lookId) ? null : p }).pet;
  const oe = orig && orig.eyes && orig.eyes.length === 2 ? orig.eyes : null;
  let h = hint || null;
  const origProbe = oe ? { eyes: oe, eyeR: orig.eyeR || .045, headTop: orig.headTop || (p && p.headTop) } : null;
  const sameFrame = !!(p && orig && (orig === p || (orig.img && p.img && orig.img === p.img)));
  if (!h && oe && !(sameFrame && eyesNeedRepair(cv, origProbe))) {
    const H0 = .988 - (orig.headTop || 0), H1 = .988 - (p.headTop || 0);
    const fr = ((oe[0].y + oe[1].y) / 2 - (orig.headTop || 0)) / Math.max(0.2, H0);
    h = { y: (p.headTop || 0) + fr * H1, dx: Math.abs(oe[1].x - oe[0].x) / Math.max(0.2, H0) * H1, loose: true };
  }
  let det = null;
  if (p && p.eyes && eyesNeedRepair(cv, p)) det = detectPlushEyes(cv, null); // свои неверные отметки не сужают поиск
  if (!det) det = detectPlushEyes(cv, h);
  if (!det) det = detectPlushEyes(cv, null);
  if (det && h && h.y != null) { // пара на пузике не должна перебивать подсказку с оригинала
    const mid = (det.eyes[0].y + det.eyes[1].y) / 2;
    if (Math.abs(mid - h.y) > 0.20) det = null;
  }
  if (det && !eyesNeedRepair(cv, { eyes: det.eyes, eyeR: det.eyeR, headTop: p && p.headTop })) {
    return { eyes: det.eyes, eyeR: det.eyeR, guess: false };
  }
  if (oe && h && h.y != null) {
    const sil = petSilhouette(cv);
    let y = h.y;
    if (sil && y < sil.top + 0.16 * sil.h) y = sil.top + 0.28 * sil.h;
    const cx = (oe[0].x + oe[1].x) / 2, dx = h.dx || Math.abs(oe[1].x - oe[0].x);
    return { eyes: [{ x: cx - dx / 2, y }, { x: cx + dx / 2, y }], eyeR: orig.eyeR || .045, guess: true };
  }
  return null;
}
function mapFace(src, outEyes) {
  const sL = src.leftEye, sR = src.rightEye, oL = outEyes[0], oR = outEyes[1];
  const sx = sR.x - sL.x, sy = sR.y - sL.y, ox = oR.x - oL.x, oy = oR.y - oL.y;
  const sl = Math.hypot(sx, sy), ol = Math.hypot(ox, oy); if (sl < 1e-4) return null;
  const scale = ol / sl, ang = Math.atan2(oy, ox) - Math.atan2(sy, sx), cs = Math.cos(ang), sn = Math.sin(ang);
  const rot = p => { const dx = p.x - sL.x, dy = p.y - sL.y; return { x: oL.x + scale * (dx * cs - dy * sn), y: oL.y + scale * (dx * sn + dy * cs) }; };
  return { nose: rot(src.nose), mouth: rot(src.mouth) };
}
function autoPlaceFace(pet, cv, hint) {
  const mk = marksPayload();
  let h = hint || null;
  if (!h && mk) h = { y: (mk.leftEye.y + mk.rightEye.y) / 2, dx: Math.abs(mk.rightEye.x - mk.leftEye.x), loose: true };
  const det = detectPlushEyes(cv, h) || detectPlushEyes(cv, null);
  let eyes = det && det.eyes, eyeR = det && det.eyeR;
  if (!eyes && mk && !pet.restyled) { // исходное фото: отметки уже в той же системе координат
    eyes = [mk.leftEye, mk.rightEye]; eyeR = Math.max(.025, Math.min(.08, Math.hypot(mk.rightEye.x - mk.leftEye.x, mk.rightEye.y - mk.leftEye.y) * .22));
    pet.mouth = { x: mk.mouth.x, y: mk.mouth.y };
  }
  if (!eyes) return;
  const [a, b] = eyes[0].x < eyes[1].x ? eyes : [eyes[1], eyes[0]];
  pet.eyes = [a, b]; pet.eyeR = eyeR || .045; pet.hatX = (a.x + b.x) / 2;
  pet.lidColor = [a, b].map(pt => sampleLidColor(cv, pt.x, pt.y, pet.eyeR));
  if (pet.restyled && mk) {
    const mapped = mapFace(mk, [a, b]);
    if (mapped && mapped.mouth.y > Math.min(a.y, b.y)) pet.mouth = mapped.mouth;
  }
  pet._faceSource = 'auto';
}
let draftPet = null, eyeTaps = [], eyesRemake = false;
function openEyes() {
  $('#scr-eyes [data-back]').dataset.back = eyesRemake ? 'scr-settings' : (draftPet.restyled ? 'scr-magic' : 'scr-bg');
  $('#eyes-img').src = draftPet.img; eyeTaps = []; $('#eyes-marks').innerHTML = '';
  const hint = $('#scr-eyes .hint');
  if (draftPet.eyes && draftPet.eyes.length === 2) {
    eyeTaps = draftPet.eyes.map(p => ({ x: p.x, y: p.y }));
    eyeTaps.forEach(p => {
      const m = document.createElement('div'); m.className = 'eye-mark'; m.style.left = p.x * 100 + '%'; m.style.top = p.y * 100 + '%'; $('#eyes-marks').appendChild(m);
    });
    $('#btn-eyes-next').disabled = false;
    if (hint) hint.textContent = t('eyes.confirm');
  } else {
    $('#btn-eyes-next').disabled = true;
    if (hint) hint.textContent = t('eyes.hint');
  }
  show('scr-eyes');
}
function initEyes() {
  $('#eyes-stage').addEventListener('pointerdown', e => {
    if (eyeTaps.length >= 2) return; const r = $('#eyes-stage').getBoundingClientRect();
    const p = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; eyeTaps.push(p); SFX.pop();
    const m = document.createElement('div'); m.className = 'eye-mark'; m.style.left = p.x * 100 + '%'; m.style.top = p.y * 100 + '%'; $('#eyes-marks').appendChild(m);
    if (eyeTaps.length === 2) $('#btn-eyes-next').disabled = false;
  });
  $('#btn-eyes-reset').onclick = () => { eyeTaps = []; $('#eyes-marks').innerHTML = ''; $('#btn-eyes-next').disabled = true; if (draftPet) draftPet._faceSource = 'manual'; const h = $('#scr-eyes .hint'); if (h) h.textContent = t('eyes.hint'); };
  $('#btn-eyes-skip').onclick = () => { if (eyesRemake) { eyesRemake = false; draftPet = null; show('scr-settings'); return; } draftPet.eyes = null; openName(); };
  $('#btn-eyes-next').onclick = () => {
    const [a, b] = eyeTaps[0].x < eyeTaps[1].x ? eyeTaps : [eyeTaps[1], eyeTaps[0]];
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    draftPet.eyes = [a, b]; draftPet.eyeR = Math.max(.025, Math.min(.08, dist * .22)); draftPet.hatX = (a.x + b.x) / 2;
    if (draftPet._faceSource !== 'auto') delete draftPet.mouth;
    draftPet.lidColor = [a, b].map(pt => sampleLidColor(draftPet._canvas, pt.x, pt.y, draftPet.eyeR));
    if (eyesRemake) {
      ['eyes', 'eyeR', 'hatX', 'lidColor'].forEach(k => { S.pet[k] = draftPet[k]; });
      delete S.pet.eyesGuess; S.pet._eyesChecked = true;
      const entry = (S.looks || []).find(l => l.id === S.pet.lookId) || (S.looks || []).find(l => l.orig);
      if (entry && entry.pet) { entry.pet.eyes = S.pet.eyes; entry.pet.eyeR = S.pet.eyeR; entry.pet.hatX = S.pet.hatX; entry.pet.lidColor = S.pet.lidColor; delete entry.pet.eyesGuess; }
      save(); refreshPets(); eyesRemake = false; draftPet = null;
      show('scr-settings'); toast(t('settings.eyesSaved')); return;
    }
    openName();
  };
}
function sampleColor(cv, x, y) {
  const g = cv.getContext('2d', { willReadFrequently: true }); const px = Math.round(x * 512), py = Math.round(y * 512);
  const d = g.getImageData(Math.max(0, px - 4), Math.max(0, py - 4), 9, 9).data; let r = 0, gg = 0, b = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++; }
  if (!n) return '#9a6a3e'; return `rgb(${r / n | 0},${gg / n | 0},${b / n | 0})`;
}
/* Цвет века: среднее по кольцу меха вокруг глаза, а не одна точка над ним (там часто блик). */
function sampleLidColor(cv, x, y, r) {
  const g = cv.getContext('2d', { willReadFrequently: true });
  const cx = Math.round(x * 512), cy = Math.round(y * 512), R = Math.max(8, Math.round((r || .045) * 512));
  const pad = R + 12, sx = Math.max(0, cx - pad), sy = Math.max(0, cy - pad);
  const w = Math.min(512, cx + pad) - sx, h = Math.min(512, cy + pad) - sy;
  const data = g.getImageData(sx, sy, w, h).data;
  let rs = 0, gs = 0, bs = 0, n = 0;
  for (let a = 0; a < 360; a += 5) {
    const rads = [R + 4, R + 7, R + 10];
    for (const rad of rads) {
      const px = Math.round(cx + rad * Math.cos(a * Math.PI / 180)) - sx;
      const py = Math.round(cy + rad * Math.sin(a * Math.PI / 180)) - sy;
      if (px < 0 || py < 0 || px >= w || py >= h) continue;
      const i = (py * w + px) * 4;
      if (data[i + 3] > 200) { rs += data[i]; gs += data[i + 1]; bs += data[i + 2]; n++; }
    }
  }
  if (!n) return sampleColor(cv, x, y - (r || .045) * 2.2);
  return `rgb(${rs / n | 0},${gs / n | 0},${bs / n | 0})`;
}
function shadeHex(col, amt) {
  let r, g, b;
  const s = String(col).trim();
  if (s[0] === '#') {
    const n = s.slice(1);
    const h = n.length === 3 ? n.split('').map(ch => ch + ch).join('') : n;
    const v = parseInt(h, 16); r = (v >> 16) & 255; g = (v >> 8) & 255; b = v & 255;
  } else {
    const m = s.match(/(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/); if (!m) return col; r = +m[1]; g = +m[2]; b = +m[3];
  }
  const adj = v => Math.max(0, Math.min(255, Math.round(amt >= 0 ? v + (255 - v) * amt : v * (1 + amt))));
  return '#' + [adj(r), adj(g), adj(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
let namePet = null;
function openName() {
  const prev = S.pet; S.pet = Object.assign({}, prev || {}, draftPet, { name: (prev && prev.name) || '' }); delete S.pet._canvas;
  delete S.pet.scene; delete S.pet.lookId; S.looks = []; // новый питомец — гардероб начинается заново
  if (!namePet) { namePet = new Pet($('#pet-name-host')); namePet.enableTouch(); } namePet.refresh();
  $('#pet-name').value = S.pet.name || '';
  $('#scr-name [data-back]').dataset.back = draftPet && draftPet.kind === 'demo' ? 'scr-toy' : 'scr-eyes';
  const chips = $('#name-chips'); chips.innerHTML = '';
  tv('name.chips').forEach(n => { const b = document.createElement('button'); b.className = 'chip'; b.textContent = n; b.onclick = () => { $('#pet-name').value = n; namePet.play('boing'); SFX.boing(); }; chips.appendChild(b); });
  show('scr-name');
}
const isPhotoPet = () => !!(S.pet && S.pet.kind === 'photo');
function useDemo(opts = {}) {
  const im = new Image();
  im.onload = () => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 512; cv.getContext('2d').drawImage(im, 0, 0, 512, 512);
    draftPet = Object.assign({ img: cv.toDataURL('image/png') }, DEMO_LAYOUT);
    if (opts.keep && S.onboarded) {
      const name = N();
      S.pet = Object.assign({}, S.pet || {}, draftPet, { name }); delete S.pet._canvas;
      delete S.pet.scene; delete S.pet.lookId; S.looks = [];
      refreshPets(); save(); renderPhotoEntry();
      toast(t('settings.demoRestored'));
      show(photoFrom || 'scr-home');
    } else openName();
  };
  im.src = assetUrl('capybara-plush.png');
}
let photoFrom = 'scr-toy';
function openPhoto(from) {
  photoFrom = from || 'scr-home';
  $('#scr-crop [data-back]').dataset.back = 'scr-photo';
  $('#btn-photo-restore').classList.toggle('hidden', !isPhotoPet());
  show('scr-photo');
}
function renderPhotoEntry() {
  const photo = isPhotoPet();
  const label = photo ? t('settings.photoChange') : t('settings.photo');
  const par = $('#btn-parent-photo-t'); if (par) par.textContent = label;
  const setT = $('#btn-set-photo-t'); if (setT) setT.textContent = photo ? t('settings.photoChange') : t('settings.photo');
  const rest = $('#btn-restore-demo'); if (rest) rest.classList.toggle('hidden', !photo);
  const img = $('#set-pet-img'); if (img && S.pet) img.src = S.pet.img || '';
}

/* ================= Пунктиры ================= */
function buildDashes(el, n) { if (el.children.length !== n) el.innerHTML = '<i></i>'.repeat(n); }
function setDashes(el, filled) { $$('i', el).forEach((d, i) => d.classList.toggle('on', i < filled)); }
const mmss = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

/* ================= Платформа, сервер и пуш-уведомления ================= */
const IS_IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () => IS_NATIVE || navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || URLP.get('standalone') === '1';
const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && location.protocol !== 'file:';
const needsInstall = () => !IS_NATIVE && IS_IOS && !isStandalone();
function pushStatus() {
  if (IS_NATIVE) return S.push && S.push.native === 'on' ? 'on' : S.push && S.push.native === 'denied' ? 'denied' : (window.CapNative && CapNative.has('LocalNotifications')) ? 'off' : 'unsupported';
  if (needsInstall()) return 'install';
  if (!pushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  if (Notification.permission === 'granted' && S.push && S.push.ok) return 'on';
  return 'off';
}
let serverOffset = 0; // часы сервера минус часы телефона
async function api(p, body, timeout = 45000) {
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetch(API_BASE + '/api' + p, { method: body ? 'POST' : 'GET', headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, signal: ctl.signal, cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error || ('HTTP ' + r.status)); e.status = r.status; e.body = j; throw e; }
    return j;
  } finally { clearTimeout(tm); }
}
async function getConfig() {
  const t0 = Date.now(); const c = await api('/config', null, 60000); const rtt = Date.now() - t0;
  serverOffset = Math.abs(c.now - (t0 + rtt / 2)) > 5000 ? Math.round(c.now - (t0 + rtt / 2)) : 0;
  if (c.publicKey && c.publicKey !== S.vapid) { S.vapid = c.publicKey; save(); }
  if (c.ipcc && typeof lbSetIpCc === 'function' && lbSetIpCc(c.ipcc) && typeof lbRefreshKidFaces === 'function') lbRefreshKidFaces(); // v0.9.24: страна по IP
  return c;
}
function b64u(s) { const p = '='.repeat((4 - s.length % 4) % 4); const r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, c => c.charCodeAt(0)); }
function u8b64u(buf) { return btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
async function ensureSubscription(reg, key, fresh = false) {
  let sub = await reg.pushManager.getSubscription();
  if (sub && fresh) { try { await sub.unsubscribe(); } catch (e) {} sub = null; } // сервер сказал, что подписка протухла
  if (sub && sub.options && sub.options.applicationServerKey && u8b64u(sub.options.applicationServerKey) !== key) { try { await sub.unsubscribe(); } catch (e) {} sub = null; }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(key) });
  await api('/subscribe', { deviceId: S.deviceId, subscription: sub.toJSON(), lang: I18N.lang });
  S.push = { ok: true, at: Date.now() }; save();
  return sub;
}
/* Вызывать ТОЛЬКО из нажатия: iOS спрашивает разрешение лишь в ответ на жест */
async function enablePush() {
  if (IS_NATIVE) { const r = await CapNative.notifyPermission(true); S.push = Object.assign({}, S.push, { native: r, ok: r === 'on' }); save(); if (r === 'on' && S.active) scheduleServer(); return r; }
  if (needsInstall()) return 'install';
  if (!pushSupported()) return 'unsupported';
  let perm = Notification.permission;
  if (perm === 'default') perm = await Notification.requestPermission();
  if (perm !== 'granted') { S.push = { ok: false, perm }; save(); return perm === 'denied' ? 'denied' : 'off'; }
  const reg = await navigator.serviceWorker.ready;
  const key = S.vapid || (await getConfig()).publicKey;
  await ensureSubscription(reg, key);
  return 'on';
}
/* При каждом запуске: если разрешение есть — обновляем подписку на сервере (он мог перезапуститься) */
async function syncPush(fresh = false) {
  if (IS_NATIVE) { try { await getConfig(); } catch (e) {} try { const r = await CapNative.notifyPermission(false); S.push = Object.assign({}, S.push, { native: r, ok: r === 'on' }); save(); } catch (e) {} refreshPushUi(); return; }
  try {
    const c = await getConfig();
    if (!pushSupported() || needsInstall() || Notification.permission !== 'granted') { if (S.push.ok) { S.push.ok = false; save(); } return; }
    const reg = await navigator.serviceWorker.ready;
    await ensureSubscription(reg, c.publicKey, fresh);
  } catch (e) { /* без сети — попробуем при следующем запуске */ }
  refreshPushUi();
}
async function sendTestPush(retry = true) {
  if (IS_NATIVE) {
    if (pushStatus() !== 'on') { const r = await enablePush(); if (r !== 'on') { renderNotify(r); return false; } }
    const ok = await CapNative.schedule([{ at: Date.now() + 3000, title: t('notify.testTitle', { name: N() }), body: t('notify.testBody'), kind: 'test' }]);
    toast(ok ? t('notify.testSent') : t('notify.testFail', { e: 'local' })); return ok;
  }
  try {
    if (pushStatus() !== 'on') { const r = await enablePush(); if (r !== 'on') { renderNotify(r); return false; } }
    await api('/push-test', { deviceId: S.deviceId, msg: { title: t('notify.testTitle', { name: N() }), body: t('notify.testBody') } });
    toast(t('notify.testSent')); return true;
  } catch (e) {
    const gone = e.body && (e.body.status === 404 || e.body.status === 410 || e.body.error === 'no-subscription');
    if (retry && gone) { await syncPush(true); if (S.push.ok) return sendTestPush(false); } toast(t('notify.testFail', { e: (e.body && (e.body.error || e.body.status)) || e.message })); return false; }
}
function pickPushVar(g) {
  const n = ((tv('games.' + g + '.warn') || []).length) || 1;
  return Math.random() * n | 0;
}
function pushLine(g, kind, i, v) {
  const arr = tv('games.' + g + '.' + kind) || [];
  const row = arr[i] || arr[0] || {};
  return { title: fmt(row.title || '', v), body: fmt(row.body || '', v) };
}
/* Промежуточные пуши: «осталось 5 / 2 мин» и половина для длинных сессий.
   Совпадают с предупреждением (warnMin) — не дублируем: финальный пред-конец всегда миссия. */
function interimCheckpoints(minutes, warnMin) {
  const warnLeft = Math.min(Number(warnMin) || 2, Math.max(0, minutes - 0.25));
  const out = [];
  const add = (leftMin, key) => {
    if (!(leftMin > warnLeft + 0.35 && leftMin < minutes - 0.2)) return;
    if (out.some(x => Math.abs(x.leftMin - leftMin) < 1.2)) return;
    out.push({ leftMin, key });
  };
  if (minutes >= 20) add(minutes / 2, 'half');
  add(5, 'left5');
  add(2, 'left2');
  if (!out.length && minutes <= 5) {
    const midLeft = (minutes + warnLeft) / 2;
    if (midLeft <= 1.75) add(midLeft, 'left1');
    else if (midLeft <= 2.4) add(midLeft, 'left2');
  }
  out.sort((a, b) => b.leftMin - a.leftMin);
  return out;
}
function tickLine(key, i, v) {
  const arr = tv('push.' + key) || [];
  const row = arr[i % Math.max(arr.length, 1)] || arr[0] || {};
  return { title: fmt(row.title || '', v), body: fmt(row.body || '', v) };
}
/* Тексты пушей фиксируются в момент запуска сессии (имя питомца + выбранная игра + вариант), чтобы сервер отправил именно их. */
function pushTexts() {
  const a = S.active, g = (a && a.game) || (a && (a.game = pickGame())) || 'feed', v = { name: N() };
  if (a && a.pushVar == null) a.pushVar = pickPushVar(g);
  const i = (a && a.pushVar) || 0;
  const out = { warn: pushLine(g, 'warn', i, v), end: pushLine(g, 'end', i, v) };
  if (a && S.settings.interimPush !== false) {
    const speed = SPEED || 1;
    out.ticks = interimCheckpoints(a.minutes, a.warnMin).map(c => {
      const n = Math.max(1, Math.round(c.leftMin));
      const msg = tickLine(c.key, i, Object.assign({ n }, v));
      return { at: a.end - c.leftMin * 60000 / speed, kind: c.key, title: msg.title, body: msg.body };
    });
  } else if (a) out.ticks = [];
  return out;
}
let schedTimer = null;
async function scheduleServer(tries = 0) {
  const a = S.active; if (!a) return;
  clearTimeout(schedTimer);
  try {
    const texts = pushTexts();
    if (IS_NATIVE) nativeSchedule(a, texts);
    if (texts.ticks) texts.ticks = texts.ticks.map(tk => Object.assign({}, tk, { at: tk.at + serverOffset }));
    const r = await api('/session', Object.assign({ deviceId: S.deviceId, sid: a.id, startAt: a.start + serverOffset, warnAt: a.warnAt + serverOffset, endAt: a.end + serverOffset, minutes: a.minutes, meta: { ctx: a.ctx, test: !!a.test } }, texts));
    if (S.active && S.active.id === a.id) { S.active.server = (r.subscribed || (IS_NATIVE && pushStatus() === 'on')) ? 'push' : 'nopush'; save(); }
    if (!IS_NATIVE && !r.subscribed && pushStatus() === 'on' && tries < 2) { syncPush(true).then(() => { if (S.push.ok && S.active && S.active.id === a.id) scheduleServer(tries + 1); }); }
  } catch (e) {
    if (S.active && S.active.id === a.id) { S.active.server = 'error'; save(); if (tries < 6 && Date.now() < a.end) schedTimer = setTimeout(() => scheduleServer(tries + 1), [3, 8, 15, 30, 30, 60][tries] * 1000); }
  }
  renderSessionBits();
}
function nativeSchedule(a, texts) {
  if (pushStatus() !== 'on') return;
  const items = (texts.ticks || []).map(tk => ({ at: tk.at, title: tk.title, body: tk.body, kind: tk.kind }));
  if (a.warnAt && texts.warn) items.push({ at: a.warnAt, title: texts.warn.title, body: texts.warn.body, kind: 'warn' });
  if (texts.end) items.push({ at: a.end, title: texts.end.title, body: texts.end.body, kind: 'end' });
  CapNative.schedule(items.sort((x, y) => x.at - y.at)).then(ok => { if (ok && S.active && S.active.id === a.id) { S.active.server = 'push'; save(); renderSessionBits(); } });
}
function cancelServer(sid, reason) { if (IS_NATIVE && window.CapNative) CapNative.cancelAll(); if (!sid) return; api('/session/cancel', { deviceId: S.deviceId, sid, reason }).catch(() => {}); }
/* Восстановление при открытии: localStorage + сервер */
async function restoreFromServer() {
  try {
    const r = await api('/session?deviceId=' + encodeURIComponent(S.deviceId), null, 60000);
    const js = r.session, now = Date.now();
    if (!S.active && js && !js.cancelled && js.endAt - serverOffset + 30 * 60000 > now && !S.sessions.some(x => x.id === js.sid)) {
      // локальные данные потерялись, а сессия на сервере есть — восстанавливаем
      S.active = { id: js.sid, start: js.startAt - serverOffset, end: js.endAt - serverOffset, warnAt: js.warnAt ? js.warnAt - serverOffset : null, minutes: js.minutes || Math.round((js.endAt - js.startAt) / 60000), warnMin: 2, ctx: (js.meta && js.meta.ctx) || S.settings.ctx, test: !!(js.meta && js.meta.test), parentIdx: S.settings.parentIdx, phase: 'play', server: r.subscribed ? 'push' : 'nopush', restored: true };
      save(); route();
    } else if (S.active && S.active.phase !== 'ready' && (!js || js.sid !== S.active.id || js.cancelled) && now < S.active.end) {
      scheduleServer(); // сервер забыл сессию (перезапуск) — планируем заново
    } else if (S.active && js && js.sid === S.active.id) {
      S.active.server = r.subscribed ? 'push' : 'nopush'; save(); renderSessionBits();
    }
  } catch (e) { if (S.active && !S.active.server) { S.active.server = 'error'; save(); renderSessionBits(); } }
}

/* ================= Главный экран: сон в домике ================= */
let homePet, playPet, waitPet, remindPet, missionPet, handPet, resPet;
function nextReward() { const sorted = [...S.rewards].sort((a, b) => a.cost - b.cost); return sorted.find(r => r.cost > S.stars) || sorted[sorted.length - 1]; }
function renderDurRings() {
  const st = S.settings, rings = $('#dur-rings'); if (!rings) return;
  const custom = isCustomMinutes(st.minutes);
  rings.innerHTML = '';
  [10, 15, 20, 'c'].forEach(m => {
    const b = document.createElement('button'); const sel = m === 'c' ? custom : st.minutes === m;
    b.className = 'ring-btn dur' + (sel ? ' sel' : ''); b.dataset.min = m; b.type = 'button';
    const p = m === 'c' ? (custom ? Math.min(1, st.minutes / 120) : 0) : m / 20;
    b.innerHTML = `<svg class="ring" viewBox="0 0 84 84"><circle class="ring-bg" cx="42" cy="42" r="39"/><circle class="ring-fg" cx="42" cy="42" r="39"/></svg><span class="ring-num">${m === 'c' ? (custom ? st.minutes : '•••') : m}</span><span class="ring-unit">${m === 'c' && !custom ? t('home.custom') : t('common.minShort')}</span>`;
    b.style.setProperty('--p', p);
    b.onclick = () => { SFX.click(); if (m === 'c') { if (!custom) st.minutes = lastCustomMinutes(); st.customMinutes = st.minutes; } else st.minutes = m; save(); renderDurRings(); renderGiveSheet(); };
    rings.appendChild(b);
  });
  const cd = $('#custom-dur'); if (cd) cd.classList.toggle('hidden', !custom);
  const dv = $('#dur-val'); if (dv) dv.textContent = st.minutes;
}
function renderCtxChips() {
  const st = S.settings, cc = $('#ctx-chips'); if (!cc) return;
  cc.innerHTML = '';
  [['home', '🏠'], ['restaurant', '🍽️'], ['guests', '🎈'], ['travel', '🚗']].forEach(([k, ico]) => {
    const b = document.createElement('button'); b.type = 'button';
    b.className = 'chip' + (st.ctx === k ? ' sel' : ''); b.textContent = `${ico} ${t('ctx.' + k)}`; b.dataset.ctx = k;
    b.onclick = () => { st.ctx = k; save(); SFX.click(); renderCtxChips(); };
    cc.appendChild(b);
  });
}
let customDraft = 25;
function givePickerOpen() {
  const el = $('#give-custom');
  return !!(el && !el.classList.contains('hidden'));
}
function paintGiveHold() {
  const ht = $('#btn-start .hold-text');
  if (ht) ht.textContent = t('home.give', { n: S.settings.minutes });
}
function setCustomDraft(n, { persist } = { persist: true }) {
  customDraft = clampMinutes(n);
  const v = $('#give-custom-val'); if (v) v.textContent = customDraft;
  $$('#give-custom-chips button').forEach(b => b.classList.toggle('sel', Number(b.dataset.min) === customDraft));
  if (persist) {
    S.settings.customMinutes = customDraft;
    S.settings.minutes = customDraft;
    save();
    renderGiveSheet({ keepPicker: true });
    renderDurRings();
  }
}
function renderCustomChips() {
  const box = $('#give-custom-chips'); if (!box) return;
  box.innerHTML = '';
  CUSTOM_CHIPS.forEach(m => {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.min = String(m);
    b.textContent = t('common.min', { n: m });
    b.onclick = () => { SFX.click(); setCustomDraft(m); };
    box.appendChild(b);
  });
  setCustomDraft(customDraft, { persist: false });
}
function showCustomPicker(on) {
  const el = $('#give-custom'); if (!el) return;
  el.classList.toggle('hidden', !on);
  const tile = $('#give-mins .give-custom-tile');
  if (tile) tile.classList.toggle('picking', !!on);
  if (on) { renderCustomChips(); }
}
function applyCustomMinutes() {
  setCustomDraft(customDraft);
  showCustomPicker(false);
  renderGiveSheet();
  renderDurRings();
  SFX.pop();
}
function renderGiveSheet(opts = {}) {
  const st = S.settings, host = $('#give-mins'); if (!host) return;
  const keepPicker = !!opts.keepPicker || givePickerOpen();
  const customSel = isCustomMinutes(st.minutes);
  host.innerHTML = MINUTES_PRESETS.map(m => `<button type="button" class="give-min${st.minutes === m ? ' sel' : ''}" data-min="${m}"><b>${m}</b><span>${t('common.minShort')}</span></button>`).join('')
    + `<button type="button" class="give-min give-custom-tile${customSel ? ' sel' : ''}" data-min="c"><b>${customSel ? st.minutes : t('home.custom')}</b><span>${customSel ? t('common.minShort') : ''}</span></button>`;
  $$('#give-mins .give-min').forEach(b => b.onclick = () => {
    if (b.dataset.min === 'c') {
      customDraft = lastCustomMinutes();
      st.customMinutes = customDraft;
      st.minutes = customDraft;
      save();
      showCustomPicker(true);
      renderGiveSheet({ keepPicker: true });
      renderDurRings();
      setCustomDraft(customDraft, { persist: false });
      SFX.click();
      return;
    }
    st.minutes = Number(b.dataset.min);
    save();
    showCustomPicker(false);
    renderGiveSheet();
    renderDurRings();
    SFX.click();
  });
  const tile = $('#give-mins .give-custom-tile');
  if (tile) tile.classList.toggle('picking', keepPicker);
  paintGiveHold();
}
function openGiveSheet() { SFX.click(); showCustomPicker(false); renderGiveSheet(); $('#sheet-give').classList.remove('hidden'); }
function closeGiveSheet() { showCustomPicker(false); const el = $('#sheet-give'); if (el) el.classList.add('hidden'); }
function dismissHow() {
  S.seenHow = true; save();
  const how = $('#how-modal'); if (how) how.classList.add('hidden');
  refreshPushUi();
}
function renderHome() {
  $('#home-stars').textContent = S.stars; $('#home-name').textContent = N();
  $('#house').classList.toggle('scene-look', !!(S.pet && S.pet.scene));
  if (typeof houseApplyAll === 'function') houseApplyAll();
  const how = $('#how-modal'); if (how) how.classList.toggle('hidden', !!S.seenHow);
  refreshPushUi();
  if (homePet && homePet.moodName !== 'rest') homePet.mood('sleep');
}
function refreshPushUi() {
  const el = $('#push-nudge'); if (!el) return;
  const s = pushStatus();
  const show = !!S.seenHow && !S.seenPushPrompt && s !== 'on';
  el.classList.toggle('hidden', !show);
  if (!show) return;
  const key = { off: 'home.pushNudge', install: 'home.pushInstall', denied: 'home.pushDenied', unsupported: 'home.pushNudge' }[s] || 'home.pushNudge';
  const tx = $('#push-nudge-t'); if (tx) tx.textContent = t(key);
}
function homeTap() { if (homePet.moodName === 'sleep') { homePet.play('wiggle'); homePet.say(t('home.tapSleep'), false, 2200); } }

/* ================= Сессия ================= */
let tickT = null;
function startSession(opts = {}) {
  const st = S.settings, now = Date.now();
  const test = !!opts.test;
  const minutes = test ? 2 : clampMinutes(st.minutes), warnMin = test ? 1 : Math.min(st.warnMin || 2, Math.max(1, minutes - 1));
  const dur = minutes * 60000 / SPEED;
  S.active = { id: 's' + uid() + uid(), start: now, end: now + dur, warnAt: now + dur - warnMin * 60000 / SPEED, minutes, warnMin, ctx: st.ctx, test, parentIdx: st.parentIdx, phase: 'play', stage: 'greet', greeted: false, server: null, game: pickGame(), gameDone: false }; S.active.pushVar = pickPushVar(S.active.game);
  S.seenHow = true; closeGiveSheet(); const how = $('#how-modal'); if (how) how.classList.add('hidden'); save(); unlockAudio();
  scheduleServer();
  openPlay(true);
}
function startTick() { clearInterval(tickT); tickT = setInterval(tick, 500); tick(); }
function tick() {
  const a = S.active; if (!a) { clearInterval(tickT); return; }
  const now = Date.now();
  renderSessionBits();
  if (a.phase === 'play' && a.warnAt && now >= a.warnAt && now < a.end) { a.phase = 'remind'; save(); if (document.visibilityState === 'visible') openRemind(true); }
  if ((a.phase === 'play' || a.phase === 'remind') && now >= a.end) { a.phase = 'mission'; a.endedAt = a.end; save(); if (document.visibilityState === 'visible') openMission(true); }
}
function renderSessionBits() {
  const a = S.active; if (!a) return; const now = Date.now();
  const left = Math.max(0, a.end - now) * (SPEED > 1 ? SPEED : 1);
  const el = $('#play-left'); if (el) el.textContent = mmss(left);
  const ring = $('#wait-ring-fg');
  if (ring) {
    const total = Math.max(1, a.end - a.start);
    const p = Math.max(0, Math.min(1, (a.end - now) / total));
    const c = 2 * Math.PI * 100;
    ring.style.strokeDasharray = c.toFixed(2);
    ring.style.strokeDashoffset = (c * (1 - p)).toFixed(2);
  }
  const rl = $('#remind-left'); if (rl) rl.textContent = mmss(left);
  ['#arc-left', '#game-left', '#mk-session-left'].forEach(q => { const e = $(q); if (e) e.textContent = mmss(left); });
  const pp = $('#play-push');
  if (pp) {
    const s = a.server, ps = pushStatus();
    const key = s === 'error' ? 'play.pushErr' : (s == null ? 'play.pushWait' : (s === 'push' && ps === 'on' ? 'play.pushOn' : 'play.pushOff'));
    pp.textContent = t(key); pp.className = 'push-chip ' + (key === 'play.pushOn' ? 'ok' : key === 'play.pushWait' ? '' : 'warn');
  }
  if ($('#scr-parent').classList.contains('active')) renderParentSession();
}
/* Куда вести при открытии приложения или нажатии на уведомление */
function route(go) {
  const a = S.active;
  if (!S.onboarded || !S.pet) { show(needsInstall() && !sessionStorage.getItem('capy-skip-install') ? 'scr-install' : 'scr-welcome'); return; }
  if (!a) { show('scr-home'); return; }
  const now = Date.now();
  startTick();
  if (a.phase === 'ready') return openHandover();
  if (go === 'mission' || a.phase === 'mission' || now >= a.end) { if (a.phase !== 'mission') { a.phase = 'mission'; if (now >= a.end) a.endedAt = a.endedAt || a.end; save(); } return openMission(false); }
  if (a.warnAt && now >= a.warnAt) { const fresh = a.phase !== 'remind'; a.phase = 'remind'; save(); return openRemind(fresh); }
  openPlay(false);
}
function playStage() { const el = $('#scr-play'); return (el && el.dataset.stage) || 'wait'; }
function showPlayStage(stage) {
  const root = $('#scr-play'); if (root) root.dataset.stage = stage;
  ['greet', 'hint', 'wait'].forEach(s => { const el = $('#play-' + s); if (el) el.classList.toggle('hidden', s !== stage); });
}
let greetT = 0, hintT = 0, greetGiggle = false;
const ritualMs = () => SPEED > 1 ? 800 : 2200; // v0.8: выбор «играть с Капибарой / YouTube» появляется почти сразу
const hintAutoMs = () => SPEED > 1 ? 1600 : 8000;
function clearPlayTimers() { clearTimeout(greetT); clearTimeout(hintT); }
function openPlay(fresh) {
  const a = S.active; if (!a) return show('scr-home');
  if (!fresh && a.stage === 'arcade') return openArcade();
  show('scr-play'); renderSessionBits(); startTick();
  if (fresh && !a.greeted) openGreet(a);
  else openWait();
}
function openGreet(a) {
  clearPlayTimers(); greetGiggle = false;
  showPlayStage('greet');
  playPet.refresh(); playPet.mood('wake'); SFX.soft();
  const line = t('play.greet', { n: a.minutes });
  const bubble = $('#greet-bubble'); bubble.textContent = line; bubble.classList.add('show');
  $('#stroke-hint').classList.add('hidden'); $('#stroke-hand').classList.add('hidden'); $('#play-choice').classList.add('hidden');
  setTimeout(() => {
    if (!S.active || S.active.id !== a.id || playStage() !== 'greet') return;
    playPet.mood('joy'); SFX.boing(); speak(t('play.greetVoice'), { clips: ['greetVoice'] });
    $('#stroke-hint').classList.remove('hidden'); $('#stroke-hand').classList.remove('hidden');
  }, SPEED > 1 ? 200 : 900);
  greetT = setTimeout(() => {
    if (!S.active || S.active.id !== a.id || playStage() !== 'greet') return;
    $('#play-choice').classList.remove('hidden');
  }, ritualMs());
}
function onGreetPet() {
  if (playStage() !== 'greet' || !S.active) return;
  playPet.play('squish', 480); playPet.hearts(); SFX.giggle();
  if (!greetGiggle) { greetGiggle = true; setTimeout(() => { if (playStage() === 'greet') speak(t('play.giggle'), { clips: ['giggle'] }); }, SPEED > 1 ? 50 : 1600); }
  if ($('#play-choice').classList.contains('hidden') && ritualMs() > 2000) {
    clearTimeout(greetT);
    greetT = setTimeout(() => { if (playStage() === 'greet') $('#play-choice').classList.remove('hidden'); }, SPEED > 1 ? 200 : 2500);
  }
}
function goPlayHint() {
  const a = S.active; if (!a) return;
  a.greeted = true; a.stage = 'hint'; save();
  clearPlayTimers(); showPlayStage('hint');
  $('#hint-title').textContent = t('play.hintVoice');
  SFX.soft(); speak(t('play.hintVoice'), { clips: ['hintVoice'] });
  hintT = setTimeout(() => { if (S.active && playStage() === 'hint') openWait(); }, hintAutoMs());
}
function openWait() {
  const a = S.active; if (!a) return show('scr-home');
  a.greeted = true; a.stage = 'wait'; save();
  clearPlayTimers(); showPlayStage('wait');
  waitPet.refresh(); waitPet.mood('wait');
  $('#wait-title').textContent = t('play.wait');
  $('#wait-text').textContent = a.test ? t('play.waitTest') : '';
  renderSessionBits(); startTick();
}
function tryOpenApp(scheme, httpsUrl) {
  let left = false;
  const hide = () => { if (document.visibilityState === 'hidden') left = true; };
  document.addEventListener('visibilitychange', hide);
  try { location.href = scheme; } catch (e) {}
  setTimeout(() => {
    document.removeEventListener('visibilitychange', hide);
    if (!left) { const a = document.createElement('a'); a.href = httpsUrl; a.target = '_blank'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); }
  }, 650);
}
function openRemind(fresh) { clearPlayTimers();
  if (typeof mkAbort === 'function') mkAbort();
  if (typeof stopArcadeGame === 'function') stopArcadeGame();
  show('scr-remind'); remindPet.refresh(); remindPet.mood('remind');
  const g = (S.active && S.active.game) || (S.active && (S.active.game = pickGame())) || 'feed', rt = t(`games.${g}.remind`, { name: N() });
  $('#remind-title').textContent = t('remind.title'); $('#remind-text').textContent = rt; $('#remind-ico').textContent = gameMeta(g).ico;
  renderSessionBits(); startTick();
  if (fresh) { SFX.chime(); speak(t('remind.title') + ' ' + rt, { clips: ['remind-' + g] }); }
}
function childReady() {
  const a = S.active; if (!a) return;
  a.phase = 'ready'; a.readyAt = Date.now(); save();
  if (Date.now() < a.end) cancelServer(a.id, 'ready-early');
  SFX.boing(); openHandover(true);
}
function openHandover(fresh) {
  const a = S.active; if (!a) return show('scr-home');
  show('scr-handover'); handPet.refresh(); handPet.mood('sleep');
  const par = S.settings.parents[a.parentIdx] || S.settings.parents[0];
  $('#hand-parent').textContent = par.emoji;
  $('#handover-text').textContent = t('handover.text', { to: par.dat });
  $('#handover-mission').textContent = a.game ? t(`games.${a.game}.doneLine`, { name: N() }) : '';
  if (fresh) speak(t('handover.text', { to: par.dat }), { clips: ['handover-' + voiceToKey(par.dat)] });
}
function endNow() { // взрослый заканчивает раньше: сразу к заданию
  const a = S.active; if (!a) return;
  a.endedAt = Date.now(); a.parentEnded = true; a.phase = 'mission'; save();
  cancelServer(a.id, 'parent-ended');
  openMission(true);
}
function cancelSession() {
  const a = S.active; if (!a) return;
  cancelServer(a.id, 'cancelled'); S.active = null; save(); clearInterval(tickT);
  toast(t('toast.cancelled')); show('scr-home');
}
function confirmReturn() {
  const a = S.active; if (!a) return;
  const now = Date.now();
  const grace = S.settings.graceSec * 1000 / SPEED;
  const onTime = now <= a.end + grace;
  const rec = {
    id: a.id, date: todayKey(new Date(a.start)), start: new Date(a.start).toISOString(), minutes: a.minutes,
    actualMin: Math.round((now - a.start) * SPEED / 600) / 100, endAt: new Date(a.end).toISOString(), handedAt: new Date(now).toISOString(),
    delaySec: Math.max(0, Math.round((now - a.end) * SPEED / 1000)), onTime, early: !!a.early, parentEnded: !!a.parentEnded, star: true,
    ctx: a.ctx, test: !!a.test, mission: a.game || null, missionCat: a.game || null, missionText: a.game ? t(`games.${a.game}.title`, { name: N() }) : '', game: a.game || null,
    tantrum: null, missionDone: !!a.gameDone, notes: '', phase: S.settings.mode,
  };
  S.sessions.push(rec); S.stars++; S.starsEarned++;
  cancelServer(a.id, 'returned');
  S.active = null; save(); clearInterval(tickT);
  openResult(rec);
}
let resRec = null;
function openResult(rec) {
  resRec = rec; show('scr-result'); resPet.refresh(); resPet.mood('thanks');
  const star = $('#big-star'); star.className = 'big-star'; void star.offsetWidth; star.classList.add('fly'); SFX.chime(); confetti();
  $('#result-title').textContent = t('result.thanks');
  const next = S.rewards.filter(r => r.cost > S.stars).sort((a, b) => a.cost - b.cost)[0];
  const can = S.rewards.filter(r => r.cost <= S.stars).sort((a, b) => b.cost - a.cost)[0];
  $('#result-sub').textContent = can ? t('result.canGet', { stars: S.stars, title: rTitle(can), icon: can.icon }) : next ? t('result.toNext', { stars: S.stars, left: next.cost - S.stars, title: rTitle(next), icon: next.icon }) : t('result.stars', { stars: S.stars });
  speak(t('result.thanksVoice'), { clips: ['thanksVoice'] });
  scale($('#res-tantrum'), 0, 5, null, v => { resRec.tantrum = v; });
  $('#res-notes').value = '';
}
function saveResult() {
  const r = S.sessions.find(x => x.id === resRec.id);
  if (r) {
    r.tantrum = resRec.tantrum; r.notes = $('#res-notes').value.trim();
  }
  save(); show('scr-home');
  homePet.mood('rest'); setTimeout(() => homePet.say(t('home.resting'), false, 2400), 200);
}

/* ================= Онбординг: ребёнок и уведомления ================= */
function renderSetup() {
  seg($('#setup-age'), S.settings.age, v => { S.settings.age = Number(v); save(); });
  seg($('#setup-gender'), S.settings.gender, v => { S.settings.gender = v; applyTheme(); save(); });
  renderOnbDots();
}
function renderWhom() {
  const box = $('#setup-parents'); box.innerHTML = '';
  S.settings.parents.forEach((p, i) => { const b = document.createElement('button'); b.className = 'whom-btn' + (S.settings.parentIdx === i ? ' sel' : ''); b.innerHTML = '<i></i><span></span>'; $('i', b).textContent = p.emoji; $('span', b).textContent = p.dat; b.onclick = () => { S.settings.parentIdx = i; save(); SFX.click(); renderWhom(); }; box.appendChild(b); });
  renderOnbDots();
}
/* Индикаторы онбординга: 3 подписанных шага для своей игрушки (Кадр · Лицо · Волшебство) и 4 точки «Имя · Ребёнок · Телефон · Уведомления» */
let onbNotify = false;
function renderOnbSteps() {
  const names = tv('onb.steps') || [];
  $$('.onb-steps').forEach(el => {
    const cur = Number(el.dataset.step); el.hidden = eyesRemake && el.closest('#scr-eyes');
    el.innerHTML = names.map((n, i) => `<span class="os ${i + 1 < cur ? 'done' : i + 1 === cur ? 'cur' : ''}"><i>${i + 1 < cur ? '✓' : i + 1}</i><b>${n}</b></span>`).join('<u></u>');
  });
}
function renderOnbDots() {
  const names = tv('onb.dots') || [];
  $$('.onb-dots').forEach(el => {
    el.hidden = S.onboarded && !onbNotify; if (el.hidden) return;
    const cur = Number(el.dataset.dot);
    el.innerHTML = names.map((n, i) => `<span class="od ${i + 1 < cur ? 'done' : i + 1 === cur ? 'cur' : ''}"><i></i><b>${n}</b></span>`).join('');
  });
}
/* Анимация «как это работает»: 4 шага по кругу */
let howT = 0, howI = -1;
function howStep(i, pause) {
  const st = $('#how-stage'); if (!st) return; howI = ((i % 4) + 4) % 4; st.dataset.step = howI;
  $$('.how-slide', st).forEach((el, k) => el.classList.toggle('on', k === howI));
  $$('#how-list li').forEach((el, k) => { el.classList.toggle('on', k === howI); el.classList.toggle('past', k < howI); });
  if (pause) clearInterval(howT);
}
function howStart() { howStop(); howStep(0); howT = setInterval(() => { if (!$('#scr-how').classList.contains('active')) return howStop(); howStep(howI + 1); }, 3800); }
function howStop() { clearInterval(howT); howT = 0; }
let notifyNext = 'scr-home', notifyBack = 'scr-home';
function openNotify(next = 'scr-home', back = next) { notifyNext = next; notifyBack = back; show('scr-notify'); }
function renderNotify(state) {
  const s = state || pushStatus();
  $('#notify-demo-title').textContent = t('notify.demoTitle', { name: N() }); $('#notify-demo-body').textContent = t('notify.demoBody');
  const txt = { on: t('notify.on'), off: t('notify.off'), denied: t('notify.denied'), unsupported: t('notify.unsupported'), install: t('notify.install'), working: t('notify.working') }[s] || s;
  const st = $('#notify-status'); st.textContent = txt; st.className = 'notify-status ' + s;
  $('#btn-notify-enable').classList.toggle('hidden', s === 'on' || s === 'install' || s === 'unsupported' || s === 'denied');
  $('#btn-notify-test').classList.toggle('hidden', s !== 'on');
  $('#btn-notify-install').classList.toggle('hidden', !(s === 'install' || (s === 'unsupported' && IS_IOS)));
  $('#btn-notify-next').textContent = s === 'on' ? t('notify.next') : t('notify.later');
  $('#btn-notify-next').classList.toggle('primary-link', s === 'on');
}
function finishOnboarding() { S.onboarded = true; day().phase = S.settings.mode; save(); }

/* ================= Родительская часть ================= */
function renderParent() { renderParentSession(); renderParentPush(); renderQuick(); renderPhotoEntry(); }
function renderParentSession() {
  const box = $('#parent-session'), a = S.active;
  if (!a) {
    box.innerHTML = `<div class="row between"><span class="lbl"><i class="ic">${ICON.moon}</i><span></span></span></div><button class="btn primary" id="btn-p-start"></button>`;
    $('span span', box).textContent = t('parent.noSession', { name: N() }); const b = $('#btn-p-start', box); b.textContent = t('parent.start'); b.onclick = () => show('scr-home');
    return;
  }
  const left = mmss(Math.max(0, a.end - Date.now()) * SPEED);
  const label = a.phase === 'ready' ? t('parent.ready') : Date.now() >= a.end ? t('parent.ending') : t(a.test ? 'parent.activeTest' : 'parent.active', { left });
  if (box.dataset.sig === a.id + a.phase + label) return; box.dataset.sig = a.id + a.phase + label;
  box.innerHTML = `<div class="row between"><span class="lbl"><i class="ic">${ICON.clock}</i><span class="p-label"></span></span></div><div class="row gap wrap"></div>`;
  $('.p-label', box).textContent = label;
  const row = $('.row.gap', box);
  const add = (txt, cls, fn) => { const b = document.createElement('button'); b.className = 'btn ' + cls; b.textContent = txt; b.onclick = fn; row.appendChild(b); };
  if (a.phase === 'ready') add(t('parent.confirmReturn'), 'primary', () => openHandover());
  else add(t('parent.endNow'), 'primary', () => endNow());
  add(t('parent.cancel'), 'danger', () => gate(t('parent.cancelGate'), cancelSession));
}
function renderParentPush() {
  const s = pushStatus();
  $('#parent-push-badge').textContent = s === 'on' ? t('parent.badgeOn') : t('parent.badgeOff'); $('#parent-push-badge').className = 'badge ' + (s === 'on' ? 'ok' : 'off');
  $('#parent-push-text').textContent = { on: t('notify.on'), off: t('notify.off'), denied: t('notify.denied'), unsupported: t('notify.unsupported'), install: t('notify.install') }[s];
  const b = $('#btn-parent-push');
  b.textContent = s === 'install' || s === 'unsupported' ? t('parent.install') : s === 'on' ? t('parent.retry') : t('parent.enable');
  b.classList.toggle('hidden', s === 'denied' || (s === 'unsupported' && !IS_IOS));
  $('#btn-parent-test').classList.toggle('hidden', s !== 'on');
}
function renderQuick() {
  const s = computeStats(), pct = v => v == null ? '—' : Math.round(v * 100) + '%';
  $('#parent-quick').innerHTML = [[S.stars, t('analytics.stars')], [s.n, t('analytics.sessions')], [pct(s.onTime), t('analytics.onTime')], [s.offline, t('analytics.offline')]].map(c => `<div class="stat"><b>${c[0]}</b><span>${c[1]}</span></div>`).join('');
}

/* ================= Копилка и награды ================= */
let jarBack = 'scr-home';
const REWARD_ICONS = ['🎁', '🎲', '📖', '🛝', '🌳', '🍪', '🧸', '🚗', '🍦', '🎨', '🎈', '🧩'];
let rewardFormTarget = null;
let rewardFormPhoto = null;
function clampCost(n) { return Math.max(1, Math.min(99, Number(n) || 1)); }
function fillRewardIco(el, r) {
  if (!el) return;
  el.innerHTML = '';
  const photo = r && r.photo;
  el.classList.toggle('has-photo', !!photo);
  if (photo) {
    const img = document.createElement('img');
    img.src = photo; img.alt = '';
    el.appendChild(img);
  } else {
    el.textContent = (r && r.icon) || '🎁';
  }
}
function paintRewardPreview() {
  fillRewardIco($('#reward-form-preview'), { icon: ($('#reward-form-icon').value || '🎁'), photo: rewardFormPhoto });
  const clear = $('#reward-form-clear-photo'); if (clear) clear.classList.toggle('hidden', !rewardFormPhoto);
  const btn = $('#reward-form-photo-btn'); if (btn) btn.classList.toggle('sel', !!rewardFormPhoto);
  syncRewardChips(rewardFormPhoto ? '' : ($('#reward-form-icon').value || '').trim());
}
function compressRewardPhoto(file) {
  return new Promise((ok, no) => {
    if (!file || !/^image\//.test(file.type || '') && !/\.(jpe?g|png|webp|heic|heif|gif)$/i.test(file.name || '')) return no(new Error('type'));
    const done = (src, w, h) => {
      const size = 256;
      const cv = document.createElement('canvas'); cv.width = cv.height = size;
      const g = cv.getContext('2d');
      const side = Math.min(w, h) || 1;
      const sx = (w - side) / 2, sy = (h - side) / 2;
      g.fillStyle = '#fff'; g.fillRect(0, 0, size, size);
      g.drawImage(src, sx, sy, side, side, 0, 0, size, size);
      if (src.close) try { src.close(); } catch (e) {}
      let q = 0.8, data = cv.toDataURL('image/jpeg', q);
      while (data.length > 140000 && q > 0.45) { q -= 0.1; data = cv.toDataURL('image/jpeg', q); }
      if (!data.startsWith('data:image/jpeg')) return no(new Error('encode'));
      ok(data);
    };
    const fallback = () => {
      const url = URL.createObjectURL(file);
      const im = new Image();
      im.onload = () => { URL.revokeObjectURL(url); done(im, im.naturalWidth || im.width, im.naturalHeight || im.height); };
      im.onerror = () => { URL.revokeObjectURL(url); no(new Error('img')); };
      im.src = url;
    };
    if (typeof createImageBitmap === 'function') {
      const opts = { imageOrientation: 'from-image' };
      Promise.resolve().then(() => createImageBitmap(file, opts)).catch(() => createImageBitmap(file)).then(bmp => {
        done(bmp, bmp.width, bmp.height);
      }).catch(fallback);
    } else fallback();
  });
}
async function onRewardPhotoFile(ev) {
  const input = ev.target;
  const file = input.files && input.files[0];
  input.value = '';
  if (!file) return;
  try {
    rewardFormPhoto = await compressRewardPhoto(file);
    paintRewardPreview();
    SFX.pop();
  } catch (e) { toast(t('jar.photoFail')); }
}
function renderJar() {
  $('#jar-count').textContent = S.stars;
  const js = $('#jar-stars'); js.innerHTML = '';
  const n = Math.min(S.stars, 40);
  for (let i = 0; i < n; i++) { const s = document.createElement('span'); s.innerHTML = ICON.star; const row = Math.floor(i / 5), col = i % 5; s.style.left = (col * 19 + (row % 2) * 9) + '%'; s.style.bottom = row * 24 + 'px'; s.style.animationDelay = i * .04 + 's'; s.style.transform = `rotate(${(i * 37) % 40 - 20}deg)`; js.appendChild(s); }
  const empty = !S.rewards.length;
  $('#rewards-empty').classList.toggle('hidden', !empty);
  $('#btn-add-reward').classList.toggle('hidden', empty);
  const list = $('#rewards-list'); list.innerHTML = ''; list.classList.toggle('hidden', empty);
  [...S.rewards].sort((a, b) => a.cost - b.cost).forEach(r => {
    const el = document.createElement('div'); el.className = 'reward';
    let stars = ''; for (let i = 0; i < Math.min(r.cost, 15); i++) stars += `<i class="ic ${i < S.stars ? '' : 'off'}">${ICON.star}</i>`;
    el.innerHTML = `<div class="reward-ico"></div><div class="reward-main"><div class="reward-title"></div><div class="reward-stars">${stars}<span class="reward-cost">${r.cost}</span></div></div><div class="reward-side"><button type="button" class="reward-pencil"></button></div>`;
    fillRewardIco($('.reward-ico', el), r);
    $('.reward-title', el).textContent = rTitle(r);
    const pen = $('.reward-pencil', el);
    pen.innerHTML = `<i class="ic">${ICON.pencil}</i>`;
    pen.setAttribute('aria-label', t('jar.edit'));
    pen.onclick = ev => { ev.stopPropagation(); gate(t('jar.edit'), () => openRewardForm(r)); };
    if (S.stars >= r.cost) {
      const b = document.createElement('button'); b.className = 'btn primary'; b.textContent = t('jar.get');
      b.onclick = () => gate(t('jar.redeemGate', { title: rTitle(r), cost: r.cost }), () => redeem(r, el));
      $('.reward-side', el).appendChild(b);
    }
    list.appendChild(el);
  });
}
let redeemLock = false;
function redeem(r, cardEl) {
  if (redeemLock || !r) return;
  if (S.stars < r.cost) return;
  if (!S.rewards.some(x => x.id === r.id)) return;
  redeemLock = true;
  const prevStars = S.stars, prevRewards = S.rewards, prevRed = S.redemptions;
  const title = rTitle(r);
  S.stars -= r.cost;
  S.redemptions = prevRed.concat([{ id: r.id, title, icon: r.icon || '🎁', photo: r.photo || null, cost: r.cost, at: new Date().toISOString() }]);
  S.rewards = S.rewards.filter(x => x.id !== r.id);
  if (!save()) {
    S.stars = prevStars; S.rewards = prevRewards; S.redemptions = prevRed;
    redeemLock = false;
    return;
  }
  if (cardEl) {
    cardEl.style.height = cardEl.offsetHeight + 'px';
    cardEl.classList.add('leaving');
    cardEl.style.pointerEvents = 'none';
    $$('button', cardEl).forEach(b => { b.disabled = true; });
  }
  const count = $('#jar-count'); if (count) count.textContent = S.stars;
  confetti(80); SFX.chime(); speak(t('jar.redeemVoice'), { clips: ['redeemVoice'] }); toast(`🎁 ${title}!`);
  setTimeout(() => { renderJar(); redeemLock = false; }, 520);
}
function syncRewardChips(icon) {
  $$('#reward-form-chips button').forEach(b => b.classList.toggle('sel', !!icon && b.textContent === icon));
}
function openRewardForm(r) {
  rewardFormTarget = r || null;
  rewardFormPhoto = (r && r.photo) || null;
  const isNew = !r;
  $('#reward-form-title').textContent = t(isNew ? 'jar.add' : 'jar.edit');
  $('#reward-form-icon').value = r ? (r.icon || '🎁') : '🎁';
  $('#reward-form-icon').setAttribute('aria-label', t('jar.icon'));
  const name = $('#reward-form-name');
  name.value = r ? rTitle(r) : '';
  name.placeholder = t('jar.placeholder');
  const cost = $('#reward-form-cost');
  cost.value = r ? r.cost : 5;
  cost.setAttribute('aria-label', t('jar.cost'));
  $('#reward-form-del').classList.toggle('hidden', isNew);
  const chips = $('#reward-form-chips'); chips.innerHTML = '';
  REWARD_ICONS.forEach(em => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = em;
    b.onclick = () => { rewardFormPhoto = null; $('#reward-form-icon').value = em; paintRewardPreview(); };
    chips.appendChild(b);
  });
  paintRewardPreview();
  const file = $('#reward-form-file'); if (file) file.value = '';
  $('#reward-form').classList.remove('hidden');
  setTimeout(() => name.focus(), 50);
}
function closeRewardForm() {
  $('#reward-form').classList.add('hidden');
  rewardFormTarget = null;
  rewardFormPhoto = null;
  const file = $('#reward-form-file'); if (file) file.value = '';
}
function readRewardForm() {
  const title = $('#reward-form-name').value.trim();
  const icon = ($('#reward-form-icon').value || '🎁').trim() || '🎁';
  const cost = clampCost($('#reward-form-cost').value);
  return { title, icon, cost, photo: rewardFormPhoto || null };
}
function saveRewardForm() {
  const v = readRewardForm();
  if (!v.title) { $('#reward-form-name').focus(); return; }
  let added = null, prev = null;
  if (rewardFormTarget) {
    prev = { title: rewardFormTarget.title, icon: rewardFormTarget.icon, cost: rewardFormTarget.cost, photo: rewardFormTarget.photo, tkey: rewardFormTarget.tkey };
    rewardFormTarget.title = v.title; rewardFormTarget.icon = v.icon; rewardFormTarget.cost = v.cost; delete rewardFormTarget.tkey;
    if (v.photo) rewardFormTarget.photo = v.photo; else delete rewardFormTarget.photo;
  } else {
    added = { id: uid(), icon: v.icon, title: v.title, cost: v.cost };
    if (v.photo) added.photo = v.photo;
    S.rewards.push(added);
  }
  if (!save()) {
    if (prev && rewardFormTarget) {
      rewardFormTarget.title = prev.title; rewardFormTarget.icon = prev.icon; rewardFormTarget.cost = prev.cost;
      if (prev.tkey) rewardFormTarget.tkey = prev.tkey; else delete rewardFormTarget.tkey;
      if (prev.photo) rewardFormTarget.photo = prev.photo; else delete rewardFormTarget.photo;
    } else if (added) S.rewards = S.rewards.filter(r => r !== added);
    return;
  }
  closeRewardForm(); renderJar(); SFX.pop();
}

/* ================= История и аналитика ================= */
let diaryDate = todayKey();
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const f1 = v => v == null ? '—' : (Math.round(v * 10) / 10).toLocaleString(t('meta.locale'));
function computeStats() {
  const ss = S.sessions.filter(s => !s.test);
  const marked = ss.filter(s => s.tantrum != null);
  const days = Object.values(S.days);
  const base = days.filter(d => d.phase === 'baseline'), test = days.filter(d => d.phase !== 'baseline');
  return {
    n: ss.length, onTime: ss.length ? ss.filter(s => s.onTime).length / ss.length : null,
    avgMin: avg(ss.map(s => s.actualMin != null ? s.actualMin : s.minutes).filter(x => x != null)),
    offline: ss.filter(s => s.missionDone).length, stars: S.starsEarned,
    conflicts: marked.filter(s => s.tantrum >= 2).length, marked: marked.length,
    baseReq: avg(base.map(d => d.requests)), testReq: avg(test.map(d => d.requests)),
  };
}
function weekStart(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
function renderDiary() {
  const s = computeStats(), pct = v => v == null ? '—' : Math.round(v * 100) + '%';
  const cells = [
    [s.n, t('analytics.sessions')], [pct(s.onTime), t('analytics.onTime')],
    [s.avgMin == null ? '—' : t('analytics.min', { n: f1(s.avgMin) }), t('analytics.avg')], [s.offline, t('analytics.offline')],
    [s.stars, t('analytics.stars')], [s.marked ? t('analytics.of', { a: s.conflicts, b: s.marked }) : '—', t('analytics.conflicts')],
  ];
  if (s.baseReq != null) cells.push([f1(s.baseReq), t('analytics.baseReq')], [f1(s.testReq), t('analytics.testReq')]);
  $('#stats').innerHTML = '<div class="stat-grid">' + cells.map(c => `<div class="stat"><b>${c[0]}</b><span>${c[1]}</span></div>`).join('') + '</div>';
  // по неделям: столбик = сессии, тёмная часть = вовремя
  const ss = S.sessions.filter(x => !x.test), w0 = weekStart(new Date()), weeks = [];
  for (let i = 5; i >= 0; i--) { const ws = new Date(w0); ws.setDate(ws.getDate() - i * 7); const we = new Date(ws); we.setDate(we.getDate() + 7); const list = ss.filter(x => { const d = new Date(x.start); return d >= ws && d < we; }); weeks.push({ ws, n: list.length, on: list.filter(x => x.onTime).length }); }
  const max = Math.max(1, ...weeks.map(w => w.n));
  $('#weeks').innerHTML = ss.length ? '<div class="weeks">' + weeks.map(w => `<div class="wk"><div class="wk-bar" style="height:${w.n / max * 100}%"><div class="wk-on" style="height:${w.n ? w.on / w.n * 100 : 0}%"></div></div><b>${w.n}</b><span>${t('analytics.week', { d: w.ws.toLocaleDateString(t('meta.locale'), { day: 'numeric', month: 'numeric' }) })}</span></div>`).join('') + '</div>' : `<p class="small-text">${t('analytics.noData')}</p>`;
  // миссии по категориям
  const byCat = {}; GAMES.forEach(g => byCat[g.id] = { n: 0, d: 0 });
  S.sessions.filter(x => byCat[x.missionCat]).forEach(x => { byCat[x.missionCat].n++; if (x.missionDone) byCat[x.missionCat].d++; });
  $('#mission-stats').innerHTML = GAMES.map(g => `<div class="sess-row"><span>${g.ico} ${t('games.' + g.id + '.name')}</span><span>${t('analytics.of', { a: byCat[g.id].d, b: byCat[g.id].n })}</span></div>`).join('');
  // список сессий
  const sl = $('#sessions-list');
  if (!S.sessions.length) sl.innerHTML = `<p class="small-text">${t('diary.noSessions')}</p>`;
  else {
    sl.innerHTML = '';
    [...S.sessions].reverse().slice(0, 40).forEach(x => {
      const row = document.createElement('div'); row.className = 'sess-row';
      const d = new Date(x.start), tm = d.toLocaleString(t('meta.locale'), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
      const gm = GAMES.find(g => g.id === x.mission), ico = gm ? gm.ico : '';
      row.innerHTML = `<span class="sess-main"><b></b><small></small></span><span class="sess-ok"></span>`;
      $('b', row).textContent = `${tm} · ${t('common.min', { n: x.minutes })}${x.test ? ' · ' + t('diary.testMark') : ''}`;
      $('small', row).textContent = `${x.onTime ? '✓ ' + t('diary.onTime') : '⏱ ' + t('diary.late')} · ${t('ctx.' + (x.ctx || 'home'))}${gm ? ' · ' + ico + ' ' + t('games.' + gm.id + '.name') : ''}`;
      $('.sess-ok', row).textContent = x.missionDone ? '✓' : '';
      sl.appendChild(row);
    });
  }
  // дни для сравнения с базовой неделей
  seg($('#mode-seg'), S.settings.mode, v => { S.settings.mode = v; if (v === 'baseline' && !S.settings.baselineStart) S.settings.baselineStart = todayKey(); day(diaryDate).phase = v; save(); renderDiary(); });
  $('#day-date').value = diaryDate;
  const dd = day(diaryDate);
  $$('.stepper').forEach(st => { $('b', st).textContent = dd[st.dataset.k]; const [m, p] = $$('button', st); m.onclick = () => { dd[st.dataset.k] = Math.max(0, dd[st.dataset.k] - 1); save(); renderDiary(); }; p.onclick = () => { dd[st.dataset.k]++; save(); SFX.click(); renderDiary(); }; });
  scale($('#day-int'), 0, 5, dd.maxIntensity, v => { dd.maxIntensity = v; save(); });
  $('#day-notes').value = dd.notes || '';
  $('#day-phase').textContent = t('diary.phase', { phase: t(dd.phase === 'baseline' ? 'diary.phaseBase' : 'diary.phaseTest') });
}
function csv(rows) { return '\ufeff' + rows.map(r => r.map(v => { const s = v == null ? '' : String(v); return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(';')).join('\n'); }
function download(name, text, type = 'text/csv') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
function exportSessions() {
  const rows = [tv('diary.csvS')];
  S.sessions.forEach(s => rows.push([s.date, s.start, s.minutes, s.actualMin, s.ctx, s.test ? 1 : 0, s.handedAt, s.delaySec, s.onTime ? 1 : 0, s.star ? 1 : 0, s.tantrum, s.missionText || s.mission, s.missionCat, s.missionDone == null ? '' : s.missionDone ? 1 : 0, s.play ? t('plays.' + s.play) : '', s.notes]));
  download(`${t('diary.fileS')}-${todayKey()}.csv`, csv(rows));
}
function exportDays() {
  const rows = [tv('diary.csvD')];
  Object.keys(S.days).sort().forEach(k => { const d = S.days[k]; rows.push([k, d.phase, d.requests, d.tantrums, d.maxIntensity, S.sessions.filter(s => s.date === k).length, d.notes]); });
  download(`${t('diary.fileD')}-${todayKey()}.csv`, csv(rows));
}

/* ================= Настройки ================= */
function renderSettings() {
  const st = S.settings;
  $('#set-name').value = N(); $('#set-voice').checked = st.voice; $('#set-sound').checked = st.sound;
  [0, 1, 2].forEach(i => { $(`#p${i}-emoji`).value = st.parents[i].emoji; $(`#p${i}-dat`).value = st.parents[i].dat; });
  $$('#set-whom button').forEach((b, i) => { b.textContent = `${st.parents[i].emoji} ${st.parents[i].dat}`; });
  seg($('#set-whom'), st.parentIdx, v => { st.parentIdx = Number(v); save(); });
  seg($('#set-gender'), st.gender, v => { st.gender = v; applyTheme(); save(); });
  seg($('#set-grace'), st.graceSec, v => { st.graceSec = Number(v); save(); });
  seg($('#set-age'), st.age, v => { st.age = Number(v); save(); });
  seg($('#set-warn'), st.warnMin, v => { st.warnMin = Number(v); save(); });
  const ip = $('#set-interim-push'); if (ip) ip.checked = st.interimPush !== false;
  const lbc = $('#set-lb'); if (lbc) lbc.checked = st.lbShow !== false;
  const lbn = $('#set-lb-name'); if (lbn) lbn.value = st.lbName || '';
  renderDurRings();
  renderCtxChips();
  renderGameToggles();
  renderPhotoEntry();
  const hint = $('#voice-silent-hint');
  if (hint) hint.classList.toggle('hidden', !isiOS());
}

/* ================= Связываем всё ================= */
const onShow = {
  'scr-home': () => renderHome(), 'scr-jar': () => renderJar(),
  'scr-diary': () => renderDiary(), 'scr-settings': () => renderSettings(), 'scr-diag': () => renderDiag(), 'scr-parent': () => renderParent(),
  'scr-setup': () => renderSetup(), 'scr-whom': () => renderWhom(), 'scr-notify': () => { renderNotify(); renderOnbDots(); },
  'scr-how': () => howStart(), 'scr-crop': () => renderOnbSteps(), 'scr-marks': () => renderOnbSteps(), 'scr-magic': () => renderOnbSteps(), 'scr-bg': () => renderOnbSteps(), 'scr-eyes': () => renderOnbSteps(), 'scr-name': () => renderOnbDots(),
  'scr-wardrobe': () => renderWardrobe(),
  'scr-makeover': () => { if (typeof mkSyncUi === 'function') mkSyncUi(); if (S.active) startTick(); },
};
function onSwMessage(e) {
  const d = e.data || {};
  if (d.type === 'open' && S.active) route(d.go || ((d.from === 'warn' || d.from === 'end' || d.kind === 'warn' || d.kind === 'end') ? 'mission' : 'wait'));
  if (d.type === 'push' && S.active && document.visibilityState === 'visible') { if (d.kind === 'warn' && S.active.phase === 'play') { S.active.phase = 'remind'; save(); openRemind(true); } else if (d.kind === 'end') route('mission'); }
}
/* ================= v0.7: «Преврати меня!» — голос → картинка → гардероб → подтверждение взрослого ================= */
const LOOK_FIELDS = ['img', 'headTop', 'eyes', 'eyeR', 'hatX', 'lidColor', 'mouth', 'kind', 'asset', 'restyled', 'scene', '_faceSource', 'over', 'eyesGuess', 'eyesTried'];
const LOOK_MAX = 6, MK_MAX_MS = 10000, MK_MIN_MS = 700, MK_START_MS = 20000;
const MK = { token: 0, text: '', draft: null, mic: null, warm: null, mode: 'outfit', theme: null, draftHouse: null };
let mkPet = null, mkStepT = 0;
function mkState(st) {
  const scr = $('#scr-makeover'); scr.dataset.state = st;
  $$('.mk-only', scr).forEach(el => { el.hidden = !el.dataset.s.split(' ').includes(st); });
  clearInterval(mkStepT);
  if (st === 'loading') {
    const steps = tv(MK.mode === 'house' ? 'makeover.house.steps' : 'makeover.steps') || []; let i = 0; const el = $('#mk-step');
    const put = () => { el.textContent = steps[i % steps.length] || ''; i++; }; put(); mkStepT = setInterval(put, 6000);
    const bar = $('#scr-makeover .magic-bar i'); bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = '';
  }
  if (typeof mkHouseSync === 'function') mkHouseSync(st); // v0.9.25: режим «Домик»
}
function mkChips() {
  if (MK.mode === 'house' && typeof houseChips === 'function') return houseChips();
  const chips = $('#mk-chips'), labels = tv('makeover.chips') || [], texts = tv('makeover.chipTexts') || [];
  chips.innerHTML = '';
  labels.forEach((l, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = l; b.onclick = () => { SFX.click(); mkSetText(texts[i] || l); }; chips.appendChild(b); });
}
function mkHint(txt) { $('#mk-mic-hint').textContent = txt || ''; }
function mkSyncUi() {
  const sn = $('#mk-star-n'); if (sn) sn.textContent = S.stars || 0;
  const go = $('#btn-mk-go'); if (go) go.disabled = false;
  const again = $('#btn-mk-again'); if (again) again.disabled = false;
  const mic = $('#btn-mk-mic');
  if (mic) { mic.disabled = false; mic.classList.remove('off'); mic.setAttribute('aria-disabled', 'false'); }
  const need = $('#mk-need'); if (need) { need.classList.add('hidden'); need.textContent = ''; }
  const type = $('#btn-mk-type'), form = $('#mk-type-form'), chips = $('#mk-chips');
  if (type) type.disabled = false;
  if (form) form.classList.remove('is-off');
  if (chips) chips.classList.remove('is-off');
  const pill = $('#mk-session-pill'); if (pill) pill.classList.toggle('hidden', !S.active);
  if (S.active) renderSessionBits();
}
function mkAbort() { MK.token++; mkStopMic(true); clearInterval(mkStepT); }
function openMakeover(mode) {
  if (!S.pet) return;
  // v0.9.29: в версии из магазинов голос, фото и желание уходят в OpenAI только после согласия взрослого (один раз, за родительским замком)
  if (PGATE_ON && !S.settings.aiConsent) return parentGate(() => { S.settings.aiConsent = Date.now(); save(); openMakeover(mode); }, 'pgate.aiLead');
  MK.token++; MK.text = ''; MK.draft = null; MK.theme = null; MK.draftHouse = null; MK.mode = mode === 'house' ? 'house' : 'outfit';
  mkStopMic(true);
  $('#mk-type-form').classList.add('hidden'); $('#btn-mk-type').classList.remove('hidden'); $('#mk-input').value = '';
  mkState('ask'); mkHint(t('makeover.micHold')); mkChips();
  if (!mkPet) mkPet = new Pet($('#pet-mk-host')); mkPet.refresh(); mkPet.setState('idle');
  show('scr-makeover');
  mkSyncUi();
  if (S.active) startTick();
  if (typeof mkModeSet === 'function') mkModeSet(MK.mode); // v0.9.25: переключатель «Костюм / Домик»
  try { micWarm('open'); } catch (e) { diag('warm-exception', errInfo(e)); }
  const sayK = MK.mode === 'house' ? 'makeover.house.say' : 'makeover.say';
  (MK.mode === 'house' && mkHousePet ? mkHousePet : mkPet).say(t(sayK), false, 3600); // только облачко, без голоса: озвучка мешает микрофону на iPhone
}
function mkLeave() {
  mkAbort(); mkState('ask');
  if (S.active) openArcade();
  else show('scr-home');
}
function mkFail(code, back) {
  MK.token++; mkStopMic(true);
  const known = ['failed', 'limit', 'busy', 'timeout', 'offline', 'off', 'empty', 'tooShort'];
  const map = { 'limit-global': 'limit', 'busy-device': 'busy', 'org-not-verified': 'off', quota: 'off', 'not-configured': 'off', 'too-large': 'failed' };
  const k = map[code] || (known.includes(code) ? code : 'failed');
  if (code === 'refused') { mkState('ask'); mkHint(t('makeover.micHold')); toast(t('makeover.refused')); if (mkPet) mkPet.say(t('makeover.refused'), false, 4200); return; }
  mkState(back || 'ask'); if ((back || 'ask') === 'ask') mkHint(t('makeover.micHold'));
  toast(t('makeover.err.' + k));
}
/* --- Микрофон (v0.9.27): «нажми и держи» ИЛИ «нажми — говори — нажми ещё раз».
   v0.9.26: поток микрофона больше не выбрасывается, если iOS показал окно разрешения; сторож, таймер, автостоп.
   v0.9.27: перед включением микрофона всё приложение замолкает (озвучка, сигналы, Web Audio: на iPhone они дают пустую запись или отказ),
   каждый шаг пишется в журнал диагностики, любая ошибка показывает понятное сообщение и открывает ввод словами. --- */
function mkPickMime() {
  if (!window.MediaRecorder) return null;
  const c = ['audio/mp4', 'audio/mp4;codecs=mp4a.40.2', 'audio/aac', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
  const sup = {}; let pick = '';
  c.forEach(m => { let ok = false; try { ok = MediaRecorder.isTypeSupported(m); } catch (e) {} sup[m] = ok ? 1 : 0; if (ok && !pick) pick = m; });
  diag('mime', { chosen: pick || '(default)', sup });
  return pick;
}
function mkStopTracks(stream) { try { stream && stream.getTracks().forEach(tr => tr.stop()); } catch (e) {} }
function micQuiet() {      // всё приложение замолкает на время записи
  try { stopVoiceAudio(); } catch (e) {}
  try { if ('speechSynthesis' in window) speechSynthesis.cancel(); } catch (e) {}
  try { sfxPool.forEach(a => { try { a.pause(); } catch (e) {} }); } catch (e) {}
  try { if (AC && AC.state === 'running') AC.suspend(); } catch (e) {}
}
function mkStopMic(discard) {
  const m = MK.mic; if (!m) return;
  MK.mic = null; clearTimeout(m.timer); clearTimeout(m.watch); clearInterval(m.tick); m.discard = !!discard;
  diag('stop-mic', { discard: !!discard, rec: m.rec ? m.rec.state : 'none' });
  try { if (m.rec && m.rec.state !== 'inactive') m.rec.stop(); } catch (e) {}
  if (!m.rec || m.rec.state === 'inactive') micDone(m);
  mkMicUi(false);
}
/* любой сбой микрофона: понятное сообщение под кнопкой + всплывающая подсказка + поле для текста — никогда молча */
function mkTypeMode(reasonKey) {
  mkState('ask');
  $('#mk-type-form').classList.remove('hidden'); $('#btn-mk-type').classList.add('hidden');
  const msg = reasonKey ? t('makeover.mic.' + reasonKey) : t('makeover.micHold');
  mkHint(msg); if (reasonKey) { diag('fallback-text', reasonKey); try { toast(msg, 4200); } catch (e) {} }
  setTimeout(() => { try { $('#mk-input').focus(); } catch (e) {} }, 50);
}
function mkMicUi(on) {
  const btn = $('#btn-mk-mic'); if (!btn) return;
  btn.classList.toggle('starting', !!on && !(MK.mic && MK.mic.rec));
  btn.classList.toggle('rec', !!on && !!(MK.mic && MK.mic.rec));
}
function mkRecTime() {
  const m = MK.mic; if (!m || !m.rec) return;
  const s = Math.min(MK_MAX_MS / 1000, Math.floor((performance.now() - m.t0) / 1000));
  mkHint(t(m.tap ? 'makeover.recTap' : 'makeover.recHold', { s: '0:' + String(s).padStart(2, '0') }));
}
const trackInfo = st => { try { return st.getAudioTracks().map(tr => ({ st: tr.readyState, muted: tr.muted, on: tr.enabled, label: String(tr.label || '').slice(0, 24) })); } catch (e) { return 'err'; } };
const errInfo = e => ({ name: (e && e.name) || typeof e, msg: String((e && e.message) || e).slice(0, 120) });
/* v0.9.27: «тёплый» микрофон. getUserMedia на iPhone (особенно с экрана «Домой») отвечает 1–5 секунд, поэтому поток запрашивается
   один раз при открытии экрана превращений и живёт, пока экран открыт: между записями дорожки только выключены (enabled=false),
   повторное нажатие начинает запись сразу. Поток закрывается при выходе с экрана, при сворачивании приложения и через 2 минуты простоя. */
const WARM_IDLE_MS = 120000;
const streamLive = st => { try { const tr = st && st.getAudioTracks(); return !!(tr && tr.length && tr.every(x => x.readyState === 'live')); } catch (e) { return false; } };
function micIdle(stream) { try { stream.getAudioTracks().forEach(tr => { tr.enabled = false; }); } catch (e) {} const w = MK.warm; if (w) { clearTimeout(w.idleT); w.idleT = setTimeout(() => { diag('warm-idle-release'); micRelease(); }, WARM_IDLE_MS); } }
function micActive(stream) { try { stream.getAudioTracks().forEach(tr => { tr.enabled = true; }); } catch (e) {} if (MK.warm) clearTimeout(MK.warm.idleT); }
function micRelease() {
  const w = MK.warm; if (!w) return; MK.warm = null; clearTimeout(w.idleT);
  if (w.stream) { diag('warm-release'); if (!(MK.mic && MK.mic.stream === w.stream)) mkStopTracks(w.stream); }
}
function micWarm(why) {
  if (nativeMic()) return null;       // в приложении поток браузера не нужен
  const w = MK.warm; if (w && (w.pending || streamLive(w.stream))) return w;
  if (w) MK.warm = null;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) return null;
  const rec = MK.warm = { pending: true, stream: null, t0: performance.now(), why, err: null, idleT: 0 };
  diag('warm-start', why);
  try { micQuiet(); } catch (e) {}
  rec.p = navigator.mediaDevices.getUserMedia({ audio: true }).then(stream => {
    rec.ms = Math.round(performance.now() - rec.t0);
    if (MK.warm !== rec) { diag('warm-late-drop', rec.ms + 'ms'); mkStopTracks(stream); return null; }
    rec.pending = false; rec.stream = stream;
    try { stream.getAudioTracks().forEach(tr => { tr.onended = () => { diag('track-ended'); if (MK.warm === rec && !(MK.mic && MK.mic.stream === stream)) MK.warm = null; }; tr.onmute = () => diag('track-mute'); tr.onunmute = () => diag('track-unmute'); }); } catch (e) {}
    diag('warm-ok', { ms: rec.ms, why, tracks: trackInfo(stream) });
    if (!MK.mic) micIdle(stream);          // никто не нажимал — глушим дорожки, пока не понадобятся
    return stream;
  }, err => {
    rec.pending = false; rec.err = err; rec.ms = Math.round(performance.now() - rec.t0);
    if (MK.warm === rec) MK.warm = null;
    diag('warm-error', Object.assign(errInfo(err), { ms: rec.ms, why })); return null;
  });
  return rec;
}
async function mkMicDown(e) {
  const T0 = (e && e.timeStamp > 0 && e.timeStamp <= performance.now()) ? e.timeStamp : performance.now();   // момент касания
  if (e && e.cancelable) e.preventDefault();
  const st = $('#scr-makeover').dataset.state;
  if (MK.mic && !MK.mic.rec && performance.now() - MK.mic.down > 2500) { // микрофон «задумался» дольше 2,5 с — новое нажатие начинает заново
    diag('restart-after-hang', Math.round(performance.now() - MK.mic.down) + 'ms');
    clearTimeout(MK.mic.watch); MK.mic.abandoned = true; MK.mic = null; mkMicUi(false);
    if (MK.warm && MK.warm.pending) { MK.warm = null; }          // зависший запрос бросаем, спросим заново
  }
  if (MK.mic) {                                   // идёт запись или ждём микрофон
    diag('press', { state: st, busy: MK.mic.rec ? 'rec' : 'wait' });
    if (MK.mic.rec && MK.mic.tap && !MK.mic.pressed) mkMicStop();   // второй тап — закончить
    return;
  }
  if (st !== 'ask') { diag('press', { state: st, ignored: 1 }); return; }
  const m = MK.mic = { pressed: true, down: T0, tap: false, chunks: [], total: 0, token: MK.token, starting: true };
  // 1) мгновенная реакция: кнопка «оживает», появляется «Готовлюсь слушать…»
  mkMicUi(true); mkHint(t('makeover.micStarting')); nativeHaptic('light');
  const NAT = nativeMic();          // v0.9.29: в приложении для App Store / Google Play — нативный диктофон
  const tFb = Math.round(performance.now() - T0);
  const tm = { fb: tFb };
  if (!NAT && (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia)) { MK.mic = null; mkMicUi(false); diag('no-getUserMedia', 'standalone=' + isStandalone()); return mkTypeMode('unsupported'); }
  if (!NAT && !window.MediaRecorder) { MK.mic = null; mkMicUi(false); diag('no-MediaRecorder'); return mkTypeMode('unsupported'); }
  const warmHit = !NAT && !!(MK.warm && !MK.warm.pending && streamLive(MK.warm.stream));
  diag('press', { state: st, ptr: e && e.pointerType, fbMs: tFb, warm: warmHit ? 'hit' : (MK.warm && MK.warm.pending ? 'pending' : 'none'), sa: isStandalone() ? 1 : 0, ac: AC ? AC.state : '-', speaking: ('speechSynthesis' in window) ? !!speechSynthesis.speaking : '-' });
  // сторож: если микрофон не включился за MK_START_MS (зависание iOS PWA) — не держим кнопку занятой, предлагаем написать словами
  m.watch = setTimeout(() => {
    if (MK.mic !== m || m.rec) return;
    diag('watchdog', 'microphone did not start in ' + MK_START_MS + 'ms');
    MK.mic = null; m.abandoned = true; mkMicUi(false);
    if (m.token === MK.token) mkTypeMode('slow');
  }, MK_START_MS);
  // 2) поток: готовый «тёплый» или (первый раз / после сбоя) новый запрос
  let stream = null, w = null;
  if (NAT) {                          // нативный диктофон: только разрешение (спрашивается один раз), потока в браузере нет
    micQuiet(); const t1 = performance.now();
    const ok = await NAT.ready(); tm.stream = Math.round(performance.now() - t1);
    clearTimeout(m.watch);
    if (MK.mic !== m || m.token !== MK.token) return;
    if (!ok) { diag('native-mic-denied'); MK.mic = null; mkMicUi(false); return mkTypeMode('denied'); }
    diag('native-mic-ok', { ms: tm.stream });
  } else if (warmHit) { stream = MK.warm.stream; w = MK.warm; micActive(stream); tm.stream = 0; diag('warm-hit', 'reused stream, 0ms'); }
  else {
    micQuiet();                       // всё приложение замолкает до запроса микрофона
    w = micWarm('press'); const t1 = performance.now();
    if (!w) { clearTimeout(m.watch); MK.mic = null; mkMicUi(false); return mkTypeMode('unsupported'); }
    stream = await w.p;
    tm.stream = Math.round(performance.now() - t1);
    clearTimeout(m.watch);
    if (!stream) {
      const err = w.err; diag('gum-error', Object.assign(errInfo(err), { ms: Math.round(performance.now() - T0) }));
      if (MK.mic === m) { MK.mic = null; mkMicUi(false); return mkTypeMode(err && (err.name === 'NotAllowedError' || err.name === 'SecurityError') ? 'denied' : 'fail'); }
      return;
    }
    if (MK.mic !== m || m.token !== MK.token) { diag('stream-kept-idle', 'screen closed or watchdog fired'); if (MK.warm && MK.warm.stream === stream) micIdle(stream); else mkStopTracks(stream); return; }
    micActive(stream);
    diag('gum-ok', { fromPressMs: Math.round(performance.now() - T0), gumMs: w.ms, tracks: trackInfo(stream), pressed: m.pressed });
  }
  clearTimeout(m.watch);
  m.stream = stream; m.warm = !!(MK.warm && MK.warm.stream === stream);
  let rec; const tR = performance.now();
  try { if (NAT) rec = NAT.recorder(); else { const mime = mkPickMime(); rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream); } }
  catch (err) { diag('recorder-error', errInfo(err)); try { rec = new MediaRecorder(stream); } catch (e2) { diag('recorder-error-2', errInfo(e2)); micDone(m); MK.mic = null; mkMicUi(false); return mkTypeMode('fail'); } }
  tm.rec = Math.round(performance.now() - tR);
  m.rec = rec; m.t0 = performance.now(); m.starting = false;
  m.tap = !m.pressed;       // палец уже отпущен (короткий тап или окно разрешения) → пишем до следующего нажатия
  rec.ondataavailable = ev => { const n = ev.data ? ev.data.size : -1; m.total += Math.max(0, n); diag('data', { size: n, type: ev.data && ev.data.type }); if (ev.data && ev.data.size) m.chunks.push(ev.data); };
  rec.onerror = ev => diag('recorder-onerror', errInfo(ev && ev.error));
  rec.onstop = () => {
    micDone(m); clearTimeout(m.timer); clearInterval(m.tick);
    const ms = Math.round(performance.now() - m.t0), type = (rec.mimeType || (m.chunks[0] && m.chunks[0].type) || 'audio/mp4').split(';')[0];
    const blob = new Blob(m.chunks, { type });
    diag('rec-stop', { ms, chunks: m.chunks.length, total: m.total, blob: blob.size, type: rec.mimeType || type, discard: !!m.discard });
    if (m.discard || m.token !== MK.token) return;
    if (ms < MK_MIN_MS) { mkState('ask'); mkHint(t('makeover.micHold')); toast(t('makeover.err.tooShort')); return; }
    if (blob.size < 600) { diag('empty-recording', blob.size); return mkTypeMode('silent'); }   // запись пустая: говорим об этом и даём писать словами
    mkTranscribe(blob, rec.mimeType || type);
  };
  const tS = performance.now();
  try { rec.start(); } catch (err) { diag('start-error', errInfo(err)); micDone(m); MK.mic = null; mkMicUi(false); return mkTypeMode('fail'); }
  tm.start = Math.round(performance.now() - tS); tm.total = Math.round(performance.now() - T0);
  diag('rec-start', Object.assign({ state: rec.state, mime: rec.mimeType, pressed: m.pressed, tap: m.tap, warm: m.warm ? 1 : 0 }, { timingsMs: tm }));
  m.timer = setTimeout(() => { diag('auto-stop', MK_MAX_MS + 'ms'); mkMicStop(); }, MK_MAX_MS);
  m.tick = setInterval(mkMicTick, 250);
  mkState('listening'); mkMicUi(true); mkRecTime();
}
function mkMicTick() { mkRecTime(); }
/* дорожки после записи: «тёплый» поток только глушим, одноразовый — закрываем */
function micDone(m) { try { if (m.warm && MK.warm && MK.warm.stream === m.stream && streamLive(m.stream)) micIdle(m.stream); else mkStopTracks(m.stream); } catch (e) { mkStopTracks(m.stream); } }
function mkMicStop() {
  const m = MK.mic; if (!m || !m.rec) return;
  diag('stop', { ms: Math.round(performance.now() - m.t0), state: m.rec.state });
  MK.mic = null; clearTimeout(m.timer); clearInterval(m.tick);
  try { if (m.rec.state !== 'inactive') m.rec.stop(); } catch (e) { diag('stop-error', errInfo(e)); micDone(m); }
  mkMicUi(false);
  mkState('thinking');
  // страховка: если iOS не прислал событие остановки, не висим на «Слушаю…» вечно
  setTimeout(() => { if ($('#scr-makeover').dataset.state === 'thinking' && !m.sent && m.token === MK.token && !MK.busyUpload) { diag('stop-event-missing', m.rec.state); micDone(m); mkTypeMode('fail'); } }, 6000);
}
function mkMicUp(ev) {
  const m = MK.mic; if (!m) return;
  m.pressed = false; diag('release', { type: ev && ev.type, rec: !!m.rec, tap: m.tap });
  if (!m.rec) return;                       // ещё ждём разрешение/поток — запись начнётся в режиме «нажми ещё раз»
  if (m.tap) return;                        // уже в режиме «нажми ещё раз»
  if (performance.now() - m.t0 < 450) { m.tap = true; mkRecTime(); return; } // короткий тап: пишем до следующего нажатия
  mkMicStop();
}
function blobToDataUrl(b) { return new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(b); }); }
async function mkTranscribe(blob, mime) {
  const tok = MK.token; mkState('thinking'); MK.busyUpload = true;
  try {
    let url = await blobToDataUrl(blob);
    if (!/^data:audio\/[^;]+;(codecs=[^;]+;)?base64,/.test(url)) url = url.replace(/^data:[^,]*,/, 'data:' + (mime || 'audio/mp4') + ';base64,');
    diag('upload-start', { kb: Math.round(url.length / 1365), head: url.slice(0, 30) });
    const r = await api('/transcribe', { deviceId: S.deviceId, audio: url }, 45000);
    diag('upload-ok', { status: 200, chars: (r.text || '').length, refused: !!r.refused, empty: !!r.empty });
    if (tok !== MK.token) return;
    MK.cost = { stt: r.cost || 0 };
    if (r.refused) return mkFail('refused');
    if (r.empty || !r.text) return mkFail('empty');
    mkSetText(r.text);
  } catch (e) { diag('upload-error', { status: e.status, name: e.name, msg: String(e.message).slice(0, 100) }); if (tok === MK.token) mkFail(navigator.onLine === false ? 'offline' : (e.message === 'The user aborted a request.' || e.name === 'AbortError') ? 'timeout' : e.message); }
  finally { MK.busyUpload = false; }
}
function mkSetText(txt, theme) {
  MK.text = String(txt || '').trim().slice(0, 200); MK.theme = theme || null;
  if (!MK.text) return mkFail('empty');
  $('#mk-text').textContent = MK.text; mkState('transcript');
  if (mkPet) mkPet.play('boing');
}
/* --- Картинка: тот же асинхронный job, что и у перерисовки фото --- */
function mkBaseImage() { const o = (S.looks || []).find(l => l.orig); return (o ? o.pet.img : S.pet.img); }
async function mkGo() {
  if (MK.mode === 'house' && typeof houseGo === 'function') return houseGo();
  if (navigator.onLine === false) return mkFail('offline', 'transcript');
  const tok = ++MK.token; mkState('loading'); $('#mk-load-pet').src = S.pet.img;
  try {
    const r = await api('/makeover', { deviceId: S.deviceId, image: mkBaseImage(), text: MK.text, lang: I18N.lang }, 60000);
    if (tok !== MK.token) return;
    const t0 = Date.now();
    while (tok === MK.token) {
      await sleep(2500); if (tok !== MK.token) return;
      if (Date.now() - t0 > 170000) throw new Error('timeout');
      let q; try { q = await api('/makeover?id=' + encodeURIComponent(r.id) + '&deviceId=' + encodeURIComponent(S.deviceId), null, 30000); }
      catch (e) { if (e.status === 404) throw e; continue; }
      if (q.status === 'error') throw new Error(q.error);
      if (q.status === 'done') { await mkDone(q, tok); return; }
    }
  } catch (e) { if (tok === MK.token) mkFail(e.message, e.message === 'refused' ? 'ask' : 'transcript'); }
}
function encodeLook(cv, opaque) {
  if (opaque) return cv.toDataURL('image/jpeg', .9);
  const w = cv.toDataURL('image/webp', .92);
  return w.startsWith('data:image/webp') ? w : cv.toDataURL('image/png');
}
/* Из ответа сервера делаем «образ»: вырезка по границам и подбор глаз; если не нашли — анимацию век тихо отключаем */
function lookFromImage(im, scene) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 512; const g = cv.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  const look = { headTop: .2, eyes: null, eyeR: .045, hatX: .5, kind: 'look', asset: null, scene: !!scene };
  if (scene) { g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 512); g.drawImage(im, 0, 0, 512, 512); look.img = encodeLook(cv, true); return look; }
  const tmp = document.createElement('canvas'); tmp.width = tmp.height = 512; const tg = tmp.getContext('2d', { willReadFrequently: true });
  tg.imageSmoothingQuality = 'high'; tg.drawImage(im, 0, 0, 512, 512);
  const d = tg.getImageData(0, 0, 512, 512).data; let x0 = 512, y0 = 512, x1 = -1, y1 = -1;
  for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) if (d[(y * 512 + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null;
  const w = x1 - x0 + 1, h = y1 - y0 + 1, k = Math.min(440 / w, 400 / h), dw = w * k, dh = h * k, dx = (512 - dw) / 2, dy = 506 - dh;
  g.drawImage(tmp, x0, y0, w, h, dx, dy, dw, dh);
  look.headTop = dy / 512; look.img = encodeLook(cv, false);
  try { // глаза: только если нашлась пара там, где глаза были у оригинала (иначе веки не рисуем — лучше без моргания, чем в ушах)
    const o = ((S.looks || []).find(l => l.orig) || { pet: S.pet }).pet, oe = o && o.eyes;
    if (oe && oe.length === 2) {
      const found = resolveEyes(look, cv);
      if (found) {
        look.eyes = found.eyes; look.eyeR = found.eyeR; look.eyesGuess = found.guess || undefined;
        look.hatX = (found.eyes[0].x + found.eyes[1].x) / 2;
        look.lidColor = found.eyes.map(pt => sampleLidColor(cv, pt.x, pt.y, found.eyeR));
      }
    }
  } catch (e) {}
  return look;
}
function snapshotPet() { const o = {}; LOOK_FIELDS.forEach(k => { if (S.pet[k] !== undefined) o[k] = JSON.parse(JSON.stringify(S.pet[k])); }); return o; }
function ensureOrig() { S.looks = S.looks || []; if (!S.looks.some(l => l.orig) && S.pet) S.looks.unshift({ id: 'orig', orig: true, status: 'ok', at: Date.now(), pet: snapshotPet() }); }
function addLook(look, title) {
  ensureOrig();
  const id = 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const e = { id, title: String(title || '').slice(0, 40), status: 'pending', at: Date.now(), text: MK.text, pet: look };
  S.looks.push(e);
  let dropped = false;
  while (S.looks.filter(l => !l.orig).length > LOOK_MAX) { const old = S.looks.find(l => !l.orig && l.id !== (S.pet && S.pet.lookId) && l.id !== id); if (!old) break; S.looks.splice(S.looks.indexOf(old), 1); dropped = true; }
  while (!save(true)) { const old = S.looks.find(l => !l.orig && l.id !== (S.pet && S.pet.lookId) && l.id !== id); if (!old) { toast(t('toast.storage')); break; } S.looks.splice(S.looks.indexOf(old), 1); dropped = true; }
  if (dropped) toast(t('makeover.wardrobe.full'));
  return e;
}

function openRemakeEyes() {
  if (!S.pet || !S.pet.img) return;
  const im = new Image();
  im.onload = () => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 512; cv.getContext('2d').drawImage(im, 0, 0, 512, 512);
    draftPet = Object.assign({}, snapshotPet(), { name: S.pet.name, img: S.pet.img, _canvas: cv });
    eyesRemake = true; openEyes();
  };
  im.src = S.pet.img;
}
function applyLook(id) {
  const e = (S.looks || []).find(l => l.id === id); if (!e) return false;
  const keep = { name: S.pet.name, hat: S.pet.hat };
  LOOK_FIELDS.forEach(k => delete S.pet[k]);
  Object.assign(S.pet, JSON.parse(JSON.stringify(e.pet)), keep);
  if (e.orig) delete S.pet.lookId; else S.pet.lookId = e.id;
  delete S.pet._eyesChecked; e.status = 'ok'; save(); refreshPets(); renderHome();
  return true;
}
function mkDone(q, tok) {
  return new Promise(ok => {
    const im = new Image();
    im.onload = () => {
      if (tok !== MK.token) return ok();
      const look = lookFromImage(im, q.scene);
      if (!look) { mkFail('failed', 'transcript'); return ok(); }
      const entry = addLook(look, q.title);
      MK.draft = entry.id; MK.cost = Object.assign(MK.cost || {}, { make: q.cost || 0 });
      $('#mk-res-img').src = look.img; $('#mk-res-stage').classList.toggle('scene', !!q.scene);
      $('#mk-res-title').textContent = t('makeover.resultTitle');
      const leftEl = $('#mk-left'); if (leftEl) leftEl.textContent = '';
      mkSyncUi();
      mkState('result'); SFX.chime && SFX.chime(); ok();
    };
    im.onerror = () => { mkFail('failed', 'transcript'); ok(); };
    im.src = q.image;
  });
}
/* --- Гардероб: включает образ только взрослый (удержание 2 секунды) --- */
function wdPendingCount() { return (S.looks || []).filter(l => !l.orig && l.status === 'pending').length; }
function renderWardrobe() {
  const grid = $('#wd-grid'); grid.innerHTML = '';
  const looks = S.looks || [];
  if (!looks.some(l => !l.orig)) { const p = document.createElement('p'); p.className = 'hint'; p.style.gridColumn = '1/-1'; p.textContent = t('makeover.wardrobe.empty'); grid.appendChild(p); }
  const list = looks.length ? [looks.find(l => l.orig), ...looks.filter(l => !l.orig).reverse()].filter(Boolean) : [];
  const activeId = S.pet && S.pet.lookId || 'orig';
  list.forEach(l => {
    const isActive = l.id === activeId, card = document.createElement('div');
    card.className = 'wd-card' + (isActive ? ' is-active' : ''); card.dataset.id = l.id;
    const img = document.createElement('div'); img.className = 'wd-img checker' + (l.pet.scene ? ' scene' : ''); const im = document.createElement('img'); im.alt = ''; im.src = l.pet.img; img.appendChild(im); if (l.pet.over) { const ov = document.createElement('img'); ov.alt = ''; ov.className = 'wd-over'; ov.src = l.pet.over; img.appendChild(ov); }
    const ti = document.createElement('div'); ti.className = 'wd-title'; ti.textContent = l.orig ? t('makeover.wardrobe.original') : (l.title || t('makeover.wardrobe.untitled'));
    const bd = document.createElement('span'); bd.className = 'wd-badge' + (isActive ? ' on' : l.status === 'pending' ? ' wait' : '');
    bd.textContent = isActive ? t('makeover.wardrobe.active') : l.status === 'pending' ? t('makeover.wardrobe.pending') : '';
    card.append(img, ti); if (bd.textContent) card.appendChild(bd);
    if (!isActive) {
      if (l.status === 'pending' && !l.orig) {
        const hb = document.createElement('button'); hb.className = 'hold-btn wd-hold'; hb.type = 'button';
        hb.innerHTML = '<span class="hold-fill"></span><span class="hold-text"></span>'; hb.querySelector('.hold-text').textContent = t('makeover.wardrobe.approve');
        holdable(hb, () => { applyLook(l.id); toast(t('makeover.wardrobe.applied')); renderWardrobe(); });
        card.appendChild(hb);
      } else {
        const b = document.createElement('button'); b.className = 'btn wd-wear'; b.type = 'button'; b.textContent = t('makeover.wardrobe.wear');
        b.onclick = () => { SFX.click(); applyLook(l.id); toast(t(l.orig ? 'makeover.wardrobe.restored' : 'makeover.wardrobe.applied')); renderWardrobe(); };
        card.appendChild(b);
      }
    }
    if (!l.orig) {
      const d = document.createElement('button'); d.className = 'btn tiny link wd-del'; d.type = 'button'; d.textContent = t('makeover.wardrobe.remove');
      d.onclick = () => { if (!confirm(t('makeover.wardrobe.removeConfirm'))) return; if (S.pet.lookId === l.id) applyLook('orig'); S.looks = S.looks.filter(x => x.id !== l.id); save(); renderWardrobe(); };
      card.appendChild(d);
    }
    grid.appendChild(card);
  });
  const dot = $('#wd-dot'); if (dot) dot.classList.toggle('hidden', wdPendingCount() === 0);
}

/* --- Экран «Диагностика микрофона» (Настройки, доступны только после удержания взрослым) --- */
function diagFmt(e) { const d = new Date(e.t), p2 = n => String(n).padStart(2, '0'); return p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds()) + '.' + String(d.getMilliseconds()).padStart(3, '0') + ' ' + e.ev + (e.d ? ' ' + e.d : ''); }
function renderDiag() {
  const env = [t('diag.env') + ': ' + APP_VER + ' · standalone=' + (isStandalone() ? 'yes' : 'no') + ' · getUserMedia=' + (navigator.mediaDevices && navigator.mediaDevices.getUserMedia ? 'yes' : 'NO') + ' · MediaRecorder=' + (window.MediaRecorder ? 'yes' : 'NO') + ' · secure=' + (window.isSecureContext ? 'yes' : 'NO'), navigator.userAgent.slice(0, 160), ''];
  const lines = diagLog.slice(-60).map(diagFmt);
  const out = $('#diag-out'); out.textContent = env.concat(lines.length ? lines : [t('diag.empty')]).join('\n');
  out.scrollTop = out.scrollHeight;
}
let diagTesting = false;
async function micSelfTest() {
  if (diagTesting) return; diagTesting = true;
  const btn = $('#btn-diag-test'); btn.disabled = true;
  try {
    diag('selftest-start', { sa: isStandalone() ? 1 : 0, ac: AC ? AC.state : '-' }); renderDiag();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { diag('selftest-no-getUserMedia'); return; }
    micQuiet();
    const t0 = performance.now(); let stream;
    try { stream = await Promise.race([navigator.mediaDevices.getUserMedia({ audio: true }), new Promise((_, no) => setTimeout(() => no(Object.assign(new Error('no answer in 15 s'), { name: 'Timeout' })), 15000))]); }
    catch (err) { diag('selftest-gum-error', Object.assign(errInfo(err), { ms: Math.round(performance.now() - t0) })); return; }
    diag('selftest-gum-ok', { ms: Math.round(performance.now() - t0), tracks: trackInfo(stream) }); renderDiag();
    if (!window.MediaRecorder) { diag('selftest-no-MediaRecorder'); mkStopTracks(stream); return; }
    let rec, mime = mkPickMime();
    try { rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream); } catch (err) { diag('selftest-recorder-error', errInfo(err)); try { rec = new MediaRecorder(stream); } catch (e2) { diag('selftest-recorder-error-2', errInfo(e2)); mkStopTracks(stream); return; } }
    const chunks = []; let total = 0;
    rec.ondataavailable = ev => { const n = ev.data ? ev.data.size : -1; total += Math.max(0, n); diag('selftest-data', n); if (ev.data && ev.data.size) chunks.push(ev.data); };
    const done = new Promise(ok => { rec.onstop = ok; rec.onerror = ev => { diag('selftest-onerror', errInfo(ev && ev.error)); ok(); }; });
    try { rec.start(); } catch (err) { diag('selftest-start-error', errInfo(err)); mkStopTracks(stream); return; }
    diag('selftest-recording', { state: rec.state, mime: rec.mimeType }); renderDiag();
    await new Promise(r => setTimeout(r, 2000));
    try { rec.stop(); } catch (err) { diag('selftest-stop-error', errInfo(err)); }
    await Promise.race([done, new Promise(r => setTimeout(r, 4000))]);
    mkStopTracks(stream);
    const blob = new Blob(chunks, { type: (rec.mimeType || mime || 'audio/mp4').split(';')[0] });
    diag('selftest-result', { chunks: chunks.length, total, blob: blob.size, type: blob.type, verdict: blob.size > 1500 ? 'OK, the recording has sound data' : 'EMPTY recording' });
  } catch (e) { diag('selftest-exception', errInfo(e)); }
  finally { diagTesting = false; btn.disabled = false; renderDiag(); }
}
function initMakeover() {
  const mic = $('#btn-mk-mic');
  mic.addEventListener('pointerdown', mkMicDown);
  // отпускание ловим на всём окне: на iOS pointerup иногда приходит не на кнопку, а pointercancel — при системном окне разрешения
  window.addEventListener('pointerup', mkMicUp); window.addEventListener('pointercancel', mkMicUp);
  mic.addEventListener('contextmenu', ev => ev.preventDefault());
  $('#btn-open-diag').onclick = () => { SFX.click(); show('scr-diag'); };
  $('#btn-diag-test').onclick = () => micSelfTest();
  $('#btn-diag-clear').onclick = () => { diagLog = []; try { localStorage.removeItem(DIAG_LS); } catch (e) {} renderDiag(); };
  $('#btn-diag-send').onclick = async () => { const ok = await diagFlush(true); toast(t(ok ? 'diag.sent' : 'diag.sendFail')); };
  $('#btn-mk-back').onclick = () => {
    const st = $('#scr-makeover').dataset.state;
    if (st === 'transcript') { mkState('ask'); mkHint(t('makeover.micHold')); } else mkLeave();
  };
  $('#btn-mk-cancel').onclick = () => { MK.token++; mkState('transcript'); };
  $('#btn-mk-type').onclick = () => mkTypeMode();
  $('#mk-type-form').onsubmit = ev => { ev.preventDefault(); const v = $('#mk-input').value.trim(); if (v.length < 2) return; $('#mk-input').blur(); mkSetText(v); };
  $('#btn-mk-redo').onclick = () => { SFX.click(); mkState('ask'); mkHint(t('makeover.micHold')); };
  $('#btn-mk-go').onclick = () => { SFX.click(); mkGo(); };
  holdable($('#btn-mk-apply'), () => {
    if (MK.mode === 'house') { if (MK.draftHouse && houseSet(MK.draftHouse)) { toast(t('makeover.house.applied')); mkLeave(); if (homePet) { homePet.play('boing'); homePet.hearts(); } } return; }
    if (MK.draft && applyLook(MK.draft)) { toast(t('makeover.wardrobe.applied')); mkLeave(); if (homePet) { homePet.play('boing'); homePet.hearts(); } } });
  $('#btn-mk-again').onclick = () => { SFX.click(); openMakeover(MK.mode); };
  $$('.mk-mode').forEach(b => b.onclick = () => { if ($('#scr-makeover').dataset.state !== 'ask') return; SFX.click(); mkModeSet(b.dataset.mode); mkHint(t('makeover.micHold')); });
  $('#btn-mk-house-reset').onclick = () => { SFX.click(); houseSet(null); toast(t('makeover.house.restored')); mkHouseStage(null); };
  $('#btn-mk-later').onclick = () => mkLeave();
  $('#btn-p-wardrobe').onclick = () => { SFX.click(); show('scr-wardrobe'); };
}


function init() {
  load();
  const after = () => {
  applyI18n(); applyIcons(); markLang();
  $$('.lang-pick button').forEach(b => b.onclick = () => { SFX.click(); setLang(b.dataset.lang); });
  homePet = new Pet($('#pet-home-host')); playPet = new Pet($('#pet-play-host')); waitPet = new Pet($('#pet-wait-host')); remindPet = new Pet($('#pet-remind-host'));
  missionPet = new Pet($('#pet-mission-host')); handPet = new Pet($('#pet-hand-host')); resPet = new Pet($('#pet-res-host'));
  [homePet, playPet, waitPet, handPet, resPet].forEach(x => x.enableTouch()); rigStart(); // v0.9: живой питомец
  if (typeof houseApplyAll === 'function') houseApplyAll(); // v0.9.25: свой домик на главном экране
  // онбординг
  $('#file-camera').addEventListener('change', onFile); $('#file-gallery').addEventListener('change', onFile);
  $('#file-camera').addEventListener('click', () => { if (!S.onboarded) photoFrom = 'scr-toy'; });
  $('#file-gallery').addEventListener('click', () => { if (!S.onboarded) photoFrom = 'scr-toy'; });
  $('#btn-demo').onclick = () => { SFX.click(); photoFrom = 'scr-toy'; useDemo(); };
  const pickCamera = from => { SFX.click(); photoFrom = from; $('#file-camera').click(); };
  const pickGallery = from => { SFX.click(); photoFrom = from; $('#file-gallery').click(); };
  $('#btn-parent-photo').onclick = () => { SFX.click(); openPhoto('scr-parent'); };
  $('#btn-new-photo').onclick = () => { SFX.click(); openPhoto('scr-settings'); };
  $('#btn-set-gallery').onclick = () => pickGallery('scr-settings');
  $('#btn-remake-eyes').onclick = () => { SFX.click(); openRemakeEyes(); };
  $('#btn-photo-camera').onclick = () => pickCamera(photoFrom || 'scr-home');
  $('#btn-photo-gallery').onclick = () => pickGallery(photoFrom || 'scr-home');
  $('#btn-photo-back').onclick = () => show(photoFrom || 'scr-home');
  $('#btn-photo-restore').onclick = () => { SFX.click(); useDemo({ keep: true }); };
  $('#btn-restore-demo').onclick = () => { SFX.click(); photoFrom = 'scr-settings'; useDemo({ keep: true }); };
  initCrop(); initBg(); initMarks(); initMagic(); initEyes();
  $$('[data-back]').forEach(b => b.onclick = () => { if (b.closest('#scr-eyes')) eyesRemake = false; show(b.dataset.back); });
  $('#btn-install-skip').onclick = () => { try { sessionStorage.setItem('capy-skip-install', '1'); } catch (e) {} show(S.onboarded && S.pet ? 'scr-home' : 'scr-welcome'); };
  $('#btn-name-next').onclick = () => {
    const n = $('#pet-name').value.trim(); if (!n) { toast(t('name.need')); $('#pet-name').focus(); return; }
    S.pet.name = n; refreshPets(); save();
    if (S.onboarded) { show('scr-home'); return; }
    show('scr-setup');
  };
  $('#btn-setup-next').onclick = () => { SFX.click(); show('scr-whom'); };
  $('#btn-whom-next').onclick = () => { SFX.click(); finishOnboarding(); onbNotify = true; openNotify('scr-home', 'scr-whom'); };
  $('#btn-welcome-next').onclick = () => { SFX.click(); show('scr-how'); };
  $('#btn-how-start').onclick = () => { SFX.click(); show('scr-toy'); };
  $$('#how-list li').forEach((li, k) => li.onclick = () => { howStop(); howStep(k); });
  $('#btn-notify-back').onclick = () => { if (notifyBack !== 'scr-whom') onbNotify = false; show(notifyBack); };
  $('#btn-notify-enable').onclick = async () => {
    renderNotify('working');
    try { const r = await enablePush(); renderNotify(r); if (r === 'on') { SFX.chime(); sendTestPush(); } }
    catch (e) { renderNotify('off'); toast(t('notify.error', { e: e.message || e })); }
  };
  $('#btn-notify-test').onclick = () => sendTestPush();
  $('#btn-notify-install').onclick = () => show('scr-install');
  $('#btn-notify-next').onclick = () => { onbNotify = false; show(notifyNext); };
  // главный экран
  $('#pet-home-host').addEventListener('pointerdown', () => { ac(); homeTap(); });
  $('#btn-give').onclick = () => openGiveSheet();
  $('#sheet-give-bg').onclick = () => closeGiveSheet();
  $('#btn-sheet-close').onclick = () => closeGiveSheet();
  $('#btn-how-ok').onclick = () => { SFX.click(); dismissHow(); };
  holdable($('#btn-start'), () => startSession());
  $('#btn-test-session').onclick = () => gate(t('home.testGate'), () => startSession({ test: true }));
  $('#dur-minus').onclick = () => { S.settings.minutes = clampMinutes(S.settings.minutes - 5); S.settings.customMinutes = S.settings.minutes; save(); renderDurRings(); renderGiveSheet(); };
  $('#dur-plus').onclick = () => { S.settings.minutes = clampMinutes(S.settings.minutes + 5); S.settings.customMinutes = S.settings.minutes; save(); renderDurRings(); renderGiveSheet(); };
  $('#give-custom-minus').onclick = () => { SFX.click(); setCustomDraft(customDraft - 5); };
  $('#give-custom-plus').onclick = () => { SFX.click(); setCustomDraft(customDraft + 5); };
  $('#give-custom-ok').onclick = () => applyCustomMinutes();
  $('#push-nudge').onclick = ev => {
    if (ev.target.closest('#btn-push-nudge-x')) return;
    S.seenPushPrompt = true; save(); refreshPushUi();
    const s = pushStatus(); if (s === 'install') show('scr-install'); else openNotify(S.active ? 'scr-parent' : 'scr-home');
  };
  $('#btn-push-nudge-x').onclick = ev => { ev.stopPropagation(); S.seenPushPrompt = true; save(); refreshPushUi(); };
  $('#btn-open-jar').onclick = () => { jarBack = 'scr-home'; show('scr-jar'); };
  initMakeover();
  initArcade();
  $('#btn-jar-back').onclick = () => show(jarBack);
  holdable($('#btn-open-parent'), () => parentGate(() => show('scr-parent')));
  // сессия
  holdable($('#btn-play-adult'), () => parentGate(() => show('scr-parent')));
  holdable($('#btn-remind-adult'), () => parentGate(() => show('scr-parent')));
  const legalHref = () => { const q = '?lang=' + I18N.lang; $('#lnk-privacy').href = apiAbs('/privacy' + q); $('#lnk-terms').href = apiAbs('/terms' + q); };
  legalHref(); $('#lnk-privacy').addEventListener('pointerdown', legalHref); $('#lnk-terms').addEventListener('pointerdown', legalHref);
  $('#pgate-ok').onclick = pgateCheck; $('#pgate-in').addEventListener('keydown', e => { if (e.key === 'Enter') pgateCheck(); });
  $('#pgate-cancel').onclick = () => { $('#pgate').classList.add('hidden'); pgateCb = null; };
  // ссылки на другие приложения (YouTube/Roblox) в детской версии из магазина скрыты стилем .native (styles.css)
  $('#btn-go-play').onclick = () => { SFX.click(); goPlayHint(); };
  $('#btn-hint-ok').onclick = () => { SFX.click(); openWait(); };
  $('#btn-how-leave').onclick = () => { SFX.click(); goPlayHint(); };
  $('#btn-open-yt').onclick = () => tryOpenApp('youtube://www.youtube.com', 'https://www.youtube.com');
  $('#btn-open-roblox').onclick = () => tryOpenApp('roblox://', 'https://www.roblox.com');
  (function bindStroke(el) {
    if (!el) return;
    let down = false, last = null, moved = 0, lastPet = 0;
    const fire = kind => { const now = performance.now(); if (now - lastPet < 420 && kind !== 'tap') return; lastPet = now; onGreetPet(); };
    el.addEventListener('pointerdown', e => { down = true; last = { x: e.clientX, y: e.clientY }; moved = 0; try { el.setPointerCapture(e.pointerId); } catch (_) {} fire('tap'); });
    el.addEventListener('pointermove', e => { if (!down || !last) return; moved += Math.hypot(e.clientX - last.x, e.clientY - last.y); last = { x: e.clientX, y: e.clientY }; if (moved > 22) { fire('stroke'); moved = 0; } });
    const up = () => { down = false; last = null; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  })($('#pet-play-host'));
  $('#pet-wait-host').addEventListener('pointerdown', () => { waitPet.play('boing'); waitPet.say(t('play.tapWait'), t('play.tapWait'), 2200, ['tapWait']); });
  $('#btn-remind-go').onclick = () => { SFX.click(); const a = S.active; if (a) { a.phase = 'mission'; save(); } openMission(true); };
  initGames();
  $('#btn-ready').onclick = childReady;
  holdable($('#btn-confirm'), confirmReturn);
  $('#btn-res-save').onclick = saveResult;
  // родитель
  $('#btn-parent-push').onclick = async () => { const s = pushStatus(); if (s === 'install' || s === 'unsupported') { show('scr-install'); return; } try { const r = await enablePush(); renderParentPush(); if (r === 'on') toast(t('notify.on')); else toast(t('notify.' + r)); } catch (e) { toast(t('notify.error', { e: e.message || e })); } };
  $('#btn-parent-test').onclick = () => sendTestPush();
  $('#btn-p-jar').onclick = () => { jarBack = 'scr-parent'; show('scr-jar'); };
  $('#btn-p-diary').onclick = () => show('scr-diary');
  $('#btn-p-settings').onclick = () => show('scr-settings');
  // копилка
  const askAddReward = () => gate(t('jar.add'), () => openRewardForm(null));
  $('#btn-add-reward').onclick = askAddReward;
  $('#btn-add-reward-empty').onclick = askAddReward;
  $('#reward-form-icon').oninput = () => { rewardFormPhoto = null; paintRewardPreview(); };
  $('#reward-form-photo-btn').onclick = () => { SFX.click(); $('#reward-form-file').click(); };
  $('#reward-form-file').addEventListener('change', onRewardPhotoFile);
  $('#reward-form-clear-photo').onclick = () => { SFX.click(); rewardFormPhoto = null; paintRewardPreview(); };
  $('#reward-form-minus').onclick = () => { const i = $('#reward-form-cost'); i.value = clampCost((Number(i.value) || 5) - 1); };
  $('#reward-form-plus').onclick = () => { const i = $('#reward-form-cost'); i.value = clampCost((Number(i.value) || 5) + 1); };
  $('#reward-form-save').onclick = () => saveRewardForm();
  $('#reward-form-cancel').onclick = () => closeRewardForm();
  $('#reward-form-del').onclick = () => {
    if (!rewardFormTarget) return;
    S.rewards = S.rewards.filter(x => x !== rewardFormTarget);
    save(); closeRewardForm(); renderJar(); SFX.pop();
  };
  $('#reward-form').addEventListener('click', e => { if (e.target.id === 'reward-form') closeRewardForm(); });
  // дневник
  $('#day-date').onchange = e => { diaryDate = e.target.value || todayKey(); renderDiary(); };
  $('#day-notes').oninput = e => { day(diaryDate).notes = e.target.value; save(); };
  $('#btn-csv-sessions').onclick = exportSessions; $('#btn-csv-days').onclick = exportDays;
  // настройки
  $('#set-name').oninput = e => { if (e.target.value.trim()) { S.pet.name = e.target.value.trim(); save(); } };
  $('#set-voice').onchange = e => { S.settings.voice = e.target.checked; save(); };
  $('#set-sound').onchange = e => { S.settings.sound = e.target.checked; save(); };
  const ip = $('#set-interim-push'); if (ip) ip.onchange = e => { S.settings.interimPush = e.target.checked; save(); };
  $('#set-lb').onchange = e => {
    S.settings.lbShow = e.target.checked; save();
    if (!S.settings.lbShow) { lbRemoveMe().then(ok => toast(t('settings.lbOff'))); }
    else { toast(t('settings.lbOn')); ['race', 'catch'].forEach(g => lbSubmitBest(g)); }
  };
  $('#set-lb-name').oninput = e => { S.settings.lbName = e.target.value.slice(0, 16); save(); lbScheduleSync(); };
  $('#btn-test-voice').onclick = () => testPetVoice();
  [0, 1, 2].forEach(i => { $(`#p${i}-emoji`).oninput = e => { S.settings.parents[i].emoji = e.target.value || '🙂'; save(); }; $(`#p${i}-dat`).oninput = e => { S.settings.parents[i].dat = e.target.value || tv('parents')[i]; save(); }; });
  $('#btn-export-json').onclick = () => download(`capybara-backup-${todayKey()}.json`, JSON.stringify(S), 'application/json');
  $('#btn-reset').onclick = () => { if (confirm(t('settings.resetConfirm'))) { if (S.active) cancelServer(S.active.id, 'reset'); api('/unsubscribe', { deviceId: S.deviceId }).catch(() => {}); Promise.race([lbRemoveMe(), new Promise(r => setTimeout(r, 2500))]).then(() => { localStorage.removeItem(KEY); location.reload(); }); } };
  // замок
  holdable($('#gate-hold'), () => { $('#gate').classList.add('hidden'); const cb = gateCb; gateCb = null; cb && parentGate(cb); });
  $('#gate-cancel').onclick = () => { $('#gate').classList.add('hidden'); gateCb = null; };
  // открытие: из уведомления (?go=mission), восстановление сессии, иначе — сон в домике
  const go = URLP.get('go');
  if (go) { try { const u = new URL(location.href); ['go', 'sid', 'from'].forEach(k => u.searchParams.delete(k)); history.replaceState(null, '', u.pathname + (u.search || '') + u.hash); } catch (e) {} }
  route(go);
  if ('serviceWorker' in navigator && location.protocol !== 'file:') { navigator.serviceWorker.addEventListener('message', onSwMessage); }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { try { micRelease(); } catch (e) {} } if (document.visibilityState === 'visible') { ac(); try { if ('speechSynthesis' in window && speechSynthesis.paused) speechSynthesis.resume(); } catch (e) {} if (S.active) { route(); restoreFromServer(); } refreshPushUi(); } });
  syncPush().then(() => { if (S.onboarded) restoreFromServer(); });
  };
  migrateDemoPet().then(after).catch(after);
}
document.addEventListener('DOMContentLoaded', init);
