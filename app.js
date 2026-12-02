/* Капибара-хранитель / Capybara Keeper — прототип 0.2. Без сервера: всё в localStorage. Тексты — в locales/*.js */
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const KEY = 'capy.v1';
const URLP = new URLSearchParams(location.search);
const APP_VER = window.APP_VERSION || 'v0.3.3';
const assetUrl = path => path + (path.includes('?') ? '&' : '?') + 'v=' + APP_VER;
const DEMO_ASSET = 'plush-v0.3.3';
const DEMO_LAYOUT = { headTop: .1523, eyes: [{ x: 183 / 512, y: 160 / 512 }, { x: 317 / 512, y: 161 / 512 }], eyeR: 25 / 512, hatX: 250 / 512, lidColor: ['#C18249', '#9D693C'], kind: 'demo', asset: DEMO_ASSET };
const near = (a, b, eps = .012) => Math.abs((a || 0) - b) < eps;
const sameEyes = (p, d) => p && p.eyes && p.eyes[0] && d.eyes && near(p.headTop, d.headTop) && near(p.eyeR, d.eyeR) && near(p.eyes[0].x, d.eyes[0].x) && near(p.eyes[0].y, d.eyes[0].y) && near(p.eyes[1].x, d.eyes[1].x) && near(p.eyes[1].y, d.eyes[1].y);
const OLD_DEMO = [
  { headTop: 104 / 512, eyeR: 15 / 512, eyes: [{ x: 200 / 512, y: 186 / 512 }, { x: 312 / 512, y: 186 / 512 }] },
  { headTop: .1484, eyeR: .026, eyes: [{ x: .3683, y: .3099 }, { x: .5861, y: .3099 }] }
];
function isBuiltInDemo(p) {
  if (!p || p.kind === 'photo') return false;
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
    version: 1, onboarded: false,
    pet: null, // {name, img, eyes:[{x,y},{x,y}]|null, eyeR, lidColor:[c,c], headTop, hatX, hat}
    settings: {
      voice: true, sound: true, graceSec: 60, minutes: 10, parentIdx: 0, mode: 'baseline',
      parents: null, lang: null,
      baselineStart: null,
    },
    stars: 0, starsEarned: 0,
    rewards: [
      { id: uid(), icon: '🌳', tkey: 'rewards.park', title: '', cost: 3 },
      { id: uid(), icon: '🍪', tkey: 'rewards.cookies', title: '', cost: 5 },
      { id: uid(), icon: '🚗', tkey: 'rewards.car', title: '', cost: 10 },
    ],
    redemptions: [], sessions: [], days: {}, active: null,
  };
}
let S;
function load() {
  try { S = Object.assign(defaults(), JSON.parse(localStorage.getItem(KEY) || '{}')); }
  catch (e) { S = defaults(); }
  S.settings = Object.assign(defaults().settings, S.settings || {});
  if (!LANGS.includes(S.settings.lang)) S.settings.lang = detectLang();
  I18N.lang = S.settings.lang;
  if (!S.settings.parents) S.settings.parents = defaultParents(S.settings.lang);
}
function defaultParents(lang) { const p = tv('parents', lang); return [{ emoji: '👩', dat: p[0] }, { emoji: '👨', dat: p[1] }]; }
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
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (e) { toast(t('toast.storage')); }
}
function day(k = todayKey()) {
  if (!S.days[k]) S.days[k] = { requests: 0, tantrums: 0, maxIntensity: null, interest: null, notes: '', phase: S.settings.mode };
  return S.days[k];
}

/* ================= Звук и голос ================= */
let AC = null;
function ac() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } if (AC && AC.state === 'suspended') AC.resume(); return AC; }
function tone(f, d = .15, type = 'sine', to = null, vol = .18, delay = 0) {
  if (!S.settings.sound) return; const c = ac(); if (!c) return;
  const t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + d);
  o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + d + .05);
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
};
let ruVoice = null;
function pickVoice() {
  if (!('speechSynthesis' in window)) return; const want = t('meta.speech'), base = want.slice(0, 2).toLowerCase();
  const v = speechSynthesis.getVoices().filter(x => x.lang && x.lang.toLowerCase().replace('_', '-').startsWith(base));
  ruVoice = v.find(x => x.lang.replace('_', '-') === want && /google|natural|enhanced|premium/i.test(x.name)) || v.find(x => x.lang.replace('_', '-') === want) || v[0] || null;
}
if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
function speak(text) {
  if (!S.settings.voice || !('speechSynthesis' in window)) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/gu, ''));
    u.lang = t('meta.speech'); if (ruVoice) u.voice = ruVoice; u.rate = .92; u.pitch = 1.3;
    speechSynthesis.speak(u);
  } catch (e) {}
}

