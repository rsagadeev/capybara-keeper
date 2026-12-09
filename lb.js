/* v0.9.23 — мировая таблица рекордов: гонки и «Капибара ловит».
   Что уходит на сервер: имя ребёнка (только имя), страна (по языку телефона), крошечная аватарка плюшевой игрушки 64×64
   и лучший счёт. Ни чата, ни сообщений. Родитель может выключить показ в настройках — запись удалится с сервера. */
'use strict';
const lbEsc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lbOn = () => !S.settings || S.settings.lbShow !== false;
function lbState() { if (!S.lb || typeof S.lb !== 'object') S.lb = {}; if (!S.lb.best) S.lb.best = {}; return S.lb; }
let lbTab = 'mine';

/* страна (v0.9.24): сначала страна по IP, которую определяет сервер (Cloudflare CF-IPCountry) — она приходит в ответах
   /api/config и /api/lb и запоминается на телефоне; если её нет — регион из языка телефона (ru-CY → CY) */
function lbLocaleCc() {
  const parts = String(navigator.language || '').split(/[-_]/).slice(1);
  return (parts.find(p => /^[A-Za-z]{2}$/.test(p)) || '').toUpperCase();
}
const lbOkCc = c => /^[A-Z]{2}$/.test(c || '') && !['XX', 'T1', 'ZZ'].includes(c);
function lbSetIpCc(cc) {
  cc = String(cc || '').toUpperCase(); if (!lbOkCc(cc)) return false;
  const L = lbState(); if (L.ipcc === cc) return false;
  L.ipcc = cc; try { save(true); } catch (e) {} return true;
}
function lbCountry() {
  const ip = lbState().ipcc;
  return lbOkCc(ip) ? ip : lbLocaleCc();
}
function lbFlag(cc) {
  if (!/^[A-Z]{2}$/.test(cc || '')) return '🌍';
  return String.fromCodePoint(0x1F1E6 + cc.charCodeAt(0) - 65, 0x1F1E6 + cc.charCodeAt(1) - 65);
}
/* имя ребёнка: поле в настройках; если пусто — имя игрока «Ребёнок», если его переименовали; иначе сервер подставит «Капибарёнок» */
function lbName() {
  let n = String((S.settings && S.settings.lbName) || '').trim();
  if (!n) { const kid = ((S.race && S.race.players) || []).find(p => p.id === 'kid'); if (kid && kid.custom && kid.name) n = String(kid.name).trim(); }
  return n.split(/\s+/)[0].slice(0, 16);
}
const lbHash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };

/* аватарка: плюшевая игрушка ребёнка (обработанная картинка в приложении, не фото с камеры), 64×64, webp или jpeg, несколько КБ */
let lbAvMemo = null;
async function lbAvatar() {
  const base = typeof arcBasePet === 'function' ? arcBasePet() : S.pet;
  if (!base || base.kind !== 'photo' || !base.img) return null;
  if (lbAvMemo && lbAvMemo.src === base.img) return lbAvMemo.res;
  const res = await new Promise(resolve => {
    const im = new Image();
    im.onload = () => {
      try {
        const W = 128, c0 = document.createElement('canvas'); c0.width = c0.height = W;
        const g0 = c0.getContext('2d', { willReadFrequently: true }); g0.drawImage(im, 0, 0, W, W);
        const d = g0.getImageData(0, 0, W, W).data; let x0 = W, y0 = W, x1 = -1, y1 = -1;
        for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        if (x1 < 0) { x0 = 0; y0 = 0; x1 = W - 1; y1 = W - 1; }
        const bw = x1 - x0 + 1, bh = y1 - y0 + 1, side = Math.max(bw, bh), sx = x0 - (side - bw) / 2, sy = y0 - (side - bh) / 2;
        const draw = bg => {
          const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
          if (bg) { g.fillStyle = bg; g.fillRect(0, 0, 64, 64); }
          g.imageSmoothingQuality = 'high'; g.drawImage(c0, sx, sy, side, side, 2, 2, 60, 60); return c;
        };
        let out = null;
        for (const q of [.8, .6, .45]) { const w = draw(null).toDataURL('image/webp', q); if (w.startsWith('data:image/webp')) { if (w.length < 6800) { out = w; break; } } else break; }
        if (!out) for (const q of [.8, .6, .45]) { const j = draw('#FBF1E7').toDataURL('image/jpeg', q); if (j.length < 6800) { out = j; break; } }
        resolve(out ? { data: out, h: lbHash(out) } : null);
      } catch (e) { resolve(null); }
    };
    im.onerror = () => resolve(null);
    im.src = base.img;
  });
  lbAvMemo = { src: base.img, res };
  return res;
}
async function lbProfileFields() {
  const av = await lbAvatar();
  return { f: { name: lbName(), cc: lbCountry(), lang: I18N.lang, avatar: av ? av.data : '' }, key: [lbName(), lbCountry(), av ? av.h : ''].join('|') };
}

