/* Собирает mobile/www из веб-приложения (../public после `sh build.sh`):
   - копирует файлы приложения (без sw.js — в приложении офлайн-кэш не нужен, всё уже внутри);
   - подключает capacitor.js (мост к нативным плагинам) и задаёт адрес сервера API из app.config.json. */
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..', '..'), PUB = path.join(ROOT, 'public'), WWW = path.resolve(__dirname, '..', 'www');
const cfg = require('../app.config.json');
execSync('sh build.sh', { cwd: ROOT, stdio: 'inherit' });
fs.rmSync(WWW, { recursive: true, force: true });
fs.cpSync(PUB, WWW, { recursive: true, filter: src => !/(^|\/)(sw\.js|prototype)$/.test(path.relative(PUB, src)) });
fs.copyFileSync(require.resolve('@capacitor/core/dist/capacitor.js'), path.join(WWW, 'capacitor.js'));
const idx = path.join(WWW, 'index.html');
let html = fs.readFileSync(idx, 'utf8');
const inject = '<script>window.CAPY_NATIVE_BUILD = true; window.CAPY_API_BASE = ' + JSON.stringify(cfg.apiBase) + ';</script>\n<script src="capacitor.js"></script>\n';
html = html.replace('<head>\n', '<head>\n' + inject).replace(/<link rel="manifest"[^>]*>\n?/, '');
fs.writeFileSync(idx, html);
// проверки: внутри нет ключей и тестовых файлов
const bad = [];
(function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (/\.(js|html|json)$/.test(f) && /sk-[A-Za-z0-9_-]{20,}/.test(fs.readFileSync(p, 'utf8'))) bad.push(p); } })(WWW);
if (bad.length) { console.error('secret-like strings found in', bad); process.exit(1); }
console.log('www ready:', WWW, 'api', cfg.apiBase);