/* ================= Утилиты интерфейса ================= */
function show(id) {
  $$('.screen').forEach(s => s.classList.toggle('active', s.id === id));
  const fn = onShow[id]; if (fn) fn();
}
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), 2400); }
function holdable(el, onDone, ms = HOLD_MS) {
  let t0 = 0, raf = 0, done = false;
  const set = p => el.style.setProperty('--p', p);
  const tick = () => { const p = Math.min(1, (performance.now() - t0) / ms); set(p); if (p >= 1) { done = true; set(0); SFX.chime(); onDone(); return; } raf = requestAnimationFrame(tick); };
  el.addEventListener('pointerdown', e => { e.preventDefault(); ac(); done = false; t0 = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); try { el.setPointerCapture(e.pointerId); } catch (_) {} });
  const stop = () => { if (!t0) return; cancelAnimationFrame(raf); const held = performance.now() - t0; t0 = 0; set(0); if (!done && held > 60) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); toast(t('toast.holdLonger')); } };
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
    this.stage.innerHTML = '<div class="pet-shadow"></div><div class="pet-anim idle"><div class="pet-body"><img alt=""><div class="lid"></div><div class="lid"></div><div class="hat"></div></div></div><div class="zzz hidden"><span>z</span><span>z</span><span>Z</span></div><div class="bubble"></div>';
    host.appendChild(this.stage);
    this.anim = $('.pet-anim', this.stage); this.body = $('.pet-body', this.stage); this.img = $('img', this.stage);
    this.lids = $$('.lid', this.stage); this.hatEl = $('.hat', this.stage); this.zzz = $('.zzz', this.stage); this.bubble = $('.bubble', this.stage);
    this.state = 'idle'; this.refresh(); pets.push(this);
    this.blinkLoop();
  }
  refresh() {
    const p = S.pet; if (!p) return;
    this.img.src = p.img;
    this.lids.forEach((l, i) => {
      if (!p.eyes) { l.style.display = 'none'; return; }
      const e = p.eyes[i], r = p.eyeR || .045;
      Object.assign(l.style, { display: '', left: (e.x - r) * 100 + '%', top: (e.y - r * 1.05) * 100 + '%', width: r * 200 + '%', height: r * 210 + '%', background: (p.lidColor && p.lidColor[i]) || '#9a6a3e' });
    });
    this.setHat(p.hat, false);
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
  play(cls, ms = 700) { this.body.classList.remove('boing', 'chomp', 'wiggle', 'yawn'); void this.body.offsetWidth; this.body.classList.add(cls); clearTimeout(this._pt); this._pt = setTimeout(() => this.body.classList.remove(cls), ms); }
  blink() { if (this.state === 'sleep') return; this.stage.classList.add('blink'); setTimeout(() => this.stage.classList.remove('blink'), 160); }
  blinkLoop() { const next = () => { this._bt = setTimeout(() => { if (this.host.offsetParent) this.blink(); next(); }, 2200 + Math.random() * 3200); }; next(); }
  say(text, voiceText, ms = 3600) {
    this.bubble.textContent = text; this.bubble.classList.add('show');
    clearTimeout(this._st); this._st = setTimeout(() => this.bubble.classList.remove('show'), ms);
    if (voiceText !== false) speak(voiceText || text);
  }
  hearts(sym = '❤️', n = 3) {
    for (let i = 0; i < n; i++) {
      const h = document.createElement('div'); h.className = 'heart'; h.innerHTML = sym === '😋' ? '' : `<span style="color:#F2A0AE;display:block;width:26px;height:26px">${ICON.heart.replace('fill="none"', 'fill="currentColor"')}</span>`;
      h.style.left = 30 + Math.random() * 40 + '%'; h.style.top = 20 + Math.random() * 20 + '%'; h.style.animationDelay = i * .15 + 's';
      this.stage.appendChild(h); setTimeout(() => h.remove(), 1600);
    }
  }
  yawn() { this.stage.classList.add('yawning'); this.play('yawn', 2600); SFX.yawn(); setTimeout(() => this.stage.classList.remove('yawning'), 2300); }
  rect() { return this.body.getBoundingClientRect(); }
}
function refreshPets() { pets.forEach(p => p.refresh()); }
const N = () => (S.pet && S.pet.name) || t('app.defaultPet');

/* ================= Онбординг: фото и кадр ================= */
let srcImg = null, crop = { x: 0, y: 0, z: 1 }, bgHistory = [], bgOrig = null;
function onFile(e) {
  const f = e.target.files && e.target.files[0]; if (!f) return;
  const url = URL.createObjectURL(f); const im = new Image();
  im.onload = () => { srcImg = im; crop = { x: 0, y: 0, z: 1 }; $('#crop-zoom').value = 1; show('scr-crop'); drawCrop(); };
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
    bgOrig = g.getImageData(0, 0, 512, 512); bgHistory = []; show('scr-bg');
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
function finishImage() {
  const c = $('#bg-canvas'), g = c.getContext('2d', { willReadFrequently: true }); const d = g.getImageData(0, 0, 512, 512).data;
  let x0 = 512, y0 = 512, x1 = -1, y1 = -1;
  for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) if (d[(y * 512 + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) { toast(t('bg.allErased')); return; }
  const w = x1 - x0 + 1, h = y1 - y0 + 1, k = Math.min(440 / w, 400 / h);
  const out = document.createElement('canvas'); out.width = out.height = 512; const o = out.getContext('2d');
  const dw = w * k, dh = h * k, dx = (512 - dw) / 2, dy = 506 - dh;
  o.imageSmoothingQuality = 'high'; o.drawImage(c, x0, y0, w, h, dx, dy, dw, dh);
  draftPet = { img: out.toDataURL('image/png'), headTop: dy / 512, eyes: null, eyeR: .045, hatX: .5, kind: 'photo', asset: null, _canvas: out };
  openEyes();
}
let draftPet = null, eyeTaps = [];
function openEyes() { $('#eyes-img').src = draftPet.img; eyeTaps = []; $('#eyes-marks').innerHTML = ''; $('#btn-eyes-next').disabled = true; show('scr-eyes'); }
function initEyes() {
  $('#eyes-stage').addEventListener('pointerdown', e => {
    if (eyeTaps.length >= 2) return; const r = $('#eyes-stage').getBoundingClientRect();
    const p = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; eyeTaps.push(p); SFX.pop();
    const m = document.createElement('div'); m.className = 'eye-mark'; m.style.left = p.x * 100 + '%'; m.style.top = p.y * 100 + '%'; $('#eyes-marks').appendChild(m);
    if (eyeTaps.length === 2) $('#btn-eyes-next').disabled = false;
  });
  $('#btn-eyes-reset').onclick = () => { eyeTaps = []; $('#eyes-marks').innerHTML = ''; $('#btn-eyes-next').disabled = true; };
  $('#btn-eyes-skip').onclick = () => { draftPet.eyes = null; openName(); };
  $('#btn-eyes-next').onclick = () => {
    const [a, b] = eyeTaps[0].x < eyeTaps[1].x ? eyeTaps : [eyeTaps[1], eyeTaps[0]];
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    draftPet.eyes = [a, b]; draftPet.eyeR = Math.max(.025, Math.min(.08, dist * .22)); draftPet.hatX = (a.x + b.x) / 2;
    draftPet.lidColor = [a, b].map(p => sampleColor(draftPet._canvas, p.x, p.y - draftPet.eyeR * 2.2));
    openName();
  };
}
function sampleColor(cv, x, y) {
  const g = cv.getContext('2d', { willReadFrequently: true }); const px = Math.round(x * 512), py = Math.round(y * 512);
  const d = g.getImageData(Math.max(0, px - 4), Math.max(0, py - 4), 9, 9).data; let r = 0, gg = 0, b = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++; }
  if (!n) return '#9a6a3e'; return `rgb(${r / n | 0},${gg / n | 0},${b / n | 0})`;
}
let namePet = null;
function openName() {
  const prev = S.pet; S.pet = Object.assign({}, prev || {}, draftPet, { name: (prev && prev.name) || '' }); delete S.pet._canvas;
  if (!namePet) namePet = new Pet($('#pet-name-host')); namePet.refresh();
  $('#pet-name').value = S.pet.name || '';
  const chips = $('#name-chips'); chips.innerHTML = '';
  tv('name.chips').forEach(n => { const b = document.createElement('button'); b.className = 'chip'; b.textContent = n; b.onclick = () => { $('#pet-name').value = n; namePet.play('boing'); SFX.boing(); }; chips.appendChild(b); });
  show('scr-name');
}
function useDemo() {
  const im = new Image();
  im.onload = () => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 512; cv.getContext('2d').drawImage(im, 0, 0, 512, 512);
    draftPet = Object.assign({ img: cv.toDataURL('image/png') }, DEMO_LAYOUT);
    openName();
  };
  im.src = assetUrl('capybara-plush.png');
}