/* отправка лучшего результата ребёнка; сервер сам проверит правдоподобие и оставит лучший счёт устройства */
async function lbSubmitBest(game) {
  const L = lbState(), b = L.best[game];
  if (!b || b.rej || !lbOn() || navigator.onLine === false) return null;
  const pf = await lbProfileFields();
  try {
    const r = await api('/lb/submit', Object.assign({ deviceId: S.deviceId, game, score: b.score, secs: b.secs, d: b.d || 0, c: b.c, s: b.s }, pf.f), 30000);
    L.prof = pf.key; save(true); return r;
  } catch (e) {
    if (e && e.status === 422) { b.rej = (e.body && e.body.error) || 'rejected'; save(true); }
    return null;
  }
}
/* вызывается в конце партии: в мировую таблицу идут только рекорды ребёнка (игрок «Ребёнок») */
function lbOnRun(game, player, run) {
  try {
    if (!player || player.id !== 'kid' || !lbOn() || !(run.score > 0)) return;
    const L = lbState(), cur = L.best[game];
    if (cur && cur.score >= run.score) return;
    L.best[game] = { score: run.score, secs: run.secs, d: run.d || 0, c: run.c, s: run.s }; save(true);
    lbSubmitBest(game);
  } catch (e) {}
}
async function lbRemoveMe() {
  try { await api('/lb/remove', { deviceId: S.deviceId }, 20000); return true; } catch (e) { return false; }
}
let lbSyncT = 0;
function lbScheduleSync() {
  clearTimeout(lbSyncT);
  lbSyncT = setTimeout(async () => {
    if (!lbOn() || navigator.onLine === false) return;
    const L = lbState(), pf = await lbProfileFields();
    if (L.prof === pf.key) return;
    try { await api('/lb/profile', Object.assign({ deviceId: S.deviceId }, pf.f), 20000); L.prof = pf.key; save(true); } catch (e) {}
  }, 1200);
}

/* ---------- v0.9.24: игрушка и флаг ребёнка в «Моих» рекордах и в выборе игрока ---------- */
let lbKidAv = null, lbKidAvPending = null;
function lbHasOwnToy() { const base = typeof arcBasePet === 'function' ? arcBasePet() : S.pet; return !!(base && base.kind === 'photo' && base.img); }
function lbKidAvSrc() { return (lbHasOwnToy() && lbKidAv) ? lbKidAv : assetUrl('capa64.webp'); }
async function lbKidAvLoad() {
  if (!lbHasOwnToy()) return;
  if (lbKidAvPending) return lbKidAvPending;
  lbKidAvPending = lbAvatar().then(a => { lbKidAvPending = null; if (a && a.data && a.data !== lbKidAv) { lbKidAv = a.data; lbRefreshKidFaces(); } }).catch(() => { lbKidAvPending = null; });
  return lbKidAvPending;
}
function lbRefreshKidFaces() {
  const src = lbKidAvSrc();
  document.querySelectorAll('img[data-kid-av]').forEach(im => { if (im.getAttribute('src') !== src) im.src = src; });
  document.querySelectorAll('[data-kid-fl]').forEach(el => { el.textContent = lbFlagOrEmpty(); });
}
const lbFlagOrEmpty = () => { const c = lbCountry(); return lbOkCc(c) ? lbFlag(c) : ''; };
/* круглая аватарка: игрушка ребёнка (или Капа по умолчанию) для игрока «Ребёнок»; эмодзи — для добавленных игроков */
function lbFaceHtml(playerId, emoji, cls) {
  if (playerId === 'kid') { lbKidAvLoad(); return '<img class="lb-av lb-kid-face ' + (cls || '') + '" data-kid-av="1" src="' + lbEsc(lbKidAvSrc()) + '" alt="">'; }
  return '<span class="rb-emo ' + (cls || '') + '">' + (emoji || '') + '</span>';
}
function lbKidFlagHtml(playerId) {
  if (playerId !== 'kid') return '';
  const f = lbFlagOrEmpty();
  return '<span class="lb-fl lb-kid-fl" data-kid-fl="1" aria-hidden="true">' + f + '</span>';
}
/* тихо узнаём страну по IP и заодно обновляем свою запись в мировой таблице (сервер сам исправит страну) */
let lbGeoT = 0;
function lbGeoSync() {
  if (navigator.onLine === false || Date.now() - lbGeoT < 60000) return;
  lbGeoT = Date.now();
  api('/lb?game=race&deviceId=' + encodeURIComponent(S.deviceId), null, 20000).then(d => { if (d && lbSetIpCc(d.ipcc)) lbRefreshKidFaces(); }).catch(() => {});
}

