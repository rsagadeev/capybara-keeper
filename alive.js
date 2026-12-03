/* v0.9.0 — «Живой питомец»: голова (наклон, поворот, кивок во сне), взгляд, моргание, ^^, румянец, мурчание, щекотка.
   Работает с любой картинкой питомца (демо, фото игрушки, нейро-образ, наряд): нужна только точка глаз (из отметок или авто-поиска).
   Анимация — один общий requestAnimationFrame на все видимые питомцы, только transform/opacity (дёшево на iPhone). */
'use strict';
const clampA = (v, a, b) => Math.max(a, Math.min(b, v));
const rndA = (a, b) => a + Math.random() * (b - a);

/* ---------- глаза у питомцев без отметок: ищем один раз (наряд → глаза оригинала; образ → поиск рядом с глазами оригинала) ---------- */
function ensureEyes(p, cb) {
  if (!p || p.eyes || p.scene || p.eyesTried || !p.img) return false;
  p.eyesTried = true;
  const im = new Image();
  im.onload = () => {
    try {
      const cv = document.createElement('canvas'); cv.width = cv.height = 512; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, 512, 512);
      const entry = (S.looks || []).find(l => l.id === p.lookId), orig = ((S.looks || []).find(l => l.orig) || {}).pet;
      const oe = orig && orig.eyes && orig.eyes.length === 2 ? orig.eyes : null;
      let eyes = null, eyeR = p.eyeR || .045, guess = false;
      if (entry && entry.dress && oe) { eyes = oe; eyeR = orig.eyeR || eyeR; } // наряд рисуется поверх оригинала — глаза те же
      if (!eyes) {
        let hint = null;
        if (oe) { const H0 = .988 - (orig.headTop || 0), H1 = .988 - (p.headTop || 0), fr = ((oe[0].y + oe[1].y) / 2 - (orig.headTop || 0)) / H0; hint = { y: (p.headTop || 0) + fr * H1, dx: Math.abs(oe[1].x - oe[0].x) / H0 * H1 }; }
        let sil = null; // силуэт головы: верх и ширина — чтобы не принять ушки за глаза
        { const d = g.getImageData(0, 0, 512, 512).data; let top = -1; for (let y = 0; y < 512 && top < 0; y++) for (let x = 0; x < 512; x++) if (d[(y * 512 + x) * 4 + 3] > 60) { top = y; break; }
          if (top >= 0) { const y = Math.min(420, top + 82); let x0 = 512, x1 = -1; for (let x = 0; x < 512; x++) if (d[(y * 512 + x) * 4 + 3] > 60) { if (x < x0) x0 = x; x1 = x; } if (x1 > x0) sil = { top: top / 512, y: y / 512, cx: (x0 + x1) / 1024, w: (x1 - x0) / 512 }; } }
        if (!hint && sil) hint = { y: sil.y, dx: sil.w * .42, sil: true };
        const det = detectPlushEyes(cv, hint);
        if (det) { eyes = det.eyes; eyeR = det.eyeR; }
        else if (hint && !hint.sil) { guess = true; const cx = (oe[0].x + oe[1].x) / 2; eyes = [{ x: cx - hint.dx / 2, y: hint.y }, { x: cx + hint.dx / 2, y: hint.y }]; }
        else if (sil) { guess = true; eyes = [{ x: sil.cx - sil.w * .21, y: sil.y }, { x: sil.cx + sil.w * .21, y: sil.y }]; eyeR = clampA(sil.w * .07, .025, .06); } // только для сна
      }
      if (eyes) {
        p.eyes = eyes.map(e => ({ x: e.x, y: e.y })); p.eyeR = eyeR; p.eyesGuess = guess || undefined;
        if (!p.hatX) p.hatX = (eyes[0].x + eyes[1].x) / 2;
        p.lidColor = p.eyes.map(pt => sampleLidColor(cv, pt.x, pt.y, eyeR));
        if (entry) { entry.pet.eyes = p.eyes; entry.pet.eyeR = eyeR; entry.pet.lidColor = p.lidColor; entry.pet.eyesGuess = p.eyesGuess; }
        save(true); refreshPets();
      }
    } catch (e) {}
  };
  im.src = p.img;
  return false;
}

