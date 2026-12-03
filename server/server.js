/* Capybara Keeper — один сервис: раздаёт приложение (public/) и присылает пуш-уведомления.
 * Ключи VAPID берутся ТОЛЬКО из переменных окружения (Render → Environment). В git их нет.
 * Хранилище: Render Key Value (REDIS_URL) или, если его нет, файл .data/store.json (для локальной разработки).
 * Бесплатный Render засыпает через 15 минут без входящих запросов — поэтому, пока есть запланированные
 * уведомления, сервис раз в 4 минуты стучится сам к себе по внешнему адресу и не засыпает.
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const webpush = require('web-push');

const PORT = Number(process.env.PORT) || 8080;
const ROOT = path.resolve(__dirname, '..');
const PUBLIC = path.resolve(process.env.STATIC_DIR || path.join(ROOT, 'public'));
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT, '.data'));
const SELF_URL = (process.env.RENDER_EXTERNAL_URL || process.env.SELF_URL || '').replace(/\/$/, '');
const KEEPALIVE_MS = Number(process.env.KEEPALIVE_MS) || 4 * 60 * 1000;
const TICK_MS = Number(process.env.TICK_MS) || 1000;
const MAX_SESSION_MS = 4 * 60 * 60 * 1000;
const LATE_WARN_MS = 10 * 60 * 1000;   // опоздавшее предупреждение ещё имеет смысл, если до конца не дошли
const LATE_END_MS = 30 * 60 * 1000;    // уведомление «время вышло» — до 30 минут после конца
const LATE_TICK_MS = 5 * 60 * 1000;    // промежуточный пуш: только пока он ещё актуален (до следующего события)
const KEEP_JOB_MS = 12 * 60 * 60 * 1000;
const log = (...a) => console.log(new Date().toISOString(), ...a);

/* ---------- VAPID ---------- */
let VAPID_PUBLIC = process.env.VAPID_PUBLIC_KEY, VAPID_PRIVATE = process.env.VAPID_PRIVATE_KEY;
const VAPID_SUBJECT = process.env.VAPID_SUBJECT || 'mailto:capybara-keeper@example.com';
if (!VAPID_PUBLIC || !VAPID_PRIVATE) {
  // только для локальной разработки: временные ключи в .data (папка в .gitignore)
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const f = path.join(DATA_DIR, 'vapid-dev.json');
  let k; try { k = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { k = webpush.generateVAPIDKeys(); fs.writeFileSync(f, JSON.stringify(k)); }
  VAPID_PUBLIC = k.publicKey; VAPID_PRIVATE = k.privateKey;
  log('WARN: VAPID keys not set in env, using dev keys from .data/');
}
webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE);

/* ---------- Хранилище ---------- */
function fileStore() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const f = path.join(DATA_DIR, 'store.json');
  let db = { subs: {}, jobs: {}, rl: {} };
  try { db = Object.assign(db, JSON.parse(fs.readFileSync(f, 'utf8'))); } catch (e) {}
  const flush = () => { try { fs.writeFileSync(f + '.tmp', JSON.stringify(db)); fs.renameSync(f + '.tmp', f); } catch (e) { log('store write failed', e.message); } };
  return {
    kind: 'file',
    async getAll(h) { return Object.assign({}, db[h]); },
    async get(h, k) { return db[h][k] || null; },
    async set(h, k, v) { db[h][k] = v; flush(); },
    async del(h, k) { delete db[h][k]; flush(); },
  };
}
async function redisStore(url) {
  const { createClient } = require('redis');
  const c = createClient({ url, socket: { reconnectStrategy: n => Math.min(n * 200, 5000) } });
  c.on('error', e => log('redis error', e.message));
  await Promise.race([c.connect(), new Promise((_, rej) => setTimeout(() => rej(new Error('redis connect timeout')), 10000))])
    .catch(async e => { try { await c.disconnect(); } catch (_) {} throw e; });
  const K = h => 'capy:' + h;
  return {
    kind: 'redis',
    async getAll(h) { const o = await c.hGetAll(K(h)); const r = {}; for (const k in o) { try { r[k] = JSON.parse(o[k]); } catch (e) {} } return r; },
    async get(h, k) { const v = await c.hGet(K(h), k); return v ? JSON.parse(v) : null; },
    async set(h, k, v) { await c.hSet(K(h), k, JSON.stringify(v)); },
    async del(h, k) { await c.hDel(K(h), k); },
  };
}
let store;
const jobs = new Map(); // sid -> job (копия в памяти; хранилище — на случай перезапуска)

