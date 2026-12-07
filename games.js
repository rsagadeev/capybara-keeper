/* v0.4.3 — финальная игра с капибарой.
   Когда время вышло (или взрослый нажал «закончить»), ребёнок не придумывает и не рисует, а коротко играет с питомцем:
   покормить, бросить мяч, искупать или расчесать. 30–45 секунд, без очков и уровней. Питомец наедается/устаёт,
   зевает, говорит «спасибо» и засыпает — после этого появляется большая кнопка «Отдать телефон».
   Здесь только игры; сессия, пуши и передача телефона живут в app.js. */
'use strict';

const GAMES = [{ id: 'feed', ico: '🥕' }, { id: 'ball', ico: '⚽' }, { id: 'bath', ico: '🛁' }, { id: 'brush', ico: '🪮' }];
const GAME_IDS = GAMES.map(g => g.id), GAME_TOTAL = 5;
const gameMeta = id => GAMES.find(g => g.id === id) || GAMES[0];
function allowedGames() { const g = (S.settings && S.settings.games) || {}; const l = GAME_IDS.filter(id => g[id] !== false); return l.length ? l : GAME_IDS.slice(); }
/* Случайная из разрешённых, но не та же, что в прошлый раз */
function pickGame() {
  const pool = allowedGames(); let opts = pool.filter(id => id !== S.lastGame); if (!opts.length) opts = pool;
  const id = opts[Math.random() * opts.length | 0]; S.lastGame = id; return id;
}

/* ---------- SVG-реквизит ---------- */
const PROPS = {
  ball() {
    const cols = ['#F26B6B', '#FFD25E', '#6FB4F2', '#F26B6B', '#FFD25E', '#6FB4F2'], pt = a => [(40 + 36 * Math.cos(a * Math.PI / 180)).toFixed(1), (40 + 36 * Math.sin(a * Math.PI / 180)).toFixed(1)];
    const w = cols.map((c, i) => { const a = -90 + i * 60, p1 = pt(a), p2 = pt(a + 60); return `<path d="M40 40L${p1[0]} ${p1[1]}A36 36 0 0 1 ${p2[0]} ${p2[1]}Z" fill="${c}"/>`; }).join('');
    return `<svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="37" fill="#fff"/>${w}<circle cx="40" cy="40" r="6" fill="#fff"/><circle cx="28" cy="26" r="11" fill="#fff" opacity=".28"/><circle cx="40" cy="40" r="37" fill="none" stroke="#3B4654" stroke-opacity=".18" stroke-width="2"/></svg>`;
  },
  duck: () => '<svg viewBox="0 0 80 70" aria-hidden="true"><path d="M62 38c8-1 14-7 14-14-6 2-10 3-14 4z" fill="#F6C432"/><ellipse cx="40" cy="48" rx="30" ry="19" fill="#FFD84D"/><circle cx="27" cy="25" r="16" fill="#FFD84D"/><path d="M12 28l-10 3 10 5z" fill="#FF9F43"/><circle cx="25" cy="22" r="2.8" fill="#3B4654"/><circle cx="26" cy="21" r=".9" fill="#fff"/><ellipse cx="42" cy="50" rx="15" ry="9" fill="#F2B824" opacity=".75"/><circle cx="19" cy="31" r="3.2" fill="#FF9F9F" opacity=".7"/></svg>',
  towel: () => '<svg viewBox="0 0 96 74" aria-hidden="true"><rect x="6" y="6" width="84" height="56" rx="13" fill="#6FC1D6"/><rect x="6" y="22" width="84" height="8" fill="#fff" opacity=".75"/><rect x="6" y="38" width="84" height="8" fill="#fff" opacity=".75"/><path d="M14 62v9M26 62v9M38 62v9M50 62v9M62 62v9M74 62v9M84 62v9" stroke="#6FC1D6" stroke-width="4" stroke-linecap="round"/></svg>',
  brush: () => '<svg viewBox="0 0 110 64" aria-hidden="true"><rect x="52" y="24" width="56" height="16" rx="8" fill="#C98A5B"/><rect x="52" y="27" width="56" height="5" rx="2.500" fill="#fff" opacity=".25"/><rect x="6" y="12" width="52" height="40" rx="12" fill="#F2A0AE"/><g fill="#fff">' + [0, 1, 2, 3].map(r => [0, 1, 2, 3, 4].map(c => `<circle cx="${17 + c * 8.5}" cy="${21 + r * 8.5}" r="2.600"/>`).join('')).join('') + '</g></svg>',
  tub: () => '<svg class="tub" viewBox="0 0 360 150" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="tubg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E6F4FB"/><stop offset="1" stop-color="#A9D6EC"/></linearGradient><linearGradient id="tubw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9ED8F2"/><stop offset="1" stop-color="#6FBFE6"/></linearGradient></defs><path d="M10 34C10 22 22 18 40 18H320C338 18 350 22 350 34L338 120C336 136 326 144 310 144H50C34 144 24 136 22 120Z" fill="url(#tubg)" stroke="#8DBFD8" stroke-width="3"/><path d="M26 44H334L326 112C324 126 318 132 304 132H56C42 132 36 126 34 112Z" fill="url(#tubw)" opacity=".55"/><rect x="6" y="14" width="348" height="16" rx="8" fill="#F4FAFD" stroke="#8DBFD8" stroke-width="3"/></svg>',
};
const FOOD_KINDS = ['carrot', 'apple', 'melon'];
const FOOD_SVG = k => FOOD[k];