/* ---------- разметка «скелета»: где шея, глаза; слой взгляда и румянца ---------- */
function rigSetup(pet, p) {
  const e = p.eyes && p.eyes.length === 2 ? p.eyes : null, d = e ? Math.abs(e[1].x - e[0].x) : .26;
  const ey = e ? (e[0].y + e[1].y) / 2 : (p.headTop || .15) + .2;
  const m = mouthSpot(p), neck = clampA(e ? Math.max(m.y + d * .42, ey + d * .9) : (p.headTop || .15) + (1 - (p.headTop || .15)) * .45, .3, .82);
  pet.body.style.setProperty('--neck', (neck * 100).toFixed(1) + '%');
  pet._rig = { neck, e, d, ey, r: (p.eyeR || .045), mouth: m, cx: e ? (e[0].x + e[1].x) / 2 : (p.hatX || .5), top: p.headTop || .15 };
  // Zzz — у макушки справа
  pet.zzz.style.left = ((pet._rig.cx + d * .9) * 100).toFixed(1) + '%'; pet.zzz.style.top = (Math.max(.02, pet._rig.top - .02) * 100).toFixed(1) + '%'; pet.zzz.style.right = 'auto';
  const svg = pet.fxSvg; if (!svg) return;
  if (!e) { svg.innerHTML = ''; pet._gaze = []; return; }
  const uid = pet._lidUid + 'f', R = p.eyeR * 512 || 23, parts = [], defs = [];
  defs.push(`<radialGradient id="${uid}-m"><stop offset="0%" stop-color="#fff"/><stop offset="72%" stop-color="#fff"/><stop offset="100%" stop-color="#000"/></radialGradient>`);
  defs.push(`<radialGradient id="${uid}-ch"><stop offset="0%" stop-color="#FF8FA3" stop-opacity=".75"/><stop offset="100%" stop-color="#FF8FA3" stop-opacity="0"/></radialGradient>`);
  const canGaze = !p.eyesGuess && !p.scene;
  e.forEach((pt, i) => {
    const cx = pt.x * 512, cy = pt.y * 512, rr = R * 1.5, mid = (p.lidColor && p.lidColor[i]) || '#B78456';
    if (canGaze) {
      defs.push(`<mask id="${uid}-k${i}" maskUnits="userSpaceOnUse" x="${cx - rr}" y="${cy - rr}" width="${rr * 2}" height="${rr * 2}"><circle cx="${cx}" cy="${cy}" r="${rr}" fill="url(#${uid}-m)"/></mask>`);
      parts.push(`<g class="gaze" mask="url(#${uid}-k${i})"><circle cx="${cx}" cy="${cy}" r="${rr}" fill="${mid}"/><image class="gz" href="${p.img}" x="0" y="0" width="512" height="512" preserveAspectRatio="xMidYMid meet"/></g>`);
    }
    const s = i ? 1 : -1;
    parts.push(`<ellipse class="cheek" cx="${cx + s * R * .35}" cy="${cy + R * 2.6}" rx="${R * 1.25}" ry="${R * .8}" fill="url(#${uid}-ch)"/>`);
  });
  svg.innerHTML = `<defs>${defs.join('')}</defs>${parts.join('')}`;
  pet._gaze = $$('image.gz', svg);
}

/* ---------- мимика ---------- */
Pet.prototype.express = function (cls, ms = 800) {
  const st = this.stage; this._ex = this._ex || {};
  st.classList.add(cls); clearTimeout(this._ex[cls]); if (ms > 0) this._ex[cls] = setTimeout(() => st.classList.remove(cls), ms);
};
Pet.prototype.pose = function (o, ms = 600) { const R = rigState(this); R.ov = Object.assign({ k: 8 }, o); R.ovUntil = performance.now() + ms; };
Pet.prototype.lookAt = function (x, y, ms = 1200) { const R = rigState(this); R.gaze = { x: clampA(x, -1, 1), y: clampA(y, -1, 1) }; R.gazeUntil = performance.now() + ms; };
function rigState(pet) { return pet._rs || (pet._rs = { hr: 0, hx: 0, hy: 0, hs: 1, gx: 0, gy: 0, gaze: { x: 0, y: 0 }, gazeUntil: 0, ov: null, ovUntil: 0, next: performance.now() + rndA(1200, 2600), t: Math.random() * 10, touch: null, applied: '' }); }