/* ================= Индикаторы: пунктиры и кольца ================= */
function buildDashes(el, n) { if (el.children.length !== n) el.innerHTML = '<i></i>'.repeat(n); }
function setDashes(el, filled) { $$('i', el).forEach((d, i) => d.classList.toggle('on', i < filled)); }
const CARE_GOAL = { feed: 3, bubbles: 6, ball: 4 };
function careState() { if (!S.care || S.care.date !== todayKey()) S.care = { date: todayKey(), feed: 0, bubbles: 0, ball: 0 }; return S.care; }
function care(kind) { const c = careState(); c[kind]++; save(); updateRings(); }
function updateRings() {
  const c = careState();
  $$('.ring-btn[data-act]').forEach(b => { const k = b.dataset.act; if (CARE_GOAL[k]) b.style.setProperty('--p', Math.min(1, c[k] / CARE_GOAL[k])); });
}

/* ================= Главный экран ================= */
let homePet;
const TAP_LINES = () => tv('pet.tap');
function renderHome() {
  const st = S.settings;
  $('#home-stars').textContent = S.stars; $('#home-name').textContent = N();
  // пунктиры: сколько звёзд до ближайшей награды
  const nxt = [...S.rewards].sort((a, b) => a.cost - b.cost).find(r => r.cost > S.stars) || [...S.rewards].sort((a, b) => b.cost - a.cost)[0];
  const segs = Math.max(3, Math.min(10, nxt ? nxt.cost : 5)); buildDashes($('#home-dashes'), segs); setDashes($('#home-dashes'), Math.min(S.stars, segs));
  $('#home-rings').classList.toggle('hidden', st.mode !== 'test'); updateRings();
  $('#panel-test').classList.toggle('hidden', st.mode !== 'test');
  $('#panel-baseline').classList.toggle('hidden', st.mode !== 'baseline');
  const dc = $('#dur-chips'); dc.innerHTML = '';
  [5, 10, 15].forEach(m => { const b = document.createElement('button'); b.className = 'chip' + (st.minutes === m ? ' sel' : ''); b.textContent = t('common.min', { n: m }); b.onclick = () => { st.minutes = m; save(); SFX.click(); renderHome(); }; dc.appendChild(b); });
  const pc = $('#parent-chips'); pc.innerHTML = '';
  st.parents.forEach((p, i) => { const b = document.createElement('button'); b.className = 'chip' + (st.parentIdx === i ? ' sel' : ''); b.textContent = `${p.emoji} ${p.dat}`; b.onclick = () => { st.parentIdx = i; save(); SFX.click(); renderHome(); }; pc.appendChild(b); });
  $('#btn-start .hold-text').textContent = t('home.give', { n: st.minutes });
  const d = day(); $('#req-today').textContent = d.requests; $('#tan-today').textContent = d.tantrums; $('#req-today-test').textContent = d.requests;
  if (!st.baselineStart) st.baselineStart = todayKey();
  const n = Math.floor((new Date(todayKey()) - new Date(st.baselineStart)) / 864e5) + 1;
  $('#baseline-day').textContent = t('home.baselineDay', { n: Math.max(1, n) });
  scale($('#home-int-scale'), 0, 5, d.maxIntensity, v => { day().maxIntensity = v; save(); });
  if (!homePet._awake) { if (Date.now() - (homePet._hey || 0) > 20000) { homePet._hey = Date.now(); homePet._awake = true; homePet.setState('idle'); setTimeout(() => homePet.say(t('home.hey'), false, 3800), 350); clearTimeout(homePet._wt); homePet._wt = setTimeout(() => { homePet._awake = false; homePet.setState('sleep'); }, 7000); } else homePet.setState('sleep'); }
}
function homeTap() {
  if (homePet._awake) { homePet.play('boing'); SFX.boing(); const L = TAP_LINES(), l = L[Math.random() * L.length | 0]; homePet.say(l[0], l[1]); homePet.hearts(); return; }
  homePet._awake = true; homePet.setState('idle'); homePet.play('boing'); SFX.boing(); homePet.blink();
  homePet.say(t('home.hello'), t('home.helloVoice', { name: N() }), 4200);
  clearTimeout(homePet._wt); homePet._wt = setTimeout(() => { homePet._awake = false; homePet.setState('sleep'); }, 9000);
}

