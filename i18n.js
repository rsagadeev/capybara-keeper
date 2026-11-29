/* Мини-i18n. t('a.b', {name}) — строка с подстановкой; tv('a.b') — сырое значение (массив/объект).
   Новый язык: файл locales/xx.js + строка в LANGS + <script> в index.html + путь в sw.js */
'use strict';
const LANGS = ['ru', 'en'];
const I18N = { lang: 'ru' };
function detectLang() { const n = (navigator.language || 'en').toLowerCase(); return n.startsWith('ru') ? 'ru' : 'en'; }
function tv(key, lang = I18N.lang) {
  const get = l => key.split('.').reduce((o, k) => (o == null ? undefined : o[k]), window.LOCALES[l]);
  let v = get(lang); if (v === undefined) v = get('en'); if (v === undefined) v = get('ru');
  return v;
}
function fmt(s, vars) { return String(s).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? vars[k] : m)); }
function t(key, vars) { const v = tv(key); return v === undefined ? key : fmt(v, vars); }
function applyI18n(root = document) {
  document.documentElement.lang = I18N.lang;
  document.title = t('meta.title');
  root.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-ph]').forEach(el => { el.placeholder = t(el.dataset.i18nPh); });
  root.querySelectorAll('[data-i18n-aria]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
}