/* ---------- общий цикл ---------- */
let rigRaf = 0, rigLast = 0;
function rigLoop(now) {
  rigRaf = requestAnimationFrame(rigLoop);
  const dt = Math.min(.05, (now - (rigLast || now)) / 1000); rigLast = now;
  if (document.visibilityState !== 'visible') return;
  for (const pet of pets) { if (pet.host && pet.host.offsetParent && pet.head) rigStep(pet, dt, now); }
}
function rigStart() { if (!rigRaf) rigRaf = requestAnimationFrame(rigLoop); }
function rigStep(pet, dt, now) {
  const R = rigState(pet), rig = pet._rig || { r: .045 }; R.t += dt;
  const st = pet.stage, sleeping = pet.state === 'sleep', scene = st.classList.contains('scene'), busy = st.classList.contains('mouth-open') || st.classList.contains('chew');
  const tg = { hr: 0, hx: 0, hy: 0, hs: 1 };
  if (sleeping) { const b = Math.sin(R.t * Math.PI * 2 / 4.4); tg.hr = -4.5 + b * .8; tg.hy = 1.4 + b * .5; } // сон: голова склонилась и дышит
  else { tg.hr = Math.sin(R.t / 2.9) * 1.3 + Math.sin(R.t / 1.7) * .4; tg.hy = Math.sin(R.t / 3.6) * .25; }
  let k = 5;
  if (R.ov && now < R.ovUntil) { for (const key of ['hr', 'hx', 'hy', 'hs']) if (R.ov[key] != null) tg[key] = (key === 'hs' ? 1 : tg[key]) + (key === 'hs' ? R.ov[key] - 1 : R.ov[key]); k = R.ov.k || k; if (R.ov.shake) tg.hr += Math.sin(R.t * 46) * R.ov.shake; }
  else R.ov = null;
  if (R.touch) { tg.hr += clampA((R.touch.x - .5) * 18, -8, 8); tg.hy += R.touch.purr ? .6 : 0; k = 6; }
  // взгляд: за пальцем, иначе — куда «посмотрел» сам
  let gx = 0, gy = 0;
  if (R.touch && !sleeping) { gx = clampA((R.touch.x - .5) * 2.6, -1, 1); gy = clampA((R.touch.y - (rig.ey || .3)) * 2.6, -1, 1); }
  else if (now < R.gazeUntil) { gx = R.gaze.x; gy = R.gaze.y; }
  const f = Math.min(1, dt * k), fg = Math.min(1, dt * 9);
  R.hr += (tg.hr - R.hr) * f; R.hx += (tg.hx - R.hx) * f; R.hy += (tg.hy - R.hy) * f; R.hs += (tg.hs - R.hs) * f;
  R.gx += (gx - R.gx) * fg; R.gy += (gy - R.gy) * fg;
  if (!scene) {
    const tr = `translate(${R.hx.toFixed(2)}%,${R.hy.toFixed(2)}%) rotate(${R.hr.toFixed(2)}deg) scaleX(${R.hs.toFixed(3)})`;
    if (tr !== R.applied) { pet.head.style.transform = tr; R.applied = tr; }
  }
  if (pet._gaze && pet._gaze.length) {
    const px = rig.r * 512 * .3, gt = `translate(${(R.gx * px).toFixed(2)} ${(R.gy * px * .75).toFixed(2)})`;
    if (gt !== R.gApplied) { pet._gaze.forEach(g => g.setAttribute('transform', gt)); R.gApplied = gt; }
  }
  // сам по себе: моргнуть, оглядеться, наклонить голову, дёрнуть ушками
  if (!sleeping && !R.touch && !busy && now > R.next && pet.moodName !== 'wake' && pet.moodName !== 'rest') {
    const r = Math.random();
    if (r < .3) pet.blink(false);
    else if (r < .42) pet.blink(true);
    else if (r < .68) { const s = Math.random() < .5 ? -1 : 1; pet.lookAt(s, rndA(-.35, .3), rndA(1000, 1700)); pet.pose({ hx: s * 1.2, hr: s * 2.5, hs: .975, k: 4 }, 1300); }
    else if (r < .86) { pet.pose({ hr: (Math.random() < .5 ? -1 : 1) * rndA(5, 8), hy: -.4, k: 3.5 }, rndA(1200, 1900)); if (Math.random() < .5) setTimeout(() => pet.blink(false), 500); }
    else pet.pose({ shake: 1.6, k: 10 }, 420); // «ушки»: быстрое встряхивание головой
    R.next = now + rndA(1800, 4200);
  }
}