/* ================= Сеанс ================= */
let sessPet, endPet, tickT = null, curAct = 'feed', dragging = false, wakeLock = null, bubbleT = null, ballRaf = 0;
const FOODS = FOOD_IDS, HATS = HAT_IDS;
const BALL_SVG = '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="29" fill="#fff" stroke="#D5DCE3" stroke-width="2"/><path d="M32 21l9 6.500-3.400 10.500H26.400L23 27.500z" fill="#566272"/><path d="M32 21V6M41 27.500l14-4.600M37.600 38l8.600 11.800M26.400 38l-8.600 11.800M23 27.500L9 22.900" stroke="#566272" stroke-width="2.500" fill="none" stroke-linecap="round"/></svg>';
const MISSION_COUNT = 6;
const mission = i => { const m = tv('missions')[i % MISSION_COUNT]; return { ico: m.ico, text: fmt(m.t, { name: N() }) }; };
function startSession(act) {
  if (typeof act === 'string') curAct = act;
  const st = S.settings, now = Date.now(), dur = st.minutes * 60000 / SPEED;
  S.active = { id: uid(), start: now, end: now + dur, minutes: st.minutes, parentIdx: st.parentIdx, w2: false, w1: false, endedAt: null, mission: Math.random() * MISSION_COUNT | 0, speed: SPEED };
  save(); ac();
  try { if (document.documentElement.requestFullscreen && !URLP.get('nofs')) document.documentElement.requestFullscreen().catch(() => {}); } catch (e) {}
  requestWake();
  openSession(true);
}
async function requestWake() { try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) {} }
function releaseWake() { try { wakeLock && wakeLock.release(); } catch (e) {} wakeLock = null; }
function openSession(fresh) {
  show('scr-session'); const scr = $('#scr-session'); scr.classList.remove('winding', 'ended');
  sessPet.setState('idle'); sessPet.refresh();
  setActivity(curAct);
  if (fresh) setTimeout(() => { sessPet.play('boing'); SFX.boing(); sessPet.say(t('pet.start'), t('pet.startVoice', { name: N() })); }, 300);
  clearInterval(tickT); tickT = setInterval(tick, 250); tick();
}
function mix(a, b, t) { const pa = a.match(/\w\w/g).map(h => parseInt(h, 16)), pb = b.match(/\w\w/g).map(h => parseInt(h, 16)); return '#' + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, '0')).join(''); }
function skyAt(p) {
  const K = [[0, ['DDEFFB', 'F0F8FD', 'FFFFFF']], [.6, ['E3EEF8', 'FBF1E6', 'FFFFFF']], [.85, ['F3E3D8', 'F8E6E6', 'FFFFFF']], [1, ['C9D0E6', 'DDDDEE', 'F4F2F8']]];
  let i = 0; while (i < K.length - 2 && p > K[i + 1][0]) i++;
  const t = Math.min(1, Math.max(0, (p - K[i][0]) / (K[i + 1][0] - K[i][0])));
  const c = K[i][1].map((h, j) => mix(h, K[i + 1][1][j], t));
  return `linear-gradient(180deg,${c[0]} 0%,${c[1]} 55%,${c[2]} 100%)`;
}
function tick() {
  const a = S.active; if (!a || a.endedAt) return;
  const now = Date.now(), total = a.end - a.start, left = a.end - now, p = Math.min(1, Math.max(0, (now - a.start) / total));
  const leftVirtual = left * (a.speed || 1);
  $('#sky').style.background = skyAt(p);
  const sun = $('#sun'); sun.style.top = (18 + p * 22) + '%';
  buildDashes($('#energy'), 8); setDashes($('#energy'), Math.ceil((1 - p) * 8 - 1e-6));
  if (a.minutes > 2 && !a.w2 && leftVirtual <= 120000) { a.w2 = true; save(); sessPet.setState('tired'); sessPet.yawn(); sessPet.say(t('pet.tired2'), t('pet.tired2Voice')); }
  if (!a.w1 && leftVirtual <= 60000) { a.w1 = true; save(); $('#scr-session').classList.add('winding'); sessPet.setState('tired'); sessPet.say(t('pet.tired1'), t('pet.tired1Voice')); }
  if (left <= 0) {
    // естественная точка остановки: если ребёнок как раз несёт еду — даём закончить (до 8 секунд)
    if (dragging && now - a.end < 8000) return;
    endSession();
  }
}
function endSession() {
  const a = S.active; if (!a || a.endedAt) return;
  clearInterval(tickT); stopBubbles(); stopBall();
  a.endedAt = Date.now(); save();
  $('#scr-session').classList.add('ended');
  sessPet.say(t('pet.yawn'), false); sessPet.yawn();
  setTimeout(() => openEnd(true), 2600);
}
function openEnd(fresh) {
  const a = S.active; show('scr-end'); endPet.refresh();
  const par = S.settings.parents[a.parentIdx] || S.settings.parents[0];
  const m = mission(a.mission);
  $('#mission-ico').textContent = m.ico; $('#mission-text').textContent = m.text;
  $('#hand-parent').textContent = par.emoji; $('#handover-text').textContent = t('end.handover', { to: par.dat });
  $('#mission-card').classList.add('hidden'); $('#handover').classList.add('hidden');
  endPet.setState('idle');
  const go = () => {
    endPet.setState('sleep'); SFX.soft();
    setTimeout(() => {
      $('#mission-card').classList.remove('hidden');
      speak(t('end.night', { to: par.dat, mission: m.text }));
      setTimeout(() => $('#handover').classList.remove('hidden'), 1800);
    }, 1200);
  };
  if (fresh) { endPet.yawn(); setTimeout(go, 1600); } else go();
}
function confirmHandover() {
  const a = S.active; if (!a) return; releaseWake();
  try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) {}
  const now = Date.now(), delay = Math.round((now - a.endedAt) / 1000), onTime = delay <= S.settings.graceSec;
  const rec = { id: a.id, date: todayKey(new Date(a.start)), start: new Date(a.start).toISOString(), minutes: a.minutes, endedAt: new Date(a.endedAt).toISOString(), handedAt: new Date(now).toISOString(), delaySec: delay, onTime, star: onTime, mission: mission(a.mission).text, missionId: a.mission % MISSION_COUNT, missionDone: null, tantrum: null, notes: '', phase: S.settings.mode, speed: a.speed || 1 };
  S.sessions.push(rec); if (onTime) { S.stars++; S.starsEarned++; }
  S.active = null; save();
  openResult(rec);
}
let resRec = null;
function openResult(rec) {
  resRec = rec; show('scr-result');
  const star = $('#big-star');
  star.className = 'big-star';
  if (rec.star) {
    void star.offsetWidth; star.classList.add('fly'); SFX.chime(); confetti();
    $('#result-title').textContent = t('result.star');
    const next = S.rewards.filter(r => r.cost > S.stars).sort((a, b) => a.cost - b.cost)[0];
    const can = S.rewards.filter(r => r.cost <= S.stars).sort((a, b) => b.cost - a.cost)[0];
    $('#result-sub').textContent = can ? t('result.canGet', { stars: S.stars, title: rTitle(can), icon: can.icon }) : next ? t('result.toNext', { stars: S.stars, left: next.cost - S.stars, title: rTitle(next), icon: next.icon }) : t('result.stars', { stars: S.stars });
    speak(t('result.starVoice', { name: N() }));
  } else {
    star.classList.add('dim'); SFX.soft();
    $('#result-title').textContent = t('result.late', { name: N() });
    $('#result-sub').textContent = t('result.lateSub');
    speak(t('result.lateVoice', { name: N() }));
  }
  scale($('#res-tantrum'), 0, 5, null, v => { resRec.tantrum = v; });
  seg($('#res-ontime'), rec.onTime ? '1' : '0', v => { resRec.onTime = v === '1'; });
  seg($('#res-mission'), '', v => { resRec.missionDone = v === '' ? null : v === '1'; });
  $('#res-notes').value = '';
}
function saveResult(skip) {
  const r = S.sessions.find(x => x.id === resRec.id);
  if (r && !skip) { r.tantrum = resRec.tantrum; r.onTime = resRec.onTime; r.missionDone = resRec.missionDone; r.notes = $('#res-notes').value.trim(); }
  save(); show('scr-home');
}

