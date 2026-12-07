const { chromium } = require('playwright-core');
const OUT = '/workspace/capybara-pet/screenshots-review/'; const OUT5 = OUT + 'v05/';
/* RESTYLE_MODE: mock (по умолчанию, подменяем /api/restyle), fallback (сервер отвечает ошибкой → старый путь), real (настоящий вызов OpenAI на BASE_URL) */
const MODE = process.env.RESTYLE_MODE || 'mock'; const OUTM = MODE === 'real' ? OUT5 : OUT; const TOY = process.env.TOY_PHOTO || '/tmp/toy-photo.jpg';
require('fs').mkdirSync(OUT5, { recursive: true }); const PFX = process.env.TEST_LANG === 'en' ? 'en-' : '';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const svg = require('fs').readFileSync('/workspace/capybara-pet/capybara.svg', 'utf8');
  const mk = await b.newPage({ viewport: { width: 900, height: 1200 } });
  await mk.setContent(`<body style="margin:0;background:#CFE3EE;width:900px;height:1200px"><div style="position:absolute;left:260px;top:420px;width:460px;height:460px">${svg.replace('width="512" height="512"','width="100%" height="100%"')}</div></body>`);
  await mk.screenshot({ path: '/tmp/toy-photo.jpg', type: 'jpeg', quality: 90 });
  const ctx = await b.newContext({ serviceWorkers: MODE === 'real' ? 'allow' : 'block', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: process.env.TEST_LANG === 'en' ? 'en-US' : 'ru-RU' });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => { errs.push(e.message); console.log('PAGEERR', e.message); }); if (process.env.DBG) p.on('console', m => console.log('CONSOLE', m.text()));
  await p.goto((process.env.BASE_URL || 'http://localhost:8765/') + ''); await p.waitForSelector('h1', { timeout: 20000 }); await sleep(500);
  if (MODE === 'mock') {
    const fake = 'data:image/png;base64,' + require('fs').readFileSync('/workspace/capybara-pet/capybara-plush.png').toString('base64'); let polls = 0;
    await p.route('**/api/restyle**', r => { const q = r.request(); if (q.method() === 'POST') return r.fulfill({ json: { ok: true, id: 'rmock', left: 4 } }); polls++; r.fulfill({ json: polls < 2 ? { status: 'pending' } : { status: 'done', image: fake } }); });
  } else if (MODE === 'fallback') {
    await p.route('**/api/restyle**', r => r.fulfill({ status: 503, json: { error: 'not-configured' } }));
  }
  await p.setInputFiles('#file-gallery', TOY); await sleep(800);
  console.log('crop visible', await p.locator('#scr-crop').isVisible());
  // зум и сдвиг
  await p.locator('#crop-zoom').fill(MODE === 'real' ? '1' : '1.6'); await p.dispatchEvent('#crop-zoom', 'input');
  const st = await p.locator('#crop-stage').boundingBox();
  await p.mouse.move(st.x + st.width/2, st.y + st.height/2); await p.mouse.down(); await p.mouse.move(st.x + st.width/2 - 20, st.y + st.height/2 - 40, { steps: 8 }); await p.mouse.up();
  await p.screenshot({ path: OUTM + PFX + '15-onboarding-crop.png' });
  await p.click('#btn-crop-next'); await sleep(500);
  console.log('marks visible', await p.locator('#scr-marks.active').isVisible());
  if (await p.locator('#scr-marks.active').isVisible()) {
    await p.screenshot({ path: (MODE === 'real' ? OUT5 : '/tmp/') + PFX + 'marks.png' });
    const ms = await p.locator('#marks-stage').boundingBox();
    // левый глаз, правый, нос, рот — по тёмным точкам на кадре, иначе разумные доли
    let pts = await p.evaluate(() => {
      const im = document.querySelector('#marks-img'); if (!im || !im.naturalWidth) return null;
      const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.drawImage(im, 0, 0, 512, 512);
      const d = g.getImageData(0, 0, 512, 512).data; const dark = [];
      for (let y = 80; y < 300; y++) for (let x = 80; x < 432; x++) { const i = (y * 512 + x) * 4; if (d[i+3] > 200 && d[i] < 45 && d[i+1] < 35 && d[i+2] < 30) dark.push([x, y]); }
      const L = dark.filter(pt => pt[0] < 256), R = dark.filter(pt => pt[0] >= 256);
      const mid = a => a.length ? [a.reduce((s,pt)=>s+pt[0],0)/a.length/512, a.reduce((s,pt)=>s+pt[1],0)/a.length/512] : null;
      const a = mid(L), b = mid(R);
      if (!a || !b || Number.isNaN(a[0]) || Number.isNaN(b[0])) return null;
      const nx = (a[0] + b[0]) / 2, ny = (a[1] + b[1]) / 2, dlt = Math.abs(b[0] - a[0]);
      return [a, b, [nx, ny + dlt * 0.45], [nx, ny + dlt * 0.85]];
    });
    if (!pts) pts = [[0.38, 0.36], [0.62, 0.36], [0.50, 0.46], [0.50, 0.55]];
    console.log('mark pts', JSON.stringify(pts));
    for (const [x, y] of pts) { await p.mouse.click(ms.x + x * ms.width, ms.y + y * ms.height); await sleep(180); }
    await p.screenshot({ path: (MODE === 'real' ? OUT5 : '/tmp/') + PFX + 'marks-done.png' });
    await p.click('#btn-marks-next'); await sleep(500);
  }
  if (MODE !== 'fallback') {
    console.log('magic loading visible', await p.locator('#scr-magic.active').isVisible(), await p.evaluate(() => document.querySelector('.screen.active').id + ' | ' + document.querySelector('#toast').textContent));
    await p.screenshot({ path: (MODE === 'real' ? OUT5 : '/tmp/') + PFX + 'magic-1-loading.png' });
    await p.waitForSelector('#scr-magic[data-state="done"]', { timeout: 170000 }); await sleep(600);
    await p.screenshot({ path: (MODE === 'real' ? OUT5 : '/tmp/') + PFX + 'magic-2-result.png' });
    await p.click('#btn-magic-keep'); await sleep(500);
    if (!(await p.locator('#scr-eyes.active').isVisible())) { console.log('FAIL no eyes screen after keep'); process.exitCode = 1; }
  } else {
    await p.waitForSelector('#scr-bg.active', { timeout: 10000 }); console.log('fallback → bg screen', await p.locator('#toast').textContent());
  }
  if (MODE === 'fallback') { await p.click('#btn-bg-auto'); await sleep(500);
  await p.screenshot({ path: OUTM + PFX + '16-onboarding-bg-removed.png' });
  const alpha = await p.evaluate(() => { const d = document.querySelector('#bg-canvas').getContext('2d').getImageData(0,0,512,512).data; let t=0; for (let i=3;i<d.length;i+=4) if (d[i]===0) t++; return t/(512*512); });
  console.log('transparent share', alpha.toFixed(2));
  await p.click('#btn-bg-next'); await sleep(500); }
  const es = await p.locator('#eyes-stage').boundingBox();
  // глаза ищем по картинке: просто кликаем примерно
  const eyes = await p.evaluate(() => { const im = document.querySelector('#eyes-img'); const c = document.createElement('canvas'); c.width=c.height=512; const g=c.getContext('2d'); g.drawImage(im,0,0); const d=g.getImageData(0,0,512,512).data; const pts=[]; for(let y=0;y<300;y++)for(let x=0;x<512;x++){const i=(y*512+x)*4; if(d[i+3]>200&&d[i]<45&&d[i+1]<35&&d[i+2]<30) pts.push([x,y]);} const L=pts.filter(p=>p[0]<256), R=pts.filter(p=>p[0]>=256); const m=a=>[a.reduce((s,p)=>s+p[0],0)/a.length/512, a.reduce((s,p)=>s+p[1],0)/a.length/512]; return [m(L),m(R)]; });
  console.log('eyes guess', JSON.stringify(eyes));
  for (const [x, y] of eyes) { await p.mouse.click(es.x + x * es.width, es.y + y * es.height); await sleep(200); }
  await p.screenshot({ path: OUTM + PFX + '17-onboarding-eyes.png' });
  await p.click('#btn-eyes-next'); await sleep(400);
  await p.click('#name-chips .chip:nth-child(1)'); await sleep(700);
  await p.screenshot({ path: OUTM + PFX + '18-onboarding-name.png' });
  await p.click('#btn-name-next'); await sleep(300); await p.click('#btn-setup-next'); await p.click('#btn-whom-next'); await sleep(300); await p.click('#btn-notify-next'); await sleep(1500);
  if (await p.locator('#how-modal').isVisible()) { await p.click('#btn-how-ok'); await sleep(200); }
  console.log('home visible', await p.locator('#scr-home').isVisible());
  await p.screenshot({ path: OUTM + PFX + '19-home-from-photo.png' });
  const kind = await p.evaluate(() => S.pet.kind);
  console.log('pet kind', kind);
  if (kind !== 'photo') { console.log('FAIL pet is not photo'); process.exitCode = 1; }
  // питомец с фото: веки стоят по нажатым глазам, рот — под ними (для кормления)
  const geo = await p.evaluate(() => {
    const p = S.pet, m = mouthSpot(p);
    return { eyes: p.eyes, eyeR: p.eyeR, lid: !!(p.lidColor && p.lidColor.length === 2), mouth: m, lidsOn: !!document.querySelector('#pet-home-host svg.lids .lid-shape') };
  });
  console.log('photo geometry', JSON.stringify(geo));
  if (!(geo.eyes && geo.lid && geo.lidsOn && geo.mouth.y > geo.eyes[0].y)) { console.log('FAIL eyelids/mouth for photo pet'); process.exitCode = 1; }
  // смена фото не затирает звёзды
  await p.evaluate(() => { S.stars = 3; S.starsEarned = 3; save(); });
  const hold = async (sel, ms = 2200) => { const bb = await p.locator(sel).boundingBox(); await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await sleep(ms); await p.mouse.up(); await sleep(200); };
  await hold('#btn-open-parent'); await p.waitForSelector('#scr-parent.active');
  await p.click('#btn-parent-photo'); await p.waitForSelector('#scr-photo.active'); await sleep(300);
  await p.screenshot({ path: OUTM + PFX + '20-photo-change.png' });
  const restoreVis = await p.locator('#btn-photo-restore').isVisible();
  console.log('restore visible', restoreVis);
  await p.click('#btn-photo-restore'); await p.waitForSelector('#scr-parent.active', { timeout: 8000 }); await sleep(400);
  const after = await p.evaluate(() => ({ kind: S.pet.kind, stars: S.stars, name: S.pet.name }));
  console.log('restored', JSON.stringify(after));
  if (!(after.kind === 'demo' && after.stars === 3 && after.name)) { console.log('FAIL restore demo kept stars'); process.exitCode = 1; }
  console.log('ERRORS', errs.join('\n') || 'none');
  if (errs.length) process.exitCode = 1;
  await b.close();
})();