/* ---------- состояние игры ---------- */
let G = null;
const gstage = () => $('#game-stage'), gfx = () => $('#game-fx'), gover = () => $('#game-over'), gpet = () => $('#game-pet');
function gt(fn, ms) { const g = G; const id = setTimeout(() => { if (G === g) fn(); }, ms); if (g) g.timers.push(id); return id; }
const pause = ms => new Promise(res => setTimeout(res, ms));
const alive = g => G === g && !g.done;
const rectC = el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; };
function mouthPoint() { const r = $('#pet-mission-host').getBoundingClientRect(), m = mouthSpot(S.pet); return { x: r.left + r.width * m.x, y: r.top + r.height * m.y }; }
function headPoint() { const r = $('#pet-mission-host').getBoundingClientRect(), m = mouthSpot(S.pet); return { x: r.left + r.width * m.x, y: r.top + r.height * (m.y - .13) }; }
function fly(el, frames, opts) { const an = el.animate(frames, Object.assign({ fill: 'forwards' }, opts)); return an.finished.then(() => an, () => an); }

function stopGame() {
  if (G) { G.timers.forEach(clearTimeout); G.dead = true; G.cleanup.forEach(f => { try { f(); } catch (e) {} }); }
  G = null;
}
function setPanels(which) { ['game-intro', 'game-tray', 'game-end'].forEach(id => $('#' + id).classList.toggle('hidden', id !== 'game-' + which)); }
function burstBarSparkles(bar, pct) {
  const track = bar.querySelector('.game-bar-track'); if (!track) return;
  const r = track.getBoundingClientRect(), br = bar.getBoundingClientRect();
  const x = Math.max(18, Math.min(r.width - 8, r.width * pct)) + (r.left - br.left);
  const y = r.height / 2 + (r.top - br.top);
  for (let i = 0; i < 5; i++) {
    const s = document.createElement('span'); s.className = 'game-bar-spark'; s.textContent = i % 2 ? '✨' : '★';
    const ang = -Math.PI * .15 - Math.random() * Math.PI * .7, dist = 16 + Math.random() * 22;
    s.style.left = x + 'px'; s.style.top = y + 'px';
    s.style.setProperty('--dx', (Math.cos(ang) * dist).toFixed(1) + 'px');
    s.style.setProperty('--dy', (Math.sin(ang) * dist).toFixed(1) + 'px');
    s.style.animationDelay = (i * 40) + 'ms';
    bar.appendChild(s); setTimeout(() => s.remove(), 800);
  }
}
function renderProgress(opts) {
  opts = opts || {};
  const el = $('#game-progress'), fill = $('#game-bar-fill'); if (!el || !fill) return;
  const n = G ? G.steps : 0, pct = Math.max(0, Math.min(1, n / GAME_TOTAL));
  fill.style.width = (pct * 100) + '%';
  el.setAttribute('aria-valuenow', String(n));
  el.classList.toggle('is-done', n >= GAME_TOTAL);
  if (opts.advance && n > 0) {
    el.classList.remove('is-pop'); void el.offsetWidth; el.classList.add('is-pop');
    burstBarSparkles(el, pct);
  }
}
function resetStage(id) {
  const pet = gpet(); pet.className = 'game-pet g-' + id; pet.style.removeProperty('--full'); pet.style.transform = '';
  gover().innerHTML = ''; gfx().innerHTML = ''; $('#game-tray').innerHTML = '';
  missionPet.stage.classList.remove('drowsy', 'chew', 'mouth-open'); missionPet.stage.style.removeProperty('--drowsy');
  missionPet.bubble.classList.remove('show');
}
function drowsy(f) { const st = missionPet.stage; if (f <= 0) { st.classList.remove('drowsy'); return; } st.style.setProperty('--drowsy', f.toFixed(2)); st.classList.add('drowsy'); }
function sayStep(text, voice = true) { missionPet.say(text, voice ? text : false, 4200, voice && G ? ['games-' + G.id + '-step' + G.steps] : null); }