/* ---- Занятия ---- */
function setActivity(act) {
  curAct = act; $$('.act-btn').forEach(b => b.classList.toggle('active', b.dataset.act === act));
  stopBubbles(); stopBall(); const tray = $('#tray'); tray.innerHTML = '';
  if (act === 'feed') FOODS.forEach(f => { const el = document.createElement('div'); el.className = 'food'; el.innerHTML = FOOD[f]; makeDraggable(el); tray.appendChild(el); });
  if (act === 'hats') {
    const none = document.createElement('button'); none.className = 'hat-pick none'; none.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>'; none.onclick = () => { S.pet.hat = null; save(); refreshPets(); SFX.click(); }; tray.appendChild(none);
    HATS.forEach(h => { const b = document.createElement('button'); b.className = 'hat-pick' + (S.pet.hat === h ? ' sel' : ''); b.innerHTML = HAT[h]; b.onclick = () => { S.pet.hat = h; save(); pets.forEach(p => p.setHat(h, p === sessPet)); $$('.hat-pick').forEach(x => x.classList.toggle('sel', x === b)); SFX.hat(); sessPet.play('wiggle'); sessPet.say(t('pet.hat'), t('pet.hatVoice')); }; tray.appendChild(b); });
  }
  if (act === 'bubbles') startBubbles();
  if (act === 'ball') startBall();
}
function makeDraggable(el) {
  let ghost = null, ox = 0, oy = 0;
  el.addEventListener('pointerdown', e => {
    if (!S.active || S.active.endedAt) return; e.preventDefault(); ac(); dragging = true;
    const r = el.getBoundingClientRect(); ox = e.clientX - r.left; oy = e.clientY - r.top;
    ghost = el.cloneNode(true); ghost.classList.add('dragging'); document.body.appendChild(ghost); el.classList.add('ghost');
    move(e); try { el.setPointerCapture(e.pointerId); } catch (_) {}
  });
  const move = e => { if (!ghost) return; ghost.style.left = e.clientX - ox + 'px'; ghost.style.top = e.clientY - oy + 'px'; };
  el.addEventListener('pointermove', move);
  const end = e => {
    if (!ghost) return; const pr = sessPet.rect();
    const hit = e.clientX > pr.left && e.clientX < pr.right && e.clientY > pr.top && e.clientY < pr.bottom;
    ghost.remove(); ghost = null; el.classList.remove('ghost'); dragging = false;
    if (hit) { care('feed'); sessPet.play('chomp', 1000); SFX.nom(); sessPet.hearts('❤️', 3); const L = tv('pet.eat'); const l = L[Math.random() * L.length | 0]; sessPet.say(l[0], Math.random() < .5 ? l[1] : false, 1800); }
  };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
}
function startBubbles() {
  const layer = $('#bubble-layer');
  const spawn = () => {
    const a = S.active; if (!a || a.endedAt) return;
    const b = document.createElement('div'); b.className = 'soap'; const s = 50 + Math.random() * 50;
    Object.assign(b.style, { width: s + 'px', height: s + 'px', left: 5 + Math.random() * 80 + '%', animationDuration: 6 + Math.random() * 3 + 's' });
    b.addEventListener('pointerdown', () => { if (b.classList.contains('popped')) return; b.classList.add('popped'); care('bubbles'); SFX.pop(); if (Math.random() < .35) { sessPet.play('boing'); SFX.giggle(); } setTimeout(() => b.remove(), 260); });
    b.addEventListener('animationend', () => { if (!b.classList.contains('popped')) b.remove(); });
    layer.appendChild(b);
    const winding = a.w1; bubbleT = setTimeout(spawn, winding ? 2200 : 900); // в последнюю минуту пузырей меньше
  };
  spawn();
}
function stopBubbles() { clearTimeout(bubbleT); $('#bubble-layer').innerHTML = ''; }
function startBall() {
  const ball = $('#ball'), area = $('#play-area'); ball.classList.remove('hidden'); ball.innerHTML = BALL_SVG;
  const W = area.clientWidth, H = area.clientHeight, size = 64;
  const st = { x: W * .15, y: H * .2, vx: 2.5, vy: 0 }; let lastHit = 0;
  ball.onpointerdown = e => { e.preventDefault(); ac(); if (!S.active || S.active.endedAt) return; st.vy = -14 - Math.random() * 4; st.vx = (Math.random() - .5) * 12; SFX.boing(); };
  const step = () => {
    st.vy += .45; st.x += st.vx; st.y += st.vy; st.vx *= .995;
    if (st.x < 0) { st.x = 0; st.vx = Math.abs(st.vx); } if (st.x > W - size) { st.x = W - size; st.vx = -Math.abs(st.vx); }
    if (st.y > H - size) { st.y = H - size; st.vy = -Math.abs(st.vy) * .55; if (Math.abs(st.vy) < 1.2) st.vy = 0; st.vx *= .9; }
    if (st.y < 0) { st.y = 0; st.vy = Math.abs(st.vy); }
    const pr = sessPet.rect(), ar = area.getBoundingClientRect(), cx = ar.left + st.x + size / 2, cy = ar.top + st.y + size / 2;
    if (st.vy > 0 && cx > pr.left + pr.width * .2 && cx < pr.right - pr.width * .2 && cy > pr.top + pr.height * .12 && cy < pr.top + pr.height * .4 && Date.now() - lastHit > 500) {
      lastHit = Date.now(); st.vy = -13; st.vx = (cx - (pr.left + pr.width / 2)) / 8; care('ball'); sessPet.play('boing'); SFX.boing(); if (Math.random() < .4) sessPet.say(t('pet.goal'), false, 1200);
    }
    ball.style.transform = `translate(${st.x}px,${st.y}px) rotate(${st.x * 3}deg)`;
    ballRaf = requestAnimationFrame(step);
  };
  cancelAnimationFrame(ballRaf); ballRaf = requestAnimationFrame(step);
}
function stopBall() { cancelAnimationFrame(ballRaf); $('#ball').classList.add('hidden'); }