/* ---------- Отправка ---------- */
async function sendTo(deviceId, payload) {
  const sub = await store.get('subs', deviceId);
  if (!sub) return { ok: false, error: 'no-subscription' };
  try {
    const r = await webpush.sendNotification(sub.sub, JSON.stringify(payload), { TTL: 900, urgency: 'high', topic: payload.kind === 'test' ? undefined : 'capy-session' });
    return { ok: true, status: r.statusCode };
  } catch (e) {
    const status = e.statusCode || 0;
    if (status === 404 || status === 410) { await store.del('subs', deviceId); log('subscription gone', deviceId.slice(0, 6), status); }
    return { ok: false, status, error: (e.body || e.message || '').toString().slice(0, 200) };
  }
}
function payloadFor(job, kind, msgOverride) {
  const m = msgOverride || job[kind] || {};
  const go = (kind === 'warn' || kind === 'end') ? 'mission' : 'wait';
  return { kind, sid: job.sid, title: m.title || 'Capybara', body: m.body || '', tag: 'capy-' + job.sid, url: '/?go=' + go + '&sid=' + encodeURIComponent(job.sid) + '&from=' + encodeURIComponent(kind), ts: Date.now() };
}
function nextEventAt(job, afterAt) {
  const times = [];
  for (const tk of job.ticks || []) if (tk.at > afterAt) times.push(tk.at);
  if (job.warnAt && job.warnAt > afterAt) times.push(job.warnAt);
  if (job.endAt && job.endAt > afterAt) times.push(job.endAt);
  return times.length ? Math.min.apply(null, times) : null;
}
function parseTicks(raw, startAt, warnAt, endAt) {
  if (raw == null) return undefined;
  if (!Array.isArray(raw) || raw.length > 8) return null;
  const out = [];
  for (const row of raw) {
    const at = Number(row && row.at);
    const kind = clip(row && row.kind, 20);
    if (!Number.isFinite(at) || at >= endAt) continue;
    if (startAt && at < startAt + 1000) continue;
    const mergeMs = Math.min(5000, Math.max(800, ((endAt - (startAt || at)) || 0) * 0.12));
    if (warnAt != null && at >= warnAt - mergeMs) continue;
    if (!/^[A-Za-z0-9_-]{2,20}$/.test(kind)) continue;
    out.push({ at, kind, title: clip(row.title, 80), body: clip(row.body, 240) });
  }
  out.sort((a, b) => a.at - b.at);
  const dedup = [];
  for (const row of out) { if (!dedup.some(x => Math.abs(x.at - row.at) < 1500)) dedup.push(row); }
  return dedup;
}
let ticking = false;
async function tick() {
  if (ticking) return; ticking = true;
  try {
    const now = Date.now();
    for (const job of jobs.values()) {
      if (job.cancelled) { if (now - (job.cancelledAt || 0) > KEEP_JOB_MS) { jobs.delete(job.sid); await store.del('jobs', job.sid); } continue; }
      let changed = false;
      for (const tk of job.ticks || []) {
        if (tk.sent || now < tk.at) continue;
        const nextAt = nextEventAt(job, tk.at);
        const relevant = now < job.endAt && !job.warnSent && (!nextAt || now < nextAt) && (now - tk.at) < LATE_TICK_MS;
        if (relevant) { tk.result = await sendTo(job.deviceId, payloadFor(job, tk.kind, tk)); log('tick', tk.kind, job.sid, JSON.stringify(tk.result), 'late', now - tk.at, 'ms'); }
        else { tk.result = { ok: false, error: 'skipped-stale' }; log('tick-skip', tk.kind, job.sid, 'late', now - tk.at, 'ms'); }
        tk.sent = now; changed = true;
      }
      if (!job.warnSent && job.warnAt && now >= job.warnAt) {
        if (now < job.endAt && now - job.warnAt < LATE_WARN_MS) { job.warnResult = await sendTo(job.deviceId, payloadFor(job, 'warn')); log('warn', job.sid, JSON.stringify(job.warnResult), 'late', now - job.warnAt, 'ms'); }
        else job.warnResult = { ok: false, error: 'skipped-late' };
        job.warnSent = now; changed = true;
      }
      if (!job.endSent && now >= job.endAt) {
        if (now - job.endAt < LATE_END_MS) { job.endResult = await sendTo(job.deviceId, payloadFor(job, 'end')); log('end', job.sid, JSON.stringify(job.endResult), 'late', now - job.endAt, 'ms'); }
        else job.endResult = { ok: false, error: 'skipped-late' };
        job.endSent = now; changed = true;
      }
      if (job.endSent && now - job.endAt > KEEP_JOB_MS) { jobs.delete(job.sid); await store.del('jobs', job.sid); continue; }
      if (changed) await store.set('jobs', job.sid, job);
    }
  } catch (e) { log('tick error', e.message); }
  ticking = false;
}
const pendingCount = () => { let n = 0; for (const j of jobs.values()) if (!j.cancelled && !j.endSent) n++; return n; };
async function keepAlive() {
  if (!SELF_URL || !pendingCount()) return;
  try { const r = await fetch(SELF_URL + '/healthz?ka=1', { headers: { 'user-agent': 'capybara-keepalive' } }); log('keepalive', r.status, 'pending', pendingCount()); }
  catch (e) { log('keepalive failed', e.message); }
}

