/* v0.9.11 — «Играть с Капибарой»: меню и 5 игр (гонки, ловля, кубический мир, превращение, футбол).
   Таймер сессии идёт как обычно: когда пора — app.js откроет напоминание, а show() остановит текущую игру.
   Кубический мир (three.js) грузится только при входе в него (walk3d.js). */
'use strict';
const ARC = { cur: null, id: null, imgs: {} };
const ARC_GAMES = [
  { id: 'race', color: '#FFE3C2' }, { id: 'catch', color: '#FFE7C2' },
  { id: 'walk', color: '#D7F0D2' }, { id: 'goal', color: '#D9ECFA' },
  { id: 'makeover', color: '#F3E4FF', wide: true },
];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.random() * a.length | 0];
function arcImage(src) {
  if (!src) return null;
  if (ARC.imgs[src]) return ARC.imgs[src];
  const im = new Image(); im.decoding = 'async'; im.src = src; const ks = Object.keys(ARC.imgs); if (ks.length > 3) delete ARC.imgs[ks[0]]; ARC.imgs[src] = im; return im;
}
function arcPetImg() { return arcImage(S.pet && S.pet.img); }
/* базовый (оригинальный) питомец — на нём одеваем, чтобы вещи вставали по меркам глаз */
function arcBasePet() { const o = (S.looks || []).find(l => l.orig); return (S.pet && S.pet.lookId && o) ? Object.assign({ name: S.pet.name }, o.pet) : S.pet; }
function arcSay(host, text, ms = 1800) {
  let b = host.querySelector('.arc-toast'); if (!b) { b = document.createElement('div'); b.className = 'arc-toast'; host.appendChild(b); }
  b.textContent = text; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
  clearTimeout(b._t); b._t = setTimeout(() => b.classList.remove('show'), ms);
}
function arcCanvas(host) {
  const cv = document.createElement('canvas'); cv.className = 'arc-cv'; host.appendChild(cv);
  const g = cv.getContext('2d'); const st = { cv, g, W: 0, H: 0, dpr: 1 };
  const fit = () => { const r = host.getBoundingClientRect(); st.dpr = Math.min(2, window.devicePixelRatio || 1); st.W = Math.max(200, r.width); st.H = Math.max(300, r.height); cv.width = st.W * st.dpr; cv.height = st.H * st.dpr; cv.style.width = st.W + 'px'; cv.style.height = st.H + 'px'; g.setTransform(st.dpr, 0, 0, st.dpr, 0, 0); };
  fit(); st.fit = fit; return st;
}
function arcLoop(step) {
  let raf = 0, last = performance.now(), on = true;
  const f = now => { if (!on) return; const dt = Math.min(0.05, (now - last) / 1000); last = now; step(dt, now); raf = requestAnimationFrame(f); };
  raf = requestAnimationFrame(f);
  return () => { on = false; cancelAnimationFrame(raf); };
}
function arcHud(host, html) { const d = document.createElement('div'); d.className = 'arc-hud'; d.innerHTML = html || ''; host.appendChild(d); return d; }
function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function star(g, x, y, r, n = 5, k = .5) { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / n, rr = i % 2 ? r * k : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); }

/* ================= Меню ================= */
const ARC_ICONS = {
  race: '<svg viewBox="0 0 96 96"><rect x="14" y="46" width="68" height="24" rx="12" fill="#F26B6B"/><rect x="30" y="34" width="34" height="20" rx="9" fill="#FF9B8F"/><circle cx="30" cy="72" r="10" fill="#3E4958"/><circle cx="66" cy="72" r="10" fill="#3E4958"/><circle cx="30" cy="72" r="4" fill="#CFD8E3"/><circle cx="66" cy="72" r="4" fill="#CFD8E3"/><path d="M10 26h14M4 36h16M12 46h8" stroke="#F2B84B" stroke-width="5" stroke-linecap="round"/></svg>',
  walk: '<svg viewBox="0 0 96 96"><rect x="8" y="58" width="80" height="26" rx="4" fill="#8ACB7A"/><rect x="8" y="58" width="80" height="7" fill="#6DB35C"/><rect x="56" y="36" width="24" height="22" rx="3" fill="#F2B84B"/><rect x="56" y="36" width="24" height="6" fill="#F6CB6B"/><rect x="26" y="24" width="20" height="20" rx="3" fill="#C88E5A"/><rect x="29" y="44" width="14" height="14" rx="2" fill="#6FB4F2"/><circle cx="32" cy="32" r="2.500" fill="#2B2B2B"/><circle cx="40" cy="32" r="2.500" fill="#2B2B2B"/><circle cx="68" cy="22" r="7" fill="#FFD25E" stroke="#E0A93A" stroke-width="3"/></svg>',
  dress: '<svg viewBox="0 0 96 96"><path d="M24 40h48l-6 12H30z" fill="#3E4958"/><rect x="34" y="14" width="28" height="28" rx="4" fill="#3E4958"/><rect x="34" y="32" width="28" height="6" fill="#F26B6B"/><circle cx="34" cy="66" r="12" fill="none" stroke="#F2B84B" stroke-width="6"/><circle cx="62" cy="66" r="12" fill="none" stroke="#F2B84B" stroke-width="6"/><path d="M46 66h4" stroke="#F2B84B" stroke-width="6"/></svg>',
  goal: '<svg viewBox="0 0 96 96"><path d="M10 64V20h76v44" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"/><path d="M16 26h64v38H16z" fill="none" stroke="#C9DCEB" stroke-width="2" stroke-dasharray="4 4"/><circle cx="48" cy="72" r="14" fill="#fff" stroke="#3E4958" stroke-width="3"/><path d="M48 62l6 5-2 8h-8l-2-8z" fill="#3E4958"/></svg>',
  makeover: '<svg viewBox="0 0 96 96"><circle cx="48" cy="48" r="36" fill="#E9D2FF"/><rect x="42" y="18" width="12" height="22" rx="6" fill="#6B5AE0"/><rect x="30" y="36" width="36" height="28" rx="14" fill="#6B5AE0"/><circle cx="38" cy="50" r="3.5" fill="#F7F2FF"/><path d="M68 22l4 8 8 3-8 3-4 8-4-8-8-3 8-3z" fill="#FFD25E"/><path d="M76 52l3 6 6 2-6 2-3 6-3-6-6-2 6-2z" fill="#FF9B8F"/></svg>',
  catch: '<svg viewBox="0 0 96 96"><ellipse cx="48" cy="78" rx="26" ry="10" fill="#E7C398"/><path d="M22 62c0 14 12 22 26 22s26-8 26-22c-4 8-14 12-26 12S26 70 22 62z" fill="#E8B87A"/><path d="M28 60q20-16 40 0" fill="none" stroke="#C99258" stroke-width="4" stroke-linecap="round"/><circle cx="22" cy="28" r="12" fill="#F8E1A8"/><ellipse cx="22" cy="22" rx="5" ry="8" fill="#E85D5D"/><circle cx="74" cy="26" r="12" fill="#F8E1A8"/><ellipse cx="74" cy="20" rx="5" ry="8" fill="#E85D5D"/><circle cx="18" cy="26" r="1.6" fill="#3E4958"/><circle cx="24" cy="26" r="1.6" fill="#3E4958"/><circle cx="70" cy="24" r="1.6" fill="#3E4958"/><circle cx="76" cy="24" r="1.6" fill="#3E4958"/><path d="M36 18c6 10 10 22 10 34" fill="none" stroke="#F2A04A" stroke-width="5" stroke-linecap="round"/><circle cx="46" cy="14" r="6" fill="#7DBF5A"/></svg>',
};
function renderArcadeMenu() {
  const box = $('#arc-menu'); box.innerHTML = '';
  ARC_GAMES.forEach(gm => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'arc-tile' + (gm.wide ? ' arc-wide' : ''); b.dataset.game = gm.id; b.style.background = gm.color;
    b.innerHTML = '<span class="arc-ico">' + ARC_ICONS[gm.id] + '</span><span class="arc-name"></span><span class="arc-sub"></span>';
    b.querySelector('.arc-name').textContent = t('arcade.games.' + gm.id + '.name', { name: N() });
    b.querySelector('.arc-sub').textContent = t('arcade.games.' + gm.id + '.sub', { name: N() });
    b.onclick = () => { SFX.click(); if (gm.id === 'makeover') openMakeover(); else openArcadeGame(gm.id); };
    box.appendChild(b);
  });
}
function openArcade() {
  const a = S.active; if (a) { a.greeted = true; a.stage = 'arcade'; save(); }
  stopArcadeGame(); clearPlayTimers && clearPlayTimers();
  renderArcadeMenu(); show('scr-arcade'); renderSessionBits(); startTick();
  if (!arcadePet) { arcadePet = new Pet($('#pet-arc-host')); arcadePet.enableTouch(); } arcadePet.refresh(); arcadePet.mood('joy');
}
let arcadePet = null;
function openArcadeGame(id) {
  stopArcadeGame();
  show('scr-game'); $('#game-title').textContent = t('arcade.games.' + id + '.name', { name: N() });
  const host = $('#arc-host'); host.innerHTML = ''; host.dataset.game = id;
  ARC.id = id; window.__arc = { game: id };
  requestAnimationFrame(() => {
    if (ARC.id !== id) return;
    try { const start = ({ race: gameRace, walk: gameWalk, goal: gameGoal, catch: gameCatch })[id]; ARC.cur = start ? (start(host) || null) : null; }
    catch (e) { console.warn('arcade', e); arcSay(host, t('arcade.oops')); }
  });
  renderSessionBits();
}
function stopArcadeGame() {
  if (ARC.cur && ARC.cur.stop) { try { ARC.cur.stop(); } catch (e) {} }
  ARC.cur = null; ARC.id = null; const h = $('#arc-host'); if (h) { h.innerHTML = ''; delete h.dataset.game; }
}
function backToChoice() {
  stopArcadeGame(); const a = S.active; if (!a) return show('scr-home');
  a.stage = 'greet'; save(); show('scr-play'); showPlayStage('greet'); playPet.refresh(); playPet.mood('joy');
  $('#greet-bubble').classList.remove('show'); $('#stroke-hint').classList.add('hidden'); $('#stroke-hand').classList.add('hidden');
  $('#play-choice').classList.remove('hidden');
}
function initArcade() {
  $('#btn-choice-capy').onclick = () => { SFX.boing(); openArcade(); };
  $('#btn-wait-capy').onclick = () => { SFX.boing(); openArcade(); };
  $('#btn-arc-back').onclick = () => { SFX.click(); backToChoice(); };
  $('#btn-game-back').onclick = () => { SFX.click(); openArcade(); };
  holdable($('#btn-arc-adult'), () => parentGate(() => show('scr-parent')));
}

/* ================= a) Гонки (v0.9.2: руль наклоном по умолчанию; уровни, сердца, рекорды) ================= */
const RACE_SPEEDS = [.40, .52, .66, .82, .98, 1.12, 1.26, 1.40];   // v0.9.28: 8 уровней — 7 и 8 быстрее шестого
const RACE_LEVEL_SECS = 28;
const RACE_CARROT = 15, RACE_STAR = 40;
const RACE_EMOJIS = ['👨', '👩', '🧒', '👧', '👦', '👴', '👵', '🐶', '🐱', '🦄', '⭐', '🎮', '🚗', '👑', '🦊', '🐻'];
function raceScore(st) { return Math.round(st.dist) + st.carrots * RACE_CARROT + st.stars * RACE_STAR; }
function racePlayerHasScores(p, r) {
  if (!p) return false;
  if ((p.best || 0) > 0) return true;
  if (p.bests && Object.values(p.bests).some(v => Number(v) > 0)) return true;
  if ((r.runs || []).some(x => x.playerId === p.id)) return true;
  const boards = r.boards || {};
  for (const g of Object.keys(boards)) {
    if ((boards[g] || []).some(x => x.playerId === p.id)) return true;
  }
  return false;
}
function raceEnsure() {
  if (!S.race || !Array.isArray(S.race.players) || !S.race.players.length) S.race = { players: [], current: 'kid', runs: [] };
  if (!Array.isArray(S.race.runs)) S.race.runs = [];
  const have = id => S.race.players.some(p => p.id === id);
  if (!have('kid')) S.race.players.unshift({ id: 'kid', name: t('arcade.race.kid'), emoji: '🧒', best: 0, bestAt: 0 });
  // v0.9.18: по умолчанию только ребёнок; неиспользуемого «Папу» убираем, рекорды оставляем
  const dad = S.race.players.find(p => p.id === 'dad');
  if (dad && !dad.custom && !racePlayerHasScores(dad, S.race)) {
    S.race.players = S.race.players.filter(p => p.id !== 'dad');
    if (S.race.current === 'dad') S.race.current = 'kid';
    if (typeof save === 'function') save(true);
  }
  if (!S.race.players.some(p => p.id === S.race.current)) S.race.current = (S.race.players.find(p => p.id === 'kid') || S.race.players[0]).id;
  return S.race;
}
function racePName(p) { return (!p.custom && (p.id === 'dad' || p.id === 'kid')) ? t('arcade.race.' + p.id) : (p.name || ''); }
function raceCur() { const r = raceEnsure(); return r.players.find(p => p.id === r.current) || r.players[0]; }
function raceDate(ts) { try { return new Date(ts).toLocaleDateString(I18N.lang === 'ru' ? 'ru-RU' : 'en-GB', { day: 'numeric', month: 'short' }); } catch (e) { return ''; } }

function arcadeBest(p, game) { return game === 'race' ? (p.best || 0) : ((p.bests && p.bests[game]) || 0); }
function arcadeSetBest(p, game, score) {
  if (game === 'race') { p.best = score; p.bestAt = Date.now(); return; }
  p.bests = p.bests || {}; p.bestAts = p.bestAts || {}; p.bests[game] = score; p.bestAts[game] = Date.now();
}
function arcadeRuns(game) {
  raceEnsure();
  if (game === 'race') return S.race.runs;
  S.race.boards = S.race.boards || {};
  if (!Array.isArray(S.race.boards[game])) S.race.boards[game] = [];
  return S.race.boards[game];
}
function arcadePushRun(game, run) {
  const next = arcadeRuns(game).concat([run]).sort((a, b) => b.score - a.score || b.at - a.at).slice(0, 40);
  if (game === 'race') S.race.runs = next; else S.race.boards[game] = next;
  return next;
}