/* ================= Копилка и награды ================= */
let editingRewards = false;
function renderJar() {
  $('#jar-count').textContent = S.stars;
  const js = $('#jar-stars'); js.innerHTML = '';
  const n = Math.min(S.stars, 40);
  for (let i = 0; i < n; i++) { const s = document.createElement('span'); s.innerHTML = ICON.star; const row = Math.floor(i / 5), col = i % 5; s.style.left = (col * 19 + (row % 2) * 9) + '%'; s.style.bottom = row * 24 + 'px'; s.style.animationDelay = i * .04 + 's'; s.style.transform = `rotate(${(i * 37) % 40 - 20}deg)`; js.appendChild(s); }
  const list = $('#rewards-list'); list.innerHTML = '';
  [...S.rewards].sort((a, b) => a.cost - b.cost).forEach(r => {
    const el = document.createElement('div'); el.className = 'reward';
    let stars = ''; for (let i = 0; i < r.cost; i++) stars += `<i class="ic ${i < S.stars ? '' : 'off'}">${ICON.star}</i>`;
    el.innerHTML = `<div class="reward-ico">${r.icon}</div><div class="reward-main"><div class="reward-title"></div><div class="reward-stars">${stars}</div></div>`;
    $('.reward-title', el).textContent = rTitle(r);
    if (S.stars >= r.cost) { const b = document.createElement('button'); b.className = 'btn primary'; b.textContent = t('jar.get'); b.onclick = () => gate(t('jar.redeemGate', { title: rTitle(r), cost: r.cost }), () => redeem(r)); el.appendChild(b); }
    list.appendChild(el);
  });
  $('#rewards-list').classList.toggle('hidden', editingRewards); $('#rewards-edit').classList.toggle('hidden', !editingRewards);
  if (editingRewards) renderRewardEdit();
}
function redeem(r) {
  if (S.stars < r.cost) return; S.stars -= r.cost; S.redemptions.push({ id: r.id, title: rTitle(r), cost: r.cost, at: new Date().toISOString() }); save();
  confetti(80); SFX.chime(); speak(t('jar.redeemVoice', { title: rTitle(r) })); toast(`🎁 ${rTitle(r)}!`); renderJar();
}
function renderRewardEdit() {
  const box = $('#rewards-edit-list'); box.innerHTML = '';
  S.rewards.forEach(r => {
    const el = document.createElement('div'); el.className = 'reward-edit';
    el.innerHTML = `<input class="text-input emoji-input" maxlength="4"><input class="text-input"><input class="text-input cost" type="number" min="1" max="99"><button class="del-btn">✕</button>`;
    const [ic, ti, co] = $$('input', el); ic.value = r.icon; ti.value = rTitle(r); ti.placeholder = t('jar.placeholder'); $('.del-btn', el).setAttribute('aria-label', t('jar.del')); co.value = r.cost;
    ic.oninput = () => { r.icon = ic.value || '🎁'; save(); }; ti.oninput = () => { r.title = ti.value; delete r.tkey; save(); }; co.oninput = () => { r.cost = Math.max(1, Math.min(99, Number(co.value) || 1)); save(); };
    $('.del-btn', el).onclick = () => { S.rewards = S.rewards.filter(x => x !== r); save(); renderRewardEdit(); };
    box.appendChild(el);
  });
}

