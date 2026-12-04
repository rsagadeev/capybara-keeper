/* v0.7.0: серверные тесты «Преврати меня!» против МОК-OpenAI (платных вызовов нет).
   Запуск: node tests/server-makeover.js */
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..'), KEY = 'sk-mock-' + 'a1b2c3d4e5f6g7h8i9j0', MOCK_PORT = 9913, SRV_PORT = 8793;
const png = 'data:image/png;base64,' + fs.readFileSync(path.join(ROOT, 'capybara-plush.png')).toString('base64');
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
const calls = { moderation: [], chat: [], edit: [], stt: [] };
let editHoldMs = 0;
const BADIMG = Buffer.from('BADIMAGE-BYTES').toString('base64'), GOODIMG = fs.readFileSync(path.join(ROOT, 'capybara-plush.png')).toString('base64');
const mock = http.createServer((req, res) => {
  const chunks = []; req.on('data', c => chunks.push(c)); req.on('end', () => {
    const raw = Buffer.concat(chunks), send = (o, st = 200) => { res.writeHead(st, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (req.headers.authorization !== 'Bearer ' + KEY) return send({ error: { message: 'bad key' } }, 401);
    if (req.url === '/v1/moderations') {
      const b = JSON.parse(raw); calls.moderation.push(b.input);
      const s = JSON.stringify(b.input); return send({ results: [{ flagged: s.includes('FLAGME') || s.includes(BADIMG), categories: { violence: s.includes('FLAGME') } }] });
    }
    if (req.url === '/v1/chat/completions') {
      const b = JSON.parse(raw); calls.chat.push(b); const wish = (b.messages[1].content.match(/<wish>([\s\S]*)<\/wish>/) || [])[1] || '';
      let o = { verdict: 'ok', reason: '', title: 'Рокер', outfit: 'leather-look jacket and bandana', style: '', scene: '' };
      if (/REFUSEPLAN/.test(wish)) o = { verdict: 'refuse', reason: 'real_person' };
      if (/house|дом/i.test(wish)) o.scene = 'a big cosy house';
      if (/minecraft|майнкрафт/i.test(wish)) o.style = 'blocky voxel style';
      if (/FLAGIMG/.test(wish)) o.outfit = 'FLAGIMG';
      if (/BADWORDPLAN/.test(wish)) o.outfit = 'a gun';
      return send({ choices: [{ message: { content: JSON.stringify(o) } }], usage: { prompt_tokens: 600, completion_tokens: 60 } });
    }
    if (req.url === '/v1/images/edits') {
      const b = JSON.parse(raw); calls.edit.push(b);
      const payload = { data: [{ b64_json: b.prompt.includes('FLAGIMG') ? BADIMG : GOODIMG }], usage: { total_tokens: 5000, input_tokens_details: { text_tokens: 400, image_tokens: 800 }, output_tokens_details: { image_tokens: 1056 } } };
      if (editHoldMs) return setTimeout(() => send(payload), editHoldMs);
      return send(payload);
    }
    if (req.url === '/v1/audio/transcriptions') {
      const s = raw.toString('latin1'); calls.stt.push({ model: (s.match(/name="model"\r\n\r\n([^\r]+)/) || [])[1], file: (s.match(/filename="([^"]+)"/) || [])[1], ct: req.headers['content-type'].split(';')[0] });
      const text = /name="file"[\s\S]*BADSPEECH/.test(s) ? 'FLAGME please' : 'в стиле Майнкрафт и большой дом';
      return send({ text, usage: { type: 'tokens', input_tokens: 80, input_token_details: { audio_tokens: 70, text_tokens: 10 }, output_tokens: 12, total_tokens: 92 } });
    }
    send({ error: { message: 'nope' } }, 404);
  });
});
function startServer(env) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'capy-mk-')), logs = [];
  const p = spawn('node', ['server/server.js'], { cwd: ROOT, env: Object.assign({}, process.env, { PORT: String(SRV_PORT), DATA_DIR: dir, OPENAI_API_KEY: KEY, OPENAI_BASE_URL: 'http://127.0.0.1:' + MOCK_PORT, REDIS_URL: '' }, env) });
  p.stdout.on('data', d => logs.push(String(d))); p.stderr.on('data', d => logs.push(String(d)));
  cur = p; return { p, logs };
}
let cur = null;
const wait = ms => new Promise(r => setTimeout(r, ms));
async function post(p, body) { const r = await fetch('http://127.0.0.1:' + SRV_PORT + '/api' + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, j: await r.json().catch(() => ({})) }; }
async function get(p) { const r = await fetch('http://127.0.0.1:' + SRV_PORT + '/api' + p); return { status: r.status, j: await r.json().catch(() => ({})) }; }
async function ready() { for (let i = 0; i < 60; i++) { try { const r = await fetch('http://127.0.0.1:' + SRV_PORT + '/healthz'); if (r.ok) return; } catch (e) {} await wait(150); } throw new Error('server did not start'); }
async function job(d, text, extra) {
  const r = await post('/makeover', Object.assign({ deviceId: d, image: png, text, lang: 'ru' }, extra));
  if (r.status !== 200) return { start: r };
  for (let i = 0; i < 60; i++) { await wait(100); const q = await get('/makeover?id=' + r.j.id + '&deviceId=' + d); if (q.j.status !== 'pending') return { start: r, q: q.j }; }
  return { start: r, q: { status: 'timeout' } };
}
const audio = 'data:audio/mp4;base64,' + Buffer.alloc(3000, 7).toString('base64');
(async () => {
  await new Promise(r => mock.listen(MOCK_PORT, '127.0.0.1', r));
  let { p, logs } = startServer({ GEN_PER_DAY: '80', GEN_PER_MIN: '80', GEN_CONCURRENCY: '8' }); await ready();
  const D = 'devaaaaaaaa1';
  // --- валидация
  ok((await post('/makeover', { deviceId: D, image: 'nope', text: 'привет' })).j.error === 'image', 'bad image → 400 image');
  ok((await post('/makeover', { deviceId: D, image: png, text: ' ' })).j.error === 'text', 'empty text → 400 text');
  ok((await post('/makeover', { deviceId: D, image: png, text: 'x'.repeat(300) })).j.error === 'text-long', 'long text → 400 text-long');
  ok((await get('/makeover?id=zzz&deviceId=' + D)).status === 404, 'unknown job → 404');
  // --- чёрный список: до всякой платной проверки
  const before = calls.moderation.length + calls.chat.length;
  for (const bad of ['хочу чтобы он убивал', 'scary monster with blood', 'пусть будет голый', 'с пистолетом']) {
    const r = await post('/makeover', { deviceId: D, image: png, text: bad });
    ok(r.status === 422 && r.j.error === 'refused', 'blocklist refuses: ' + bad);
  }
  ok(calls.moderation.length + calls.chat.length === before, 'blocklist refusal makes no OpenAI calls');
  // --- безобидное не режем
  for (const good of ['в стиле Майнкрафт', 'рокерская одежда, ножки в сапожках', 'bomber jacket and explorer hat', 'a dragon in a hat']) {
    const r = await post('/makeover', { deviceId: 'dev-ok-' + Math.random().toString(36).slice(2, 8), image: png, text: good });
    ok(r.status === 200, 'allowed: ' + good); await wait(300);
  }
  await wait(600);
  // --- модерация OpenAI на входе
  const rm = await post('/makeover', { deviceId: D, image: png, text: 'FLAGME' });
  ok(rm.status === 422 && rm.j.error === 'refused', 'OpenAI moderation flag on input → refused');
  // --- обычный путь (вырезка)
  let r = await job(D, 'в рокерской одежде');
  ok(r.start.status === 200 && r.start.j.ok && r.start.j.id && r.start.j.left == null, 'start ok, no daily-left quota');
  ok(r.q.status === 'done' && /^data:image\/png;base64,/.test(r.q.image) && r.q.title === 'Рокер' && r.q.scene === false, 'job done: image, title, no scene');
  ok(r.q.cost > 0 && r.q.cost < 0.2, 'cost reported: $' + r.q.cost);
  const e1 = calls.edit[calls.edit.length - 1];
  ok(e1.background === 'transparent' && e1.model === 'gpt-image-2.5-flare' && e1.images.length === 1, 'edit: transparent, model, single image');
  ok(e1.prompt.includes('leather-look jacket') && !e1.prompt.includes('в рокерской'), 'prompt uses planner brief, not the raw wish');
  ok(/no logos, no trademarks/.test(e1.prompt) && /same species/.test(e1.prompt), 'prompt keeps identity + safety lines');
  // --- сцена и стиль
  r = await job(D, 'в стиле Майнкрафт, большой дом');
  const e2 = calls.edit[calls.edit.length - 1];
  ok(r.q.status === 'done' && r.q.scene === true && e2.background === 'opaque', 'scene request → opaque background, scene flag');
  ok(e2.prompt.includes('blocky voxel style') && !/minecraft/i.test(e2.prompt), 'brand word never reaches the image prompt');
  ok(/prompt-injection|ignore/i.test(calls.chat[0].messages[0].content) && calls.chat[0].messages[1].content.includes('<wish>'), 'planner treats wish as data');
  // --- план отказал → без списания
  r = await job(D, 'REFUSEPLAN person');
  ok(r.q.status === 'error' && r.q.error === 'refused', 'planner refusal → error refused');
  r = await job(D, 'BADWORDPLAN');
  ok(r.q.status === 'error' && r.q.error === 'refused', 'blocklisted word in planner output → refused');
  // --- модерация выхода
  r = await job(D, 'FLAGIMG outfit');
  ok(r.q.status === 'error' && r.q.error === 'refused', 'flagged output image → refused (not shown)');
  // дневного лимита на устройство больше нет — ещё одно превращение проходит
  r = await job(D, 'ещё раз');
  ok(r.start.status === 200 && r.q.status === 'done', 'no per-device daily cap: another makeover is allowed');
  // --- транскрибация
  const T = 'devbbbbbbbb2';
  ok((await post('/transcribe', { deviceId: T, audio: 'data:text/plain;base64,AAAA' })).j.error === 'audio', 'transcribe: bad mime rejected');
  ok((await post('/transcribe', { deviceId: T, audio: 'data:audio/mp4;base64,AAAA' })).j.error === 'audio-short', 'transcribe: tiny audio rejected');
  let tr = await post('/transcribe', { deviceId: T, audio });
  ok(tr.status === 200 && tr.j.text === 'в стиле Майнкрафт и большой дом' && tr.j.cost > 0, 'transcribe ok + cost $' + tr.j.cost);
  const s0 = calls.stt[calls.stt.length - 1];
  ok(s0.model === 'gpt-4o-mini-transcribe' && s0.file === 'speech.m4a' && s0.ct === 'multipart/form-data', 'stt: model, m4a filename for audio/mp4, multipart');
  tr = await post('/transcribe', { deviceId: T, audio: 'data:audio/webm;codecs=opus;base64,' + Buffer.concat([Buffer.alloc(3000, 1), Buffer.from('BADSPEECH')]).toString('base64') });
  ok(tr.status === 200 && tr.j.refused === true && !tr.j.text, 'transcript flagged by moderation → refused, no text returned');
  for (let i = 0; i < 14; i++) await post('/transcribe', { deviceId: T, audio });
  ok((await post('/transcribe', { deviceId: T, audio })).status === 200, 'no transcribe per-device daily cap');
  // --- ключ в логах
  const all = logs.join('');
  ok(!all.includes(KEY) && !/sk-mock/.test(all), 'API key never appears in server logs');
  ok(/makeover ok/.test(all) && /transcribe ok/.test(all), 'server logs makeover/transcribe cost lines');
  p.kill();
  // --- общий скрытый потолок с перерисовкой фото
  await wait(400);
  ({ p, logs } = startServer({ GEN_PER_DAY: '2', GEN_PER_MIN: '50' })); await ready();
  const G1 = 'devcccccccc3';
  ok((await job(G1, 'рокер')).q.status === 'done', 'global cap: makeover #1');
  ok((await job('devdddddddd4', 'рокер')).q.status === 'done', 'global cap: makeover #2');
  r = await post('/restyle', { deviceId: 'deveeeeeeee5', image: png });
  ok(r.status === 429 && r.j.error === 'limit-global', 'global cap shared with photo restyle (makeover used it up)');
  r = await post('/makeover', { deviceId: 'devffffffff6', image: png, text: 'рокер' });
  ok(r.status === 429 && r.j.error === 'limit-global', 'makeover also refused at the global cap');
  p.kill();

  // --- не больше N в минуту на устройство
  await wait(400);
  ({ p, logs } = startServer({ GEN_PER_DAY: '50', GEN_PER_MIN: '2' })); await ready();
  const B = 'devgggggggg7';
  ok((await job(B, 'рокер')).q.status === 'done', 'burst: first ok');
  ok((await job(B, 'рокер')).q.status === 'done', 'burst: second ok');
  r = await post('/makeover', { deviceId: B, image: png, text: 'рокер' });
  ok(r.status === 429 && r.j.error === 'busy', 'burst 2/min per device → busy');
  ok((await job('devhhhhhhhh8', 'рокер')).q.status === 'done', 'burst is per device: another device still ok');
  p.kill();

  // --- не больше 1 одновременно
  await wait(400);
  ({ p, logs } = startServer({ GEN_PER_DAY: '50', GEN_PER_MIN: '50', GEN_CONCURRENCY: '1' })); await ready();
  editHoldMs = 1500;
  const slow = post('/makeover', { deviceId: 'deviiiiiiii9', image: png, text: 'рокер', lang: 'ru' });
  await wait(250);
  r = await post('/makeover', { deviceId: 'devjjjjjjjj0', image: png, text: 'рокер', lang: 'ru' });
  ok(r.status === 503 && r.j.error === 'busy', 'concurrency 1: second request is busy');
  const slowR = await slow;
  ok(slowR.status === 200, 'first of the concurrent pair started');
  editHoldMs = 0;
  p.kill();

  // --- расшифровка: скрытый суточный потолок, без лимита на устройство
  await wait(400);
  ({ p, logs } = startServer({ TRANSCRIBE_PER_DAY: '2', TRANSCRIBE_PER_MIN: '50' })); await ready();
  const T2 = 'devkkkkkkkk1';
  ok((await post('/transcribe', { deviceId: T2, audio })).status === 200, 'transcribe global #1');
  ok((await post('/transcribe', { deviceId: 'devllllllll2', audio })).status === 200, 'transcribe global #2');
  ok((await post('/transcribe', { deviceId: 'devmmmmmmmm3', audio })).j.error === 'limit-global', 'transcribe hits hidden daily cap');
  p.kill(); mock.close();
  console.log(fail ? '\nFAILED: ' + fail : '\nALL OK');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); try { cur && cur.kill(); } catch (x) {} process.exit(1); });
