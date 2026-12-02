/* Помощники для тестов: «играем» в финальную игру так, как это делает ребёнок — пальцем (мышью) по экрану. */
const sleep = ms => new Promise(r => setTimeout(r, ms));
const steps = p => p.evaluate(() => G.steps);
async function waitSteps(p, n, ms = 9000) { await p.waitForFunction(k => G && G.steps >= k && !G.busy, n, { timeout: ms, polling: 100 }); }
async function dragMouse(p, from, to, n = 12) {
  await p.mouse.move(from.x, from.y); await p.mouse.down();
  for (let i = 1; i <= n; i++) { await p.mouse.move(from.x + (to.x - from.x) * i / n, from.y + (to.y - from.y) * i / n); await sleep(16); }
  await p.mouse.up();
}
const center = b => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
/* Одна «шаговая» попытка: id игры, номер шага (0..4), куда сделать снимок в середине */
async function playStep(p, id, i, hooks = {}) {
  if (id === 'feed') {
    const item = p.locator('#game-tray .food:not(.flying)').first(); const bb = await item.boundingBox(), m = await p.evaluate(() => mouthPoint());
    await dragMouse(p, center(bb), m);
    if (hooks.mid) { await sleep(700); await hooks.mid(i); }
  } else if (id === 'ball') {
    const bb = await p.locator('#game-tray .ball').boundingBox(), c = center(bb);
    await p.mouse.move(c.x, c.y); await p.mouse.down(); await p.mouse.move(c.x + 10, c.y - 60, { steps: 5 }); await p.mouse.move(c.x + 20, c.y - 110, { steps: 5 }); await p.mouse.up();
    if (hooks.mid) { await sleep(i === 1 ? 420 : 700); await hooks.mid(i); }
  } else {
    const r = await p.locator('#pet-mission-host').boundingBox(), y0 = r.y + r.height * .55;
    await p.mouse.move(r.x + r.width * .25, y0); await p.mouse.down();
    for (let k = 0; k < 6; k++) { await p.mouse.move(r.x + r.width * (k % 2 ? .25 : .75), y0 + (k % 3) * 18, { steps: 8 }); await sleep(20); if (hooks.mid && k === 2) await hooks.mid(i); }
    await p.mouse.up();
  }
  await waitSteps(p, i + 1);
}
module.exports = { sleep, steps, waitSteps, dragMouse, playStep, center };