/* ================= Дневник и статистика ================= */
let diaryDate = todayKey();
function renderDiary() {
  seg($('#mode-seg'), S.settings.mode, v => { S.settings.mode = v; if (v === 'baseline' && !S.settings.baselineStart) S.settings.baselineStart = todayKey(); day(diaryDate).phase = v; save(); renderDiary(); });
  $('#day-date').value = diaryDate;
  const d = day(diaryDate);
  $$('.stepper').forEach(st => { $('b', st).textContent = d[st.dataset.k]; const [m, p] = $$('button', st); m.onclick = () => { d[st.dataset.k] = Math.max(0, d[st.dataset.k] - 1); save(); renderDiary(); }; p.onclick = () => { d[st.dataset.k]++; save(); SFX.click(); renderDiary(); }; });
  scale($('#day-int'), 0, 5, d.maxIntensity, v => { d.maxIntensity = v; save(); });
  scale($('#day-interest'), 1, 5, d.interest, v => { d.interest = v; save(); });
  $('#day-notes').value = d.notes || '';
  $('#day-phase').textContent = t('diary.phase', { phase: t(d.phase === 'test' ? 'diary.phaseTest' : 'diary.phaseBase') });
  renderStats();
  const list = $('#sessions-list'); list.innerHTML = '';
  const ss = [...S.sessions].reverse();
  if (!ss.length) list.innerHTML = `<div class="small-text">${t('diary.noSessions')}</div>`;
  ss.slice(0, 30).forEach(s => {
    const el = document.createElement('div'); el.className = 'sess-row';
    const d0 = new Date(s.start);
    el.innerHTML = `<span>${d0.toLocaleDateString(t('meta.locale'), { day: 'numeric', month: 'short' })} ${d0.toLocaleTimeString(t('meta.locale'), { hour: '2-digit', minute: '2-digit' })} · ${t('common.min', { n: s.minutes })}</span><span>${s.star ? '★' : '·'} ${t('common.sec', { n: s.delaySec })}</span>`;
    const sel = document.createElement('select'); sel.innerHTML = `<option value="">${t('diary.tantrumQ')}</option>` + [0, 1, 2, 3, 4, 5].map(i => `<option value="${i}">${i}</option>`).join('');
    sel.value = s.tantrum == null ? '' : String(s.tantrum); sel.onchange = () => { s.tantrum = sel.value === '' ? null : Number(sel.value); save(); renderStats(); };
    el.appendChild(sel); list.appendChild(el);
  });
}
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const f1 = v => v == null ? '—' : (Math.round(v * 10) / 10).toLocaleString(t('meta.locale'));
function computeStats() {
  const days = Object.entries(S.days).map(([k, v]) => Object.assign({ date: k }, v));
  const base = days.filter(d => d.phase === 'baseline'), test = days.filter(d => d.phase === 'test');
  const ss = S.sessions.filter(s => s.phase !== 'baseline');
  const withT = ss.filter(s => s.tantrum != null);
  const calm = ss.filter(s => s.onTime && (s.tantrum == null || s.tantrum <= 1));
  const md = ss.filter(s => s.missionDone != null);
  return {
    baseDays: base.length, testDays: test.length,
    baseReq: avg(base.map(d => d.requests)), testReq: avg(test.map(d => d.requests)),
    baseTan: avg(base.map(d => d.tantrums)), baseInt: avg(base.filter(d => d.maxIntensity != null).map(d => d.maxIntensity)),
    testInt: avg(withT.map(s => s.tantrum)), sessions: ss.length,
    onTime: ss.length ? ss.filter(s => s.onTime).length / ss.length : null,
    calm: ss.length ? calm.length / ss.length : null,
    mission: md.length ? md.filter(s => s.missionDone).length / md.length : null,
    delay: avg(ss.map(s => s.delaySec)), interest: avg(test.filter(d => d.interest != null).map(d => d.interest)),
    stars: S.starsEarned,
  };
}
function renderStats() {
  const s = computeStats(), pct = v => v == null ? '—' : Math.round(v * 100) + '%';
  const cells = [
    [f1(s.baseReq), t('diary.stat.baseReq')], [f1(s.testReq), t('diary.stat.testReq')],
    [f1(s.baseInt), t('diary.stat.baseInt')], [f1(s.testInt), t('diary.stat.testInt')],
    [s.sessions, t('diary.stat.sessions')], [pct(s.calm), t('diary.stat.calm')],
    [pct(s.mission), t('diary.stat.mission')], [f1(s.interest), t('diary.stat.interest')],
  ];
  let html = '<div class="stat-grid">' + cells.map(c => `<div class="stat"><b>${c[0]}</b><span>${c[1]}</span></div>`).join('') + '</div>';
  const v = [];
  if (s.sessions >= 5) {
    const p = { p: pct(s.calm) };
    v.push(s.calm >= .7 ? ['ok', t('diary.v.calmOk', p)] : s.calm < .4 ? ['bad', t('diary.v.calmBad', p)] : ['warn', t('diary.v.calmWarn', p)]);
    if (s.baseInt != null && s.testInt != null) v.push(s.testInt <= s.baseInt * .5 ? ['ok', t('diary.v.intOk')] : s.testInt >= s.baseInt ? ['bad', t('diary.v.intBad')] : ['warn', t('diary.v.intWarn')]);
  }
  if (s.baseReq != null && s.testReq != null && s.testDays >= 3) {
    const ch = s.baseReq ? (s.testReq - s.baseReq) / s.baseReq : 0;
    const pc = Math.round(ch * 100);
    v.push(ch > .2 ? ['bad', t('diary.v.reqBad', { p: pc })] : ch > .1 ? ['warn', t('diary.v.reqWarn', { p: pc })] : ['ok', t('diary.v.reqOk', { p: (pc > 0 ? '+' : '') + pc })]);
  }
  if (v.length) html += '<div class="verdict">' + v.map(x => `<div class="${x[0]}">${x[1]}</div>`).join('') + '</div>';
  else html += `<p class="small-text" style="margin-top:8px">${t('diary.v.wait')}</p>`;
  $('#stats').innerHTML = html;
}
function csv(rows) { return '\ufeff' + rows.map(r => r.map(v => { const s = v == null ? '' : String(v); return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(';')).join('\n'); }
function download(name, text, type = 'text/csv') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
function exportSessions() {
  const rows = [tv('diary.csvS')];
  S.sessions.forEach(s => rows.push([s.date, s.start, s.minutes, s.endedAt, s.handedAt, s.delaySec, s.onTime ? 1 : 0, s.star ? 1 : 0, s.tantrum, s.mission, s.missionDone == null ? '' : s.missionDone ? 1 : 0, s.phase, s.notes]));
  download(`${t('diary.fileS')}-${todayKey()}.csv`, csv(rows));
}
function exportDays() {
  const rows = [tv('diary.csvD')];
  Object.keys(S.days).sort().forEach(k => { const d = S.days[k]; rows.push([k, d.phase, d.requests, d.tantrums, d.maxIntensity, d.interest, S.sessions.filter(s => s.date === k).length, d.notes]); });
  download(`${t('diary.fileD')}-${todayKey()}.csv`, csv(rows));
}

/* ================= Настройки ================= */
function renderSettings() {
  const st = S.settings;
  $('#set-name').value = N(); $('#set-voice').checked = st.voice; $('#set-sound').checked = st.sound;
  [0, 1].forEach(i => { $(`#p${i}-emoji`).value = st.parents[i].emoji; $(`#p${i}-dat`).value = st.parents[i].dat; });
  seg($('#set-grace'), st.graceSec, v => { st.graceSec = Number(v); save(); });
}

/* ================= Связываем всё ================= */
const onShow = {
  'scr-home': () => renderHome(), 'scr-jar': () => { editingRewards = false; renderJar(); },
  'scr-diary': () => renderDiary(), 'scr-settings': () => renderSettings(),
};
function init() {
  load();
  const after = () => {
  applyI18n(); applyIcons(); markLang();
  $$('.lang-pick button').forEach(b => b.onclick = () => { SFX.click(); setLang(b.dataset.lang); });
  homePet = new Pet($('#pet-home-host')); sessPet = new Pet($('#pet-session-host')); endPet = new Pet($('#pet-end-host'));
  $('#file-camera').addEventListener('change', onFile); $('#file-gallery').addEventListener('change', onFile);
  $('#btn-demo').onclick = useDemo;
  initCrop(); initBg(); initEyes();
  $$('[data-back]').forEach(b => b.onclick = () => show(b.dataset.back));
  $('#btn-name-next').onclick = () => {
    const n = $('#pet-name').value.trim(); if (!n) { toast(t('name.need')); $('#pet-name').focus(); return; }
    S.pet.name = n; refreshPets();
    if (S.onboarded) { save(); show('scr-home'); return; }
    save(); show('scr-mode');
  };
  $('#btn-mode-baseline').onclick = () => { S.settings.mode = 'baseline'; S.settings.baselineStart = todayKey(); S.onboarded = true; day().phase = 'baseline'; save(); show('scr-home'); };
  $('#btn-mode-test').onclick = () => { S.settings.mode = 'test'; S.onboarded = true; day().phase = 'test'; save(); show('scr-home'); };
  // главный экран
  $('#pet-home-host').addEventListener('pointerdown', () => { ac(); homeTap(); });
  holdable($('#btn-start'), startSession);
  $('#btn-open-jar').onclick = () => show('scr-jar');
  $$('#home-rings .ring-btn').forEach(b => b.onclick = () => { SFX.click(); gate(t('home.give', { n: S.settings.minutes }), () => startSession(b.dataset.act)); });
  $('#btn-open-diary').onclick = () => gate(t('diary.title'), () => show('scr-diary'));
  $('#btn-open-settings').onclick = () => gate(t('settings.title'), () => show('scr-settings'));
  const bump = (id, k) => { const d = day(); d[k]++; save(); renderHome(); const b = $(id); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); SFX.click(); };
  $('#btn-req-plus').onclick = () => bump('#btn-req-plus', 'requests');
  $('#btn-tan-plus').onclick = () => bump('#btn-tan-plus', 'tantrums');
  $('#btn-req-plus-test').onclick = () => { day().requests++; save(); renderHome(); SFX.click(); };
  $('#btn-go-test').onclick = () => gate(t('home.goTestGate'), () => { S.settings.mode = 'test'; { const d = day(); if (!d.requests && !d.tantrums) d.phase = 'test'; } save(); renderHome(); toast(t('home.testStarted')); });
  // сеанс
  $$('.act-btn').forEach(b => b.onclick = () => { if (!S.active || S.active.endedAt) return; SFX.click(); setActivity(b.dataset.act); });
  $('#pet-session-host').addEventListener('pointerdown', () => { if (!S.active || S.active.endedAt) return; sessPet.play('boing'); SFX.boing(); sessPet.hearts('❤️', 2); if (Math.random() < .5) { const l = TAP_LINES()[Math.random() * 3 | 0]; sessPet.say(l[0], l[1], 1800); } });
  holdable($('#btn-stop'), () => { if (S.active) { S.active.end = Date.now(); save(); endSession(); } });
  holdable($('#btn-confirm'), confirmHandover);
  $('#btn-mission-say').onclick = () => { const a = S.active; if (a) speak(mission(a.mission).text); };
  $('#pet-end-host').addEventListener('pointerdown', () => { endPet.say(t('pet.sleeping'), t('pet.sleepingVoice'), 2600); });
  $('#btn-res-save').onclick = () => saveResult(false); $('#btn-res-skip').onclick = () => saveResult(true);
  // копилка
  $('#btn-edit-rewards').onclick = () => { if (editingRewards) { editingRewards = false; renderJar(); return; } gate(t('jar.edit'), () => { editingRewards = true; renderJar(); }); };
  $('#btn-add-reward').onclick = () => { S.rewards.push({ id: uid(), icon: '🎁', title: t('jar.newReward'), cost: 5 }); save(); renderRewardEdit(); };
  $('#btn-rewards-done').onclick = () => { S.rewards = S.rewards.filter(r => r.tkey || r.title.trim()); save(); editingRewards = false; renderJar(); };
  // дневник
  $('#day-date').onchange = e => { diaryDate = e.target.value || todayKey(); renderDiary(); };
  $('#day-notes').oninput = e => { day(diaryDate).notes = e.target.value; save(); };
  $('#btn-csv-sessions').onclick = exportSessions; $('#btn-csv-days').onclick = exportDays;
  // настройки
  $('#set-name').oninput = e => { if (e.target.value.trim()) { S.pet.name = e.target.value.trim(); save(); } };
  $('#set-voice').onchange = e => { S.settings.voice = e.target.checked; save(); };
  $('#set-sound').onchange = e => { S.settings.sound = e.target.checked; save(); };
  $('#btn-test-voice').onclick = () => { const was = S.settings.voice; S.settings.voice = true; speak(t('pet.testVoice', { name: N() })); S.settings.voice = was; if (!('speechSynthesis' in window)) toast(t('settings.noVoice')); };
  [0, 1].forEach(i => { $(`#p${i}-emoji`).oninput = e => { S.settings.parents[i].emoji = e.target.value || '🙂'; save(); }; $(`#p${i}-dat`).oninput = e => { S.settings.parents[i].dat = e.target.value || tv('parents')[i]; save(); }; });
  $('#btn-new-photo').onclick = () => show('scr-welcome');
  $('#btn-export-json').onclick = () => download(`capybara-backup-${todayKey()}.json`, JSON.stringify(S), 'application/json');
  $('#btn-reset').onclick = () => { if (confirm(t('settings.resetConfirm'))) { localStorage.removeItem(KEY); location.reload(); } };
  // замок
  holdable($('#gate-hold'), () => { $('#gate').classList.add('hidden'); const cb = gateCb; gateCb = null; cb && cb(); });
  $('#gate-cancel').onclick = () => { $('#gate').classList.add('hidden'); gateCb = null; };
  // восстановление после перезагрузки
  if (!S.onboarded || !S.pet) show('scr-welcome');
  else if (S.active && !S.active.endedAt && Date.now() < S.active.end) openSession(false);
  else if (S.active) { if (!S.active.endedAt) { S.active.endedAt = S.active.end; save(); } openEnd(false); }
  else show('scr-home');
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.active && !S.active.endedAt) requestWake(); });
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
  };
  migrateDemoPet().then(after).catch(after);
}
document.addEventListener('DOMContentLoaded', init);