/* ---------- мурчание (Web Audio) ---------- */
let purrNode = null;
function purrStart() {
  if (!S.settings.sound || purrNode) return; const c = ac(); if (!c) return;
  try {
    const o = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    o.type = 'sawtooth'; o.frequency.value = 62; lp.type = 'lowpass'; lp.frequency.value = 340;
    lfo.frequency.value = 23; lg.gain.value = .035; g.gain.value = 0; g.gain.linearRampToValueAtTime(.05, c.currentTime + .25);
    lfo.connect(lg); lg.connect(g.gain); o.connect(lp); lp.connect(g); g.connect(c.destination); o.start(); lfo.start();
    purrNode = { o, lfo, g, c };
  } catch (e) {}
}
function purrStop() { const n = purrNode; purrNode = null; if (!n) return; try { n.g.gain.cancelScheduledValues(n.c.currentTime); n.g.gain.setValueAtTime(n.g.gain.value, n.c.currentTime); n.g.gain.linearRampToValueAtTime(0, n.c.currentTime + .25); n.o.stop(n.c.currentTime + .3); n.lfo.stop(n.c.currentTime + .3); } catch (e) {} }
const SFX2 = {
  boop: () => { tone(980, .07, 'sine', 1500, .14); tone(1500, .06, 'sine', 1100, .1, .07); },
  stir: () => { tone(300, .35, 'sine', 240, .07); },
  belly: () => { tone(220, .12, 'sine', 330, .14); [0, .1, .2, .3].forEach((d, i) => tone(760 + i * 90, .06, 'sine', 980 + i * 90, .11, .12 + d)); },
};

