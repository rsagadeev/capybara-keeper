/* Встроенные SVG-иконки (работают офлайн). <i data-icon="apple"></i> → svg. Контурные берут цвет из currentColor. */
'use strict';
const _s = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;
const ICON = {
  apple: _s('<path d="M12 7.4C10 6 5.8 6.600 5.800 11.200c0 4 2.600 8.300 6.200 8.300s6.200-4.300 6.200-8.300C18.200 6.600 14 6 12 7.400z"/><path d="M12 7.400c0-2 1-3.600 3-4.400"/>'),
  shower: _s('<path d="M4 10a8 8 0 0 1 16 0z"/><path d="M12 2.200V2"/><path d="M7.500 13.500v2M12 13.500v3.500M16.500 13.500v2M9.800 19v2M14.200 19v2"/>'),
  ball: _s('<circle cx="12" cy="12" r="9"/><path d="M12 8.600l3.100 2.200-1.200 3.600h-3.800L8.900 10.800z"/><path d="M12 8.600V3.200M15.100 10.800l5-1.700M13.900 14.400l3 4.200M10.100 14.400l-3 4.200M8.900 10.800l-5-1.700"/>'),
  hat: _s('<path d="M5 17.500h14"/><path d="M7 17.500V8.500a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v9"/><path d="M7 13.500h10"/>'),
  lock: _s('<rect x="5" y="11" width="14" height="9.500" rx="3"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  sliders: _s('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
  gear: _s('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>'),
  book: _s('<path d="M5 5.500A2.500 2.500 0 0 1 7.500 3H18v15H7.500A2.500 2.500 0 0 0 5 20.500z"/><path d="M5 20.500A2.500 2.500 0 0 0 7.500 18H18v3H7.500"/>'),
  star: _s('<path d="M12 3.600l2.600 5.300 5.800.8-4.200 4.100 1 5.800L12 16.800l-5.200 2.800 1-5.800-4.200-4.100 5.800-.8z" fill="currentColor"/>'),
  back: _s('<path d="M15 5l-7 7 7 7"/>'),
  camera: _s('<path d="M4 8.500h3l1.500-2.500h7L17 8.500h3V19H4z"/><circle cx="12" cy="13.500" r="3.500"/>'),
  image: _s('<rect x="4" y="5" width="16" height="14" rx="3.500"/><circle cx="9" cy="10" r="1.500"/><path d="M4.500 17l4.500-4 3.500 3 3-2 4 3"/>'),
  phone: _s('<rect x="7" y="3" width="10" height="18" rx="3"/><path d="M11 17.500h2"/>'),
  drop: _s('<path d="M12 3.500s6 6.200 6 10.500a6 6 0 0 1-12 0c0-4.300 6-10.500 6-10.500z"/>'),
  pencil: _s('<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/>'),
  speaker: _s('<path d="M4 10v4h4l5 4V6l-5 4z"/><path d="M16.500 9a4 4 0 0 1 0 6"/>'),
  moon: _s('<path d="M20 14.500A8 8 0 1 1 9.500 4a6.500 6.500 0 0 0 10.500 10.500z"/>'),
  arrow: _s('<path d="M4 12h16M14 6l6 6-6 6"/>'),
  download: _s('<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>'),
  plus: _s('<path d="M12 5v14M5 12h14"/>'),
  mic: _s('<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0"/><path d="M12 18v3M9 21h6"/>'),
  wand: _s('<path d="M4.500 19.500L14 10"/><path d="M15.500 3.500l1 2.400 2.400 1-2.400 1-1 2.400-1-2.400-2.400-1 2.400-1z"/><path d="M19 13.500l.5 1.200 1.200.5-1.200.5-.5 1.200-.5-1.200-1.200-.5 1.200-.5z"/>'),
  sparkle: _s('<path d="M12 3l1.800 5.200L19 10l-5.200 1.800L12 17l-1.800-5.200L5 10l5.200-1.800z"/>'),
  undo: _s('<path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 0 12"/>'),
  reset: _s('<path d="M4 12a8 8 0 1 0 2.600-5.900L4 8.500"/><path d="M4 4v4.500h4.500"/>'),
  heart: _s('<path d="M12 20s-7.500-4.600-7.500-10A4.300 4.300 0 0 1 12 7.300 4.300 4.300 0 0 1 19.500 10c0 5.400-7.500 10-7.500 10z"/>'),
  trash: _s('<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>'),
  check: _s('<path d="M5 12.500l4.500 4.500L19 7.500"/>'),
};
/* Цветные плоские картинки еды и шапочек */
const _f = d => `<svg viewBox="0 0 48 48" aria-hidden="true">${d}</svg>`;
const FOOD = {
  apple: _f('<path d="M24 14c-5-3.500-14-1.500-14 10 0 9 6 18 14 18s14-9 14-18c0-11.500-9-13.500-14-10z" fill="#E9726C"/><path d="M24 14c0-4 2-7 5-8" stroke="#7A5A3A" stroke-width="2.500" fill="none" stroke-linecap="round"/><path d="M29 7c3-2 6-1 8 1-3 2-6 2-8-1z" fill="#8DBB78"/><ellipse cx="17" cy="23" rx="2.500" ry="4" fill="#fff" opacity=".35"/>'),
  carrot: _f('<path d="M32 14l6 6L15 41a2.200 2.200 0 0 1-3.200-3z" fill="#F4A259"/><path d="M32 14c-1-5 1-8 5-9 1 4-1 8-5 9zM38 20c5 1 8-1 9-5-4-1-8 1-9 5z" fill="#7FB069"/><path d="M22 24l4 4M18 30l3 3" stroke="#E08A3C" stroke-width="2" stroke-linecap="round"/>'),
  banana: _f('<path d="M9 13c1 15 12 25 31 21-2 5-9 9-17 8C10 41 3 28 9 13z" fill="#F6D365"/><path d="M9 13c1-2 3-2 4-1" stroke="#7A5A3A" stroke-width="3" stroke-linecap="round"/>'),
  melon: _f('<path d="M5 20h38a19 19 0 0 1-38 0z" fill="#E9726C"/><path d="M6 23a18 18 0 0 0 36 0" stroke="#7FB069" stroke-width="3.500" fill="none" stroke-linecap="round"/><ellipse cx="17" cy="27" rx="1.600" ry="2.500" fill="#4A3A33"/><ellipse cx="24" cy="31" rx="1.600" ry="2.500" fill="#4A3A33"/><ellipse cx="31" cy="27" rx="1.600" ry="2.500" fill="#4A3A33"/>'),
  leaf: _f('<path d="M9 39C6 22 19 8 41 8c0 21-12 33-32 31z" fill="#8DBB78"/><path d="M12 36L31 17" stroke="#fff" stroke-width="2" opacity=".6" stroke-linecap="round"/>'),
};
const HAT = {
  crown: _f('<path d="M6 36l-1-20 11 9 8-14 8 14 11-9-1 20z" fill="#F2C14E"/><rect x="6" y="36" width="36" height="4" rx="2" fill="#E0A82E"/><circle cx="24" cy="29" r="2.500" fill="#E9726C"/>'),
  top: _f('<rect x="3" y="34" width="42" height="6" rx="3" fill="#3B4654"/><path d="M11 34V10a2 2 0 0 1 2-2h22a2 2 0 0 1 2 2v24z" fill="#4A5666"/><rect x="11" y="27" width="26" height="5" fill="#E9726C"/>'),
  bow: _f('<path d="M24 28L7 16v24z" fill="#F29AB1"/><path d="M24 28l17-12v24z" fill="#F29AB1"/><circle cx="24" cy="28" r="5" fill="#E4789A"/>'),
  beanie: _f('<path d="M7 36c0-14 7-24 17-24s17 10 17 24z" fill="#7BA7C7"/><rect x="5" y="34" width="38" height="7" rx="3.500" fill="#5E8EB0"/><circle cx="24" cy="10" r="4" fill="#F4F6F8"/>'),
  flower: _f('<g fill="#F7B8C8"><circle cx="24" cy="12" r="7"/><circle cx="35" cy="21" r="7"/><circle cx="31" cy="35" r="7"/><circle cx="17" cy="35" r="7"/><circle cx="13" cy="21" r="7"/></g><circle cx="24" cy="25" r="6" fill="#F6D365"/>'),
  grad: _f('<path d="M24 8L3 19l21 11 21-11z" fill="#3B4654"/><path d="M12 25v9c0 3 6 6 12 6s12-3 12-6v-9l-12 6z" fill="#4A5666"/><path d="M42 20v14" stroke="#F2C14E" stroke-width="2.500" stroke-linecap="round"/>'),
};
const HAT_IDS = Object.keys(HAT), FOOD_IDS = Object.keys(FOOD);
function applyIcons(root = document) { root.querySelectorAll('[data-icon]').forEach(el => { if (!el.dataset.done) { el.innerHTML = ICON[el.dataset.icon] || ''; el.dataset.done = 1; } }); }
/* v0.4: иконки для сессий, уведомлений и установки на экран «Домой» */
Object.assign(ICON, {
  bell: _s('<path d="M6.500 16.500V11a5.500 5.500 0 0 1 11 0v5.500l1.500 1.500H5z"/><path d="M10 20.500a2.200 2.200 0 0 0 4 0"/>'),
  bellOff: _s('<path d="M6.500 16.500V11a5.500 5.500 0 0 1 8.300-4.700M17.500 11v5.500l1.500 1.500H5"/><path d="M10 20.500a2.200 2.200 0 0 0 4 0"/><path d="M4 4l16 16"/>'),
  share: _s('<path d="M12 3v12"/><path d="M8 7l4-4 4 4"/><path d="M7 11H6a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-1"/>'),
  addHome: _s('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.500v7M8.500 12h7"/>'),
  house: _s('<path d="M4 11l8-6.500 8 6.500"/><path d="M6.500 9.500V19a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1V9.500"/><path d="M10 20v-4.500a2 2 0 0 1 4 0V20"/>'),
  clock: _s('<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>'),
  chart: _s('<path d="M5 19V11M10 19V6M15 19v-5M20 19V9"/>'),
  gift: _s('<rect x="4" y="9" width="16" height="4" rx="1"/><path d="M5.500 13v6a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-6M12 9v11"/><path d="M12 9C10.500 5 7 5.500 7.500 7.500S12 9 12 9zM12 9c1.500-4 5-3.500 4.500-1.500S12 9 12 9z"/>'),
  mail: _s('<rect x="3.500" y="6" width="17" height="12.500" rx="2.500"/><path d="M4.500 7.500l7.500 6 7.500-6"/>'),
  play: _s('<path d="M8 5.500v13l10-6.500z"/>'),
  hand: _s('<path d="M8 11V7.5a1.5 1.5 0 0 1 3 0V11"/><path d="M11 10.5V6.5a1.5 1.5 0 0 1 3 0V11"/><path d="M14 11V8a1.5 1.5 0 0 1 3 0v5.5a5 5 0 0 1-5 5h-1.5A4.5 4.5 0 0 1 6 14v-2.5a1.5 1.5 0 0 1 3 0V11"/>'),
  x: _s('<path d="M6 6l12 12M18 6L6 18"/>'),
});