/* ---------- вход: экран игры ---------- */
function openMission(fresh) {
  clearPlayTimers();
  if (typeof mkAbort === 'function') mkAbort();
  if (typeof stopArcadeGame === 'function') stopArcadeGame();
  const a = S.active; if (!a) return show('scr-home');
  if (!a.game) a.game = pickGame();
  if (a.phase !== 'mission' && a.phase !== 'ready') a.phase = 'mission';
  if (a.early == null) a.early = !a.endedAt && Date.now() < (a.warnAt || a.end);
  save(); clearInterval(tickT);
  if (G && G.sid === a.id && $('#scr-mission').classList.contains('active')) return; // игра уже идёт или закончилась
  stopGame(); G = { sid: a.id, id: a.game, steps: 0, busy: false, done: false, started: false, timers: [], cleanup: [] };
  show('scr-mission'); missionPet.refresh();
  resetStage(a.game); renderProgress();
  if (a.gameDone) { missionPet.mood('sleep'); G.done = true; G.steps = GAME_TOTAL; renderProgress(); showEnd(); return; }
  renderIntro();
}
function renderIntro() {
  const id = G.id, m = gameMeta(id), v = { name: N() };
  setPanels('intro');
  $('#game-intro-ico').innerHTML = id === 'feed' ? FOOD.carrot : id === 'ball' ? PROPS.ball() : id === 'bath' ? PROPS.duck() : PROPS.brush();
  $('#game-intro-text').textContent = t(`games.${id}.how`, v);
  $('#btn-game-start-t').textContent = t(`games.${id}.start`, v);
  missionPet.mood('help'); missionPet.badge.textContent = m.ico;
  const a = S.active, pre = a.early ? t('mission.early', v) + ' ' : '';
  gt(() => missionPet.say(t(`games.${id}.ask`, v), pre + t(`games.${id}.ask`, v) + ' ' + t(`games.${id}.how`, v), 6000, (a.early ? ['mission-early'] : []).concat(['games-' + id + '-ask', 'games-' + id + '-how'])), 350);
}
function startGame() {
  if (!G || G.started) return; G.started = true; const id = G.id, v = { name: N() };
  ac(); SFX.boing(); setPanels('tray'); missionPet.mood('wait'); missionPet.badge.textContent = '';
  missionPet.say(t(`games.${id}.how`, v), t(`games.${id}.how`, v), 5200, ['games-' + id + '-how']);
  ({ feed: initFeed, ball: initBall, bath: initBath, brush: initBrush })[id]();
  armHint();
}
function armHint() {
  if (!G) return; clearTimeout(G.hintT);
  const g = G; g.hintT = setTimeout(() => { if (!alive(g)) return; const el = $('#game-tray .prop'); if (el) { el.classList.remove('nudge'); void el.offsetWidth; el.classList.add('nudge'); } { const tx = t(`games.${g.id}.idle`, { name: N() }); missionPet.say(tx, tx, 4200, ['games-' + g.id + '-idle']); } armHint(); }, 9000);
  g.timers.push(g.hintT);
}