/* ---------- HTTP ---------- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.jpg': 'image/jpeg' };
function sendJson(res, code, obj) {
  const b = JSON.stringify(obj);
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'content-length': Buffer.byteLength(b) });
  res.end(b);
}
function readBody(req, max = 32 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > max) { reject(new Error('too-large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch (e) { reject(new Error('bad-json')); } });
    req.on('error', reject);
  });
}
const okId = s => typeof s === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(s);
const clip = (s, n = 220) => (typeof s === 'string' ? s.slice(0, n) : '');
const msg = m => ({ title: clip(m && m.title, 80), body: clip(m && m.body, 240) });
const publicTicks = j => (j.ticks || []).map(tk => ({ kind: tk.kind, at: tk.at, sent: tk.sent || null, result: tk.result || null }));
const publicJob = j => j && ({ sid: j.sid, warnAt: j.warnAt, endAt: j.endAt, startAt: j.startAt, minutes: j.minutes, warnSent: j.warnSent || null, endSent: j.endSent || null, warnResult: j.warnResult || null, endResult: j.endResult || null, ticks: publicTicks(j), cancelled: !!j.cancelled, meta: j.meta || null });
const lastTest = new Map();

/* ---------- Игрушка → плюшевый стиль (OpenAI image edit) ----------
   Ключ OPENAI_API_KEY живёт только в переменных окружения сервиса; нигде не логируется и не уходит клиенту. */
