/* Помощники для тестов: «играем» в финальную игру так, как это делает ребёнок — пальцем (мышью) по экрану. */
const sleep = ms => new Promise(r => setTimeout(r, ms));
const steps = p => p.evaluate(() => G && G.steps);
async function waitSteps(p, n, ms = 14000) { await p.waitForFunction(k => G && G.steps >= k && !G.busy, n, { timeout: ms, polling: 100 }); }
async function dragMouse(p, from, to, n = 12) {
  await p.mouse.move(from.x, from.y); await p.mouse.down();
  for (let i = 1; i <= n; i++) { await p.mouse.move(from.x + (to.x - from.x) * i / n, from.y + (to.y - from.y) * i / n); await sleep(16); }
  await p.mouse.up();
}
const center = b => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
/* Одна «шаговая» попытка: id игры, номер шага (0..4), куда сделать снимок в середине */
async function playStep(p, id, i, hooks = {}) {
  if (id === 'feed') {
    for (let tries = 0; tries < 4 && (await steps(p)) < i + 1; tries++) {
      const item = p.locator('#game-tray .food:not(.flying)').first();
      await item.waitFor({ state: 'visible', timeout: 5000 });
      const bb = await item.boundingBox(), m = await p.evaluate(() => mouthPoint());
      if (!bb) { await sleep(200); continue; }
      if (tries === 0) await dragMouse(p, center(bb), m);
      else await item.click(); // запасной путь: нажать — еда сама летит в рот
      if (hooks.mid && tries === 0) { await sleep(700); await hooks.mid(i); }
      await sleep(400);
    }
  } else if (id === 'ball') {
    const bb = await p.locator('#game-tray .ball').boundingBox(), c = center(bb);
    await p.mouse.move(c.x, c.y); await p.mouse.down(); await p.mouse.move(c.x + 10, c.y - 60, { steps: 5 }); await p.mouse.move(c.x + 20, c.y - 110, { steps: 5 }); await p.mouse.up();
    if (hooks.mid) { await sleep(i === 1 ? 420 : 700); await hooks.mid(i); }
  } else {
    // потереть: если шаг ещё не засчитан (пауза между шагами), продолжаем тереть, как ребёнок
    for (let tries = 0; tries < 6 && (await steps(p)) < i + 1; tries++) {
      const r = await p.locator('#pet-mission-host').boundingBox(), y0 = r.y + r.height * .55;
      await p.mouse.move(r.x + r.width * .25, y0); await p.mouse.down();
      for (let k = 0; k < 6; k++) { await p.mouse.move(r.x + r.width * (k % 2 ? .25 : .75), y0 + (k % 3) * 18, { steps: 8 }); await sleep(20); if (hooks.mid && k === 2 && tries === 0) await hooks.mid(i); }
      await p.mouse.up(); await sleep(350);
    }
  }
  await waitSteps(p, i + 1);
}
module.exports = { sleep, steps, waitSteps, dragMouse, playStep, center };