/* ---------- общий шаг: питомец становится сытее/сонливее ---------- */
function gameStep() {
  const g = G; if (!g || g.done) return;
  g.steps++; renderProgress({ advance: true });
  const n = g.steps, id = g.id;
  gpet().style.setProperty('--full', n);
  if (id === 'feed') drowsy(n * .09); else if (id === 'ball') drowsy(n * .12); else if (id === 'brush') drowsy(n * .13); else if (id === 'bath' && n >= 3) drowsy((n - 2) * .1);
  if (n >= GAME_TOTAL) { finishGame(); return; }
  const arr = tv(`games.${id}.steps`) || [];
  sayStep(fmt(arr[n - 1] || '', { name: N() }), true);
  missionPet.hearts('❤️', 2);
  armHint();
}
function finishGame(skip) {
  const g = G; if (!g || g.done) return; g.done = true; clearTimeout(g.hintT);
  const a = S.active; if (a && !skip) { a.gameDone = true; save(); }
  setPanels('none'); gfx().innerHTML = '';
  g.cleanup.forEach(f => { try { f(); } catch (e) {} }); g.cleanup = [];
  const wasShort = g.steps < GAME_TOTAL; g.steps = GAME_TOTAL; renderProgress({ advance: wasShort });
  const par = (S.settings.parents[a ? a.parentIdx : 0] || S.settings.parents[0]), v = { name: N(), to: par.dat };
  SFX.chime(); missionPet.badge.textContent = ''; missionPet.hearts('❤️', 5); missionPet.play('boing');
  missionPet.say(t(`games.${g.id}.thanksShort`, v), t(`games.${g.id}.thanks`, v), 7000, ['games-' + g.id + '-thanks-' + voiceToKey(v.to)]);
  if (g.id === 'bath') { sparkle(); }
  gt(() => { drowsy(0); missionPet.mood('rest'); }, 2200);          // зевает и засыпает (2,6 с)
  gt(() => showEnd(), 2200 + 2600 + 900);
}
function showEnd() {
  const id = G ? G.id : (S.active && S.active.game) || 'feed';
  missionPet.stage.classList.remove('drowsy'); if (missionPet.state !== 'sleep') missionPet.mood('sleep');
  missionPet.bubble.classList.remove('show'); setPanels('end'); $('#game-end-text').textContent = t(`games.${id}.sleepy`, { name: N() });
}
function sparkle() { for (let i = 0; i < 9; i++) { const s = document.createElement('div'); s.className = 'spark'; s.textContent = '✨'; s.style.left = 14 + Math.random() * 72 + '%'; s.style.top = 16 + Math.random() * 56 + '%'; s.style.animationDelay = i * .12 + 's'; gover().appendChild(s); } }

/* ---------- перетаскивание ---------- */
function drag(el, h) {
  let sx = 0, sy = 0, down = false, mv = 0;
  el.addEventListener('pointerdown', e => {
    if (!G || G.done) return; e.preventDefault(); ac(); down = true; mv = 0; sx = e.clientX; sy = e.clientY; el._t = { dx: 0, dy: 0 };
    try { el.setPointerCapture(e.pointerId); } catch (_) {}
    el.style.transition = 'none'; el.classList.add('drag'); armHint(); if (h.start) h.start(e);
  });
  el.addEventListener('pointermove', e => {
    if (!down) return; const dx = e.clientX - sx, dy = e.clientY - sy; mv = Math.max(mv, Math.hypot(dx, dy)); el._t = { dx, dy };
    el.style.transform = `translate(${dx}px,${dy}px) scale(1.12)`; if (h.move) h.move(e, dx, dy);
  });
  const end = e => {
    if (!down) return; down = false; el.classList.remove('drag');
    const dx = e.clientX - sx, dy = e.clientY - sy; h.end(e, dx, dy, mv < 10);
  };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
}
function springBack(el) { el.style.transition = 'transform .35s cubic-bezier(.3,1.6,.5,1)'; el.style.transform = ''; }