const RESTYLE = {
  model: process.env.RESTYLE_MODEL || 'gpt-image-2.5-flare',
  quality: process.env.RESTYLE_QUALITY || 'medium',
  size: '1024x1024',
  perDevice: Number(process.env.RESTYLE_PER_DEVICE) || 5,   // в сутки на устройство
  perIp: Number(process.env.RESTYLE_PER_IP) || 12,          // в сутки на IP (несколько устройств за одним Wi-Fi)
  perDay: Number(process.env.RESTYLE_PER_DAY) || 80,        // всего в сутки — потолок расходов
  maxBody: 3 * 1024 * 1024, maxImage: 2 * 1024 * 1024, concurrency: 2, timeoutMs: 170000, keepMs: 10 * 60 * 1000,
};
function parseMarks(m) {
  if (!m || typeof m !== 'object') return null;
  const keys = ['leftEye', 'rightEye', 'nose', 'mouth'], out = {};
  for (const k of keys) {
    const p = m[k]; if (!p || typeof p.x !== 'number' || typeof p.y !== 'number') return null;
    if (p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1 || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
    out[k] = { x: Math.round(p.x * 1000) / 1000, y: Math.round(p.y * 1000) / 1000 };
    if (typeof p.color === 'string' && /^#[0-9A-Fa-f]{6}$/.test(p.color)) out[k].color = p.color.toLowerCase();
  }
  return out;
}
function parseImageDataUrl(s) {
  const m = typeof s === 'string' && s.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!m) return null;
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length < 2000 || buf.length > RESTYLE.maxImage || imageKind(buf) !== m[1]) return null;
  return s;
}
function restylePrompt(marks, hasGuide) {
  const lines = [
    'Image 1 is a photograph of a child\'s real toy. Redraw THIS exact toy as a cute soft plush.',
    'Image 2 is a STYLE REFERENCE only: a Pixar-like soft 3D plush render with fluffy fur and even studio lighting. Copy only the rendering style (soft plush material, lighting, clean edges, gentle expression). Do NOT copy the species, face shape, snout, ear shape, body proportions or colours from image 2. The toy in image 1 is not necessarily a capybara — if it is a cat, bunny, bear, dog or any other animal, it must stay that animal.',
  ];
  if (hasGuide) {
    lines.push('Image 3 is the same photo as image 1 with coloured landmark dots added by the parent: blue = left eye (viewer\'s left), teal = right eye, orange = nose, pink = mouth. Use these landmarks to place the face correctly. Do NOT draw the dots, circles, arrows, labels or any annotation in the output.');
  }
  if (marks) {
    const fmt = p => '(' + p.x.toFixed(2) + ', ' + p.y.toFixed(2) + ')' + (p.color ? ', colour ' + p.color : '');
    const dx = marks.rightEye.x - marks.leftEye.x, dy = marks.rightEye.y - marks.leftEye.y;
    const tilt = Math.abs(dy) < 0.02 ? 'level' : (dy > 0 ? 'slightly tilted, right eye a little lower' : 'slightly tilted, right eye a little higher');
    lines.push('Face landmarks from the parent, in image coordinates where (0,0) is the top-left and (1,1) is the bottom-right of image 1:');
    lines.push('- Left eye: ' + fmt(marks.leftEye));
    lines.push('- Right eye: ' + fmt(marks.rightEye));
    lines.push('- Nose: ' + fmt(marks.nose));
    lines.push('- Mouth: ' + fmt(marks.mouth));
    lines.push('Eye spacing is ' + Math.hypot(dx, dy).toFixed(2) + ' of the image width. The eyes are ' + tilt + '. Preserve this face layout: the same relative positions of eyes, nose and mouth, the real eye size, and the real nose and mouth shape and colour from the photo. Do not invent a capybara face or move the features to match image 2.');
  }
  lines.push('The result must be clearly recognisable as the same individual toy: keep its species, colours, markings, fur pattern, ear shape, nose shape, eye colour, whiskers, clothes, ribbons and accessories from image 1.');
  lines.push('Pose: sitting, front view facing the camera, full body visible including feet, centred, filling about 80% of the frame with a small margin on all sides.');
  lines.push('Eyes: open, looking forward, glossy, but keep the toy\'s real eye colour, size and placement.');
  lines.push('Background: completely transparent, no floor, no wall, no props, no text, no watermark, no arrows, no coloured dots, no labels.');
  return lines.join('\\n');
}
let STYLE_REF = null;
try { STYLE_REF = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(__dirname, 'style-ref.jpg')).toString('base64'); } catch (e) { log('style-ref.jpg missing — restyle off'); }
const restyleJobs = new Map();
let restyleRunning = 0;
const scrub = s => String(s || '').replace(/sk-[A-Za-z0-9_\-]{8,}/g, 'sk-***').replace(/Bearer\s+\S+/gi, 'Bearer ***').slice(0, 300);
const clientIp = req => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim() || 'unknown';
const DAY = 24 * 3600 * 1000;
async function rlUsed(key) { const r = await store.get('rl', key); return ((r && r.t) || []).filter(x => x > Date.now() - DAY); }
async function rlAdd(key) { const t = await rlUsed(key); t.push(Date.now()); await store.set('rl', key, { t }); }
async function rlRefund(key) { const t = await rlUsed(key); t.pop(); await store.set('rl', key, { t }); }
const imageKind = buf => (buf[0] === 0xff && buf[1] === 0xd8 ? 'jpeg' : buf.slice(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ? 'png' : buf.slice(8, 12).toString() === 'WEBP' ? 'webp' : null);
function restyleError(status, body) {
  const code = String((body && body.error && body.error.code) || ''), m = String((body && body.error && body.error.message) || '');
  if (status === 401) return 'auth';
  if (/verif/i.test(m) || /verif/i.test(code)) return 'org-not-verified';
  if (status === 429 && /quota|billing|credit/i.test(m + code)) return 'quota';
  if (status === 429) return 'busy';
  if (/moderation|safety|content_policy/i.test(m + code)) return 'blocked';
  if (status >= 500) return 'upstream';
  return 'failed';
}
async function runRestyle(job, imageDataUrl, marks, guide) {
  const t0 = Date.now(); const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), RESTYLE.timeoutMs);
  try {
    const images = [{ image_url: imageDataUrl }, { image_url: STYLE_REF }];
    if (guide) images.push({ image_url: guide });
    const r = await fetch('https://api.openai.com/v1/images/edits', {
      method: 'POST', signal: ctl.signal,
      headers: { authorization: 'Bearer ' + process.env.OPENAI_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ model: RESTYLE.model, prompt: restylePrompt(marks, !!guide), images, size: RESTYLE.size, quality: RESTYLE.quality, background: 'transparent', output_format: 'png', n: 1 }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.data || !j.data[0] || !j.data[0].b64_json) { job.error = restyleError(r.status, j); log('restyle failed', job.id, r.status, job.error, scrub(j && j.error && j.error.message)); return; }
    const u = j.usage || {}, it = u.input_tokens_details || {}, ot = u.output_tokens_details || {};
    const cost = ((it.text_tokens || 0) * 5 + (it.image_tokens || 0) * 8 + (ot.image_tokens || u.output_tokens || 0) * 30) / 1e6;
    job.image = 'data:image/png;base64,' + j.data[0].b64_json; job.cost = Math.round(cost * 10000) / 10000; job.status = 'done';
    log('restyle ok', job.id, RESTYLE.model, RESTYLE.quality, Date.now() - t0, 'ms tokens', u.total_tokens || '?', 'cost $' + cost.toFixed(4));
  } catch (e) { job.error = e.name === 'AbortError' ? 'timeout' : 'failed'; log('restyle error', job.id, e.name, scrub(e.message)); }
  finally { clearTimeout(tm); }
}
async function startRestyle(req, res, b) {
  if (!process.env.OPENAI_API_KEY || !STYLE_REF) return sendJson(res, 503, { error: 'not-configured' });
  const image = parseImageDataUrl(b.image);
  if (!image) return sendJson(res, 400, { error: (typeof b.image === 'string' && b.image.length > 2000 && Buffer.byteLength(b.image, 'utf8') > RESTYLE.maxImage) ? 'too-large' : 'image' });
  const marks = parseMarks(b.marks);
  const guide = marks ? parseImageDataUrl(b.guide) : null;
  for (const j of restyleJobs.values()) if (j.deviceId === b.deviceId && j.status === 'pending') return sendJson(res, 429, { error: 'busy-device' });
  if (restyleRunning >= RESTYLE.concurrency) return sendJson(res, 503, { error: 'busy' });
  const kd = 'd:' + b.deviceId, ki = 'i:' + clientIp(req), kg = 'all';
  const [ud, ui, ug] = [(await rlUsed(kd)).length, (await rlUsed(ki)).length, (await rlUsed(kg)).length];
  if (ud >= RESTYLE.perDevice || ui >= RESTYLE.perIp) return sendJson(res, 429, { error: 'limit', limit: RESTYLE.perDevice, left: 0 });
  if (ug >= RESTYLE.perDay) return sendJson(res, 429, { error: 'limit-global' });
  await Promise.all([rlAdd(kd), rlAdd(ki), rlAdd(kg)]);
  const job = { id: 'r' + crypto.randomBytes(9).toString('hex'), deviceId: b.deviceId, status: 'pending', at: Date.now() };
  restyleJobs.set(job.id, job); restyleRunning++;
  log('restyle start', job.id, b.deviceId.slice(0, 6), Math.round((image.length || 0) / 1365) + 'KB', marks ? 'marks' : 'no-marks', guide ? 'guide' : 'no-guide', 'today', ud + 1 + '/' + RESTYLE.perDevice);
  runRestyle(job, image, marks, guide).then(async () => {
    if (job.status !== 'done') { job.status = 'error'; await Promise.all([rlRefund(kd), rlRefund(ki), rlRefund(kg)]).catch(() => {}); } // не списываем попытку за сбой
  }).finally(() => { restyleRunning--; setTimeout(() => restyleJobs.delete(job.id), RESTYLE.keepMs).unref(); });
  return sendJson(res, 200, { ok: true, id: job.id, left: Math.max(0, RESTYLE.perDevice - ud - 1) });
}


