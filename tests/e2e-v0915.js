/* v0.9.15: в форме награды можно загрузить своё фото.
 *   TEST_LANG=ru BASE_URL=http://localhost:8765/ node tests/e2e-v0915.js */
const { chromium } = require('playwright-core');
const fs = require('fs');
const { execSync } = require('child_process');
const LANG = process.env.TEST_LANG || 'ru', ROOT = process.env.BASE_URL || 'http://localhost:8765/', PFX = LANG + '-';
const OUT = process.env.OUT_DIR || '/workspace/capybara-pet/screenshots-review/v0915/';
const SHOTS = process.env.SHOTS !== '0';
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });
const PHOTO = '/tmp/capy-reward-photo.jpg';
execSync(`python3 - << 'PY'
from PIL import Image, ImageDraw
im = Image.new('RGB', (400, 300), (247, 154, 90))
d = ImageDraw.Draw(im)
d.rectangle((0, 0, 70, 300), fill=(56, 140, 214))
d.ellipse((130, 40, 290, 260), fill=(255, 224, 90), outline=(255, 255, 255), width=8)
d.polygon([(200, 70), (250, 200), (150, 200)], fill=(255, 120, 70))
im.save('${PHOTO}', 'JPEG', quality=90)
PY`)
let fails = 0; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) { fails++; process.exitCode = 1; } };

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, locale: LANG === 'ru' ? 'ru-RU' : 'en-US', serviceWorkers: 'block' });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebGL/.test(m.text())) errs.push(m.text()); });
  const shot = async n => { if (!SHOTS) return; const f = OUT + PFX + n + '.png'; await p.screenshot({ path: f }); console.log('shot', f); };
  const hold = async (sel, ms = 2200) => { const bb = await p.locator(sel).boundingBox(); await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await sleep(ms); await p.mouse.up(); await sleep(250); };
  const unlock = async () => { await sleep(200); await hold('#gate-hold'); };

  await p.goto(ROOT + '?hold=300'); await p.waitForSelector('#scr-welcome.active', { timeout: 20000 });
  await p.click('#btn-welcome-next'); await p.click('#btn-how-start'); await p.click('#btn-demo'); await p.waitForSelector('#scr-name.active'); await p.fill('#pet-name', LANG === 'ru' ? 'Мандаринка' : 'Capy'); await p.click('#btn-name-next');
  await p.waitForSelector('#scr-setup.active'); await p.click('#btn-setup-next'); await p.click('#btn-whom-next'); await p.waitForSelector('#scr-notify.active'); await p.click('#btn-notify-next');
  await p.waitForSelector('#scr-home.active'); await sleep(200);
  if (await p.locator('#how-modal').isVisible()) { await p.click('#btn-how-ok'); await sleep(100); }

  await p.evaluate(() => { S.stars = 12; save(); show('scr-jar'); });
  await p.waitForSelector('#scr-jar.active');
  await sleep(200);
  await p.click('#btn-add-reward');
  await unlock();
  await p.waitForSelector('#reward-form:not(.hidden)', { timeout: 5000 });
  const photoBtn = await p.textContent('#reward-form-photo-btn');
  check(/📷/.test(photoBtn) && /Фото|Photo/.test(photoBtn), 'кнопка «📷 Фото» на форме: ' + photoBtn.replace(/\s+/g, ' ').trim());
  check(!(await p.locator('#reward-form-file').getAttribute('capture')), 'у файла нет capture — на iPhone будет и камера, и галерея');
  check((await p.locator('#reward-form-file').getAttribute('accept')) === 'image/*', 'accept=image/*');
  check(!(await p.locator('#reward-form-preview img').count()), 'пока в превью эмоджи, не фото');
  check(!(await p.locator('#reward-form-clear-photo').isVisible()), '«Убрать фото» скрыто');
  await shot('01-form-photo-btn');

  await p.setInputFiles('#reward-form-file', PHOTO);
  await p.waitForSelector('#reward-form-preview img', { timeout: 5000 });
  await sleep(200);
  const src = await p.getAttribute('#reward-form-preview img', 'src');
  check(src && src.startsWith('data:image/jpeg'), 'превью — сжатый JPEG dataURL');
  check(src.length < 140000, 'фото сжато (длина ' + src.length + ')');
  check(await p.locator('#reward-form-clear-photo').isVisible(), 'появилось «Убрать фото»');
  const dim = await p.locator('#reward-form-preview img').evaluate(el => ({ w: el.naturalWidth, h: el.naturalHeight, fit: getComputedStyle(el).objectFit }));
  check(dim.w === 256 && dim.h === 256, 'квадрат 256×256 (факт ' + dim.w + '×' + dim.h + ')');
  check(dim.fit === 'cover', 'object-fit cover в превью');
  await shot('02-form-photo-preview');

  await p.fill('#reward-form-name', LANG === 'ru' ? 'Мороженое' : 'Ice cream');
  await p.evaluate(() => { document.querySelector('#reward-form-cost').value = 1; });
  await p.click('#reward-form-save');
  await sleep(300);
  check(!(await p.locator('#reward-form').isVisible()), 'форма закрылась после сохранения');
  const stored = await p.evaluate(() => {
    const r = (S.rewards || []).find(x => x.photo);
    return r && { title: r.title, cost: r.cost, photo: r.photo && r.photo.slice(0, 22), len: r.photo.length, hasJpeg: /^data:image\/jpeg/.test(r.photo) };
  });
  check(!!stored && stored.hasJpeg && stored.cost === 1, 'награда с фото сохранена в localStorage');
  const cardImg = p.locator('#rewards-list .reward-ico.has-photo img').first();
  check(await cardImg.count(), 'на карточке фото в круглом значке');
  const cardFit = await cardImg.evaluate(el => getComputedStyle(el).objectFit);
  check(cardFit === 'cover', 'на карточке object-fit cover');
  await p.locator('#rewards-list .reward-ico.has-photo').first().scrollIntoViewIfNeeded();
  await sleep(150);
  await shot('03-list-photo');

  // правка: фото на месте, эмоджи убирает фото
  await p.locator('#rewards-list .reward').filter({ has: p.locator('.reward-ico.has-photo') }).locator('.reward-pencil').click();
  await unlock();
  await p.waitForSelector('#reward-form:not(.hidden)');
  check(await p.locator('#reward-form-preview img').count(), 'при правке фото снова в превью');
  await p.locator('#reward-form-chips button').filter({ hasText: '🍦' }).click();
  await sleep(100);
  check(!(await p.locator('#reward-form-preview img').count()), 'эмоджи убирает фото из превью');
  check(/🍦/.test(await p.textContent('#reward-form-preview')), 'превью показывает выбранный эмоджи');
  await p.click('#reward-form-cancel');

  check(errs.length === 0, 'нет JS ошибок' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? ('\nFAILED ' + fails) : '\nALL PASS');
})().catch(e => { console.error(e); process.exit(1); });