/* ================= Игра 1: покорми ================= */
function initFeed() {
  const g = G, tray = $('#game-tray'); g.foodN = 0;
  const slots = [0, 1, 2].map(() => { const s = document.createElement('div'); s.className = 'slot'; tray.appendChild(s); return s; });
  slots.forEach(s => addFood(s));
  g.cleanup.push(() => missionPet.stage.classList.remove('mouth-open', 'chew'));
}
function addFood(slot) {
  const g = G; if (!g || g.done) return;
  const kind = FOOD_KINDS[g.foodN++ % 3], b = document.createElement('button');
  b.className = 'prop food appear'; b.dataset.kind = kind; b.innerHTML = FOOD_SVG(kind); b.setAttribute('aria-label', t('games.feed.' + kind)); slot.appendChild(b);
  const reach = () => $('#pet-mission-host').getBoundingClientRect().width * .3;
  drag(b, {
    move(e) { const c = rectC(b), m = mouthPoint(); missionPet.stage.classList.toggle('mouth-open', Math.hypot(c.x - m.x, c.y - m.y) < reach()); },
    end(e, dx, dy, tap) {
      const c = rectC(b), m = mouthPoint(), near = tap || Math.hypot(c.x - m.x, c.y - m.y) < reach();
      if (!near || g.busy || g.done) { missionPet.stage.classList.remove('mouth-open'); springBack(b); return; }
      eatFood(b, slot, m);
    },
  });
}
function eatFood(b, slot, m) {
  const g = G; g.busy = true; const c = rectC(b), st = missionPet.stage, t0 = b._t || { dx: 0, dy: 0 };
  st.classList.add('mouth-open'); b.classList.add('flying');
  b.style.transition = 'transform .32s ease-in, opacity .3s'; b.style.transform = `translate(${t0.dx + m.x - c.x}px,${t0.dy + m.y - c.y}px) scale(.25)`;
  gt(() => { b.remove(); st.classList.add('chew'); missionPet.play('chomp', 1000); SFX.nom(); gt(() => SFX.nom(), 340); gt(() => SFX.nom(), 680); }, 330);
  gt(() => { st.classList.remove('chew', 'mouth-open'); g.busy = false; gameStep(); if (alive(g)) addFood(slot); }, 1800);
}

/* ================= Игра 2: мяч ================= */
function initBall() {
  const g = G, tray = $('#game-tray'), slot = document.createElement('div'); slot.className = 'slot big'; tray.appendChild(slot);
  const b = document.createElement('button'); b.className = 'prop ball appear'; b.innerHTML = PROPS.ball(); b.setAttribute('aria-label', t('games.ball.name')); slot.appendChild(b); g.ball = b;
  const hand = document.createElement('i'); hand.className = 'swipe-hand'; hand.innerHTML = ICON.hand; tray.appendChild(hand);
  drag(b, {
    start() { hand.classList.add('hidden'); },
    end(e, dx, dy) { if (g.busy || g.done) { springBack(b); return; } throwBall(dx, dy); },
  });
}
async function throwBall(dx, dy) {
  const g = G, el = g.ball, n = g.steps, mode = n % 2 === 0 ? 'butt' : 'catch', side = n % 2 ? -1 : 1;
  g.busy = true; armHint();
  el.style.transition = 'none';
  const r = el.getBoundingClientRect(), cx = r.left + r.width / 2 - dx, cy = r.top + r.height / 2 - dy;
  const h = headPoint(), tx = h.x - cx, ty = h.y - cy;
  SFX.pop(); el.style.zIndex = 30;
  await fly(el, [{ transform: `translate(${dx}px,${dy}px) scale(1.12)` }, { transform: `translate(${(dx + tx) / 2}px,${Math.min(dy, ty) - 60}px) scale(.85)`, offset: .5 }, { transform: `translate(${tx}px,${ty}px) scale(.6)` }], { duration: 540, easing: 'ease-out' });
  if (!alive(g)) return;
  await pause(n * 140);                                  // с каждым броском капибара реагирует чуть медленнее
  if (!alive(g)) return;
  if (mode === 'butt') {
    missionPet.play('squish', 520); SFX.boing();
    await fly(el, [{ transform: `translate(${tx}px,${ty}px) scale(.6)` }, { transform: `translate(${tx + side * 110}px,${ty - 150}px) scale(.75)`, offset: .42 }, { transform: 'translate(0,0) scale(1)' }], { duration: 1150 + n * 220, easing: 'ease-in-out' });
  } else {
    el.style.opacity = 0; SFX.nom(); missionPet.play('chomp', 700); missionPet.hearts('❤️', 2);
    await pause(520 + n * 140);
    if (!alive(g)) return;
    SFX.pop();
    await fly(el, [{ transform: `translate(${tx}px,${ty}px) scale(.3)`, opacity: 0 }, { transform: `translate(${tx - side * 90}px,${ty - 130}px) scale(.7)`, opacity: 1, offset: .4 }, { transform: 'translate(0,0) scale(1)', opacity: 1 }], { duration: 1100 + n * 220, easing: 'ease-in-out' });
  }
  if (!alive(g)) return;
  el.getAnimations().forEach(x => x.cancel()); el.style.transform = ''; el.style.opacity = ''; el.style.zIndex = '';
  SFX.pop(); el.classList.remove('appear'); void el.offsetWidth; el.classList.add('appear');
  g.busy = false; gameStep();
}