async function api(req, res, url) {
  const p = url.pathname;
  if (req.method === 'GET' && p === '/api/config') return sendJson(res, 200, { publicKey: VAPID_PUBLIC, now: Date.now(), store: store.kind });
  if (req.method === 'GET' && p === '/api/session') {
    const d = url.searchParams.get('deviceId'); if (!okId(d)) return sendJson(res, 400, { error: 'deviceId' });
    let best = null; for (const j of jobs.values()) if (j.deviceId === d && !j.cancelled && (!best || j.createdAt > best.createdAt)) best = j;
    const sub = await store.get('subs', d);
    return sendJson(res, 200, { now: Date.now(), session: publicJob(best), subscribed: !!sub });
  }
  if (req.method === 'GET' && p === '/api/restyle') {
    const j = restyleJobs.get(url.searchParams.get('id') || ''); const d = url.searchParams.get('deviceId');
    if (!j || j.deviceId !== d) return sendJson(res, 404, { error: 'not-found' });
    if (j.status === 'done') return sendJson(res, 200, { status: 'done', image: j.image, cost: j.cost });
    if (j.status === 'error') return sendJson(res, 200, { status: 'error', error: j.error || 'failed' });
    return sendJson(res, 200, { status: 'pending', age: Date.now() - j.at });
  }
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'method' });
  let b; try { b = await readBody(req, p === '/api/restyle' ? RESTYLE.maxBody : undefined); } catch (e) { return sendJson(res, 400, { error: e.message }); }
  if (!okId(b.deviceId)) return sendJson(res, 400, { error: 'deviceId' });
  if (p === '/api/subscribe') {
    const s = b.subscription;
    if (!s || typeof s.endpoint !== 'string' || !/^https:\/\//.test(s.endpoint) || !s.keys || !s.keys.p256dh || !s.keys.auth) return sendJson(res, 400, { error: 'subscription' });
    await store.set('subs', b.deviceId, { sub: { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } }, lang: clip(b.lang, 5), at: Date.now() });
    log('subscribed', b.deviceId.slice(0, 6), new URL(s.endpoint).host);
    return sendJson(res, 200, { ok: true });
  }
  if (p === '/api/restyle') return await startRestyle(req, res, b);
  if (p === '/api/unsubscribe') { await store.del('subs', b.deviceId); return sendJson(res, 200, { ok: true }); }
  if (p === '/api/session') {
    const now = Date.now(), endAt = Number(b.endAt), warnAt = b.warnAt ? Number(b.warnAt) : null;
    if (!okId(b.sid)) return sendJson(res, 400, { error: 'sid' });
    if (!Number.isFinite(endAt) || endAt < now - 60000 || endAt > now + MAX_SESSION_MS) return sendJson(res, 400, { error: 'endAt' });
    if (warnAt != null && (!Number.isFinite(warnAt) || warnAt > endAt)) return sendJson(res, 400, { error: 'warnAt' });
    for (const j of jobs.values()) if (j.deviceId === b.deviceId && j.sid !== b.sid && !j.cancelled && !j.endSent) { j.cancelled = true; j.cancelledAt = now; await store.set('jobs', j.sid, j); }
    const prev = jobs.get(b.sid);
    const ticks = parseTicks(b.ticks, Number(b.startAt) || now, warnAt, endAt);
    if (b.ticks != null && ticks == null) return sendJson(res, 400, { error: 'ticks' });
    const job = Object.assign({}, prev || {}, { sid: b.sid, deviceId: b.deviceId, startAt: Number(b.startAt) || now, warnAt, endAt, minutes: Number(b.minutes) || null, warn: msg(b.warn), end: msg(b.end), meta: b.meta && typeof b.meta === 'object' ? { ctx: clip(b.meta.ctx, 20), test: !!b.meta.test } : null, createdAt: prev ? prev.createdAt : now, cancelled: false });
    if (prev && prev.warnAt !== warnAt) delete job.warnSent;
    if (prev && prev.endAt !== endAt) delete job.endSent;
    if (ticks) {
      const prevTicks = prev && Array.isArray(prev.ticks) ? prev.ticks : [];
      job.ticks = ticks.map(tk => {
        const old = prevTicks.find(p => p.kind === tk.kind && Math.abs((p.at || 0) - tk.at) < 2000);
        return old ? Object.assign({}, tk, { sent: old.sent, result: old.result }) : tk;
      });
    }
    jobs.set(job.sid, job); await store.set('jobs', job.sid, job);
    const sub = await store.get('subs', b.deviceId);
    log('scheduled', job.sid, 'ticks', (job.ticks || []).length, 'warn in', warnAt ? Math.round((warnAt - now) / 1000) : '-', 's, end in', Math.round((endAt - now) / 1000), 's, push', !!sub);
    setTimeout(tick, 10);
    return sendJson(res, 200, { ok: true, subscribed: !!sub, session: publicJob(job), now });
  }
  if (p === '/api/session/cancel') {
    const j = jobs.get(b.sid);
    if (j && j.deviceId === b.deviceId) { j.cancelled = true; j.cancelledAt = Date.now(); j.cancelReason = clip(b.reason, 30); await store.set('jobs', j.sid, j); log('cancelled', j.sid, j.cancelReason); }
    return sendJson(res, 200, { ok: true });
  }
  if (p === '/api/push-test') {
    const last = lastTest.get(b.deviceId) || 0; if (Date.now() - last < 5000) return sendJson(res, 429, { error: 'slow-down' });
    lastTest.set(b.deviceId, Date.now());
    const m = msg(b.msg);
    const r = await sendTo(b.deviceId, { kind: 'test', sid: 'test', title: m.title || 'Capybara', body: m.body || '🐾', tag: 'capy-test', url: '/?from=test', ts: Date.now() });
    log('test push', b.deviceId.slice(0, 6), JSON.stringify(r));
    return sendJson(res, r.ok ? 200 : 502, r);
  }
  return sendJson(res, 404, { error: 'not-found' });
}

