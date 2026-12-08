/* v0.9.28: серверные потолки мировой таблицы для 8 уровней скорости. Запуск: BASE=http://localhost:8861/ node tests/lb-caps-v0928.js */
const BASE = process.env.BASE || 'http://localhost:8861/';
const speeds = { race: { s: [.40,.52,.66,.82,.98,1.12,1.26,1.40], every: 28, k: 6 }, catch: { s: [.28,.36,.46,.58,.70,.82,.94,1.06], every: 24, k: 0 } };
let fails = 0; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) { fails++; process.exitCode = 1; } };
const dev = () => 'e2e28-' + Math.random().toString(36).slice(2, 12);
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function submit(game, b) { const r = await fetch(BASE + 'api/lb/submit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ deviceId: dev(), game, name: 'Тест' }, b)) }); return { status: r.status, j: await r.json().catch(() => ({})) }; }
(async () => {
  for (const game of ['race', 'catch']) {
    const g = speeds[game];
    // «идеальный» заезд: уровни растут по времени, всё собрано, без замедлений
    for (const secs of [200, 300]) {
      let I = 0, left = secs; for (let i = 0; left > 0; i++) { const d = Math.min(left, g.every); I += g.s[Math.min(i, 7)] * d; left -= d; }
      const dist = g.k ? Math.round(g.k * I) : 0;
      // предметов за «спавн»: гонки — счётчик спавна убывает со скоростью (в единицах скорости), ловит — частота (0.7+speed)
      let spawns;
      if (game === 'race') spawns = I / .75;
      else { let J = 0, l = secs; for (let i = 0; l > 0; i++) { const d = Math.min(l, g.every); J += (g.s[Math.min(i, 7)] + .7) * d; l -= d; } spawns = J / .85; }
      const items = Math.floor(spawns * (game === 'race' ? 1.35 : 1));
      const stars = Math.floor(items * .3), c = items - stars;
      const score = dist + c * 15 + stars * 40;
      const r = await submit(game, { score, secs, d: dist, c, s: stars });
      check(r.status === 200 && !r.j.error, game + ': правдоподобный заезд до 8-го уровня за ' + secs + ' с (счёт ' + score + ', дистанция ' + dist + ') принят: ' + r.status + ' ' + JSON.stringify(r.j).slice(0, 80));
      await sleep(400);
    }
    // явный чит по-прежнему отклоняется
    const r = await submit(game, { score: game === 'race' ? 900000 : 15000, secs: 60, d: game === 'race' ? 900000 : 0, c: game === 'race' ? 0 : 1000, s: 0 });
    check(r.status !== 200 || r.j.error, game + ': невозможный счёт 900000 за 60 с отклонён: ' + r.status + ' ' + JSON.stringify(r.j).slice(0, 60));
    await sleep(400);
  }
  console.log(fails ? 'FAILED ' + fails : 'ALL PASS');
})();