/* ================= Игры 3 и 4: потри пальчиком (купание, расчёсывание) ================= */
function rubEngine(cfg) {
  const g = G, st = gstage(); let down = false, last = null, acc = 0, trail = 0, mv = 0, cool = false, prop = null;
  const scr = () => $('#scr-mission').getBoundingClientRect();
  const place = e => { if (!prop) return; const r = scr(); prop.style.transform = `translate(${e.clientX - r.left - prop.offsetWidth / 2}px,${e.clientY - r.top - prop.offsetHeight / 2}px) rotate(${Math.sin(performance.now() / 90) * 10}deg)`; };
  const ensureProp = () => { const n = typeof cfg.prop === 'function' ? cfg.prop() : cfg.prop; if (n && (!prop || prop.dataset.n !== n)) { if (prop) prop.remove(); prop = document.createElement('div'); prop.className = 'fx-prop ' + n; prop.dataset.n = n; prop.innerHTML = PROPS[n](); gfx().appendChild(prop); } };
  const rub = e => {
    if (cool || g.done) return; cool = true; setTimeout(() => { cool = false; }, cfg.cool || 1000); acc = 0;
    cfg.onRub(e); gameStep();
  };
  const down_ = e => { if (g.done) return; ac(); down = true; mv = 0; last = { x: e.clientX, y: e.clientY }; try { st.setPointerCapture(e.pointerId); } catch (_) {} ensureProp(); if (prop) prop.classList.remove('hidden'); place(e); armHint(); cfg.trail(e); };
  const move_ = e => {
    if (!down || g.done) return; const d = Math.hypot(e.clientX - last.x, e.clientY - last.y); last = { x: e.clientX, y: e.clientY };
    acc += d; mv += d; trail += d; place(e); if (trail > 54) { trail = 0; cfg.trail(e); }
    if (acc >= cfg.travel) { if (cool) acc = cfg.travel; else rub(e); }
  };
  const up_ = e => { if (!down) return; down = false; if (mv < 14) rub(e); if (prop) prop.classList.add('hidden'); };
  st.addEventListener('pointerdown', down_); st.addEventListener('pointermove', move_); st.addEventListener('pointerup', up_); st.addEventListener('pointercancel', up_);
  g.cleanup.push(() => { st.removeEventListener('pointerdown', down_); st.removeEventListener('pointermove', move_); st.removeEventListener('pointerup', up_); st.removeEventListener('pointercancel', up_); });
}
function fxAt(e, cls, text) {
  const r = $('#scr-mission').getBoundingClientRect(), d = document.createElement('div'); d.className = 'fx ' + cls;
  if (text) d.textContent = text; else { const s = 14 + Math.random() * 26; d.style.width = d.style.height = s + 'px'; }
  d.style.left = e.clientX - r.left + (Math.random() - .5) * 40 + 'px'; d.style.top = e.clientY - r.top + (Math.random() - .5) * 30 + 'px';
  gfx().appendChild(d); setTimeout(() => d.remove(), 1700);
}
function railHint(iconHtml, extra = '') { const tray = $('#game-tray'); tray.innerHTML = `<div class="rub-hint ${extra}"><span class="prop rub-ico">${iconHtml}</span><i class="rub-hand">${ICON.hand}</i></div>`; }