/* ---------- касания: тап (нос / пузико / макушка / тело), долгое удержание (мурчит), щекотка, поглаживание ---------- */
Pet.prototype.enableTouch = function () {
  if (this._touchOn) return; this._touchOn = true;
  const pet = this, host = this.host;
  let down = null, holdT = 0, revs = [], lastSign = 0, lastTickle = 0, strokeAcc = 0, lastHeart = 0;
  const norm = e => { const r = pet.body.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; };
  const region = q => {
    const g = pet._rig || {}; if (!g.e) return q.y < (g.top || .15) + .12 ? 'head' : q.y > .62 ? 'belly' : 'body';
    const nose = { x: g.mouth.x, y: (g.ey + g.mouth.y) / 2 + g.d * .08 };
    if (Math.hypot(q.x - nose.x, (q.y - nose.y) * 1.1) < g.d * .42) return 'nose';
    if (q.y < g.ey - g.d * .25) return 'head';
    if (q.y > g.neck + .04 && Math.abs(q.x - g.cx) < g.d * 1.05) return 'belly';
    return 'body';
  };
  const R = () => rigState(pet);
  host.addEventListener('pointerdown', e => {
    ac(); const q = norm(e); down = { t: performance.now(), x: e.clientX, y: e.clientY, q, moved: 0, purr: false };
    R().touch = { x: q.x, y: q.y }; revs = []; lastSign = 0; strokeAcc = 0;
    clearTimeout(holdT); holdT = setTimeout(() => { if (!down || down.moved > 18) return; down.purr = true; startPurr(); }, 560);
  });
  host.addEventListener('pointermove', e => {
    if (!down) return; const q = norm(e), dx = e.clientX - down.x, dy = e.clientY - down.y; down.x = e.clientX; down.y = e.clientY;
    const dist = Math.hypot(dx, dy); down.moved += dist; strokeAcc += dist; const T = R().touch; if (T) { T.x = q.x; T.y = q.y; }
    const sign = Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : Math.sign(dy) * 2, now = performance.now();
    if (dist > 3 && sign && lastSign && sign !== lastSign) revs.push(now);
    if (dist > 3 && sign) lastSign = sign;
    revs = revs.filter(t => now - t < 900);
    if (revs.length >= 3 && now - lastTickle > 700) { lastTickle = now; revs = []; tickle(); return; }
    if (strokeAcc > 70 && now - lastTickle > 900) { strokeAcc = 0; stroke(now); }
  });
  const up = () => {
    if (!down) return; clearTimeout(holdT); const d = down; down = null; const T = R(); T.touch = null;
    if (d.purr) { stopPurr(); return; }
    if (performance.now() - d.t < 420 && d.moved < 16) tap(region(d.q), d.q);
  };
  host.addEventListener('pointerup', up); host.addEventListener('pointercancel', up); host.addEventListener('pointerleave', up);
  const asleep = () => pet.state === 'sleep';
  function tap(where, q) {
    pet._lastReact = where;
    if (asleep()) { pet.pose({ hr: 3, hy: -.6, k: 7 }, 600); pet.play('squish', 480); pet.express('zburst', 1200); SFX2.stir(); return; }
    if (where === 'nose') { pet.express('happy', 520); pet.pose({ hy: -1.4, hs: .95, k: 16 }, 320); pet.play('squish', 420); SFX2.boop(); pet.say(t('alive.boop'), false, 1100); return; }
    if (where === 'belly') { pet.express('happy', 1100); pet.express('blush', 1500); pet.express('giggle', 1000); pet.play('jelly', 700); SFX2.belly(); pet.hearts('❤️', 2); pet.say(t('alive.belly'), false, 1400); return; }
    if (where === 'head') { pet.express('bliss', 950); pet.express('blush', 1200); pet.pose({ hy: 1.6, k: 9 }, 520); SFX.soft(); pet.hearts('❤️', 1); return; }
    pet.express('happy', 750); pet.play('boing'); SFX.boing(); pet.lookAt((q.x - .5) * 2.4, (q.y - .4) * 2, 900); pet.hearts('❤️', 1);
  }
  function tickle() {
    pet._lastReact = 'tickle';
    if (asleep()) { pet.play('wiggle'); pet.express('zburst', 1000); SFX2.stir(); return; }
    pet.express('happy', 1300); pet.express('blush', 1600); pet.express('giggle', 1200); pet.play('wiggle', 700); pet.pose({ shake: 3, k: 12 }, 700);
    SFX.giggle(); setTimeout(() => SFX.giggle(), 260); pet.hearts('❤️', 2); pet.say(t('alive.tickle'), false, 1500);
  }
  function stroke(now) {
    pet._lastReact = 'stroke';
    if (!asleep()) { pet.express('bliss', 900); pet.express('blush', 1400); }
    if (now - lastHeart > 900) { lastHeart = now; pet.hearts('❤️', 1); }
  }
  function startPurr() {
    pet._lastReact = 'purr'; const T = R().touch; if (T) T.purr = true;
    pet.express('bliss', 0); pet.express('blush', 0); pet.body.classList.add('purr'); purrStart();
    if (!asleep()) pet.say(t('alive.purr'), false, 1800);
    pet._purrHearts = setInterval(() => pet.hearts('❤️', 1), 1000);
  }
  function stopPurr() {
    clearInterval(pet._purrHearts); pet.body.classList.remove('purr'); purrStop();
    pet.stage.classList.remove('bliss'); setTimeout(() => pet.stage.classList.remove('blush'), 600);
    if (!asleep()) { pet.express('happy', 600); pet.play('boing'); }
  }
};
