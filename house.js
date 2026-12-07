/* v0.9.25 — «Преврати домик»: нейросеть рисует новое жильё игрушки; оно встаёт на главный экран, игрушка сидит в проёме.
   Как это держится ровно: нейросети даём эталон домика с проёмом, залитым чистым #FF00FF. В ответе приложение само находит
   пурпурный проём, закрашивает его мягким цветом «внутри дома» и запоминает его границы — игрушка ставится именно туда.
   Хранение: сжатая картинка (webp ≤512 px, около 20–60 КБ) в localStorage; в «Моих домиках» последние 3. */
'use strict';
const HOUSE_MAX = 3;
const HOUSE_THEMES = [
  { key: 'castle', emoji: '🏰' }, { key: 'rocket', emoji: '🚀' }, { key: 'treehouse', emoji: '🌳' },
  { key: 'igloo', emoji: '🧊' }, { key: 'candy', emoji: '🍬' }, { key: 'sea', emoji: '🐚' },
];
function houseState() { if (!S.house || typeof S.house !== 'object') S.house = { cur: null, list: [] }; if (!Array.isArray(S.house.list)) S.house.list = []; return S.house; }
function houseCur() { const H = houseState(); return H.cur ? (H.list.find(h => h.id === H.cur) || null) : null; }