/* Купание: 3 раза намылить, 2 раза вытереть полотенцем */
function initBath() {
  const g = G, over = gover(); g.foam = [];
  over.innerHTML = PROPS.tub() + '<button class="duck" aria-label="duck"></button>';
  const duck = $('.duck', over); duck.innerHTML = PROPS.duck();
  duck.addEventListener('pointerdown', e => { e.stopPropagation(); ac(); tone(1250, .1, 'square', 1800, .07); tone(1500, .08, 'square', 1200, .06, .12); duck.classList.remove('squeak'); void duck.offsetWidth; duck.classList.add('squeak'); });
  railHint('🫧', 'bath');
  rubEngine({
    travel: 230, cool: 1500, prop: () => (g.steps >= 3 ? 'towel' : null),
    trail: e => (g.steps >= 3 ? fxAt(e, 'spark', '✨') : fxAt(e, 'bub', '')),
    onRub: e => {
      if (g.steps < 3) { addFoam(4 + (Math.random() * 2 | 0)); SFX.pop(); gt(() => SFX.giggle(), 180); missionPet.play('squish', 520); }
      else { removeFoam(Math.ceil(g.foam.length / (GAME_TOTAL - g.steps))); SFX.soft(); missionPet.play('wiggle', 600); }
      if (g.steps === 2) railHint(PROPS.towel(), 'towel');   // дальше — полотенце
    },
  });
}
function addFoam(n) {
  const g = G, over = gover();
  for (let i = 0; i < n; i++) {
    const f = document.createElement('div'); f.className = 'foam'; const s = 9 + Math.random() * 9;
    f.style.width = s + '%'; f.style.left = 14 + Math.random() * 62 + '%'; f.style.top = 20 + Math.random() * 38 + '%'; f.style.animationDelay = i * .06 + 's';
    over.appendChild(f); g.foam.push(f);
  }
}
function removeFoam(n) { const g = G; for (let i = 0; i < n && g.foam.length; i++) { const f = g.foam.shift(); f.classList.add('gone'); setTimeout(() => f.remove(), 600); } }

/* Расчёсывание: 5 раз провести щёткой */
function initBrush() {
  const g = G;
  railHint(PROPS.brush(), 'brush');
  rubEngine({
    travel: 200, cool: 1500, prop: 'brush',
    trail: e => fxAt(e, 'spark', Math.random() < .5 ? '✨' : '💫'),
    onRub: e => { SFX.soft(); tone(660 + g.steps * 40, .18, 'sine', null, .07, .05); missionPet.play('squish', 560); gt(() => SFX.giggle(), 200); },
  });
}

/* ---------- настройки: какие игры можно показывать ---------- */
function renderGameToggles() {
  const box = $('#set-games'); if (!box) return; const gs = S.settings.games;
  box.innerHTML = '';
  GAMES.forEach(g => {
    const b = document.createElement('button'); b.className = 'chip game-chip' + (gs[g.id] !== false ? ' sel' : ''); b.type = 'button';
    b.innerHTML = `<span class="gc-ico">${g.ico}</span><span>${t('games.' + g.id + '.name')}</span>`;
    b.onclick = () => {
      const on = GAME_IDS.filter(id => gs[id] !== false);
      if (gs[g.id] !== false && on.length <= 1) { toast(t('settings.gamesMin')); return; }
      gs[g.id] = gs[g.id] === false; save(); renderGameToggles();
    };
    box.appendChild(b);
  });
}

/* ---------- привязки ---------- */
function initGames() {
  $('#btn-game-start').onclick = startGame;
  $('#pet-mission-host').addEventListener('pointerdown', () => { if (G && G.started && !G.done) return; missionPet.play('boing'); SFX.boing(); });
  holdable($('#btn-mission-adult'), () => { stopGame(); childReady(); });
}
