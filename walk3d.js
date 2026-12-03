/* v0.8.0 — «Кубический мир»: маленький мир из кубиков (three.js, лежит в vendor/), джойстик и кнопка прыжка.
   Собираем монетки на платформах. Упасть нельзя «насовсем» — питомец мягко возвращается на старт. */
export async function startWalk(host, api) {
  const THREE = await import('./vendor/three-lite.min.js?v=' + api.ver);
  const cv = document.createElement('canvas'); cv.className = 'arc-cv walk-cv'; host.appendChild(cv);
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'low-power' }); }
  catch (e) { cv.remove(); throw e; }
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#BFE3FA'); scene.fog = new THREE.Fog('#D9EEFB', 26, 60);
  const cam = new THREE.PerspectiveCamera(55, 1, .1, 120);
  scene.add(new THREE.HemisphereLight('#ffffff', '#9AD286', 1.6));
  const sun = new THREE.DirectionalLight('#fff4e0', 1.5); sun.position.set(8, 20, 6); scene.add(sun);
  // ---------- карта высот ----------
  const N = 22, H = [], COL = [];
  for (let i = 0; i < N; i++) { H.push(new Array(N).fill(1)); COL.push(new Array(N).fill(0)); }
  const put = (x, z, w, d, h, c) => { for (let i = x; i < x + w; i++) for (let j = z; j < z + d; j++) if (i >= 0 && j >= 0 && i < N && j < N) { H[i][j] = h; COL[i][j] = c; } };
  put(3, 3, 3, 3, 2, 1); put(6, 3, 2, 2, 3, 2); put(8, 3, 2, 2, 4, 3); put(10, 2, 3, 3, 5, 4);         // лесенка к высокой башне
  put(14, 6, 4, 4, 2, 2); put(15, 7, 2, 2, 3, 1); put(4, 12, 5, 2, 2, 3); put(4, 14, 2, 3, 3, 4);
  put(13, 14, 3, 3, 2, 1); put(16, 14, 2, 2, 3, 2); put(18, 16, 2, 2, 4, 3); put(9, 9, 2, 2, 2, 4);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if ((i * 7 + j * 3) % 11 === 0 && H[i][j] === 1 && i > 1 && j > 1) H[i][j] = 1; // ровный пол
  const TOP = ['#8ACB7A', '#F2B84B', '#6FB4F2', '#F26B6B', '#B79CF2'], SIDE = ['#C8A27A', '#E6A23C', '#4C8FCB', '#D9534F', '#8F74D9'];
  const box = new THREE.BoxGeometry(1, 1, 1);
  const side = new THREE.InstancedMesh(box, new THREE.MeshLambertMaterial(), N * N), top = new THREE.InstancedMesh(box, new THREE.MeshLambertMaterial(), N * N);
  const o = new THREE.Object3D(), col = new THREE.Color(); let k = 0;
  const wx = i => i - N / 2 + .5, wz = j => j - N / 2 + .5;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const h = H[i][j], c = COL[i][j];
    o.position.set(wx(i), (h - .15) / 2, wz(j)); o.scale.set(1, h - .15, 1); o.updateMatrix(); side.setMatrixAt(k, o.matrix);
    col.set(SIDE[c]); if ((i + j) % 2) col.offsetHSL(0, 0, -.03); side.setColorAt(k, col);
    o.position.set(wx(i), h - .075, wz(j)); o.scale.set(1, .15, 1); o.updateMatrix(); top.setMatrixAt(k, o.matrix);
    col.set(TOP[c]); if ((i + j) % 2) col.offsetHSL(0, 0, .04); top.setColorAt(k, col); k++;
  }
  scene.add(side, top);
  // деревья-кубики и облака
  const leaf = new THREE.MeshLambertMaterial({ color: '#6DB35C' }), trunk = new THREE.MeshLambertMaterial({ color: '#A8754A' });
  [[1, 1], [20, 2], [1, 19], [19, 20], [11, 18], [17, 1]].forEach(([i, j]) => { if (H[i][j] !== 1) return; const t1 = new THREE.Mesh(box, trunk); t1.scale.set(.4, 1.4, .4); t1.position.set(wx(i), 1.7, wz(j)); const t2 = new THREE.Mesh(box, leaf); t2.scale.set(1.6, 1.4, 1.6); t2.position.set(wx(i), 3, wz(j)); scene.add(t1, t2); H[i][j] = 3.4; });
  const cloudM = new THREE.MeshLambertMaterial({ color: '#ffffff' }), clouds = [];
  for (let c = 0; c < 6; c++) { const g = new THREE.Group(); [[0, 0, 0, 3], [1.6, .3, 0, 2], [-1.5, .2, .3, 2]].forEach(([x, y, z, s]) => { const m = new THREE.Mesh(box, cloudM); m.scale.set(s, s * .55, s * .8); m.position.set(x, y, z); g.add(m); }); g.position.set((c - 3) * 9, 12 + (c % 2) * 2, -14 + (c % 3) * 10); scene.add(g); clouds.push(g); }
  // ---------- персонаж: кубики цвета питомца, мордочка — картинка питомца ----------
  const petCol = '#' + new THREE.Color(await petColour(api.petImg)).offsetHSL(0, .05, .1).getHexString();
  const bodyM = new THREE.MeshLambertMaterial({ color: petCol }), legM = new THREE.MeshLambertMaterial({ color: new THREE.Color(petCol).offsetHSL(0, 0, -.12) });
  const faceTex = faceTexture(THREE, api.petImg, api.pet);
  const headMats = [bodyM, bodyM, bodyM, bodyM, new THREE.MeshLambertMaterial({ map: faceTex }), bodyM];
  const hero = new THREE.Group();
  const torso = new THREE.Mesh(box, bodyM); torso.scale.set(.8, .7, .5); torso.position.y = .95;
  const head = new THREE.Mesh(box, headMats); head.scale.set(.9, .9, .9); head.position.y = 1.75;
  const legL = new THREE.Mesh(box, legM), legR = new THREE.Mesh(box, legM); [legL, legR].forEach((l, i) => { l.scale.set(.32, .6, .34); l.geometry = box; l.position.set(i ? .2 : -.2, .3, 0); });
  const armL = new THREE.Mesh(box, legM), armR = new THREE.Mesh(box, legM); [armL, armR].forEach((a, i) => { a.scale.set(.22, .6, .26); a.position.set(i ? .52 : -.52, .95, 0); });
  [-1, 1].forEach(s => { const e = new THREE.Mesh(box, legM); e.scale.set(.22, .22, .15); e.position.set(s * .32, 2.25, 0); hero.add(e); });
  hero.add(torso, head, legL, legR, armL, armR); scene.add(hero);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(.5, 20), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: .16 })); shadow.rotation.x = -Math.PI / 2; scene.add(shadow);
  // ---------- монетки ----------
  const coinG = new THREE.CylinderGeometry(.35, .35, .1, 20), coinM = new THREE.MeshLambertMaterial({ color: '#FFD25E', emissive: '#7A5200', emissiveIntensity: .35 });
  const st = { coins: 0, total: 0, round: 1, pos: new THREE.Vector3(wx(2), 1, wz(9)), vy: 0, onGround: true, face: 0, joy: { x: 0, y: 0 }, jumps: 0, falls: 0, moved: 0 };
  const coins = [];
  function placeCoins() {
    coins.forEach(c => scene.remove(c.m)); coins.length = 0;
    const spots = []; for (let i = 1; i < N - 1; i++) for (let j = 1; j < N - 1; j++) if (H[i][j] < 3.4) spots.push([i, j, H[i][j]]);
    spots.sort((a, b) => (b[2] - a[2]) + (Math.random() - .5) * 2.2);
    const chosen = []; for (const s of spots) { if (chosen.length >= 12) break; if (chosen.every(c => Math.abs(c[0] - s[0]) + Math.abs(c[1] - s[1]) > 2)) chosen.push(s); }
    chosen.forEach(([i, j, h]) => { const m = new THREE.Mesh(coinG, coinM); m.rotation.x = Math.PI / 2; m.position.set(wx(i), h + .8, wz(j)); scene.add(m); coins.push({ m, got: false }); });
    st.total = coins.length; st.coins = 0; updHud();
  }
  // ---------- управление ----------
  const hud = document.createElement('div'); hud.className = 'arc-hud'; hud.innerHTML = '<span class="pill">🪙 <span class="walk-n">0</span></span>'; host.appendChild(hud);
  const updHud = () => { hud.querySelector('.walk-n').textContent = api.t('arcade.walk.coins', { n: st.coins, total: st.total }); };
  const joy = document.createElement('div'); joy.className = 'joy'; joy.innerHTML = '<div class="joy-knob"></div>'; host.appendChild(joy);
  const jump = document.createElement('button'); jump.type = 'button'; jump.className = 'jump-btn'; jump.textContent = api.t('arcade.walk.jump'); host.appendChild(jump);
  const knob = joy.firstChild; let jid = null, jc = null;
  const jmove = e => { const r = jc, dx = e.clientX - r.x, dy = e.clientY - r.y, R = r.r, l = Math.hypot(dx, dy), k = l > R ? R / l : 1; st.joy.x = dx * k / R; st.joy.y = dy * k / R; knob.style.transform = `translate(${dx * k}px,${dy * k}px)`; };
  joy.addEventListener('pointerdown', e => { e.preventDefault(); jid = e.pointerId; try { joy.setPointerCapture(jid); } catch (x) {} const b = joy.getBoundingClientRect(); jc = { x: b.left + b.width / 2, y: b.top + b.height / 2, r: b.width * .38 }; jmove(e); });
  joy.addEventListener('pointermove', e => { if (e.pointerId === jid) jmove(e); });
  const jend = e => { if (e.pointerId !== jid) return; jid = null; st.joy.x = st.joy.y = 0; knob.style.transform = ''; };
  joy.addEventListener('pointerup', jend); joy.addEventListener('pointercancel', jend);
  const doJump = () => { if (st.onGround) { st.vy = 8.6; st.onGround = false; st.jumps++; api.SFX.boing(); } };
  jump.addEventListener('pointerdown', e => { e.preventDefault(); doJump(); });
  const keys = {}; const kd = e => { keys[e.key] = true; if (e.key === ' ') doJump(); }, ku = e => { keys[e.key] = false; };
  window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
  st.press = (x, y, ms) => new Promise(r => { st.joy.x = x; st.joy.y = y; setTimeout(() => { st.joy.x = st.joy.y = 0; r(); }, ms); }); // для тестов
  st.jump = doJump;
  st.coinList = () => coins.filter(c => !c.got).map(c => c.m.position.toArray());
  // ---------- физика по колонкам ----------
  const ground = (x, z) => { const i = Math.floor(x + N / 2), j = Math.floor(z + N / 2); return (i < 0 || j < 0 || i >= N || j >= N) ? -50 : H[i][j]; };
  const R = .28, groundAt = (x, z) => Math.max(ground(x - R, z - R), ground(x + R, z - R), ground(x - R, z + R), ground(x + R, z + R));
  const step = (nx, nz) => groundAt(nx, nz) <= st.pos.y + .45;
  function resize() { const r = host.getBoundingClientRect(); renderer.setSize(r.width, r.height, false); cv.style.width = r.width + 'px'; cv.style.height = r.height + 'px'; cam.aspect = r.width / Math.max(1, r.height); cam.updateProjectionMatrix(); }
  resize(); window.addEventListener('resize', resize);
  placeCoins(); api.say(api.t('arcade.walk.hint'), 3000);
  let raf = 0, last = performance.now(), on = true, t = 0;
  function frame(now) {
    if (!on) return; const dt = Math.min(.05, (now - last) / 1000); last = now; t += dt;
    let ix = st.joy.x + ((keys.ArrowRight || keys.d) ? 1 : 0) - ((keys.ArrowLeft || keys.a) ? 1 : 0), iz = st.joy.y + ((keys.ArrowDown || keys.s) ? 1 : 0) - ((keys.ArrowUp || keys.w) ? 1 : 0);
    const il = Math.hypot(ix, iz); if (il > 1) { ix /= il; iz /= il; }
    const sp = 4.6, mx = ix * sp * dt, mz = iz * sp * dt;
    if (il > .08) { st.face = Math.atan2(ix, iz); st.moved += Math.hypot(mx, mz); }
    if (step(st.pos.x + mx, st.pos.z)) st.pos.x += mx;
    if (step(st.pos.x, st.pos.z + mz)) st.pos.z += mz;
    st.vy -= 22 * dt; st.pos.y += st.vy * dt;
    const gr = groundAt(st.pos.x, st.pos.z);
    if (st.pos.y <= gr && st.vy <= 0) { if (gr - st.pos.y < .6) { st.pos.y = gr; st.vy = 0; st.onGround = true; } }
    else if (st.pos.y > gr + .05) st.onGround = false;
    if (st.pos.y < -8) { st.falls++; st.pos.set(wx(2), 3, wz(9)); st.vy = 0; api.say(api.t('arcade.walk.oops')); }
    hero.position.copy(st.pos); hero.rotation.y += (((st.face - hero.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 12);
    const sw = il > .08 && st.onGround ? Math.sin(t * 12) * .6 : 0;
    legL.rotation.x = sw; legR.rotation.x = -sw; armL.rotation.x = -sw * .8; armR.rotation.x = sw * .8; head.position.y = 1.75 + (st.onGround ? Math.abs(Math.sin(t * 12)) * .04 * (il > .08) : 0);
    shadow.position.set(st.pos.x, gr + .02, st.pos.z); shadow.scale.setScalar(Math.max(.4, 1 - (st.pos.y - gr) * .15));
    coins.forEach(c => { if (c.got) return; c.m.rotation.z += dt * 3; if (c.m.position.distanceTo(new THREE.Vector3(st.pos.x, st.pos.y + .9, st.pos.z)) < .95) { c.got = true; scene.remove(c.m); st.coins++; api.SFX.pop(); updHud(); if (st.coins === st.total) { api.SFX.chime(); api.say(api.t('arcade.walk.all'), 2600); st.round++; setTimeout(() => on && placeCoins(), 1200); } } });
    clouds.forEach((c, i) => { c.position.x += dt * (.4 + i * .05); if (c.position.x > 30) c.position.x = -30; });
    cam.position.lerp(new THREE.Vector3(st.pos.x, st.pos.y + 8.5, st.pos.z + 10.5), Math.min(1, dt * 4)); cam.lookAt(st.pos.x, st.pos.y + 1.2, st.pos.z);
    renderer.render(scene, cam); raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  return { st, stop() { on = false; cancelAnimationFrame(raf); window.removeEventListener('resize', resize); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); renderer.dispose(); try { renderer.forceContextLoss(); } catch (e) {} } };
}
function petColour(img) {
  return new Promise(res => {
    const go = () => { try { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); g.drawImage(img, 0, 0, 32, 32); const d = g.getImageData(8, 14, 16, 14).data; let r = 0, gg = 0, b = 0, n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++; } res(n ? `rgb(${r / n | 0},${gg / n | 0},${b / n | 0})` : '#C88E5A'); } catch (e) { res('#C88E5A'); } };
    if (!img) return res('#C88E5A'); if (img.complete && img.naturalWidth) go(); else { img.onload = go; img.onerror = () => res('#C88E5A'); }
  });
}
function faceTexture(THREE, img, pet) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  try {
    const e = pet && pet.eyes && pet.eyes.length === 2 ? pet.eyes : [{ x: .36, y: .33 }, { x: .62, y: .33 }];
    const d = Math.abs(e[1].x - e[0].x), cx = (e[0].x + e[1].x) / 2, cy = (e[0].y + e[1].y) / 2 + d * .35, s = d * 2.1;
    g.fillStyle = '#C88E5A'; g.fillRect(0, 0, 256, 256);
    const W = img.naturalWidth || 512; g.drawImage(img, (cx - s / 2) * W, (cy - s / 2) * W, s * W, s * W, 0, 0, 256, 256);
  } catch (x) {}
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}