/* ---------- Экран «Рекорды»: вкладки «Мои / Весь мир» ---------- */
const lbTabsHtml = () => '<div class="lb-tabs" role="tablist"><button type="button" role="tab" class="lb-tab' + (lbTab === 'mine' ? ' on' : '') + '" data-tab="mine">' + t('lb.mine') + '</button><button type="button" role="tab" class="lb-tab' + (lbTab === 'world' ? ' on' : '') + '" data-tab="world">' + t('lb.world') + '</button></div>';
function lbBindTabs(host, game) {
  const box = host.querySelector('.race-board'); if (!box) return;
  const show = tab => {
    lbTab = tab;
    box.querySelectorAll('.lb-tab').forEach(b => { const on = b.dataset.tab === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
    box.querySelectorAll('.lb-pane').forEach(p => p.classList.toggle('hidden', p.dataset.pane !== tab));
    if (tab === 'world') lbRenderWorld(box.querySelector('.lb-pane[data-pane="world"]'), game);
    if (typeof SFX !== 'undefined' && SFX.click) SFX.click();
  };
  box.querySelectorAll('.lb-tab').forEach(b => { b.onclick = () => show(b.dataset.tab); });
  if (lbTab === 'world') { box.querySelectorAll('.lb-pane').forEach(p => p.classList.toggle('hidden', p.dataset.pane !== 'world')); lbRenderWorld(box.querySelector('.lb-pane[data-pane="world"]'), game); }
}
function lbRowHtml(x, mine) {
  const av = (x.av && typeof apiAbs === 'function' ? apiAbs(x.av) : x.av) || (mine && lbHasOwnToy() ? lbKidAvSrc() : assetUrl('capa64.webp')); // своя строка без аватарки на сервере — берём игрушку с телефона
  return '<li class="lb-row' + (mine ? ' me' : '') + '" data-id="' + lbEsc(x.id) + '"><b class="lb-rk">' + x.r + '</b><img class="lb-av" src="' + lbEsc(av) + '" alt="" width="34" height="34"><span class="lb-fl" aria-hidden="true">' + lbFlag(x.c) + '</span><span class="lb-nm">' + lbEsc(x.n) + '</span><span class="lb-sc">' + x.s + '</span></li>';
}
function lbMsg(pane, html, retry) {
  pane.innerHTML = '<div class="lb-msg">' + html + (retry ? '<button type="button" class="btn lb-retry">' + t('lb.retry') + '</button>' : '') + '</div>';
  if (retry) pane.querySelector('.lb-retry').onclick = retry;
}
async function lbRenderWorld(pane, game) {
  if (!pane) return;
  const again = () => lbRenderWorld(pane, game);
  lbMsg(pane, '<span class="lb-spin" aria-hidden="true">⏳</span> ' + t('lb.loading'));
  if (navigator.onLine === false) return lbMsg(pane, '📡 ' + t('lb.offline'), again);
  let d;
  try { d = await api('/lb?game=' + encodeURIComponent(game) + '&deviceId=' + encodeURIComponent(S.deviceId), null, 20000); if (d && lbSetIpCc(d.ipcc)) lbRefreshKidFaces(); }
  catch (e) { if (pane.isConnected) lbMsg(pane, '📡 ' + t(navigator.onLine === false || !e.status ? 'lb.offline' : 'lb.err'), again); return; }
  if (!pane.isConnected) return;
  const L = lbState();
  // сервер мог потерять данные (бесплатный KV не хранит их на диске) или запись удалена: отправляем сохранённый лучший счёт ещё раз
  if (!d.me && lbOn() && L.best[game] && !L.best[game].rej && !pane._healed) {
    pane._healed = true;
    const r = await lbSubmitBest(game);
    if (r && r.ok && pane.isConnected) return again();
  }
  if (d.me && lbOn()) lbScheduleSync();
  const mineId = d.me && d.me.id;
  const rows = d.top.map(x => lbRowHtml(x, x.id === mineId)).join('');
  let h = '';
  h += d.top.length ? '<ol class="lb-top">' + rows + '</ol>' : '<div class="lb-msg">🌍 ' + t('lb.empty') + '</div>';
  if (d.me && d.me.rank > d.top.length) h += '<div class="lb-you">' + t('lb.you', { n: d.me.rank }) + '</div><ol class="lb-top lb-top-me">' + lbRowHtml({ id: d.me.id, r: d.me.rank, av: d.me.av, c: d.me.c, n: d.me.n, s: d.me.s }, true) + '</ol>';
  else if (d.me) h += '<div class="lb-you ok">' + t('lb.inTop') + '</div>';
  else if (!lbOn()) h += '<div class="lb-note">' + t('lb.hidden') + '</div>';
  else h += '<div class="lb-note">' + t('lb.notIn') + '</div>';
  if (lbOn() && typeof raceCur === 'function' && raceCur().id !== 'kid') h += '<div class="lb-note">' + t('lb.nonKid') + '</div>';
  if (d.total) h += '<div class="lb-total">' + t('lb.total', { n: d.total }) + '</div>';
  pane.innerHTML = h;
  pane.querySelectorAll('img.lb-av').forEach(im => { im.onerror = () => { im.onerror = null; im.src = assetUrl('capa64.webp'); }; });
}
