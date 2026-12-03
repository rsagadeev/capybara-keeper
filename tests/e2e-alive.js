/* v0.9.0: «живой» питомец — сон с закрытыми глазами и дыханием, моргание/оглядывание/наклон головы сами по себе,
 * реакции на касания: тап (нос / пузико / макушка / тело), долгое удержание (мурчит, глаза блаженно закрыты), щекотка, поглаживание.
 * Проверяем демо-капибару, питомца без отметок глаз (авто-поиск), наряд с очками (очки — слой над веками) и нейро-образ.
 * Кадры для GIF — в screenshots-review/v09/frames/, GIF собирает tests/make-gifs.sh.
 * Запуск: TEST_LANG=ru BASE_URL=http://localhost:8765/ node tests/e2e-alive.js */
const { chromium } = require('playwright-core');
const fs = require('fs');
const OUT = '/workspace/capybara-pet/screenshots-review/v09/', FR = OUT + 'frames/';
const LANG = process.env.TEST_LANG || 'ru', ROOT = process.env.BASE_URL || 'http://localhost:8765/', PFX = LANG + '-';
const SHOTS = process.env.SHOTS !== '0';
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(FR, { recursive: true });
let fails = 0; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) { fails++; process.exitCode = 1; } };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: LANG === 'ru' ? 'ru-RU' : 'en-US' });
  await ctx.addInitScript(() => { window.__spoken = []; if (window.speechSynthesis) speechSynthesis.speak = u => { window.__spoken.push(u.text); }; });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push('console: ' + m.text()); });
  const shot = async (n, sel) => { if (!SHOTS) return; const path = OUT + PFX + n + '.png'; if (sel) await p.locator(sel).screenshot({ path }); else await p.screenshot({ path }); console.log('shot', path); };
  const frames = async (name, sel, n, every, during) => { if (!SHOTS) { if (during) await during(0); return; } const el = p.locator(sel); for (let i = 0; i < n; i++) { if (during) await during(i); await el.screenshot({ path: `${FR}${PFX}${name}-${String(i).padStart(2, '0')}.png` }); await sleep(every); } };
  const ev = (f, a) => p.evaluate(f, a);
  const lidOpacity = host => ev(h => { const s = document.querySelector(h + ' .lid-shape'); return s ? parseFloat(getComputedStyle(s).opacity) : -1; }, host);
  const sleepArc = host => ev(h => { const s = document.querySelector(h + ' .lid-sleep'); return s ? parseFloat(getComputedStyle(s).opacity) : -1; }, host);
  const headRot = host => ev(h => { const m = new DOMMatrix(getComputedStyle(document.querySelector(h + ' .pet-head')).transform); return { a: Math.atan2(m.b, m.a) * 180 / Math.PI, x: m.e, y: m.f }; }, host);
  const center = async (sel, fx = .5, fy = .5) => { const bb = await p.locator(sel).boundingBox(); return { x: bb.x + bb.width * fx, y: bb.y + bb.height * fy }; };
  const petPoint = async (host, fx, fy) => { const bb = await p.locator(host + ' .pet-body').boundingBox(); return { x: bb.x + bb.width * fx, y: bb.y + bb.height * fy }; };

  await p.goto(ROOT + '?hold=300'); await p.waitForSelector('#scr-welcome.active', { timeout: 20000 });
  await p.click('#btn-demo'); await p.waitForSelector('#scr-name.active'); await p.fill('#pet-name', LANG === 'ru' ? 'Капа' : 'Capy'); await p.click('#btn-name-next');
  await p.waitForSelector('#scr-setup.active'); await p.click('#btn-setup-next'); await p.waitForSelector('#scr-notify.active'); await p.click('#btn-notify-next'); await p.waitForSelector('#scr-home.active');
  await sleep(600); if (await p.locator('#how-modal').isVisible()) { await p.click('#btn-how-ok'); await sleep(200); }
  const H = '#pet-home-host';

  // ---------- сон: глаза закрыты, дыхание, голова склонилась, Zzz ----------
  await sleep(1500);
  check((await ev(() => homePet.state)) === 'sleep', 'дома питомец спит');
  check((await lidOpacity(H)) > .95 && (await sleepArc(H)) > .8, 'во сне глаза ЗАКРЫТЫ: веки и линия сомкнутых ресниц');
  check((await p.locator(H + ' .zzz:not(.hidden)').count()) === 1, 'летят Zzz');
  const r1 = await headRot(H); await sleep(1100); const r2 = await headRot(H);
  check(r1.a < -2.5 && r2.a < -2.5, 'голова склонилась набок во сне (' + r1.a.toFixed(1) + '°)');
  check(Math.abs(r1.y - r2.y) > .05 || Math.abs(r1.a - r2.a) > .05, 'дышит: голова медленно двигается');
  const sc = await ev(() => getComputedStyle(homePet.anim).animationName); check(sc === 'sleepbreath', 'туловище дышит (анимация ' + sc + ')');
  await shot('01-sleep', H);
  await frames('sleep', H, 12, 300);
  // тап по спящему: шевелится, но не просыпается
  let pt = await petPoint(H, .5, .75); await p.mouse.click(pt.x, pt.y); await sleep(250);
  check((await ev(() => homePet.state)) === 'sleep' && (await lidOpacity(H)) > .95, 'тап по спящему: ворочается, глаза остаются закрытыми');

  // ---------- проснулся: сам моргает, оглядывается, наклоняет голову ----------
  await ev(() => { homePet.mood('wake'); }); await sleep(2200);
  { let mn = 1; for (let i = 0; i < 6; i++) { mn = Math.min(mn, await lidOpacity(H)); await sleep(90); } check(mn < .05, 'проснулся — глаза открыты'); }
  const blinks = await ev(async () => { let n = 0; const o = new MutationObserver(() => { if (homePet.stage.classList.contains('blink')) n++; }); o.observe(homePet.stage, { attributes: true, attributeFilter: ['class'] }); const rots = []; for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 250)); rots.push(rigState(homePet).hr); } o.disconnect(); return { n, span: Math.max(...rots) - Math.min(...rots) }; });
  check(blinks.n >= 1, 'сам моргает (за 10 с: ' + blinks.n + ')');
  check(blinks.span > 1.5, 'сам двигает головой: наклон/оглядывание (размах ' + blinks.span.toFixed(1) + '°)');
  await ev(() => { homePet.lookAt(1, -.1, 2500); homePet.pose({ hx: 1.2, hr: 2.5, hs: .975, k: 4 }, 2500); }); await sleep(700);
  const gz = await ev(() => { const g = document.querySelector('#pet-home-host image.gz'); return g ? g.getAttribute('transform') : null; });
  check(!!gz && /translate\((?!0\.00 )/.test(gz), 'взгляд: зрачки смещаются (' + gz + ')');
  await shot('02-look-around', H);
  await frames('idle', H, 14, 260, async i => { if (i === 0) await ev(() => { rigState(homePet).next = 0; }); if (i === 6) await ev(() => { homePet.pose({ hr: -7, hy: -.4, k: 3.5 }, 1500); homePet.blink(true); }); });

  // ---------- тап по носу / пузику / макушке / телу ----------
  const tapAt = async (fx, fy) => { const q = await petPoint(H, fx, fy); await p.mouse.click(q.x, q.y); await sleep(160); return ev(() => ({ r: homePet._lastReact, happy: homePet.stage.classList.contains('happy'), bliss: homePet.stage.classList.contains('bliss'), blush: homePet.stage.classList.contains('blush') })); };
  const face = await ev(() => { const g = homePet._rig; return { nx: g.mouth.x, ny: (g.ey + g.mouth.y) / 2 + g.d * .08, ey: g.ey, cx: g.cx, neck: g.neck, d: g.d }; });
  await sleep(900);
  let r = await tapAt(face.nx, face.ny); check(r.r === 'nose' && r.happy, 'тап по носу — «Бип!» и зажмурился (^^)');
  await shot('03-boop', H); await sleep(900);
  r = await tapAt(face.cx, Math.min(.9, face.neck + .14)); check(r.r === 'belly' && r.happy && r.blush, 'тап по пузику — хихикает, ^^ и румянец');
  await sleep(250); await shot('04-belly', H); await sleep(900);
  r = await tapAt(face.cx, face.ey - face.d * .45); check(r.r === 'head' && r.bliss, 'тап по макушке — блаженно закрыл глаза');
  await sleep(900);
  r = await tapAt(face.cx + face.d * 1.15, face.ey + face.d * .9); check(r.r === 'body' && r.happy, 'тап по боку — подпрыгнул и улыбнулся');
  await sleep(900);

  // ---------- долгое удержание: мурчит ----------
  pt = await petPoint(H, face.cx, face.ey + face.d * 1.4);
  await p.mouse.move(pt.x, pt.y); await p.mouse.down(); await sleep(900);
  const pr = await ev(() => ({ r: homePet._lastReact, bliss: homePet.stage.classList.contains('bliss'), purr: homePet.body.classList.contains('purr') }));
  check(pr.r === 'purr' && pr.bliss && pr.purr, 'долгое удержание — мурчит, глаза закрыты от удовольствия');
  check((await lidOpacity(H)) > .95, 'во время мурчания веки сомкнуты');
  await shot('05-purr', H);
  await frames('purr', H, 8, 200);
  await p.mouse.up(); await sleep(400);
  check(!(await ev(() => homePet.body.classList.contains('purr'))), 'отпустили — перестал мурчать');
  await sleep(800);

  // ---------- щекотка: быстро тереть пальцем ----------
  pt = await petPoint(H, face.cx, face.neck + .08);
  await p.mouse.move(pt.x, pt.y); await p.mouse.down();
  for (let i = 0; i < 10; i++) { await p.mouse.move(pt.x + (i % 2 ? 24 : -24), pt.y + (i % 2 ? 4 : -4), { steps: 2 }); await sleep(30); }
  await sleep(80);
  const tk = await ev(() => ({ r: homePet._lastReact, happy: homePet.stage.classList.contains('happy'), giggle: homePet.stage.classList.contains('giggle') }));
  await shot('06-tickle', H);
  await p.mouse.up();
  check(tk.r === 'tickle' && tk.happy && tk.giggle, 'щекотка — хохочет, ^^, ротик открыт');
  await sleep(1200);
  await frames('tickle', H, 10, 90, async i => { const q = await petPoint(H, face.cx, face.neck + .08); if (i === 0) { await p.mouse.move(q.x, q.y); await p.mouse.down(); } if (i < 8) await p.mouse.move(q.x + (i % 2 ? 26 : -26), q.y, { steps: 2 }); if (i === 8) await p.mouse.up(); });
  await p.mouse.up(); await sleep(1500);

  // ---------- поглаживание: голова тянется за пальцем ----------
  pt = await petPoint(H, .3, face.ey - .02); await p.mouse.move(pt.x, pt.y); await p.mouse.down();
  for (let i = 0; i < 12; i++) { await p.mouse.move(pt.x + i * 9, pt.y + Math.sin(i / 2) * 3, { steps: 2 }); await sleep(40); }
  const sr = await ev(() => ({ r: homePet._lastReact, bliss: homePet.stage.classList.contains('bliss') }));
  await p.mouse.up();
  check(sr.r === 'stroke' && sr.bliss, 'поглаживание — жмурится, сердечки');
  await sleep(1200);

  // ---------- питомец без отметок глаз: найдём глаза сами ----------
  await ev(() => { delete S.pet.eyes; delete S.pet.eyesTried; delete S.pet.lidColor; save(true); refreshPets(); });
  await p.waitForFunction(() => S.pet.eyes && S.pet.eyes.length === 2, null, { timeout: 5000 }).catch(() => {});
  const ae = await ev(() => ({ e: S.pet.eyes, g: !!S.pet.eyesGuess }));
  check(!!ae.e && !ae.g && Math.abs(ae.e[0].y - .31) < .06, 'питомец без отметок: глаза найдены автоматически (' + JSON.stringify(ae.e && ae.e.map(x => [x.x.toFixed(2), x.y.toFixed(2)])) + ')');
  await ev(() => homePet.mood('sleep')); await sleep(1200);
  check((await lidOpacity(H)) > .95, '… и во сне у него закрыты глаза');

  // ---------- наряд с очками: очки — слой над веками ----------
  await ev(() => { show('scr-home'); if (!S.active) startSession({ test: true }); openArcade(); openArcadeGame('dress'); }); await sleep(800);
  await p.click('.dr-tab[data-slot="glasses"]'); await p.click('.dr-item[data-id="round"]');
  await p.click('.dr-tab[data-slot="hat"]'); await p.click('.dr-item[data-id="party"]');
  await p.click('.dr-actions [data-a="wear"]'); await sleep(500);
  const dl = await ev(() => ({ over: !!S.pet.over, eyes: !!(S.pet.eyes && S.pet.eyes.length === 2) }));
  check(dl.over && dl.eyes, 'наряд с очками: очки отдельным слоем, глаза сохранены');
  await ev(() => { S.active = null; save(); show('scr-home'); renderHome && renderHome(); homePet.refresh(); homePet.mood('sleep'); }); await sleep(1500);
  check(await p.locator(H + ' .pet-over').isVisible() && (await lidOpacity(H)) > .95, 'питомец в очках спит — глаза закрыты под очками');
  await shot('07-glasses-sleep', H);
  await ev(() => homePet.mood('wake')); await sleep(2000); await ev(() => { homePet.express('happy', 2500); homePet.express('blush', 2500); }); await sleep(300);
  await shot('08-glasses-happy', H);

  // ---------- нейро-образ без найденных глаз: веки по глазам оригинала (только во сне) ----------
  const lk = await ev(async () => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 512; const g = cv.getContext('2d');
    const im = new Image(); im.src = ((S.looks || []).find(l => l.orig) || {}).pet.img; await im.decode();
    g.drawImage(im, 0, 0, 512, 512); g.fillStyle = '#2B3440'; (S.looks.find(l => l.orig).pet.eyes).forEach(e => { g.beginPath(); g.ellipse(e.x * 512, e.y * 512, 40, 28, 0, 0, 7); g.fill(); }); // «очки» запечены в картинку — глаз не видно
    const look = { img: cv.toDataURL('image/png'), headTop: S.looks.find(l => l.orig).pet.headTop, eyes: null, eyeR: .045, hatX: .5, kind: 'look', asset: null, scene: false };
    ensureOrig(); const e = addLook(look, 'test'); e.status = 'ok'; applyLook(e.id);
    await new Promise(r => setTimeout(r, 600)); return { eyes: !!S.pet.eyes, guess: !!S.pet.eyesGuess };
  });
  check(lk.eyes, 'нейро-образ, где глаза не видны: веки ставим по глазам оригинала (догадка: ' + lk.guess + ')');
  await ev(() => homePet.mood('wake')); await sleep(2000);
  check(!(await p.locator(H + ' .lids').isVisible()), '… наяву по догадке не моргаем (чтобы не рисовать веки мимо)');
  await ev(() => { applyLook('orig'); homePet.mood('sleep'); }); await sleep(600);

  check(errs.length === 0, 'нет ошибок JS' + (errs.length ? ': ' + errs.slice(0, 4).join(' || ') : ''));
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
})().catch(e => { console.error(e); process.exit(1); });