function gameRace(host) {
  const C = arcCanvas(host), g = C.g, pet = arcPetImg();
  raceEnsure();
  const hud = arcHud(host, '<span class="pill race-hearts" id="race-h"></span><span class="pill"><b class="car">🥕</b> <span id="race-c">0</span></span><span class="pill"><b>⭐</b> <span id="race-s">0</span></span><span class="pill" id="race-score">0</span><span class="pill race-lvl" id="race-lvl"></span>');
  const recBtn = document.createElement('button'); recBtn.type = 'button'; recBtn.className = 'arc-chip race-flat hidden'; recBtn.textContent = t('arcade.race.recenter'); host.appendChild(recBtn);
  const st = { phase: 'pick', level: 1, lane: 0, target: 0, speed: RACE_SPEEDS[0], dist: 0, objs: [], carrots: 0, stars: 0, bump: 0, spawn: 0, t: 0, driveT: 0, tilt: false, tap: false, hits: 0, hearts: 3, ended: false, cal: { ready: false, g0: 0, samples: 0, sum: 0 }, lastAxis: null, wantTilt: false };
  const TILT = { dz: 5, range: 16, snap: .2, wait: 700 };
  const api = { game: 'race', st, levelSecs: RACE_LEVEL_SECS, speeds: RACE_SPEEDS, tiltCfg: TILT };
  window.__arc = api;

  const LW = () => C.W * .3;
  const HY = () => C.H * .34;
  const proj = z => { const f = 1 / (1 + z * 7), p = (f - 1 / 8) / (7 / 8); return p; };
  const screenAngle = () => {
    if (screen.orientation && typeof screen.orientation.angle === 'number') return screen.orientation.angle;
    if (typeof window.orientation === 'number') return window.orientation;
    return 0;
  };
  const tiltAxis = (e, ang) => {
    const a = ((((ang != null ? ang : screenAngle()) % 360) + 360) % 360), b = e.beta, g = e.gamma;
    if (b == null && g == null) return null;
    if (a === 90) return b || 0;
    if (a === 270) return -(b || 0);
    if (a === 180) return -(g || 0);
    return g || 0; // портрет и остальные углы: влево-вправо — gamma
  };
  const resetCal = () => { st.cal = { ready: false, g0: 0, samples: 0, sum: 0, angle: screenAngle() }; };
  const applyTilt = v => {
    if (!st.cal.ready) {
      st.cal.sum += v; st.cal.samples++;
      if (st.cal.samples >= 5) {
        st.cal.g0 = st.cal.sum / st.cal.samples; st.cal.ready = true; st.cal.angle = screenAngle();
        recBtn.classList.remove('hidden');
        if (!st.hintedTilt) { st.hintedTilt = true; arcSay(host, t('arcade.race.hintTilt'), 2400); }
      }
      return;
    }
    if (st.cal.angle != null && screenAngle() !== st.cal.angle) { resetCal(); st.cal.sum = v; st.cal.samples = 1; return; }
    let x = v - st.cal.g0;
    if (Math.abs(x) < TILT.dz) x = 0;
    else x = (x - Math.sign(x) * TILT.dz) / TILT.range;
    let tgt = clamp(x, -1, 1);
    const snapped = Math.round(tgt);
    if (Math.abs(tgt - snapped) < TILT.snap) tgt = snapped;
    st.target = tgt;
  };
  const enableTap = (say) => {
    st.tilt = false; st.tap = true; recBtn.classList.add('hidden');
    if (say) arcSay(host, t('arcade.race.hintTap'), 3000);
  };
  const enableTilt = () => { st.tilt = true; st.tap = false; };
  const steerTap = d => { if (st.phase !== 'run' || !st.tap) return; st.target = clamp(Math.round(st.target) + d, -1, 1); SFX.pop(); };
  const onDown = e => {
    if (st.phase !== 'run' || !st.tap) return;
    if (e.target.closest('.race-overlay, .arc-chip')) return;
    e.preventDefault();
    const r = C.cv.getBoundingClientRect(); steerTap(e.clientX - r.left < r.width / 2 ? -1 : 1);
  };
  const onKey = e => {
    if (st.phase !== 'run' || !st.tap) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.key === 'ArrowLeft') steerTap(-1); if (e.key === 'ArrowRight') steerTap(1);
  };
  const onTilt = e => {
    if (st.phase !== 'run' || st.ended) return;
    const v = tiltAxis(e);
    if (v == null) return;
    st.lastAxis = v;
    if (!st.wantTilt) return;
    if (!st.tilt) enableTilt();
    clearTimeout(st.tiltWait);
    applyTilt(v);
  };
  const onOrientChange = () => { if (st.phase === 'run' && st.tilt) resetCal(); };
  recBtn.onclick = () => {
    if (!st.tilt || st.phase !== 'run') return;
    if (st.lastAxis == null) { resetCal(); return; }
    st.cal = { ready: true, g0: st.lastAxis, samples: 5, sum: st.lastAxis * 5, angle: screenAngle() };
    st.target = 0; SFX.pop(); arcSay(host, t('arcade.race.recentered'), 1600);
  };
  C.cv.addEventListener('pointerdown', onDown); window.addEventListener('keydown', onKey); window.addEventListener('deviceorientation', onTilt);
  window.addEventListener('orientationchange', onOrientChange);
  try { screen.orientation && screen.orientation.addEventListener('change', onOrientChange); } catch (e) {}
  window.addEventListener('resize', C.fit);

  let raceNextSpawn = 0;
  const KINDS = ['cone', 'puddle', 'log', 'carrot', 'carrot', 'carrot', 'star'];
  function spawn() {
    const free = [-1, 0, 1]; let n = Math.random() < .35 ? 2 : 1;
    const lanes = free.sort(() => Math.random() - .5).slice(0, n);
    lanes.forEach((ln, i) => { let k = pick(KINDS); if (i === 1 && ['cone', 'puddle', 'log'].includes(k)) k = 'carrot'; st.objs.push({ lane: ln, z: 1, k }); });
    if (Math.random() < .6) st.objs.push({ lane: pick([-2.3, 2.3]), z: 1, k: 'tree', deco: true });
    // v0.9.28: на уровнях 7–8 (быстрее) следующая волна появляется чуть позже — расстояние между рядами растёт, чтобы успеть перестроиться
    raceNextSpawn = rnd(.75, 1.15) * (1 + .25 * Math.max(0, st.level - 6));
  }
  function drawObj(o, x, y, s) {
    g.save(); g.translate(x, y);
    const u = s * C.W * .11;
    if (o.k === 'cone') { g.fillStyle = '#F59B4C'; g.beginPath(); g.moveTo(-u * .5, 0); g.lineTo(0, -u * 1.2); g.lineTo(u * .5, 0); g.fill(); g.fillStyle = '#fff'; g.fillRect(-u * .3, -u * .55, u * .6, u * .16); g.fillStyle = '#E07F33'; rrect(g, -u * .65, -u * .12, u * 1.3, u * .2, u * .08); g.fill(); }
    else if (o.k === 'puddle') { g.fillStyle = '#8FC6EA'; g.beginPath(); g.ellipse(0, -u * .15, u * .8, u * .25, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.ellipse(-u * .2, -u * .2, u * .25, u * .07, 0, 0, 7); g.fill(); }
    else if (o.k === 'log') { g.fillStyle = '#A8754A'; rrect(g, -u * .8, -u * .5, u * 1.6, u * .45, u * .2); g.fill(); g.fillStyle = '#D9A877'; g.beginPath(); g.ellipse(u * .72, -u * .28, u * .14, u * .22, 0, 0, 7); g.fill(); }
    else if (o.k === 'carrot') { g.rotate(.4); g.fillStyle = '#F58A3A'; g.beginPath(); g.moveTo(-u * .22, -u * .9); g.quadraticCurveTo(0, -u * 1.05, u * .22, -u * .9); g.lineTo(0, 0); g.closePath(); g.fill(); g.fillStyle = '#6DB35C'; g.beginPath(); g.ellipse(-u * .1, -u * 1.05, u * .08, u * .22, -.4, 0, 7); g.ellipse(u * .1, -u * 1.05, u * .08, u * .22, .4, 0, 7); g.fill(); }
    else if (o.k === 'star') { g.fillStyle = '#FFD25E'; g.strokeStyle = '#E8A93A'; g.lineWidth = Math.max(1, u * .08); star(g, 0, -u * .6, u * .55); g.fill(); g.stroke(); }
    else if (o.k === 'tree') { g.fillStyle = '#A8754A'; g.fillRect(-u * .12, -u * .7, u * .24, u * .7); g.fillStyle = '#7CC36B'; g.beginPath(); g.arc(0, -u * 1.25, u * .7, 0, 7); g.fill(); g.fillStyle = '#93D383'; g.beginPath(); g.arc(-u * .2, -u * 1.45, u * .32, 0, 7); g.fill(); }
    g.restore();
  }
  function drawKart(x, y) {
    const u = C.W * .2, wob = st.bump > 0 ? Math.sin(st.t * 40) * .12 : 0;
    g.save(); g.translate(x, y); g.rotate(wob + (st.target - st.lane) * .12);
    g.fillStyle = 'rgba(40,50,60,.18)'; g.beginPath(); g.ellipse(0, u * .32, u * .62, u * .12, 0, 0, 7); g.fill();
    if (pet && pet.complete && pet.naturalWidth) {
      g.save(); rrect(g, -u, -u * 1.6, u * 2, u * 1.55, 0); g.clip();
      g.drawImage(pet, -u * .62, -u * 1.15, u * 1.24, u * 1.24); g.restore();
    }
    g.fillStyle = '#3E4958'; [-.5, .5].forEach(k => { rrect(g, k * u - u * .16, u * .02, u * .32, u * .3, u * .1); g.fill(); });
    const grd = g.createLinearGradient(0, -u * .1, 0, u * .3); grd.addColorStop(0, '#FF8A80'); grd.addColorStop(1, '#E85D5D');
    g.fillStyle = grd; rrect(g, -u * .62, -u * .12, u * 1.24, u * .38, u * .16); g.fill();
    g.fillStyle = '#FFD25E'; g.beginPath(); g.arc(-u * .42, u * .06, u * .06, 0, 7); g.arc(u * .42, u * .06, u * .06, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.font = '800 ' + Math.round(u * .16) + 'px Nunito, sans-serif'; g.textAlign = 'center'; g.fillText(String(st.level), 0, u * .16);
    g.restore();
  }
  function paintRoad(moving) {
    const W = C.W, H = C.H, hy = HY(), cx = W / 2;
    const sky = g.createLinearGradient(0, 0, 0, hy); sky.addColorStop(0, '#BFE3FA'); sky.addColorStop(1, '#EAF6FD'); g.fillStyle = sky; g.fillRect(0, 0, W, hy + 2);
    g.fillStyle = '#CFE9C5'; g.beginPath(); g.ellipse(W * .2, hy + 6, W * .45, H * .07, 0, Math.PI, 0); g.ellipse(W * .85, hy + 6, W * .4, H * .09, 0, Math.PI, 0); g.fill();
    g.fillStyle = '#fff'; [[.2, .1], [.7, .16]].forEach(([a, b]) => { const x = ((a * W + st.t * 8) % (W + 120)) - 60; g.beginPath(); g.arc(x, b * H, 18, 0, 7); g.arc(x + 20, b * H - 8, 22, 0, 7); g.arc(x + 42, b * H, 16, 0, 7); g.fill(); });
    const N = 48;
    for (let i = N - 1; i >= 0; i--) {
      const z0 = i / N, z1 = (i + 1) / N, p0 = proj(z0), p1 = proj(z1);
      const y0 = hy + (H - hy) * p0, y1 = hy + (H - hy) * p1;
      const w0 = lerp(W * .03, LW() * 1.75, p0), w1 = lerp(W * .03, LW() * 1.75, p1);
      const band = Math.floor(z0 * 18 + st.dist) % 2 === 0;
      g.fillStyle = band ? '#A8DB95' : '#9AD286'; g.fillRect(0, y1, W, y0 - y1 + 1);
      const quad = (wa, wb, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(cx - wa, y0); g.lineTo(cx + wa, y0); g.lineTo(cx + wb, y1); g.lineTo(cx - wb, y1); g.fill(); };
      quad(w0 * 1.1, w1 * 1.1, band ? '#F26B6B' : '#fff');
      quad(w0, w1, band ? '#BCC6D0' : '#B3BEC9');
      if (band) { [-1 / 3, 1 / 3].forEach(k => { g.fillStyle = '#F4F7FA'; g.beginPath(); g.moveTo(cx + w0 * k - w0 * .02, y0); g.lineTo(cx + w0 * k + w0 * .02, y0); g.lineTo(cx + w1 * k + w1 * .02, y1); g.lineTo(cx + w1 * k - w1 * .02, y1); g.fill(); }); }
    }
    st.objs.slice().sort((a, b) => b.z - a.z).forEach(o => {
      const p = proj(Math.max(0, o.z)), y = hy + (H - hy) * p, w = lerp(W * .03, LW() * 1.75, p);
      drawObj(o, cx + o.lane * w * .66, y, .15 + .85 * p);
    });
    const ky = H * .88, kw = lerp(W * .03, LW() * 1.75, (ky - hy) / (H - hy));
    drawKart(cx + st.lane * kw * .66, ky);
    if (!moving) return;
    $('#race-c', hud).textContent = st.carrots; $('#race-s', hud).textContent = st.stars;
    $('#race-score', hud).textContent = String(raceScore(st));
    const h = $('#race-h', hud); if (h) h.innerHTML = [0, 1, 2].map(i => i < st.hearts ? '❤️' : '🤍').join('');
    const lv = $('#race-lvl', hud);
    if (lv) {
      const bars = RACE_SPEEDS.map((_, i) => '<i class="' + (i < st.level ? 'on' : '') + '"></i>').join('');
      lv.innerHTML = t('arcade.race.lvl', { n: st.level }) + '<span class="race-bars">' + bars + '</span>';
    }
  }

  function setLevel(n, toast) {
    const max = RACE_SPEEDS.length, L = clamp(n | 0, 1, max);
    const up = L > st.level;
    st.level = L; st.speed = RACE_SPEEDS[L - 1];
    if (up && toast !== false) {
      const msg = L >= max ? t('arcade.race.maxSpeed', { n: L }) : t('arcade.race.levelUp', { n: L });
      arcSay(host, msg, 2200); SFX.chime(); if (typeof nativeHaptic === 'function') nativeHaptic('success');
      hud.classList.add('lvl-pop'); setTimeout(() => hud.classList.remove('lvl-pop'), 700);
    }
  }
  function crash() {
    if (st.phase !== 'run' || st.bump > 0 || st.ended) return false;
    st.bump = .7; st.hits++; st.hearts = Math.max(0, st.hearts - 1);
    SFX.boing(); if (typeof nativeHaptic === 'function') nativeHaptic('heavy'); arcSay(host, pick(tv('arcade.race.bump') || ['Ой!']), 1400);
    if (st.hearts <= 0) { st.ended = true; setTimeout(() => { if (ARC.id === 'race') finish(); }, 800); }
    return true;
  }
  function finish() {
    if (st.phase === 'end') return;
    st.phase = 'end'; st.ended = true; recBtn.classList.add('hidden'); hud.classList.add('hidden'); clearTimeout(st.tiltWait);
    const score = raceScore(st), pl = raceCur(), prevBest = pl.best || 0;
    const prevTop = (S.race.runs || []).reduce((m, r) => Math.max(m, r.score), 0);
    const isPB = score > prevBest, isChamp = score > prevTop;
    if (isPB) { pl.best = score; pl.bestAt = Date.now(); }
    S.race.runs.push({ id: uid(), playerId: pl.id, name: racePName(pl), emoji: pl.emoji, score, dist: Math.round(st.dist), carrots: st.carrots, stars: st.stars, level: st.level, at: Date.now() });
    S.race.runs = S.race.runs.sort((a, b) => b.score - a.score || b.at - a.at).slice(0, 40);
    save(true);
    if (typeof lbOnRun === 'function') lbOnRun('race', pl, { score, secs: Math.ceil(st.driveT || 0), d: Math.round(st.dist), c: st.carrots, s: st.stars }); // мировая таблица (v0.9.23)
    st.endInfo = { score, prevBest, isPB, isChamp };
    renderEnd(st.endInfo);
    if (isPB || isChamp) { SFX.chime(); confetti(80); }
    else SFX.pop();
  }
  function resetRun() {
    clearTimeout(st.tiltWait);
    Object.assign(st, { phase: 'run', level: 1, lane: 0, target: 0, speed: RACE_SPEEDS[0], dist: 0, objs: [], carrots: 0, stars: 0, bump: 0, spawn: .4, t: 0, driveT: 0, hits: 0, hearts: 3, ended: false, tilt: false, tap: false, lastAxis: null, hintedTilt: false });
    resetCal(); recBtn.classList.add('hidden'); hud.classList.remove('hidden');
    host.querySelectorAll('.race-overlay').forEach(el => el.remove());
  }
  async function requestTiltFromGesture() {
    const r = raceEnsure();
    if (r.tiltPerm === 'denied') return false;
    try {
      if (typeof DeviceOrientationEvent === 'undefined') { r.tiltPerm = 'denied'; save(true); return false; }
      if (typeof DeviceOrientationEvent.requestPermission === 'function') {
        const p = await DeviceOrientationEvent.requestPermission();
        r.tiltPerm = (p === 'granted') ? 'granted' : 'denied';
        save(true);
        return p === 'granted';
      }
      return true;
    } catch (err) { r.tiltPerm = 'denied'; save(true); return false; }
  }
  function startRun(wantTilt) {
    resetRun();
    st.wantTilt = !!wantTilt;
    if (!wantTilt) { enableTap(true); return; }
    enableTilt();
    st.tiltWait = setTimeout(() => {
      if (st.phase !== 'run' || st.ended) return;
      if (!st.cal.samples) enableTap(true);
    }, TILT.wait);
  }
  async function goRace() {
    const want = await requestTiltFromGesture();
    startRun(want);
  }

  /* ----- оверлеи: выбор игрока, финиш, таблица ----- */
  function overlay(cls, html) {
    host.querySelectorAll('.race-overlay').forEach(el => el.remove());
    const d = document.createElement('div'); d.className = 'race-overlay ' + cls; d.innerHTML = html; host.appendChild(d); return d;
  }
  function renderPick() {
    st.phase = 'pick'; recBtn.classList.add('hidden'); hud.classList.add('hidden'); clearTimeout(st.tiltWait);
    const r = raceEnsure();
    const cards = r.players.map(p => {
      const sel = p.id === r.current ? ' sel' : '';
      const best = p.best ? t('arcade.race.bestShort', { n: p.best }) : '';
      return '<button type="button" class="race-ava' + sel + '" data-id="' + p.id + '">' + (typeof lbFaceHtml === 'function' && p.id === 'kid' ? lbFaceHtml('kid', p.emoji, 'race-emo-img') : '<span class="race-emo">' + (p.emoji || '⭐') + '</span>') + '<span class="race-nm">' + (typeof lbKidFlagHtml === 'function' ? lbKidFlagHtml(p.id) : '') + racePName(p) + '</span><span class="race-pb">' + best + '</span><span class="race-edit" data-edit="' + p.id + '" aria-label="' + t('arcade.race.rename') + '">✏️</span></button>';
    }).join('') + '<button type="button" class="race-ava add" data-add="1"><span class="race-emo">➕</span><span class="race-nm">' + t('arcade.race.add') + '</span></button>';
    const d = overlay('race-pick', '<h3>' + t('arcade.race.who') + '</h3><div class="race-players">' + cards + '</div><button type="button" class="btn big primary race-go">' + t('arcade.race.play') + '</button><button type="button" class="race-link" data-board="1">' + t('arcade.race.records') + '</button>');
    d.onclick = e => {
      const ed = e.target.closest('[data-edit]'); if (ed) { e.preventDefault(); e.stopPropagation(); renderEdit(ed.getAttribute('data-edit')); return; }
      const add = e.target.closest('[data-add]'); if (add) { renderEdit(null); return; }
      const av = e.target.closest('.race-ava[data-id]'); if (av) { S.race.current = av.getAttribute('data-id'); save(true); renderPick(); SFX.pop(); return; }
      if (e.target.closest('.race-go')) { SFX.boing(); goRace(); return; }
      if (e.target.closest('[data-board]')) { renderBoard('pick'); }
    };
  }
  function renderEdit(id) {
    const pl = id ? S.race.players.find(p => p.id === id) : { name: '', emoji: '⭐' };
    const emos = RACE_EMOJIS.map(em => '<button type="button" class="race-emo-pick' + (em === (pl.emoji || '') ? ' sel' : '') + '" data-em="' + em + '">' + em + '</button>').join('');
    const canDel = id && S.race.players.length > 1;
    const d = overlay('race-form', '<h3>' + (id ? t('arcade.race.rename') : t('arcade.race.add')) + '</h3><input class="race-name" type="text" maxlength="16" value="' + (pl.name || '').replace(/"/g, '&quot;') + '" placeholder="' + t('arcade.race.noName') + '"><div class="race-emos">' + emos + '</div><div class="race-edit-row"><button type="button" class="btn primary" data-save="1">' + t('arcade.race.savePlayer') + '</button><button type="button" class="btn" data-cancel="1">' + t('arcade.race.cancel') + '</button>' + (canDel ? '<button type="button" class="btn ghost" data-del="1">' + t('arcade.race.delete') + '</button>' : '') + '</div>');
    let emoji = pl.emoji || '⭐';
    d.querySelector('.race-emos').onclick = e => { const b = e.target.closest('[data-em]'); if (!b) return; emoji = b.getAttribute('data-em'); $$('.race-emo-pick', d).forEach(x => x.classList.toggle('sel', x === b)); };
    const inp = d.querySelector('.race-name'); setTimeout(() => inp.focus(), 50);
    d.querySelector('[data-cancel]').onclick = () => renderPick();
    d.querySelector('[data-save]').onclick = () => {
      const name = inp.value.trim(); if (!name) { inp.focus(); return; }
      if (id) { const p = S.race.players.find(x => x.id === id); p.name = name; p.emoji = emoji; p.custom = true; }
      else { const nid = uid(); S.race.players.push({ id: nid, name, emoji, best: 0, bestAt: 0, custom: true }); S.race.current = nid; }
      save(true); SFX.chime(); renderPick();
    };
    if (canDel) d.querySelector('[data-del]').onclick = () => {
      S.race.players = S.race.players.filter(p => p.id !== id);
      if (S.race.current === id) S.race.current = S.race.players[0].id;
      save(true); renderPick();
    };
  }
  function renderEnd(info) {
    const rec = (info.isPB || info.isChamp) ? '<div class="race-newrec">' + t('arcade.race.newBest') + '</div>' : '<div class="race-vs">' + t('arcade.race.vsBest', { n: info.prevBest }) + '</div>';
    overlay('race-end', '<div class="race-end-title">' + t('arcade.race.finish') + '</div><div class="race-end-score">' + info.score + '</div><div class="race-end-sub">' + t('arcade.race.yourScore', { n: info.score }) + '</div><div class="race-end-break"><span>🥕 ' + st.carrots + '</span><span>⭐ ' + st.stars + '</span><span>🏁 ' + Math.round(st.dist) + '</span></div>' + rec + '<button type="button" class="btn big primary race-again">' + t('arcade.race.again') + '</button><button type="button" class="race-link" data-board="1">' + t('arcade.race.records') + '</button><button type="button" class="race-link" data-switch="1">' + t('arcade.race.who') + '</button>');
    host.querySelector('.race-again').onclick = () => { SFX.boing(); goRace(); };
    host.querySelector('[data-board]').onclick = () => renderBoard('end');
    host.querySelector('[data-switch]').onclick = () => renderPick();
  }
  function renderBoard(back) {
    const r = raceEnsure();
    const top = r.runs.slice().sort((a, b) => b.score - a.score || b.at - a.at).slice(0, 10);
    const rows = top.length ? top.map((x, i) => '<li><b>' + (i + 1) + '</b>' + lbFaceHtml(x.playerId, x.emoji) + '<span class="rb-nm">' + lbKidFlagHtml(x.playerId) + lbEsc(x.name) + '</span><span class="rb-sc">' + x.score + '</span><span class="rb-dt">' + raceDate(x.at) + '</span></li>').join('') : '<li class="empty">' + t('arcade.race.emptyBoard') + '</li>';
    const pbs = r.players.map(p => '<div class="rb-pb"><span class="rb-pb-who">' + lbFaceHtml(p.id, p.emoji) + lbKidFlagHtml(p.id) + '<span>' + lbEsc(racePName(p)) + '</span></span><b>' + (p.best || '—') + '</b></div>').join('');
    if (typeof lbGeoSync === 'function') lbGeoSync();
    overlay('race-board', '<h3>' + t('arcade.race.board') + '</h3>' + lbTabsHtml() + '<div class="lb-pane' + (lbTab === 'world' ? ' hidden' : '') + '" data-pane="mine"><ol class="race-top">' + rows + '</ol><h4>' + t('arcade.race.pbs') + '</h4><div class="race-pbs">' + pbs + '</div></div><div class="lb-pane' + (lbTab === 'world' ? '' : ' hidden') + '" data-pane="world"></div><button type="button" class="btn" data-close="1">' + t('arcade.race.close') + '</button>');
    lbBindTabs(host, 'race');
    host.querySelector('[data-close]').onclick = () => { if (back === 'end') renderEnd(st.endInfo || { score: raceScore(st), prevBest: raceCur().best || 0, isPB: false, isChamp: false }); else renderPick(); };
  }

  api.start = startRun;
  api.go = goRace;
  api.tiltAxis = tiltAxis;
  api.recenter = () => recBtn.click();
  api.crash = crash;
  api.finish = finish;
  api.setLevel = n => setLevel(n, true);
  api.pick = id => { if (S.race.players.some(p => p.id === id)) { S.race.current = id; save(true); } };
  api.renderPick = renderPick;
  api.renderBoard = renderBoard;

  function frame(dt) {
    st.t += dt;
    if (st.phase === 'run' && !st.ended) {
      const every = api.levelSecs || RACE_LEVEL_SECS;
      st.driveT += dt;
      while (st.level < RACE_SPEEDS.length && st.driveT >= st.level * every) setLevel(st.level + 1, true);
      st.speed = RACE_SPEEDS[st.level - 1];
      if (st.bump > 0) st.bump -= dt;
      const sp = st.speed * (st.bump > 0 ? .55 : 1);
      st.dist += dt * sp * 6; st.lane = lerp(st.lane, st.target, Math.min(1, dt * 9));
      st.spawn -= dt * sp; if (st.spawn <= 0) { raceNextSpawn = 0; spawn(); st.spawn = raceNextSpawn || rnd(.75, 1.15); }
      for (const o of st.objs) {
        o.z -= dt * sp * .42;
        if (!o.deco && !o.done && o.z < .05 && o.z > -.03 && Math.abs(o.lane - st.lane) < .5) {
          o.done = true;
          if (o.k === 'carrot') { st.carrots++; SFX.nom(); if (st.carrots % 10 === 0) arcSay(host, t('arcade.race.cheer', { n: st.carrots })); }
          else if (o.k === 'star') { st.stars++; SFX.chime(); }
          else { crash(); }
        }
      }
      st.objs = st.objs.filter(o => o.z > -.08 && !(o.done && !o.deco));
    } else if (st.bump > 0) st.bump -= dt;
    paintRoad(st.phase === 'run');
  }
  const stopLoop = arcLoop(frame);
  renderPick();
  return { stop() { clearTimeout(st.tiltWait); stopLoop(); C.cv.removeEventListener('pointerdown', onDown); window.removeEventListener('keydown', onKey); window.removeEventListener('deviceorientation', onTilt); window.removeEventListener('orientationchange', onOrientChange); try { screen.orientation && screen.orientation.removeEventListener('change', onOrientChange); } catch (e) {} window.removeEventListener('resize', C.fit); } };
}

/* ================= d) Футбол: питомец на воротах ================= */
function gameGoal(host) {
  const C = arcCanvas(host), g = C.g, pet = arcPetImg();
  const hud = arcHud(host, '<span class="pill">⚽ <span id="goal-n">0</span></span>');
  const st = { goals: 0, shots: 0, saves: 0, phase: 'ready', t: 0, ball: null, keeper: { x: 0, dive: 0, want: 0 }, conf: [], msg: '', msgT: 0, down: null };
  window.__arc = { game: 'goal', st };
  const L = () => { const W = C.W, H = C.H, gw = W * .82, gh = gw * .46, gx = (W - gw) / 2, gy = H * .16; return { W, H, gw, gh, gx, gy, bx: W / 2, by: H * .8, br: W * .075 }; };
  arcSay(host, t('arcade.goal.hint'), 2800);
  function shoot(tx, ty) {
    if (st.phase !== 'ready') return;
    const l = L(); st.shots++; st.phase = 'fly'; st.t = 0;
    st.ball = { sx: l.bx, sy: l.by, tx, ty };
    // вратарь: чаще ошибается — ребёнок забивает часто (≈ 3 из 4)
    const rel = (tx - (l.gx + l.gw / 2)) / (l.gw / 2);
    const canSave = st.shots > 1 && !st.saveRun; // первый удар — всегда шанс на гол; два сейва подряд не бывает
    const guess = canSave && Math.random() < .3 ? clamp(rel, -1, 1) : Math.abs(rel) < .4 ? pick([-1, 1]) * rnd(.7, 1) : (Math.random() < .5 ? -Math.sign(rel) * rnd(.4, .9) : rnd(-.15, .15)); // промах вратаря: в центр бьют — прыгает в угол
    st.keeper.want = guess; SFX.pop();
  }
  const pt = e => { const r = C.cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, t: performance.now() }; };
  const onDown = e => { e.preventDefault(); st.down = pt(e); };
  const onUp = e => {
    if (!st.down) return; const a = st.down, b = pt(e); st.down = null; const l = L();
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
    if (len < 24) { // простой тап: бьём туда, куда нажали (если нажали на ворота — точно в эту точку)
      const tx = clamp(b.x, l.gx - l.gw * .15, l.gx + l.gw * 1.15), ty = clamp(b.y, l.gy + l.gh * .08, l.gy + l.gh * .95);
      return shoot(tx, b.y < l.gy + l.gh * 1.3 ? ty : l.gy + l.gh * .6);
    }
    if (dy > -10) return;
    const k = (l.by - (l.gy + l.gh * .55)) / -dy;     // продолжаем линию свайпа до ворот
    const tx = l.bx + dx * k, power = clamp(len / (l.H * .35), .3, 1.2);
    shoot(clamp(tx, l.gx - l.gw * .2, l.gx + l.gw * 1.2), l.gy + l.gh * clamp(1 - power * .75, .1, .9));
  };
  const onKey = e => { const l = L(); if (e.key === ' ' || e.key === 'Enter') shoot(l.gx + l.gw * rnd(.1, .9), l.gy + l.gh * rnd(.2, .8)); };
  C.cv.addEventListener('pointerdown', onDown); C.cv.addEventListener('pointerup', onUp); window.addEventListener('keydown', onKey); window.addEventListener('resize', C.fit);
  st.shootAt = (fx, fy) => { const l = L(); shoot(l.gx + l.gw * fx, l.gy + l.gh * fy); }; // для тестов
  function confetti(x, y) { for (let i = 0; i < 46; i++) st.conf.push({ x, y, vx: rnd(-260, 260), vy: rnd(-420, -120), c: pick(['#F26B6B', '#FFD25E', '#6FB4F2', '#7DB59A', '#F6A6C8']), r: rnd(3, 7), life: rnd(1, 1.8) }); }
  function result() {
    const l = L(), b = st.ball, kx = l.gx + l.gw / 2 + st.keeper.want * l.gw * .34, reach = l.gw * .2;
    const inGoal = b.tx > l.gx + 6 && b.tx < l.gx + l.gw - 6 && b.ty > l.gy + 4 && b.ty < l.gy + l.gh;
    const saved = inGoal && Math.abs(b.tx - kx) < reach && b.ty > l.gy + l.gh * .12;
    st.saveRun = saved ? 1 : 0;
    if (saved) { st.saves++; st.msg = pick(tv('arcade.goal.saved') || ['!']).replace('{name}', N()); SFX.boing(); st.phase = 'saved'; }
    else if (inGoal) { st.goals++; st.msg = t('arcade.goal.goal'); SFX.chime(); confetti(b.tx, b.ty); st.phase = 'goal'; setTimeout(() => { if (ARC.id === 'goal') arcSay(host, pick(tv('arcade.goal.cheer') || ['!'])); }, 400); }
    else { st.msg = t('arcade.goal.miss'); st.phase = 'miss'; SFX.soft(); }
    st.msgT = 1.5; $('#goal-n', hud).textContent = st.goals;
  }
  function frame(dt) {
    const l = L(), W = l.W, H = l.H;
    const gl = Math.min(.6, (l.gy + l.gh) / H), sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#CDEBFB'); sky.addColorStop(gl, '#EAF6FD'); sky.addColorStop(gl, '#9AD286'); sky.addColorStop(1, '#86C873'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.03)'; g.fillRect(0, H * gl + i * H * .09, W, H * .09); }
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 3; g.beginPath(); g.moveTo(l.gx - l.gw * .12, l.gy + l.gh); g.lineTo(l.gx + l.gw * 1.12, l.gy + l.gh); g.stroke();
    g.beginPath(); g.ellipse(l.bx, l.by, l.gw * .22, l.gw * .06, 0, 0, 7); g.stroke();
    // сетка
    g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(l.gx, l.gy, l.gw, l.gh);
    g.strokeStyle = 'rgba(140,165,190,.55)'; g.lineWidth = 1.2; const wob = st.phase === 'goal' ? Math.sin(st.t * 30) * 4 * st.msgT : 0;
    for (let x = l.gx; x <= l.gx + l.gw; x += l.gw / 14) { g.beginPath(); g.moveTo(x, l.gy); g.lineTo(x + wob, l.gy + l.gh); g.stroke(); }
    for (let y = l.gy; y <= l.gy + l.gh; y += l.gh / 7) { g.beginPath(); g.moveTo(l.gx, y + wob * .5); g.lineTo(l.gx + l.gw, y + wob * .5); g.stroke(); }
    g.strokeStyle = '#fff'; g.lineWidth = Math.max(6, l.gw * .025); g.lineJoin = 'round'; g.lineCap = 'round'; g.shadowColor = 'rgba(40,50,60,.18)'; g.shadowBlur = 6; // штанги и перекладина
    g.beginPath(); g.moveTo(l.gx, l.gy + l.gh); g.lineTo(l.gx, l.gy); g.lineTo(l.gx + l.gw, l.gy); g.lineTo(l.gx + l.gw, l.gy + l.gh); g.stroke(); g.shadowBlur = 0;
    // вратарь
    const K = st.keeper; K.dive = lerp(K.dive, st.phase === 'ready' ? 0 : K.want, Math.min(1, dt * (st.phase === 'fly' ? 5.5 : 3)));
    const kh = l.gh * .95, kx = l.gx + l.gw / 2 + K.dive * l.gw * .34, ky = l.gy + l.gh - kh * .02 - Math.abs(K.dive) * kh * .12;
    g.save(); g.translate(kx, ky); g.rotate(K.dive * .55);
    g.fillStyle = 'rgba(40,50,60,.15)'; g.beginPath(); g.ellipse(0, 0, kh * .32, kh * .06, 0, 0, 7); g.fill();
    if (pet && pet.complete && pet.naturalWidth) g.drawImage(pet, -kh / 2, -kh, kh, kh);
    g.fillStyle = '#FFB347'; g.strokeStyle = '#E58A2B'; g.lineWidth = 2;
    const arm = (Math.abs(K.dive) > .2 ? .55 : .42) * kh, hy = -kh * (.42 + Math.abs(K.dive) * .2);
    [-1, 1].forEach(sx => { g.beginPath(); g.arc(sx * arm, hy, kh * .09, 0, 7); g.fill(); g.stroke(); });
    g.restore();
    // мяч
    let bx = l.bx, by = l.by, br = l.br;
    if (st.ball && st.phase !== 'ready') {
      st.t += dt; const b = st.ball, k = clamp(st.t / .62, 0, 1), e = 1 - Math.pow(1 - k, 2);
      bx = lerp(b.sx, b.tx, e); by = lerp(b.sy, b.ty, e) - Math.sin(k * Math.PI) * l.gh * .25; br = l.br * lerp(1, .5, e);
      if (st.phase === 'saved') { bx = kx; by = ky - kh * .45; br = l.br * .5; }
      if (k >= 1 && st.phase === 'fly') result();
      if (st.phase !== 'fly') { st.msgT -= dt; if (st.msgT <= 0) { st.phase = 'ready'; st.ball = null; st.t = 0; } }
    }
    g.fillStyle = 'rgba(40,50,60,.18)'; g.beginPath(); g.ellipse(bx, (st.phase === 'ready' ? l.by : by) + br * .9, br * .8, br * .25, 0, 0, 7); g.fill();
    g.save(); g.translate(bx, by); g.rotate(st.t * 12); g.fillStyle = '#fff'; g.strokeStyle = '#3E4958'; g.lineWidth = Math.max(1.5, br * .08);
    g.beginPath(); g.arc(0, 0, br, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#3E4958'; star(g, 0, 0, br * .42, 5, .75); g.fill();
    for (let i = 0; i < 5; i++) { const a = i * 1.2566 - 1.57; g.beginPath(); g.arc(Math.cos(a) * br * .82, Math.sin(a) * br * .82, br * .16, 0, 7); g.fill(); }
    g.restore();
    if (st.phase === 'ready') { const pulse = .5 + .5 * Math.sin(performance.now() / 300); g.strokeStyle = `rgba(255,255,255,${.4 + .4 * pulse})`; g.lineWidth = 3; g.setLineDash([6, 8]); g.beginPath(); g.moveTo(l.bx, l.by - l.br * 1.3); g.lineTo(l.bx, l.gy + l.gh * 1.25); g.stroke(); g.setLineDash([]); }
    // конфетти и надпись
    st.conf.forEach(c => { c.life -= dt; c.vy += 600 * dt; c.x += c.vx * dt; c.y += c.vy * dt; g.fillStyle = c.c; g.fillRect(c.x, c.y, c.r, c.r * 1.6); });
    st.conf = st.conf.filter(c => c.life > 0);
    if (st.phase !== 'ready' && st.phase !== 'fly' && st.msg) {
      const big = st.phase === 'goal'; g.font = '800 ' + Math.round(W * (big ? .14 : .065)) + 'px Nunito, sans-serif'; g.textAlign = 'center'; g.lineWidth = big ? 8 : 5; g.strokeStyle = '#fff'; g.fillStyle = big ? '#F26B6B' : '#3E4958';
      const y = l.gy + l.gh + H * .12; g.strokeText(st.msg, W / 2, y); g.fillText(st.msg, W / 2, y);
    }
  }
  const stopLoop = arcLoop(frame);
  return { stop() { stopLoop(); C.cv.removeEventListener('pointerdown', onDown); C.cv.removeEventListener('pointerup', onUp); window.removeEventListener('keydown', onKey); window.removeEventListener('resize', C.fit); } };
}

/* ================= b) Кубический мир (three.js, грузится лениво) ================= */
function gameWalk(host) {
  const box = document.createElement('div'); box.className = 'walk-load'; box.textContent = t('arcade.walk.loading'); host.appendChild(box);
  let inst = null, dead = false;
  const v = (window.APP_VERSION || 'v0');
  import('./walk3d.js?v=' + v).then(m => m.startWalk(host, {
    petImg: arcPetImg(), pet: arcBasePet(), t, tv, SFX, say: (s, ms) => arcSay(host, s, ms), ver: v,
  })).then(r => { if (dead) { r && r.stop(); return; } inst = r; box.remove(); window.__arc = { game: 'walk', st: r && r.st }; })
    .catch(e => { console.warn('walk3d', e && e.message); box.textContent = t('arcade.walk.noGl'); });
  return { stop() { dead = true; if (inst) inst.stop(); } };
}

/* ================= c) Наряди питомца ================= */
const DRESS_SLOTS = ['hat', 'glasses', 'neck', 'body', 'costume', 'hand'];
const DRESS = {
  hat: {
    crown(g, A) { const w = A.d * 1.05, h = A.d * .55, y = A.top + A.d * .22, x = A.cx; g.fillStyle = '#FFD25E'; g.strokeStyle = '#D9A43A'; g.lineWidth = A.d * .03; g.beginPath(); g.moveTo(x - w / 2, y); g.lineTo(x - w / 2, y - h * .6); g.lineTo(x - w / 4, y - h * .25); g.lineTo(x, y - h); g.lineTo(x + w / 4, y - h * .25); g.lineTo(x + w / 2, y - h * .6); g.lineTo(x + w / 2, y); g.closePath(); g.fill(); g.stroke(); [[-.25, '#F26B6B'], [0, '#6FB4F2'], [.25, '#7DB59A']].forEach(([k, c]) => { g.fillStyle = c; g.beginPath(); g.arc(x + k * w, y - h * .18, A.d * .055, 0, 7); g.fill(); }); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y - h, A.d * .05, 0, 7); g.fill(); },
    cap(g, A) { const w = A.d * 1.35, y = A.top + A.d * .3, x = A.cx; g.fillStyle = '#F26B6B'; g.strokeStyle = '#C94F4F'; g.lineWidth = A.d * .03; g.beginPath(); g.ellipse(x + w * .38, y, w * .42, A.d * .1, -.08, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.ellipse(x, y, w / 2, A.d * .62, 0, Math.PI, 0); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.fillRect(x - w / 2, y - A.d * .14, w, A.d * .1); g.beginPath(); g.arc(x, y - A.d * .62, A.d * .07, 0, 7); g.fill(); },
    tophat(g, A) { const x = A.cx, y = A.top + A.d * .25, w = A.d * .8, h = A.d * .9; g.fillStyle = '#3E4958'; g.strokeStyle = '#283039'; g.lineWidth = A.d * .03; g.beginPath(); g.ellipse(x, y, A.d * .68, A.d * .12, 0, 0, 7); g.fill(); g.stroke(); rrect(g, x - w / 2, y - h, w, h, A.d * .08); g.fill(); g.stroke(); g.fillStyle = '#F26B6B'; g.fillRect(x - w / 2, y - h * .32, w, h * .16); },
    cowboy(g, A) { const x = A.cx, y = A.top + A.d * .28; g.fillStyle = '#C48A55'; g.strokeStyle = '#8F5F35'; g.lineWidth = A.d * .03; g.beginPath(); g.moveTo(x - A.d * 1.05, y - A.d * .2); g.quadraticCurveTo(x, y + A.d * .28, x + A.d * 1.05, y - A.d * .2); g.quadraticCurveTo(x, y + A.d * .05, x - A.d * 1.05, y - A.d * .2); g.fill(); g.stroke(); g.beginPath(); g.moveTo(x - A.d * .5, y - A.d * .02); g.bezierCurveTo(x - A.d * .55, y - A.d * .75, x - A.d * .15, y - A.d * .7, x, y - A.d * .55); g.bezierCurveTo(x + A.d * .15, y - A.d * .7, x + A.d * .55, y - A.d * .75, x + A.d * .5, y - A.d * .02); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#6B3F22'; g.fillRect(x - A.d * .5, y - A.d * .2, A.d, A.d * .1); },
    beanie(g, A) { const x = A.cx, y = A.top + A.d * .34, w = A.d * 1.25; g.fillStyle = '#6FB4F2'; g.strokeStyle = '#4C8FCB'; g.lineWidth = A.d * .03; g.beginPath(); g.ellipse(x, y, w / 2, A.d * .62, 0, Math.PI, 0); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#4C8FCB'; rrect(g, x - w / 2 - A.d * .03, y - A.d * .16, w + A.d * .06, A.d * .22, A.d * .08); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y - A.d * .66, A.d * .16, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.5)'; for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(x + i * w * .12, y - A.d * .16); g.lineTo(x + i * w * .12, y + A.d * .05); g.stroke(); } },
    party(g, A) { const x = A.cx + A.d * .1, y = A.top + A.d * .2, h = A.d * 1.05, w = A.d * .7; g.save(); g.translate(x, y); g.rotate(.18); g.fillStyle = '#F6A6C8'; g.beginPath(); g.moveTo(-w / 2, 0); g.lineTo(0, -h); g.lineTo(w / 2, 0); g.closePath(); g.fill(); g.save(); g.clip(); g.strokeStyle = '#FFD25E'; g.lineWidth = A.d * .1; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(-w, -i * h * .3); g.lineTo(w, -i * h * .3 - h * .25); g.stroke(); } g.restore(); g.fillStyle = '#6FB4F2'; g.beginPath(); g.arc(0, -h, A.d * .12, 0, 7); g.fill(); g.restore(); },
  },
  glasses: {
    stars(g, A) { A.eyes.forEach(e => { g.fillStyle = 'rgba(80,60,40,.45)'; g.strokeStyle = '#F2B84B'; g.lineWidth = A.d * .06; star(g, e.x, e.y, A.d * .34, 5, .55); g.fill(); g.stroke(); }); g.strokeStyle = '#F2B84B'; g.lineWidth = A.d * .05; g.beginPath(); g.moveTo(A.eyes[0].x + A.d * .2, A.ey - A.d * .05); g.lineTo(A.eyes[1].x - A.d * .2, A.ey - A.d * .05); g.stroke(); },
    round(g, A) { g.strokeStyle = '#3E4958'; g.lineWidth = A.d * .045; A.eyes.forEach(e => { g.fillStyle = 'rgba(220,240,255,.25)'; g.beginPath(); g.arc(e.x, e.y, A.d * .26, 0, 7); g.fill(); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = A.d * .03; g.beginPath(); g.arc(e.x, e.y, A.d * .17, 3.6, 4.4); g.stroke(); g.strokeStyle = '#3E4958'; g.lineWidth = A.d * .045; }); g.beginPath(); g.moveTo(A.eyes[0].x + A.d * .26, A.ey); g.quadraticCurveTo(A.cx, A.ey - A.d * .1, A.eyes[1].x - A.d * .26, A.ey); g.stroke(); },
    sun(g, A) { g.fillStyle = '#2B3440'; A.eyes.forEach(e => { rrect(g, e.x - A.d * .3, e.y - A.d * .2, A.d * .6, A.d * .4, A.d * .16); g.fill(); }); g.fillStyle = 'rgba(255,255,255,.35)'; A.eyes.forEach(e => { rrect(g, e.x - A.d * .2, e.y - A.d * .13, A.d * .16, A.d * .07, A.d * .03); g.fill(); }); g.strokeStyle = '#2B3440'; g.lineWidth = A.d * .06; g.beginPath(); g.moveTo(A.eyes[0].x + A.d * .28, A.ey - A.d * .06); g.lineTo(A.eyes[1].x - A.d * .28, A.ey - A.d * .06); g.stroke(); },
    hearts(g, A) { A.eyes.forEach(e => { const r = A.d * .3; g.fillStyle = 'rgba(242,107,140,.55)'; g.strokeStyle = '#E2557A'; g.lineWidth = A.d * .05; g.beginPath(); g.moveTo(e.x, e.y + r * .8); g.bezierCurveTo(e.x - r * 1.4, e.y - r * .2, e.x - r * .6, e.y - r * 1.2, e.x, e.y - r * .4); g.bezierCurveTo(e.x + r * .6, e.y - r * 1.2, e.x + r * 1.4, e.y - r * .2, e.x, e.y + r * .8); g.fill(); g.stroke(); }); g.strokeStyle = '#E2557A'; g.lineWidth = A.d * .05; g.beginPath(); g.moveTo(A.eyes[0].x + A.d * .26, A.ey - A.d * .08); g.lineTo(A.eyes[1].x - A.d * .26, A.ey - A.d * .08); g.stroke(); },
  },
  neck: {
    bow(g, A) { const x = A.cx, y = A.neck; g.fillStyle = '#F26B6B'; g.strokeStyle = '#C94F4F'; g.lineWidth = A.d * .03; [-1, 1].forEach(s => { g.beginPath(); g.moveTo(x, y); g.lineTo(x + s * A.d * .42, y - A.d * .22); g.lineTo(x + s * A.d * .42, y + A.d * .22); g.closePath(); g.fill(); g.stroke(); }); g.beginPath(); g.arc(x, y, A.d * .1, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#fff'; [-.25, .25].forEach(k => { g.beginPath(); g.arc(x + k * A.d, y, A.d * .04, 0, 7); g.fill(); }); },
    scarf(g, A) { const x = A.cx, y = A.neck - A.d * .05, w = A.d * 1.9; g.fillStyle = '#7DB59A'; rrect(g, x - w / 2, y - A.d * .14, w, A.d * .3, A.d * .14); g.fill(); g.save(); rrect(g, x - w / 2, y - A.d * .14, w, A.d * .3, A.d * .14); g.clip(); g.fillStyle = '#FFD25E'; for (let i = -6; i < 6; i++) g.fillRect(x + i * A.d * .22, y - A.d * .2, A.d * .09, A.d * .5); g.restore(); g.fillStyle = '#7DB59A'; rrect(g, x + A.d * .35, y, A.d * .28, A.d * .8, A.d * .1); g.fill(); g.fillStyle = '#FFD25E'; g.fillRect(x + A.d * .35, y + A.d * .3, A.d * .28, A.d * .09); g.fillRect(x + A.d * .35, y + A.d * .52, A.d * .28, A.d * .09); },
    chain(g, A) { const x = A.cx, y = A.neck - A.d * .1; g.strokeStyle = '#F2B84B'; g.lineWidth = A.d * .05; g.setLineDash([A.d * .06, A.d * .04]); g.beginPath(); g.ellipse(x, y, A.d * .7, A.d * .42, 0, .15, Math.PI - .15); g.stroke(); g.setLineDash([]); g.fillStyle = '#FFD25E'; g.strokeStyle = '#D9A43A'; g.lineWidth = A.d * .03; star(g, x, y + A.d * .5, A.d * .2); g.fill(); g.stroke(); },
  },
  body: {
    rocker: { clip: true, draw(g, A) { const x = A.cx, y = A.neck - A.d * .05; g.fillStyle = '#2E343C'; g.fillRect(0, y, 512, 512); g.fillStyle = '#F26B6B'; g.beginPath(); g.moveTo(x - A.d * .3, y); g.lineTo(x + A.d * .3, y); g.lineTo(x + A.d * .22, 512); g.lineTo(x - A.d * .22, 512); g.fill(); g.fillStyle = '#fff'; star(g, x, y + A.d * .75, A.d * .17); g.fill(); g.fillStyle = '#454D57'; [-1, 1].forEach(s => { g.beginPath(); g.moveTo(x + s * A.d * .3, y); g.lineTo(x + s * A.d * .75, y + A.d * .05); g.lineTo(x + s * A.d * .3, y + A.d * .7); g.fill(); }); g.fillStyle = '#C9D3DD'; for (let i = 0; i < 5; i++) [-1, 1].forEach(s => { g.beginPath(); g.arc(x + s * A.d * .45, y + A.d * (.95 + i * .25), A.d * .04, 0, 7); g.fill(); }); } },
    tee: { clip: true, draw(g, A) { const x = A.cx, y = A.neck - A.d * .02; g.fillStyle = '#6FB4F2'; g.fillRect(0, y, 512, 512); g.fillStyle = '#FFD25E'; star(g, x, y + A.d * .75, A.d * .36); g.fill(); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(0, y, 512, A.d * .08); } },
    cape: { behind(g, A) { const x = A.cx, y = A.neck - A.d * .05; const grd = g.createLinearGradient(0, y, 0, 506); grd.addColorStop(0, '#F26B6B'); grd.addColorStop(1, '#D94A5A'); g.fillStyle = grd; g.beginPath(); g.moveTo(x - A.d * .7, y); g.lineTo(x + A.d * .7, y); g.quadraticCurveTo(x + A.d * 2.3, y + A.d * 1.4, x + A.d * 2.0, 500); g.lineTo(x - A.d * 2.0, 500); g.quadraticCurveTo(x - A.d * 2.3, y + A.d * 1.4, x - A.d * .7, y); g.fill(); }, draw(g, A) { g.fillStyle = '#FFD25E'; g.strokeStyle = '#D9A43A'; g.lineWidth = A.d * .03; g.beginPath(); g.arc(A.cx, A.neck, A.d * .14, 0, 7); g.fill(); g.stroke(); } },
    tutu: { draw(g, A) { const x = A.cx, y = A.neck + A.d * 1.25; for (let r = 0; r < 3; r++) { g.fillStyle = ['#F9C6DD', '#F6A6C8', '#FBD8E8'][r]; g.beginPath(); for (let i = 0; i <= 12; i++) { const a = Math.PI * (i / 12), rx = A.d * (1.5 - r * .12), px = x - Math.cos(a) * rx, py = y + r * A.d * .05 + (i % 2 ? A.d * .38 : A.d * .26); i ? g.lineTo(px, py) : g.moveTo(px, y); } g.lineTo(x + A.d * (1.5 - r * .12), y); g.quadraticCurveTo(x, y - A.d * .12, x - A.d * (1.5 - r * .12), y); g.fill(); } } },
  },
  costume: {
    dino: { tint: '#9BE08A', behind(g, A) { const x = A.cx + A.d * 1.0, y = 470; g.fillStyle = '#7CCB6B'; g.beginPath(); g.moveTo(x - A.d * .3, y - A.d * .5); g.quadraticCurveTo(x + A.d * 1.4, y - A.d * .2, x + A.d * 1.6, y - A.d * .9); g.quadraticCurveTo(x + A.d * 1.2, y + A.d * .2, x - A.d * .2, y + A.d * .1); g.fill(); g.fillStyle = '#FFB347'; for (let i = 0; i < 3; i++) { const px = x + A.d * (.3 + i * .4), py = y - A.d * (.35 + i * .13); g.beginPath(); g.moveTo(px - A.d * .12, py + A.d * .05); g.lineTo(px, py - A.d * .22); g.lineTo(px + A.d * .12, py); g.fill(); } }, draw(g, A) { g.fillStyle = '#FFB347'; g.strokeStyle = '#E58A2B'; g.lineWidth = A.d * .025; for (let i = -2; i <= 2; i++) { const a = -Math.PI / 2 + i * .42, px = A.cx + Math.cos(a) * A.d * .78, py = A.top + A.d * .6 + Math.sin(a) * A.d * .62; g.save(); g.translate(px, py); g.rotate(a + Math.PI / 2); g.beginPath(); g.moveTo(-A.d * .16, A.d * .05); g.lineTo(0, -A.d * .3); g.lineTo(A.d * .16, A.d * .05); g.closePath(); g.fill(); g.stroke(); g.restore(); } } },
    cat: { tint: '#FFC58A', behind(g, A) { g.strokeStyle = '#F2A35E'; g.lineWidth = A.d * .22; g.lineCap = 'round'; g.beginPath(); g.moveTo(A.cx + A.d * .9, 470); g.bezierCurveTo(A.cx + A.d * 2.1, 470, A.cx + A.d * 1.6, A.neck, A.cx + A.d * 2.0, A.neck - A.d * .3); g.stroke(); g.lineCap = 'butt'; }, draw(g, A) { [-1, 1].forEach(s => { const x = A.cx + s * A.d * .7, y = A.top + A.d * .3; g.fillStyle = '#F2A35E'; g.beginPath(); g.moveTo(x - A.d * .32, y + A.d * .12); g.lineTo(x + s * A.d * .12, y - A.d * .55); g.lineTo(x + A.d * .32, y + A.d * .12); g.closePath(); g.fill(); g.fillStyle = '#F9C6DD'; g.beginPath(); g.moveTo(x - A.d * .17, y + A.d * .05); g.lineTo(x + s * A.d * .08, y - A.d * .33); g.lineTo(x + A.d * .17, y + A.d * .05); g.closePath(); g.fill(); }); g.strokeStyle = 'rgba(70,60,60,.7)'; g.lineWidth = A.d * .025; [-1, 1].forEach(s => [-.08, .06].forEach(k => { g.beginPath(); g.moveTo(A.cx + s * A.d * .32, A.ey + A.d * .55 + k * A.d); g.lineTo(A.cx + s * A.d * .9, A.ey + A.d * .45 + k * A.d * 1.6); g.stroke(); })); } },
    bunny: { tint: '#FFE0EC', behind(g, A) { g.fillStyle = '#fff'; g.beginPath(); g.arc(A.cx + A.d * 1.15, 455, A.d * .3, 0, 7); g.fill(); }, draw(g, A) { [-1, 1].forEach(s => { const x = A.cx + s * A.d * .42, y = A.top + A.d * .25; g.save(); g.translate(x, y); g.rotate(s * .18); g.fillStyle = '#fff'; g.strokeStyle = '#E9D6DF'; g.lineWidth = A.d * .03; g.beginPath(); g.ellipse(0, -A.d * .6, A.d * .2, A.d * .65, 0, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#F9C6DD'; g.beginPath(); g.ellipse(0, -A.d * .6, A.d * .1, A.d * .5, 0, 0, 7); g.fill(); g.restore(); }); } },
    unicorn: { tint: '#E8DDFB', draw(g, A) { const x = A.cx, y = A.top + A.d * .3; g.fillStyle = '#FFD25E'; g.strokeStyle = '#D9A43A'; g.lineWidth = A.d * .03; g.beginPath(); g.moveTo(x - A.d * .15, y); g.lineTo(x, y - A.d * .85); g.lineTo(x + A.d * .15, y); g.closePath(); g.fill(); g.stroke(); g.strokeStyle = '#D9A43A'; for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(x - A.d * (.15 - i * .035), y - i * A.d * .2); g.lineTo(x + A.d * (.15 - i * .035), y - i * A.d * .2 - A.d * .06); g.stroke(); } ['#F26B6B', '#FFD25E', '#7DB59A', '#6FB4F2', '#B79CF2'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.ellipse(x - A.d * (.55 + i * .1), y + A.d * (.05 + i * .2), A.d * .14, A.d * .24, .5, 0, 7); g.fill(); }); } },
  },
  hand: {
    guitar(g, A) { const x = A.cx + A.d * .55, y = A.neck + A.d * 1.15; g.save(); g.translate(x, y); g.rotate(-.75); g.fillStyle = '#8F5F35'; g.fillRect(-A.d * .07, -A.d * 1.35, A.d * .14, A.d * 1.1); g.fillStyle = '#5A3A20'; rrect(g, -A.d * .12, -A.d * 1.55, A.d * .24, A.d * .26, A.d * .05); g.fill(); g.fillStyle = '#F26B6B'; g.strokeStyle = '#C94F4F'; g.lineWidth = A.d * .03; g.beginPath(); g.ellipse(0, 0, A.d * .42, A.d * .34, 0, 0, 7); g.ellipse(-A.d * .05, -A.d * .32, A.d * .3, A.d * .24, 0, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.fillRect(-A.d * .22, -A.d * .05, A.d * .44, A.d * .07); g.restore(); },
    wand(g, A) { const x = A.cx + A.d * 1.0, y = A.neck + A.d * .9; g.strokeStyle = '#B79CF2'; g.lineWidth = A.d * .08; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - A.d * .3, y + A.d * .5); g.lineTo(x + A.d * .2, y - A.d * .4); g.stroke(); g.lineCap = 'butt'; g.fillStyle = '#FFD25E'; g.strokeStyle = '#D9A43A'; g.lineWidth = A.d * .03; star(g, x + A.d * .25, y - A.d * .5, A.d * .26); g.fill(); g.stroke(); },
    balloon(g, A) { const x = A.cx + A.d * 1.25, y = A.top + A.d * .1; g.strokeStyle = '#8D99A6'; g.lineWidth = A.d * .02; g.beginPath(); g.moveTo(x, y + A.d * .5); g.quadraticCurveTo(x - A.d * .3, A.neck, x - A.d * .45, A.neck + A.d * .8); g.stroke(); g.fillStyle = '#F26B6B'; g.beginPath(); g.ellipse(x, y, A.d * .4, A.d * .5, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.ellipse(x - A.d * .14, y - A.d * .18, A.d * .08, A.d * .14, -.4, 0, 7); g.fill(); },
    icecream(g, A) { const x = A.cx + A.d * .95, y = A.neck + A.d * .7; g.fillStyle = '#E8B26A'; g.beginPath(); g.moveTo(x - A.d * .2, y); g.lineTo(x, y + A.d * .6); g.lineTo(x + A.d * .2, y); g.closePath(); g.fill(); [['#F9C6DD', -.12], ['#FFF3D6', .12], ['#B6E3C7', 0]].forEach(([c, k], i) => { g.fillStyle = c; g.beginPath(); g.arc(x + k * A.d, y - A.d * (.05 + i * .17), A.d * .2, 0, 7); g.fill(); }); g.fillStyle = '#F26B6B'; g.beginPath(); g.arc(x, y - A.d * .52, A.d * .07, 0, 7); g.fill(); },
  },
};
function petAnchor(p) {
  const e = p && p.eyes && p.eyes.length === 2 ? p.eyes : [{ x: .36, y: .36 }, { x: .62, y: .36 }];
  const d = Math.max(50, Math.abs(e[1].x - e[0].x) * 512), cx = (e[0].x + e[1].x) / 2 * 512, ey = (e[0].y + e[1].y) / 2 * 512;
  const top = Math.min(ey - d * .55, ((p && p.headTop) ?? .15) * 512);
  return { cx, ey, d, top, neck: ey + d * .98, eyes: e.map(q => ({ x: q.x * 512, y: q.y * 512 })).sort((a, b) => a.x - b.x) };
}
function dressItem(slot, id) { const it = DRESS[slot] && DRESS[slot][id]; if (!it) return null; return typeof it === 'function' ? { draw: it } : it; }
function dressCompose(g, petImg, A, outfit) {
  g.clearRect(0, 0, 512, 512);
  const items = DRESS_SLOTS.map(s => outfit[s] && [s, dressItem(s, outfit[s])]).filter(x => x && x[1]);
  items.forEach(([, it]) => it.behind && it.behind(g, A));
  if (petImg && petImg.complete && petImg.naturalWidth) g.drawImage(petImg, 0, 0, 512, 512);
  const layer = (fn, mode) => { // рисуем только по силуэту питомца
    const L = document.createElement('canvas'); L.width = L.height = 512; const lg = L.getContext('2d');
    fn(lg); lg.globalCompositeOperation = 'destination-in'; if (petImg && petImg.naturalWidth) lg.drawImage(petImg, 0, 0, 512, 512);
    g.save(); g.globalCompositeOperation = mode || 'source-over'; g.drawImage(L, 0, 0); g.restore();
  };
  const cos = outfit.costume && dressItem('costume', outfit.costume);
  if (cos && cos.tint) { // костюм-комбинезон с капюшоном: всё тело в цвет костюма, мордочка открыта
    const hood = (lg, col, a) => { lg.globalAlpha = a; lg.fillStyle = col; lg.fillRect(0, 0, 512, 512); lg.globalAlpha = 1; lg.globalCompositeOperation = 'destination-out';
      const fy = A.ey + A.d * .42, rg = lg.createRadialGradient(A.cx, fy, A.d * .55, A.cx, fy, A.d * .9); rg.addColorStop(0, '#000'); rg.addColorStop(1, 'rgba(0,0,0,0)');
      lg.fillStyle = rg; lg.save(); lg.translate(A.cx, fy); lg.scale(1.08, .92); lg.translate(-A.cx, -fy); lg.beginPath(); lg.arc(A.cx, fy, A.d * .9, 0, 7); lg.fill(); lg.restore(); lg.globalCompositeOperation = 'source-over'; };
    layer(lg => hood(lg, cos.tint, 1), 'color');
    layer(lg => hood(lg, '#ffffff', .32), 'screen');
  }
  items.forEach(([s, it]) => { if (s === 'body' && it.clip) layer(lg => it.draw(lg, A)); });
  ['body', 'neck', 'costume', 'hat', 'glasses', 'hand'].forEach(s => { const x = items.find(i => i[0] === s); if (x && !(s === 'body' && x[1].clip)) x[1].draw(g, A); });
}

/* Наряды как отдельная игра убраны. Уже надетые и сохранённые образы остаются в гардеробе
   (картинка + слой очков). Ниже — только чтобы надеть старый набор вещей без экрана игры. */
function wearDressOutfit(outfit) {
  if (!outfit || !Object.keys(outfit).length) return false;
  const base = arcBasePet(), A = petAnchor(base), img = arcImage(base.img);
  const cv = document.createElement('canvas'); cv.width = cv.height = 512; const g = cv.getContext('2d');
  const noGl = Object.assign({}, outfit); delete noGl.glasses;
  dressCompose(g, img, A, noGl);
  let over = null;
  if (outfit.glasses) {
    const oc = document.createElement('canvas'); oc.width = oc.height = 512;
    const it = dressItem('glasses', outfit.glasses);
    if (it) { it.draw(oc.getContext('2d'), A); over = oc.toDataURL('image/png'); }
  }
  const look = {
    img: encodeLook(cv, false), over,
    headTop: Math.min(base.headTop ?? .15, (A.top - (outfit.hat || outfit.costume ? A.d * .8 : 0)) / 512),
    eyes: base.eyes || null, eyeR: base.eyeR, hatX: base.hatX, lidColor: base.lidColor, mouth: base.mouth,
    kind: 'look', asset: null, scene: false
  };
  ensureOrig(); const e = addLook(look, t('arcade.dress.lookTitle')); e.status = 'ok'; e.dress = Object.assign({}, outfit);
  applyLook(e.id);
  return e;
}

/* ================= «Капибара ловит» (v0.9.9): ловля фруктов, герой — текущая картинка питомца ребёнка ================= */
const CATCH_SPEEDS = [.28, .36, .46, .58, .70, .82, .94, 1.06];   // v0.9.28: 8 уровней — 7 и 8 быстрее шестого
const CATCH_LEVEL_SECS = 24;
const CATCH_FRUIT = 15, CATCH_STAR = 40;
const CATCH_KINDS = ['carrot', 'orange', 'tangerine'];
function catchScore(st) { return st.fruits * CATCH_FRUIT + st.stars * CATCH_STAR; }
function gameCatch(host) {
  const C = arcCanvas(host), g = C.g;
  raceEnsure();
  const lcdOn = !!S.race.catchLcd;
  const hud = arcHud(host, '<span class="pill catch-hearts" id="catch-h"></span><span class="pill" id="catch-score">0</span><span class="pill"><b>🥕</b> <span id="catch-f">0</span></span><span class="pill"><b>⭐</b> <span id="catch-s">0</span></span><span class="pill race-lvl" id="catch-lvl"></span><button type="button" class="pill catch-lcd-btn" id="catch-lcd"></button>');
  const lcdBtn = $('#catch-lcd', hud); lcdBtn.textContent = t(lcdOn ? 'arcade.catch.lcdOn' : 'arcade.catch.lcdOff');
  const pads = document.createElement('div'); pads.className = 'catch-pads';
  const PAD_ARROWS = [
    '<svg class="catch-pad-arrow" viewBox="0 0 48 48" aria-hidden="true"><path d="M34 34L14 14M14 14h16M14 14v16" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    '<svg class="catch-pad-arrow" viewBox="0 0 48 48" aria-hidden="true"><path d="M34 14L14 34M14 34h16M14 34v-16" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    '<svg class="catch-pad-arrow" viewBox="0 0 48 48" aria-hidden="true"><path d="M14 34L34 14M34 14h-16M34 14v16" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    '<svg class="catch-pad-arrow" viewBox="0 0 48 48" aria-hidden="true"><path d="M14 14L34 34M34 34h-16M34 34v-16" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  ];
  ;[['tl',0],['bl',1],['tr',2],['br',3]].forEach(([k, i]) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'catch-pad ' + k; b.dataset.pos = String(i);
    b.innerHTML = PAD_ARROWS[i]; b.setAttribute('aria-label', t('arcade.catch.pad', { n: i + 1 }));
    pads.appendChild(b);
  });
  host.appendChild(pads);

  const st = { phase: 'pick', pos: 0, want: 0, side: -1, high: -1, hop: 0, level: 1, speed: CATCH_SPEEDS[0], t: 0, driveT: 0, spawn: .6, items: [], fx: [], fruits: 0, stars: 0, hearts: 3, hits: 0, ended: false, lcd: lcdOn, bunny: 0, bunnyIn: 0, bunnyNext: 8, hinted: false };
  const api = { game: 'catch', st, levelSecs: CATCH_LEVEL_SECS, speeds: CATCH_SPEEDS };
  window.__arc = api;

  const petImg = () => arcPetImg();
  const scoreOf = () => catchScore(st);
  const chuteOf = i => {
    const W = C.W, H = C.H, left = i < 2, top = i % 2 === 0;
    const sx = left ? W * .18 : W * .82, sy = top ? H * .30 : H * .58;
    const bx = left ? W * .38 : W * .62, by = top ? H * .47 : H * .68;
    const ex = bx + (left ? -14 : 14), ey = by - 12;
    return { sx, sy, ex, ey, bx, by, left, top };
  };
  const along = (ch, u) => ({ x: ch.sx + (ch.ex - ch.sx) * u, y: ch.sy + (ch.ey - ch.sy) * u });
  const sideOf = i => (i >= 2) ? 1 : -1;
  const highOf = i => (i % 2 === 0) ? -1 : 1;

  function heroPose() {
    const W = C.W, H = C.H;
    const sx = (st.side + 1) / 2, hy = (st.high + 1) / 2;
    const p0 = chuteOf(0), p1 = chuteOf(1), p2 = chuteOf(2), p3 = chuteOf(3);
    const bx = lerp(lerp(p0.bx, p2.bx, sx), lerp(p1.bx, p3.bx, sx), hy);
    const by = lerp(lerp(p0.by, p2.by, sx), lerp(p1.by, p3.by, sx), hy);
    const hop = Math.sin(Math.max(0, st.hop) * Math.PI) * 16;
    const cx = W / 2 + st.side * W * .10;
    const cy = lerp(H * .50, H * .66, hy) - hop;
    return { bx, by, cx, cy, side: st.side, high: st.high, want: st.want, pos: st.pos };
  }
  function snapVisual(i) {
    i = clamp(i | 0, 0, 3);
    st.want = i; st.pos = i; st.side = sideOf(i); st.high = highOf(i); st.hop = 0;
    $$('.catch-pad', pads).forEach(b => b.classList.toggle('on', +b.dataset.pos === i));
  }
  function nearBasket(p) {
    const b = heroPose();
    const R = Math.min(C.W, C.H) * .12;
    return Math.hypot(p.x - b.bx, p.y - b.by) < R;
  }
  function posFromPoint(cx, cy) {
    const r = C.cv.getBoundingClientRect();
    const x = cx - r.left, y = cy - r.top;
    const midX = r.width / 2;
    const midY = (chuteOf(0).by + chuteOf(1).by) / 2 * (r.height / Math.max(1, C.H));
    const left = x < midX, top = y < midY;
    return (left ? 0 : 2) + (top ? 0 : 1);
  }

  function setPos(i, beep) {
    i = clamp(i | 0, 0, 3);
    if (st.want === i) return;
    const heightChanged = highOf(st.want) !== highOf(i);
    st.want = i; st.pos = i;
    if (heightChanged) st.hop = 1;
    $$('.catch-pad', pads).forEach(b => b.classList.toggle('on', +b.dataset.pos === i));
    if (beep !== false) SFX.pop();
  }
  function spawn(kind, chute) {
    const ch = chute == null ? (Math.random() * 4 | 0) : (chute | 0);
    let k = kind;
    if (!k) k = (Math.random() < .12 ? 'star' : pick(CATCH_KINDS));
    const it = { id: uid(), k, chute: ch, u: 0, phase: 'roll', done: false, splat: 0, fly: 0 };
    st.items.push(it); return it;
  }
  function catchItem(it) {
    if (!it || it.done) return;
    it.done = true; it.got = true; it.phase = 'in'; it.fly = 1;
    if (it.k === 'star') { st.stars++; SFX.chime(); arcSay(host, t('arcade.catch.star'), 1400); }
    else { st.fruits++; SFX.nom(); if (st.fruits && st.fruits % 10 === 0) arcSay(host, t('arcade.catch.cheer', { n: st.fruits }), 1600); }
  }
  function missItem(it) {
    if (!it || it.done) return;
    it.done = true; it.splat = 1; it.phase = 'splat';
    if (it.fx == null) { const p = along(chuteOf(it.chute), 1); it.fx = p.x; it.fy = C.H * .86; }
    const half = st.bunny > 0;
    const dmg = half ? .5 : 1;
    st.hits++; st.hearts = Math.max(0, +(st.hearts - dmg).toFixed(1));
    SFX.boop();
    arcSay(host, half ? t('arcade.catch.bunnySave') : pick(tv('arcade.catch.oops') || ['Упс!']), 1600);
    if (st.hearts <= 0) { st.ended = true; setTimeout(() => { if (ARC.id === 'catch') finish(); }, 900); }
  }
  function beginFlyIn(it, p) {
    it.phase = 'in'; it.fly = 0; it.fx0 = p.x; it.fy0 = p.y; it.fx = p.x; it.fy = p.y;
  }
  function beginFall(it, p, ch) {
    it.phase = 'fall'; it.fx = p.x; it.fy = p.y;
    it.vx = (ch.left ? 50 : -50); it.vy = 70;
  }
  function setLevel(n, toast) {
    const max = CATCH_SPEEDS.length, L = clamp(n | 0, 1, max);
    const up = L > st.level;
    st.level = L; st.speed = CATCH_SPEEDS[L - 1];
    if (up && toast !== false) {
      const msg = L >= max ? t('arcade.catch.maxSpeed', { n: L }) : t('arcade.catch.levelUp', { n: L });
      arcSay(host, msg, 2200); SFX.chime(); if (typeof nativeHaptic === 'function') nativeHaptic('success');
      hud.classList.add('lvl-pop'); setTimeout(() => hud.classList.remove('lvl-pop'), 700);
    }
  }
  function showBunny(on) {
    if (on === false) { st.bunny = 0; return; }
    st.bunny = 1; st.bunnyIn = rnd(3.2, 4.4); SFX.soft(); arcSay(host, t('arcade.catch.bunny'), 2200);
  }
  function finish() {
    if (st.phase === 'end') return;
    st.phase = 'end'; st.ended = true; hud.classList.add('hidden'); pads.classList.add('hidden'); lcdBtn.classList.add('hidden');
    const score = scoreOf(), pl = raceCur(), prevBest = arcadeBest(pl, 'catch');
    const prevTop = arcadeRuns('catch').reduce((m, r) => Math.max(m, r.score), 0);
    const isPB = score > prevBest, isChamp = score > prevTop;
    if (isPB) arcadeSetBest(pl, 'catch', score);
    arcadePushRun('catch', { id: uid(), playerId: pl.id, name: racePName(pl), emoji: pl.emoji, score, fruits: st.fruits, stars: st.stars, level: st.level, at: Date.now() });
    save(true);
    if (typeof lbOnRun === 'function') lbOnRun('catch', pl, { score, secs: Math.ceil(st.driveT || 0), d: 0, c: st.fruits, s: st.stars }); // мировая таблица (v0.9.23)
    st.endInfo = { score, prevBest, isPB, isChamp };
    renderEnd(st.endInfo);
    if (isPB || isChamp) { SFX.chime(); confetti(80); } else SFX.pop();
  }
  function resetRun() {
    Object.assign(st, { phase: 'run', pos: 0, want: 0, side: -1, high: -1, hop: 0, level: 1, speed: CATCH_SPEEDS[0], t: 0, driveT: 0, spawn: .5, items: [], fx: [], fruits: 0, stars: 0, hearts: 3, hits: 0, ended: false, bunny: 0, bunnyIn: 0, bunnyNext: rnd(7, 12), hinted: false });
    hud.classList.remove('hidden'); pads.classList.remove('hidden'); lcdBtn.classList.remove('hidden');
    host.querySelectorAll('.race-overlay').forEach(el => el.remove());
    snapVisual(0);
  }
  function startRun() {
    resetRun();
    if (!st.hinted) { st.hinted = true; arcSay(host, t('arcade.catch.hint'), 2600); }
    else arcSay(host, t('arcade.catch.hint'), 2000);
  }
  function goCatch() { startRun(); }

  pads.addEventListener('pointerdown', e => {
    const b = e.target.closest('.catch-pad'); if (!b || st.phase !== 'run') return;
    e.preventDefault(); e.stopPropagation(); setPos(+b.dataset.pos, true);
  });
  lcdBtn.onclick = () => { st.lcd = !st.lcd; S.race.catchLcd = st.lcd; save(true); lcdBtn.textContent = t(st.lcd ? 'arcade.catch.lcdOn' : 'arcade.catch.lcdOff'); SFX.click(); };

  let swipe = null;
  const playIgnore = t => t && t.closest && t.closest('.catch-pad, .arc-hud, .race-overlay, button, a, input');
  const onPlayDown = e => {
    if (st.phase !== 'run' || st.ended) return;
    if (playIgnore(e.target)) return;
    swipe = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
  };
  const onPlayUp = e => {
    if (!swipe || swipe.id !== e.pointerId) return;
    const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y, dtm = performance.now() - swipe.t;
    swipe = null;
    if (st.phase !== 'run' || st.ended) return;
    if (playIgnore(e.target)) return;
    const dist = Math.hypot(dx, dy);
    if (dist > 36 && dtm < 520) {
      let left = st.want < 2, top = st.want % 2 === 0;
      if (Math.abs(dx) > Math.abs(dy)) left = dx < 0; else top = dy < 0;
      setPos((left ? 0 : 2) + (top ? 0 : 1), true);
    } else {
      setPos(posFromPoint(e.clientX, e.clientY), true);
    }
  };
  const onPlayCancel = e => { if (swipe && swipe.id === e.pointerId) swipe = null; };
  C.cv.addEventListener('pointerdown', onPlayDown);
  C.cv.addEventListener('pointerup', onPlayUp);
  C.cv.addEventListener('pointercancel', onPlayCancel);
  window.addEventListener('resize', C.fit);

  function overlay(cls, html) {
    host.querySelectorAll('.race-overlay').forEach(el => el.remove());
    const d = document.createElement('div'); d.className = 'race-overlay ' + cls; d.innerHTML = html; host.appendChild(d); return d;
  }
  function renderPick() {
    st.phase = 'pick'; hud.classList.add('hidden'); pads.classList.add('hidden'); lcdBtn.classList.add('hidden');
    const r = raceEnsure();
    const cards = r.players.map(p => {
      const sel = p.id === r.current ? ' sel' : '';
      const best = arcadeBest(p, 'catch') ? t('arcade.race.bestShort', { n: arcadeBest(p, 'catch') }) : '';
      return '<button type="button" class="race-ava' + sel + '" data-id="' + p.id + '">' + (typeof lbFaceHtml === 'function' && p.id === 'kid' ? lbFaceHtml('kid', p.emoji, 'race-emo-img') : '<span class="race-emo">' + (p.emoji || '⭐') + '</span>') + '<span class="race-nm">' + (typeof lbKidFlagHtml === 'function' ? lbKidFlagHtml(p.id) : '') + racePName(p) + '</span><span class="race-pb">' + best + '</span><span class="race-edit" data-edit="' + p.id + '" aria-label="' + t('arcade.race.rename') + '">✏️</span></button>';
    }).join('') + '<button type="button" class="race-ava add" data-add="1"><span class="race-emo">➕</span><span class="race-nm">' + t('arcade.race.add') + '</span></button>';
    const d = overlay('race-pick', '<h3>' + t('arcade.race.who') + '</h3><div class="race-players">' + cards + '</div><button type="button" class="btn big primary race-go">' + t('arcade.catch.play') + '</button><button type="button" class="race-link" data-board="1">' + t('arcade.race.records') + '</button>');
    d.onclick = e => {
      const ed = e.target.closest('[data-edit]'); if (ed) { e.preventDefault(); e.stopPropagation(); renderEdit(ed.getAttribute('data-edit')); return; }
      if (e.target.closest('[data-add]')) { renderEdit(null); return; }
      const av = e.target.closest('.race-ava[data-id]'); if (av) { S.race.current = av.getAttribute('data-id'); save(true); renderPick(); SFX.pop(); return; }
      if (e.target.closest('.race-go')) { SFX.boing(); goCatch(); return; }
      if (e.target.closest('[data-board]')) renderBoard('pick');
    };
  }
  function renderEdit(id) {
    const pl = id ? S.race.players.find(p => p.id === id) : { name: '', emoji: '⭐' };
    const emos = RACE_EMOJIS.map(em => '<button type="button" class="race-emo-pick' + (em === (pl.emoji || '') ? ' sel' : '') + '" data-em="' + em + '">' + em + '</button>').join('');
    const canDel = id && S.race.players.length > 1;
    const d = overlay('race-form', '<h3>' + (id ? t('arcade.race.rename') : t('arcade.race.add')) + '</h3><input class="race-name" type="text" maxlength="16" value="' + (pl.name || '').replace(/"/g, '&quot;') + '" placeholder="' + t('arcade.race.noName') + '"><div class="race-emos">' + emos + '</div><div class="race-edit-row"><button type="button" class="btn primary" data-save="1">' + t('arcade.race.savePlayer') + '</button><button type="button" class="btn" data-cancel="1">' + t('arcade.race.cancel') + '</button>' + (canDel ? '<button type="button" class="btn ghost" data-del="1">' + t('arcade.race.delete') + '</button>' : '') + '</div>');
    let emoji = pl.emoji || '⭐';
    d.querySelector('.race-emos').onclick = e => { const b = e.target.closest('[data-em]'); if (!b) return; emoji = b.getAttribute('data-em'); $$('.race-emo-pick', d).forEach(x => x.classList.toggle('sel', x === b)); };
    const inp = d.querySelector('.race-name'); setTimeout(() => inp.focus(), 50);
    d.querySelector('[data-cancel]').onclick = () => renderPick();
    d.querySelector('[data-save]').onclick = () => {
      const name = inp.value.trim(); if (!name) { inp.focus(); return; }
      if (id) { const p = S.race.players.find(x => x.id === id); p.name = name; p.emoji = emoji; p.custom = true; }
      else { const nid = uid(); S.race.players.push({ id: nid, name, emoji, best: 0, bestAt: 0, bests: {}, custom: true }); S.race.current = nid; }
      save(true); SFX.chime(); renderPick();
    };
    if (canDel) d.querySelector('[data-del]').onclick = () => {
      S.race.players = S.race.players.filter(p => p.id !== id);
      if (S.race.current === id) S.race.current = S.race.players[0].id;
      save(true); renderPick();
    };
  }
  function renderEnd(info) {
    const rec = (info.isPB || info.isChamp) ? '<div class="race-newrec">' + t('arcade.race.newBest') + '</div>' : '<div class="race-vs">' + t('arcade.race.vsBest', { n: info.prevBest }) + '</div>';
    overlay('race-end', '<div class="race-end-title">' + t('arcade.catch.finish') + '</div><div class="race-end-score catch-end-score">' + info.score + '</div><div class="race-end-sub">' + t('arcade.race.yourScore', { n: info.score }) + '</div><div class="race-end-break"><span>🥕 ' + st.fruits + '</span><span>⭐ ' + st.stars + '</span></div>' + rec + '<button type="button" class="btn big primary race-again">' + t('arcade.race.again') + '</button><button type="button" class="race-link" data-board="1">' + t('arcade.race.records') + '</button><button type="button" class="race-link" data-switch="1">' + t('arcade.race.who') + '</button>');
    host.querySelector('.race-again').onclick = () => { SFX.boing(); goCatch(); };
    host.querySelector('[data-board]').onclick = () => renderBoard('end');
    host.querySelector('[data-switch]').onclick = () => renderPick();
  }
  function renderBoard(back) {
    const r = raceEnsure();
    const top = arcadeRuns('catch').slice().sort((a, b) => b.score - a.score || b.at - a.at).slice(0, 10);
    const rows = top.length ? top.map((x, i) => '<li><b>' + (i + 1) + '</b>' + lbFaceHtml(x.playerId, x.emoji) + '<span class="rb-nm">' + lbKidFlagHtml(x.playerId) + lbEsc(x.name) + '</span><span class="rb-sc">' + x.score + '</span><span class="rb-dt">' + raceDate(x.at) + '</span></li>').join('') : '<li class="empty">' + t('arcade.catch.emptyBoard') + '</li>';
    const pbs = r.players.map(p => '<div class="rb-pb"><span class="rb-pb-who">' + lbFaceHtml(p.id, p.emoji) + lbKidFlagHtml(p.id) + '<span>' + lbEsc(racePName(p)) + '</span></span><b>' + (arcadeBest(p, 'catch') || '—') + '</b></div>').join('');
    if (typeof lbGeoSync === 'function') lbGeoSync();
    overlay('race-board', '<h3>' + t('arcade.catch.board') + '</h3>' + lbTabsHtml() + '<div class="lb-pane' + (lbTab === 'world' ? ' hidden' : '') + '" data-pane="mine"><ol class="race-top">' + rows + '</ol><h4>' + t('arcade.race.pbs') + '</h4><div class="race-pbs">' + pbs + '</div></div><div class="lb-pane' + (lbTab === 'world' ? '' : ' hidden') + '" data-pane="world"></div><button type="button" class="btn" data-close="1">' + t('arcade.race.close') + '</button>');
    lbBindTabs(host, 'catch');
    host.querySelector('[data-close]').onclick = () => { if (back === 'end') renderEnd(st.endInfo || { score: scoreOf(), prevBest: arcadeBest(raceCur(), 'catch'), isPB: false, isChamp: false }); else renderPick(); };
  }

  /* ----- рисование ----- */
  const pal = () => st.lcd
    ? { bg: '#0C1F12', wall: '#16321C', line: '#7CFF8A', soft: '#0F2918', hen: '#8CFF7A', wood: '#246330', fruit: '#B8FF90', ink: '#9CFF8C', window: '#0A180E', bunny: '#A8FFB0', arm: '#6CFF7A' }
    : { bg: '#F7EFE3', wall: '#EAD9C3', line: '#C9A27A', soft: '#F3E6D4', hen: '#F8E1A8', wood: '#D9B48C', fruit: '#F26B3A', ink: '#36404B', window: '#C9E4F5', bunny: '#F6EDE3', arm: '#D4A574' };

  function lcdDigit(g, x, y, w, h, n, on) {
    const s = (n | 0) % 10;
    const map = [[1,1,1,1,1,1,0],[0,1,1,0,0,0,0],[1,1,0,1,1,0,1],[1,1,1,1,0,0,1],[0,1,1,0,0,1,1],[1,0,1,1,0,1,1],[1,0,1,1,1,1,1],[1,1,1,0,0,0,0],[1,1,1,1,1,1,1],[1,1,1,1,0,1,1]][s];
    const t = Math.max(2, h * .14), g0 = h * .06;
    const segs = [
      [x + t, y, w - 2 * t, t],
      [x + w - t, y + t, t, h / 2 - t - g0],
      [x + w - t, y + h / 2 + g0, t, h / 2 - t - g0],
      [x + t, y + h - t, w - 2 * t, t],
      [x, y + h / 2 + g0, t, h / 2 - t - g0],
      [x, y + t, t, h / 2 - t - g0],
      [x + t, y + h / 2 - t / 2, w - 2 * t, t]
    ];
    segs.forEach((r, i) => { g.fillStyle = map[i] ? on : 'rgba(124,255,138,.12)'; g.fillRect(r[0], r[1], r[2], r[3]); });
  }
  function drawHen(g, x, y, s, flip, P) {
    g.save(); g.translate(x, y); if (flip) g.scale(-1, 1);
    g.fillStyle = P.hen; g.beginPath(); g.ellipse(0, 0, s * .9, s * .75, 0, 0, 7); g.fill();
    g.beginPath(); g.arc(s * .55, -s * .15, s * .42, 0, 7); g.fill();
    g.fillStyle = st.lcd ? '#6CFF7A' : '#E85D5D';
    g.beginPath(); g.moveTo(s * .4, -s * .55); g.lineTo(s * .55, -s * .95); g.lineTo(s * .7, -s * .55); g.closePath(); g.fill();
    g.fillStyle = st.lcd ? P.line : '#F2A04A'; g.beginPath(); g.moveTo(s * .9, -s * .12); g.lineTo(s * 1.25, 0); g.lineTo(s * .9, s * .12); g.closePath(); g.fill();
    g.fillStyle = st.lcd ? '#0C1F12' : '#3E4958'; g.beginPath(); g.arc(s * .62, -s * .22, s * .08, 0, 7); g.fill();
    if (!st.lcd) { g.fillStyle = '#fff'; g.beginPath(); g.arc(s * .64, -s * .24, s * .03, 0, 7); g.fill(); }
    g.restore();
  }
  function drawFruit(g, kind, x, y, s, P) {
    g.save(); g.translate(x, y);
    if (kind === 'star') {
      g.fillStyle = st.lcd ? '#E8FF8A' : '#FFD25E'; star(g, 0, 0, s * .9); g.fill();
      g.strokeStyle = st.lcd ? '#7CFF8A' : '#E0A93A'; g.lineWidth = 1.5; g.stroke();
    } else if (kind === 'carrot') {
      g.rotate(.4); g.fillStyle = st.lcd ? P.fruit : '#F2A04A';
      g.beginPath(); g.moveTo(0, -s); g.quadraticCurveTo(s * .55, 0, 0, s * 1.15); g.quadraticCurveTo(-s * .55, 0, 0, -s); g.fill();
      g.fillStyle = st.lcd ? '#7CFF8A' : '#7DBF5A';
      for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(0, -s * .85); g.quadraticCurveTo(i * s * .45, -s * 1.35, i * s * .1, -s * 1.55); g.lineTo(0, -s * .85); g.fill(); }
    } else {
      const col = kind === 'tangerine' ? (st.lcd ? '#D4FF6A' : '#FF8A3A') : (st.lcd ? '#B8FF90' : '#F26B3A');
      g.fillStyle = col; g.beginPath(); g.arc(0, s * .05, s * .85, 0, 7); g.fill();
      g.fillStyle = st.lcd ? '#7CFF8A' : '#7DBF5A'; g.beginPath(); g.ellipse(0, -s * .7, s * .18, s * .28, -.3, 0, 7); g.fill();
      if (!st.lcd) { g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(-s * .25, -s * .1, s * .2, s * .14, -.4, 0, 7); g.fill(); }
    }
    g.restore();
  }
  function drawBasket(g, x, y, s, flip, P) {
    g.save(); g.translate(x, y); if (flip) g.scale(-1, 1);
    g.strokeStyle = st.lcd ? P.line : '#C99258'; g.lineWidth = Math.max(2, s * .1); g.lineCap = 'round';
    g.beginPath(); g.arc(0, -s * .15, s * .85, Math.PI * .95, Math.PI * 2.05); g.stroke();
    g.fillStyle = st.lcd ? P.wood : '#E8B87A';
    g.beginPath(); g.moveTo(-s, 0); g.quadraticCurveTo(-s * 1.05, s * 1.05, 0, s * 1.15); g.quadraticCurveTo(s * 1.05, s * 1.05, s, 0); g.quadraticCurveTo(0, s * .2, -s, 0); g.fill();
    if (!st.lcd) {
      g.strokeStyle = 'rgba(150,90,40,.35)'; g.lineWidth = 1.2;
      for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(i * s * .28, s * .08); g.quadraticCurveTo(i * s * .28, s * .7, i * s * .1, s * 1.05); g.stroke(); }
    }
    g.restore();
  }
  function drawBunny(g, x, y, s, P) {
    g.save(); g.translate(x, y);
    // свои ушки и мордочка, не персонаж «Ну, погоди!»
    const ear = (dx) => { g.fillStyle = P.bunny; g.beginPath(); g.ellipse(dx, -s * 1.15, s * .28, s * .7, dx * .04, 0, 7); g.fill(); g.fillStyle = st.lcd ? P.line : '#F6A6C8'; g.beginPath(); g.ellipse(dx, -s * 1.1, s * .12, s * .42, dx * .04, 0, 7); g.fill(); };
    ear(-s * .35); ear(s * .35);
    g.fillStyle = P.bunny; g.beginPath(); g.arc(0, 0, s, 0, 7); g.fill();
    g.fillStyle = st.lcd ? '#0C1F12' : '#3E4958';
    g.beginPath(); g.arc(-s * .32, -s * .08, s * .1, 0, 7); g.arc(s * .32, -s * .08, s * .1, 0, 7); g.fill();
    g.fillStyle = st.lcd ? P.line : '#F6A6C8'; g.beginPath(); g.ellipse(0, s * .28, s * .16, s * .12, 0, 0, 7); g.fill();
    g.restore();
  }
  function drawArms(g, pose, u, P) {
    const flip = pose.side > 0;
    const shx = pose.cx + pose.side * u * .22, shy = pose.cy - u * .12;
    g.save();
    g.strokeStyle = P.arm; g.lineCap = 'round'; g.lineJoin = 'round';
    g.lineWidth = Math.max(8, u * .16);
    g.beginPath(); g.moveTo(shx, shy);
    g.quadraticCurveTo((shx + pose.bx) / 2, (shy + pose.by) / 2 - u * .08, pose.bx, pose.by);
    g.stroke();
    g.fillStyle = P.arm;
    g.beginPath(); g.ellipse(pose.bx + (flip ? -6 : 6), pose.by, u * .1, u * .08, 0, 0, 7); g.fill();
    g.restore();
  }
  function drawHero(g, P) {
    st.side = lerp(st.side, sideOf(st.want), .28);
    st.high = lerp(st.high, highOf(st.want), .28);
    const pose = heroPose();
    const u = Math.min(C.W, C.H) * .26;
    const rot = pose.side * .18 + pose.high * .1;
    const flip = pose.side > 0;
    const im = petImg();
    drawArms(g, pose, u, P);
    g.save(); g.translate(pose.cx, pose.cy); g.rotate(rot);
    g.fillStyle = 'rgba(40,50,60,.16)'; g.beginPath(); g.ellipse(0, u * .42, u * .55, u * .12, 0, 0, 7); g.fill();
    g.save(); if (flip) g.scale(-1, 1);
    if (im && im.complete && im.naturalWidth) {
      g.drawImage(im, -u * .58, -u * 1.05, u * 1.16, u * 1.16);
    } else {
      g.fillStyle = P.soft; rrect(g, -u * .5, -u * .9, u, u, u * .2); g.fill();
    }
    g.restore();
    g.restore();
    drawBasket(g, pose.bx, pose.by, u * .32, flip, P);
  }
  function drawChute(g, ch, P) {
    const w = Math.max(10, C.W * .045);
    g.strokeStyle = P.wood; g.lineWidth = w; g.lineCap = 'round';
    g.beginPath(); g.moveTo(ch.sx, ch.sy); g.lineTo(ch.ex, ch.ey); g.stroke();
    g.strokeStyle = P.line; g.lineWidth = 2;
    const nx = -(ch.ey - ch.sy), ny = (ch.ex - ch.sx), len = Math.hypot(nx, ny) || 1;
    const ox = nx / len * w * .42, oy = ny / len * w * .42;
    g.beginPath(); g.moveTo(ch.sx + ox, ch.sy + oy); g.lineTo(ch.ex + ox, ch.ey + oy); g.stroke();
    g.beginPath(); g.moveTo(ch.sx - ox, ch.sy - oy); g.lineTo(ch.ex - ox, ch.ey - oy); g.stroke();
  }
  function fruitXY(it) {
    if (it.phase === 'in' || it.phase === 'fall' || it.phase === 'splat') return { x: it.fx, y: it.fy, s: 1 };
    const p = along(chuteOf(it.chute), it.u);
    return { x: p.x, y: p.y, s: 1 };
  }
  function paint() {
    const W = C.W, H = C.H, P = pal();
    g.clearRect(0, 0, W, H);
    g.fillStyle = P.bg; g.fillRect(0, 0, W, H);
    g.fillStyle = P.wall; rrect(g, W * .32, H * .04, W * .36, H * .26, 16); g.fill();
    const wx = W / 2, wy = H * .14, ww = W * .2, wh = H * .14;
    g.fillStyle = P.window; rrect(g, wx - ww / 2, wy - wh / 2, ww, wh, 10); g.fill();
    g.strokeStyle = P.line; g.lineWidth = 3; rrect(g, wx - ww / 2, wy - wh / 2, ww, wh, 10); g.stroke();
    g.beginPath(); g.moveTo(wx, wy - wh / 2); g.lineTo(wx, wy + wh / 2); g.moveTo(wx - ww / 2, wy); g.lineTo(wx + ww / 2, wy); g.stroke();
    if (st.bunny > 0) drawBunny(g, wx, wy + wh * .15, Math.min(ww, wh) * .28, P);
    g.fillStyle = st.lcd ? '#0A180E' : '#E2D0B5'; g.fillRect(0, H * .78, W, H * .22);
    if (!st.lcd) { g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(0, H * .78, W, 6); }

    for (let i = 0; i < 4; i++) {
      const ch = chuteOf(i);
      drawChute(g, ch, P);
      drawHen(g, ch.sx, ch.sy, Math.min(W, H) * .055, !ch.left, P);
    }
    // фрукты на жёлобе — под героем; в корзину и падение — поверх
    const fs = Math.min(W, H) * .045;
    st.items.forEach(it => {
      if (it.phase !== 'roll' || it.done) return;
      const p = fruitXY(it);
      drawFruit(g, it.k, p.x, p.y, fs, P);
    });
    if (st.phase === 'run' || st.phase === 'end') drawHero(g, P);
    st.items.forEach(it => {
      if (it.phase === 'splat' && it.splat > 0) {
        const s = fs * (1 + (1 - it.splat) * .8);
        g.save(); g.translate(it.fx, it.fy);
        g.fillStyle = st.lcd ? 'rgba(180,255,144,.7)' : 'rgba(242,107,58,.7)';
        g.beginPath(); g.ellipse(0, 0, s * 1.6, s * .55, 0, 0, 7); g.fill();
        for (let k = 0; k < 5; k++) {
          const a = k * 1.1, d = s * (1.1 + (1 - it.splat));
          g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d * .4, s * .18, 0, 7); g.fill();
        }
        g.restore();
      } else if (it.phase === 'in' || it.phase === 'fall') {
        const k = it.phase === 'in' ? 1 - it.fly * .25 : 1;
        drawFruit(g, it.k, it.fx, it.fy, fs * k, P);
      }
    });
    if (st.lcd && st.phase === 'run') {
      const sc = String(scoreOf()).padStart(4, '0');
      const dw = 18, dh = 28, gap = 6, x0 = W / 2 - (4 * (dw + gap) - gap) / 2;
      sc.split('').forEach((ch, i) => lcdDigit(g, x0 + i * (dw + gap), H * .255, dw, dh, +ch, '#9CFF8C'));
    }
  }
  function heartsHtml() {
    let s = '';
    for (let i = 0; i < 3; i++) {
      const left = st.hearts - i;
      s += left >= 1 ? '❤️' : left >= .5 ? '💗' : '🤍';
    }
    return s;
  }
  function syncHud() {
    const h = $('#catch-h', hud); if (h) h.innerHTML = heartsHtml();
    const sc = $('#catch-score', hud); if (sc) sc.textContent = String(scoreOf());
    const f = $('#catch-f', hud); if (f) f.textContent = st.fruits;
    const ss = $('#catch-s', hud); if (ss) ss.textContent = st.stars;
    const lv = $('#catch-lvl', hud);
    if (lv) {
      const bars = CATCH_SPEEDS.map((_, i) => '<i class="' + (i < st.level ? 'on' : '') + '"></i>').join('');
      lv.innerHTML = t('arcade.race.lvl', { n: st.level }) + '<span class="race-bars">' + bars + '</span>';
    }
    hud.classList.toggle('catch-lcd', st.lcd);
  }
  function frame(dt) {
    st.t += dt;
    if (st.hop > 0) st.hop = Math.max(0, st.hop - dt * 3.6);
    if (st.phase === 'run' && !st.ended) {
      st.driveT += dt;
      while (st.level < CATCH_SPEEDS.length && st.driveT >= st.level * (api.levelSecs || CATCH_LEVEL_SECS)) setLevel(st.level + 1, true);
      st.speed = CATCH_SPEEDS[st.level - 1];
      const maxItems = st.level >= 4 ? 2 : 1;
      st.spawn -= dt;
      if (st.spawn <= 0 && st.items.filter(it => !it.done && it.phase === 'roll').length < maxItems) {
        spawn(); st.spawn = rnd(.85, 1.35) / (0.7 + st.speed) * (1 + .25 * Math.max(0, st.level - 6));   // v0.9.28: на уровнях 7–8 пауза между предметами чуть больше
      }
      if (st.bunny > 0) {
        st.bunnyIn -= dt; if (st.bunnyIn <= 0) { st.bunny = 0; st.bunnyNext = rnd(8, 16); }
      } else {
        st.bunnyNext -= dt;
        if (st.bunnyNext <= 0) showBunny(true);
      }
      const floorY = C.H * .86;
      st.items.forEach(it => {
        if (it.phase === 'splat') { it.splat -= dt * 1.6; return; }
        if (it.done) return;
        if (it.phase === 'in') {
          it.fly = Math.min(1, it.fly + dt * 4.2);
          const b = heroPose();
          const t = it.fly * it.fly * (3 - 2 * it.fly);
          it.fx = lerp(it.fx0, b.bx, t);
          it.fy = lerp(it.fy0, b.by - 6, t) - Math.sin(it.fly * Math.PI) * 22;
          if (it.fly >= 1) catchItem(it);
          return;
        }
        if (it.phase === 'fall') {
          it.vy += 1700 * dt; it.fx += it.vx * dt; it.fy += it.vy * dt;
          if (nearBasket({ x: it.fx, y: it.fy })) { beginFlyIn(it, { x: it.fx, y: it.fy }); return; }
          if (it.fy >= floorY) missItem(it);
          return;
        }
        it.u += dt * st.speed;
        if (it.u >= 1) {
          const ch = chuteOf(it.chute);
          const p = along(ch, 1);
          if (nearBasket(p)) beginFlyIn(it, p);
          else beginFall(it, p, ch);
        }
      });
      st.items = st.items.filter(it => !it.done || (it.phase === 'splat' && it.splat > 0));
    }
    syncHud();
    paint();
  }
  const stopLoop = arcLoop(frame);

  api.start = startRun;
  api.go = goCatch;
  api.setPos = i => setPos(i, false);
  api.snapPos = i => snapVisual(i);
  api.basketPos = () => heroPose();
  api.poseAt = i => { const ch = chuteOf(i); return { bx: ch.bx, by: ch.by, chute: i }; };
  api.spawn = (k, c) => spawn(k, c);
  api.catchNow = it => { it = it || st.items.filter(x => !x.done).pop(); if (!it) return null; snapVisual(it.chute); it.u = 1; catchItem(it); return it; };
  api.missNow = it => { it = it || st.items.filter(x => !x.done).pop(); if (!it) return null; const other = (it.chute + 1) % 4; snapVisual(other); const p = along(chuteOf(it.chute), 1); it.fx = p.x; it.fy = C.H * .86; missItem(it); return it; };
  api.showBunny = showBunny;
  api.setLcd = on => { st.lcd = !!on; S.race.catchLcd = st.lcd; lcdBtn.textContent = t(st.lcd ? 'arcade.catch.lcdOn' : 'arcade.catch.lcdOff'); };
  api.setLevel = n => setLevel(n, true);
  api.finish = finish;
  api.pick = id => { if (S.race.players.some(p => p.id === id)) { S.race.current = id; save(true); } };
  api.renderPick = renderPick;
  api.renderBoard = renderBoard;
  api.heroSrc = () => (S.pet && S.pet.img) || '';
  api.petReady = () => { const im = petImg(); return !!(im && im.complete && im.naturalWidth); };

  renderPick();
  return { stop() { stopLoop(); C.cv.removeEventListener('pointerdown', onPlayDown); C.cv.removeEventListener('pointerup', onPlayUp); C.cv.removeEventListener('pointercancel', onPlayCancel); window.removeEventListener('resize', C.fit); } };
}