function serveStatic(req, res, url) {
  let p = decodeURIComponent(url.pathname);
  if (p === '/' || p === '') p = '/index.html';
  const file = path.normalize(path.join(PUBLIC, p));
  if (!file.startsWith(PUBLIC + path.sep)) { res.writeHead(403); return res.end(); }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) {
      if (req.headers.accept && req.headers.accept.includes('text/html')) return serveFile(req, res, path.join(PUBLIC, 'index.html'));
      res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('Not found');
    }
    serveFile(req, res, file, st);
  });
}
function serveFile(req, res, file, st) {
  if (!st) { try { st = fs.statSync(file); } catch (e) { res.writeHead(404); return res.end(); } }
  const ext = path.extname(file).toLowerCase();
  const etag = '"' + st.size.toString(36) + '-' + Math.floor(st.mtimeMs).toString(36) + '"';
  const base = path.basename(file);
  const headers = {
    'content-type': TYPES[ext] || 'application/octet-stream', etag,
    // HTML, sw.js, manifest и код — всегда сверяем с сервером (обновления приходят сразу); картинки/шрифты — кэш на сутки
    'cache-control': ['.png', '.svg', '.woff2', '.jpg', '.ico'].includes(ext) ? 'public, max-age=86400' : 'no-cache',
    'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin',
  };
  if (base === 'sw.js') headers['service-worker-allowed'] = '/';
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); return res.end(); }
  headers['content-length'] = st.size;
  res.writeHead(200, headers);
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname === '/healthz') return sendJson(res, 200, { ok: true, pending: pendingCount(), uptime: Math.round(process.uptime()), store: store ? store.kind : null });
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    serveStatic(req, res, url);
  } catch (e) { log('error', e.stack); if (!res.headersSent) sendJson(res, 500, { error: 'server' }); else res.end(); }
});

(async () => {
  if (process.env.REDIS_URL) {
    try { store = await redisStore(process.env.REDIS_URL); } catch (e) { log('redis unavailable, using file store:', e.message); }
  }
  if (!store) store = fileStore();
  const saved = await store.getAll('jobs');
  for (const k in saved) jobs.set(k, saved[k]);
  log('store', store.kind, 'jobs restored', jobs.size, 'pending', pendingCount(), 'static', PUBLIC, 'self', SELF_URL || '-');
  await tick(); // догоняем то, что должно было уйти, пока сервис спал/перезапускался
  setInterval(tick, TICK_MS);
  setInterval(keepAlive, KEEPALIVE_MS);
  server.listen(PORT, () => log('listening on', PORT));
})();
process.on('SIGTERM', () => { log('SIGTERM'); server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 3000).unref(); });
