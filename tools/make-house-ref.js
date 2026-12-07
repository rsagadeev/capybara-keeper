/* v0.9.25: рисует эталон «стандартный домик» для нейросети: 1024×1024, прозрачный фон, дверной проём залит чистым #FF00FF.
   Нейросеть берёт его как образец композиции; приложение потом находит пурпурный проём по цвету и ставит туда игрушку.
   Запуск: NODE_PATH=/tmp/pwtest/node_modules node tools/make-house-ref.js → server/house-ref.png */
const { chromium } = require('playwright-core'); const fs = require('fs'), path = require('path');
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 300" width="936" height="780">
  <rect x="248" y="34" width="26" height="52" rx="6" fill="#E2B8A5"/>
  <path d="M28 128 L168 22 Q180 13 192 22 L332 128 Q340 136 330 140 L30 140 Q20 136 28 128Z" fill="#EDC3B0"/>
  <path d="M44 132 L180 30 L316 132" fill="none" stroke="#F6D9CC" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" opacity=".8"/>
  <rect x="52" y="128" width="256" height="158" rx="26" fill="#FBF1E7"/>
  <path d="M96 286 V196 a84 84 0 0 1 168 0 V286 Z" fill="#EADBCB"/>
  <path d="M110 286 V200 a70 70 0 0 1 140 0 V286 Z" fill="#FF00FF"/>
  <circle cx="282" cy="166" r="15" fill="#E7EEF7"/><path d="M286 158a9 9 0 1 0 4 13 7 7 0 1 1-4-13z" fill="#C7D3E6"/>
  <g fill="#F2B84B"><circle cx="76" cy="164" r="3"/><circle cx="92" cy="152" r="2.200"/></g>
</svg>`;
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: 1 });
  await p.setContent('<html><body style="margin:0;background:transparent"><div style="position:absolute;left:44px;top:150px">' + SVG + '</div></body></html>');
  await p.screenshot({ path: path.join(__dirname, '..', 'server', 'house-ref.png'), omitBackground: true });
  await b.close();
  console.log('ok');
})();