/* ---------- Обработка картинки от нейросети: обрезка, поиск проёма, сжатие ---------- */
const houseIsMag = (r, g, b, a) => a > 120 && r > 150 && b > 150 && g < Math.min(r, b) - 70;
function houseProcess(im, maxSide) {
  maxSide = maxSide || 512;
  const NW = im.naturalWidth || im.width, NH = im.naturalHeight || im.height;
  // 1) где картинка: грубая рамка по прозрачности на уменьшенной копии
  const q = 256, qk = q / Math.max(NW, NH), qw = Math.max(1, Math.round(NW * qk)), qh = Math.max(1, Math.round(NH * qk));
  const qc = document.createElement('canvas'); qc.width = qw; qc.height = qh; const qg = qc.getContext('2d', { willReadFrequently: true });
  qg.drawImage(im, 0, 0, qw, qh);
  const qd = qg.getImageData(0, 0, qw, qh).data; let x0 = qw, y0 = qh, x1 = -1, y1 = -1;
  for (let y = 0; y < qh; y++) for (let x = 0; x < qw; x++) if (qd[(y * qw + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null;
  const mx = Math.ceil(qw * .02), my = Math.ceil(qh * .02);
  x0 = Math.max(0, x0 - mx); y0 = Math.max(0, y0 - my); x1 = Math.min(qw - 1, x1 + mx); y1 = Math.min(qh - 1, y1 + my);
  const sx = x0 / qk, sy = y0 / qk, sw = (x1 - x0 + 1) / qk, sh = (y1 - y0 + 1) / qk, k = maxSide / Math.max(sw, sh);
  const W = Math.max(8, Math.round(sw * k)), H = Math.max(8, Math.round(sh * k));
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high'; g.drawImage(im, sx, sy, Math.min(sw, NW - sx), Math.min(sh, NH - sy), 0, 0, W, H);
  // 2) пурпурный проём: самая большая связная область
  const img = g.getImageData(0, 0, W, H), d = img.data, N = W * H, mag = new Uint8Array(N);
  for (let i = 0; i < N; i++) if (houseIsMag(d[i * 4], d[i * 4 + 1], d[i * 4 + 2], d[i * 4 + 3])) mag[i] = 1;
  const seen = new Uint8Array(N); let best = null;
  for (let i = 0; i < N; i++) {
    if (!mag[i] || seen[i]) continue;
    const st = [i]; seen[i] = 1; const cells = []; let bx0 = W, by0 = H, bx1 = -1, by1 = -1;
    while (st.length) {
      const c = st.pop(); cells.push(c); const cx = c % W, cy = (c / W) | 0;
      if (cx < bx0) bx0 = cx; if (cx > bx1) bx1 = cx; if (cy < by0) by0 = cy; if (cy > by1) by1 = cy;
      if (cx > 0 && mag[c - 1] && !seen[c - 1]) { seen[c - 1] = 1; st.push(c - 1); }
      if (cx < W - 1 && mag[c + 1] && !seen[c + 1]) { seen[c + 1] = 1; st.push(c + 1); }
      if (cy > 0 && mag[c - W] && !seen[c - W]) { seen[c - W] = 1; st.push(c - W); }
      if (cy < H - 1 && mag[c + W] && !seen[c + W]) { seen[c + W] = 1; st.push(c + W); }
    }
    if (!best || cells.length > best.cells.length) best = { cells, x0: bx0, y0: by0, x1: bx1, y1: by1 };
  }
  let door, guess = false;
  if (best && best.cells.length >= .012 * N && (best.y1 - best.y0) > .12 * H && (best.x1 - best.x0) > .08 * W) {
    // кольцо вокруг проёма — для цвета «внутри дома»
    let sr = 0, sg = 0, sb = 0, sn = 0; const pad = 5;
    for (let y = Math.max(0, best.y0 - pad); y <= Math.min(H - 1, best.y1 + pad); y++) for (let x = Math.max(0, best.x0 - pad); x <= Math.min(W - 1, best.x1 + pad); x++) {
      const i = y * W + x; if (mag[i] || d[i * 4 + 3] < 200) continue;
      const inside = x >= best.x0 && x <= best.x1 && y >= best.y0 && y <= best.y1; if (inside && !(x < best.x0 + 1 || x > best.x1 - 1 || y < best.y0 + 1)) continue;
      sr += d[i * 4]; sg += d[i * 4 + 1]; sb += d[i * 4 + 2]; sn++;
    }
    const base = sn ? [sr / sn, sg / sn, sb / sn] : [201, 184, 168];
    const fill = base.map(v => Math.max(0, Math.min(255, v * .8)));
    // закрашиваем проём и «бахрому» вокруг него (2 px)
    const grow = new Uint8Array(N); for (const c of best.cells) grow[c] = 1;
    for (let pass = 0; pass < 2; pass++) { const nxt = grow.slice(); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (grow[i]) continue; if ((x > 0 && grow[i - 1]) || (x < W - 1 && grow[i + 1]) || (y > 0 && grow[i - W]) || (y < H - 1 && grow[i + W])) { const a = d[i * 4 + 3], r = d[i * 4], gg = d[i * 4 + 1], b = d[i * 4 + 2]; if (a > 40 && r > 120 && b > 120 && gg < Math.min(r, b) - 25) nxt[i] = 1; } } grow.set(nxt); }
    const span = Math.max(1, best.y1 - best.y0);
    for (let i = 0; i < N; i++) if (grow[i]) { const y = (i / W) | 0, tt = Math.max(0, Math.min(1, (y - best.y0) / span)), f = .94 + .1 * tt; d[i * 4] = Math.min(255, fill[0] * f); d[i * 4 + 1] = Math.min(255, fill[1] * f); d[i * 4 + 2] = Math.min(255, fill[2] * f); d[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0);
    door = { cx: (best.x0 + best.x1 + 1) / 2 / W, w: (best.x1 - best.x0 + 1) / W, top: best.y0 / H, bottom: (best.y1 + 1) / H };
  } else { // проём не нашли — ставим игрушку по центру внизу, как в стандартном домике
    guess = true; door = { cx: .5, w: .38, top: .5, bottom: .97 };
  }
  door.h = door.bottom - door.top;
  const round3 = v => Math.round(v * 1000) / 1000; Object.keys(door).forEach(kk => { door[kk] = round3(door[kk]); });
  let out = cv.toDataURL('image/webp', .85); if (!out.startsWith('data:image/webp')) out = cv.toDataURL('image/png');
  return { img: out, ar: round3(W / H), door, guess };
}

/* ---------- Домики на экранах ---------- */
/* игрушка в проёме: ширина — чуть больше проёма (как в стандартном домике), но не выше самого проёма */
function houseGeom(h) {
  const dr = h.door, ar = h.ar || 1;
  const pw = Math.max(.2, Math.min(dr.w * 1.2, (dr.h / ar) * 1.05, .66));
  const left = dr.cx - pw / 2, bottom = Math.max(0, (1 - dr.bottom) - .03 / ar);
  return { w: pw * 100, left: left * 100, bottom: bottom * 100 };
}
function houseFill(el, h) {
  if (!el) return;
  const host = el.querySelector('.pet-host.inhouse'); let im = el.querySelector('img.house-img');
  if (!h) { el.classList.remove('house-art'); el.style.removeProperty('--ar'); if (im) im.remove(); if (host) host.style.cssText = ''; return; }
  if (!im) { im = document.createElement('img'); im.className = 'house-img'; im.alt = ''; im.draggable = false; el.insertBefore(im, host || null); }
  if (im.getAttribute('src') !== h.img) im.src = h.img;
  el.classList.add('house-art'); el.style.setProperty('--ar', h.ar || 1); el.dataset.houseId = h.id;
  const gm = houseGeom(h);
  if (host) { host.style.width = gm.w.toFixed(2) + '%'; host.style.left = gm.left.toFixed(2) + '%'; host.style.bottom = gm.bottom.toFixed(2) + '%'; }
}
function houseApplyAll() {
  const h = houseCur();
  [document.getElementById('house'), document.getElementById('wait-house')].forEach(el => houseFill(el, h));
}
function houseSet(id) {
  const H = houseState(), h = id ? H.list.find(x => x.id === id) : null;
  if (id && !h) return false;
  H.cur = h ? h.id : null; if (h) h.status = 'ok';
  save(true); houseApplyAll(); houseRenderGallery();
  return true;
}
function houseAdd(res, title, theme) {
  const H = houseState();
  const e = { id: 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), title: String(title || '').slice(0, 40), theme: theme || '', at: Date.now(), status: 'pending', img: res.img, ar: res.ar, door: res.door, guess: !!res.guess };
  H.list.push(e);
  const drop = () => { const old = H.list.find(x => x.id !== H.cur && x.id !== e.id); if (!old) return false; H.list.splice(H.list.indexOf(old), 1); return true; };
  while (H.list.length > HOUSE_MAX) if (!drop()) break;
  while (!save(true)) { if (!drop()) { toast(t('toast.storage')); break; } }
  return e;
}

/* ---------- Экран «Преврати меня!»: режим «Домик» ---------- */
let mkHousePet = null;
function mkHouseBuild() {
  const box = document.getElementById('mk-house'); if (!box || box.dataset.built) return;
  const svg = document.querySelector('#house .house-svg'); if (!svg) return;
  box.innerHTML = svg.outerHTML + '<div class="pet-host inhouse" id="pet-mkh-host"></div>';
  box.dataset.built = '1';
}
function mkHouseStage(h) {
  mkHouseBuild();
  const box = document.getElementById('mk-house'); houseFill(box, h);
  if (!mkHousePet && document.getElementById('pet-mkh-host')) mkHousePet = new Pet(document.getElementById('pet-mkh-host'));
  if (mkHousePet) { mkHousePet.refresh(); mkHousePet.setState('idle'); }
}
function mkModeSet(mode) {
  MK.mode = mode === 'house' ? 'house' : 'outfit';
  const scr = document.getElementById('scr-makeover'); scr.dataset.mode = MK.mode;
  scr.querySelectorAll('.mk-mode').forEach(b => { const on = b.dataset.mode === MK.mode; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
  const house = MK.mode === 'house', ns = house ? 'makeover.house.' : 'makeover.';
  document.getElementById('mk-lead').textContent = t(ns + 'lead');
  document.getElementById('mk-input').placeholder = t(ns + 'typePh');
  document.getElementById('mk-load-title').textContent = t(ns + 'loadingTitle');
  document.getElementById('mk-res-hint').textContent = t(ns + 'resultHint');
  document.querySelector('#btn-mk-apply .hold-text').textContent = t(ns + 'applyHold');
  document.getElementById('mk-res-title').textContent = t(ns + 'resultTitle');
  document.querySelector('#btn-mk-go span').textContent = t(house ? 'makeover.house.go' : 'makeover.go');
  if (house) mkHouseStage(houseCur());
  mkChips(); houseRenderGallery();
  mkHouseSync(scr.dataset.state);
  const bd = scr.querySelector('.mk-body'); if (bd) bd.scrollTop = 0; scr.scrollTop = 0;
}
/* какие блоки видны в режиме «Домик»: вместо питомца — домик с питомцем в проёме; вместо картинки результата — тот же домик */
function mkHouseSync(st) {
  const scr = document.getElementById('scr-makeover'), house = MK.mode === 'house';
  const pet = scr.querySelector('.mk-stage'), hs = document.getElementById('mk-house-stage'), rs = document.getElementById('mk-res-stage');
  const chips = document.getElementById('mk-chips'), box = document.getElementById('mk-houses-box'), modes = scr.querySelector('.mk-modes');
  if (modes) modes.hidden = st !== 'ask';
  if (box) box.hidden = !(house && st === 'ask');
  chips.classList.toggle('mk-tiles', house);
  if (!house) { if (hs) hs.hidden = true; if (rs) rs.hidden = false; if (pet) pet.hidden = !['ask', 'listening', 'thinking', 'transcript'].includes(st); return; }
  if (pet) pet.hidden = true;
  if (rs) rs.hidden = true;
  if (hs) hs.hidden = !['ask', 'listening', 'thinking', 'transcript', 'result'].includes(st);
}
function houseChips() {
  const chips = document.getElementById('mk-chips'), labels = tv('makeover.house.chips') || [];
  chips.innerHTML = '';
  HOUSE_THEMES.forEach((th, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'mk-tile'; b.dataset.theme = th.key;
    b.innerHTML = '<span class="mk-tile-emo" aria-hidden="true">' + th.emoji + '</span><span class="mk-tile-nm"></span>'; b.querySelector('.mk-tile-nm').textContent = labels[i] || th.key;
    b.onclick = () => { SFX.click(); mkSetText(labels[i] || th.key, th.key); };
    chips.appendChild(b);
  });
}
function houseRenderGallery() {
  const wrap = document.getElementById('mk-houses'); if (!wrap) return;
  const H = houseState(); wrap.innerHTML = '';
  const mk = (id, img, label, cls, badge) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'mk-hbtn' + (cls || '') + ((H.cur || null) === id ? ' on' : ''); b.dataset.id = id || '';
    const th = document.createElement('span'); th.className = 'mk-hthumb checker'; if (img) { const i = new Image(); i.alt = ''; i.src = img; th.appendChild(i); } else th.innerHTML = '<i class="ic" data-icon="house"></i>';
    const nm = document.createElement('span'); nm.className = 'mk-hname'; nm.textContent = label;
    b.append(th, nm); if (badge) { const bd = document.createElement('span'); bd.className = 'mk-hbadge'; bd.textContent = badge; b.appendChild(bd); }
    return b;
  };
  const def = mk(null, null, t('makeover.house.default'), ' def'); def.onclick = () => { SFX.click(); houseSet(null); toast(t('makeover.house.restored')); mkHouseStage(null); };
  wrap.appendChild(def);
  H.list.slice().reverse().forEach(h => {
    const b = mk(h.id, h.img, h.title || t('makeover.house.untitled'), h.status === 'pending' ? ' pend' : '', h.status === 'pending' ? t('makeover.house.pending') : '');
    b.onclick = () => {
      SFX.click();
      const go = () => { houseSet(h.id); toast(t('makeover.house.applied')); mkHouseStage(h); if (homePet) { homePet.play('boing'); } };
      if (h.status === 'pending') gate(t('makeover.house.gate'), go); else go();
    };
    wrap.appendChild(b);
  });
  if (typeof applyIcons === 'function') applyIcons();
  const rb = document.getElementById('btn-mk-house-reset'); if (rb) rb.hidden = !H.cur;
}

/* ---------- Заказ картинки ---------- */
async function houseGo() {
  if (navigator.onLine === false) return mkFail('offline', 'transcript');
  const tok = ++MK.token; mkState('loading'); document.getElementById('mk-load-pet').src = S.pet.img;
  try {
    const body = { deviceId: S.deviceId, lang: I18N.lang }; if (MK.theme) body.theme = MK.theme; else body.text = MK.text;
    const r = await api('/house', body, 60000);
    if (tok !== MK.token) return;
    const t0 = Date.now();
    while (tok === MK.token) {
      await sleep(2500); if (tok !== MK.token) return;
      if (Date.now() - t0 > 170000) throw new Error('timeout');
      let q; try { q = await api('/house?id=' + encodeURIComponent(r.id) + '&deviceId=' + encodeURIComponent(S.deviceId), null, 30000); }
      catch (e) { if (e.status === 404) throw e; continue; }
      if (q.status === 'error') throw new Error(q.error);
      if (q.status === 'done') { await houseDone(q, tok); return; }
    }
  } catch (e) { if (tok === MK.token) mkFail(e.message, e.message === 'refused' ? 'ask' : 'transcript'); }
}
function houseDone(q, tok) {
  return new Promise(ok => {
    const im = new Image();
    im.onload = () => {
      if (tok !== MK.token) return ok();
      let res = null; try { res = houseProcess(im, 512); if (res && res.img.length > 260000) res = houseProcess(im, 384) || res; } catch (e) { res = null; }
      if (!res) { mkFail('failed', 'transcript'); return ok(); }
      const label = (MK.theme && ((tv('makeover.house.chips') || [])[HOUSE_THEMES.findIndex(x => x.key === MK.theme)])) || q.title || '';
      const entry = houseAdd(res, String(label).replace(/^[^\p{L}\p{N}]+/u, ''), MK.theme || '');
      MK.draftHouse = entry.id; MK.cost = Object.assign(MK.cost || {}, { make: q.cost || 0 });
      mkHouseStage(entry); mkSyncUi(); mkState('result'); SFX.chime && SFX.chime(); ok();
    };
    im.onerror = () => { mkFail('failed', 'transcript'); ok(); };
    im.src = q.image;
  });
}
