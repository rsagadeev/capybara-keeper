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
  let db = { subs: {}, jobs: {} };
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
function payloadFor(job, kind) {
  const m = job[kind] || {};
  return { kind, sid: job.sid, title: m.title || 'Capybara', body: m.body || '', tag: 'capy-' + job.sid, url: '/?go=mission&sid=' + encodeURIComponent(job.sid) + '&from=' + kind, ts: Date.now() };
}
let ticking = false;
async function tick() {
  if (ticking) return; ticking = true;
  try {
    const now = Date.now();
    for (const job of jobs.values()) {
      if (job.cancelled) { if (now - (job.cancelledAt || 0) > KEEP_JOB_MS) { jobs.delete(job.sid); await store.del('jobs', job.sid); } continue; }
      let changed = false;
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
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > 32 * 1024) { reject(new Error('too-large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch (e) { reject(new Error('bad-json')); } });
    req.on('error', reject);
  });
}
const okId = s => typeof s === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(s);
const clip = (s, n = 220) => (typeof s === 'string' ? s.slice(0, n) : '');
const msg = m => ({ title: clip(m && m.title, 80), body: clip(m && m.body, 240) });
const publicJob = j => j && ({ sid: j.sid, warnAt: j.warnAt, endAt: j.endAt, startAt: j.startAt, minutes: j.minutes, warnSent: j.warnSent || null, endSent: j.endSent || null, warnResult: j.warnResult || null, endResult: j.endResult || null, cancelled: !!j.cancelled, meta: j.meta || null });
const lastTest = new Map();

async function api(req, res, url) {
  const p = url.pathname;
  if (req.method === 'GET' && p === '/api/config') return sendJson(res, 200, { publicKey: VAPID_PUBLIC, now: Date.now(), store: store.kind });
  if (req.method === 'GET' && p === '/api/session') {
    const d = url.searchParams.get('deviceId'); if (!okId(d)) return sendJson(res, 400, { error: 'deviceId' });
    let best = null; for (const j of jobs.values()) if (j.deviceId === d && !j.cancelled && (!best || j.createdAt > best.createdAt)) best = j;
    const sub = await store.get('subs', d);
    return sendJson(res, 200, { now: Date.now(), session: publicJob(best), subscribed: !!sub });
  }
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'method' });
  let b; try { b = await readBody(req); } catch (e) { return sendJson(res, 400, { error: e.message }); }
  if (!okId(b.deviceId)) return sendJson(res, 400, { error: 'deviceId' });
  if (p === '/api/subscribe') {
    const s = b.subscription;
    if (!s || typeof s.endpoint !== 'string' || !/^https:\/\//.test(s.endpoint) || !s.keys || !s.keys.p256dh || !s.keys.auth) return sendJson(res, 400, { error: 'subscription' });
    await store.set('subs', b.deviceId, { sub: { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } }, lang: clip(b.lang, 5), at: Date.now() });
    log('subscribed', b.deviceId.slice(0, 6), new URL(s.endpoint).host);
    return sendJson(res, 200, { ok: true });
  }
  if (p === '/api/unsubscribe') { await store.del('subs', b.deviceId); return sendJson(res, 200, { ok: true }); }
  if (p === '/api/session') {
    const now = Date.now(), endAt = Number(b.endAt), warnAt = b.warnAt ? Number(b.warnAt) : null;
    if (!okId(b.sid)) return sendJson(res, 400, { error: 'sid' });
    if (!Number.isFinite(endAt) || endAt < now - 60000 || endAt > now + MAX_SESSION_MS) return sendJson(res, 400, { error: 'endAt' });
    if (warnAt != null && (!Number.isFinite(warnAt) || warnAt > endAt)) return sendJson(res, 400, { error: 'warnAt' });
    for (const j of jobs.values()) if (j.deviceId === b.deviceId && j.sid !== b.sid && !j.cancelled && !j.endSent) { j.cancelled = true; j.cancelledAt = now; await store.set('jobs', j.sid, j); }
    const prev = jobs.get(b.sid);
    const job = Object.assign({}, prev || {}, { sid: b.sid, deviceId: b.deviceId, startAt: Number(b.startAt) || now, warnAt, endAt, minutes: Number(b.minutes) || null, warn: msg(b.warn), end: msg(b.end), meta: b.meta && typeof b.meta === 'object' ? { ctx: clip(b.meta.ctx, 20), test: !!b.meta.test } : null, createdAt: prev ? prev.createdAt : now, cancelled: false });
    if (prev && prev.warnAt !== warnAt) delete job.warnSent;
    if (prev && prev.endAt !== endAt) delete job.endSent;
    jobs.set(job.sid, job); await store.set('jobs', job.sid, job);
    const sub = await store.get('subs', b.deviceId);
    log('scheduled', job.sid, 'warn in', warnAt ? Math.round((warnAt - now) / 1000) : '-', 's, end in', Math.round((endAt - now) / 1000), 's, push', !!sub);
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
