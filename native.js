/* v0.9.29: мост к нативной оболочке (Capacitor, приложения для App Store и Google Play).
   В браузере и PWA файл ничего не делает: CapNative.isNative = false, и все функции молча выходят.
   В приложении: адрес сервера, вибрация (Haptics), локальные уведомления вместо веб-пушей, экран не гаснет в играх,
   нативный диктофон для «Преврати меня!», кнопка «Назад» на Android, статус-бар и заставка. */
(function () {
  'use strict';
  var C = window.Capacitor;
  var isNative = !!(C && typeof C.isNativePlatform === 'function' && C.isNativePlatform());
  var platform = isNative && C.getPlatform ? C.getPlatform() : 'web';
  var cache = {};
  function P(name) {
    if (!isNative || !C.registerPlugin) return null;
    if (C.isPluginAvailable && !C.isPluginAvailable(name)) return null;
    return cache[name] || (cache[name] = C.registerPlugin(name));
  }
  window.CAPY_NATIVE = isNative;
  window.CAPY_PLATFORM = platform;
  if (isNative && !window.CAPY_API_BASE) window.CAPY_API_BASE = 'https://capybara-keeper-app.onrender.com'; // меняется в mobile/app.config.json
  var NOTE_BASE = 7100, NOTE_MAX = 12;

  /* --- нативный диктофон: объект с интерфейсом MediaRecorder (start/stop/state/ondataavailable/onstop) --- */
  function b64ToBlob(b64, type) {
    var bin = atob(b64), n = bin.length, u = new Uint8Array(n);
    for (var i = 0; i < n; i++) u[i] = bin.charCodeAt(i);
    return new Blob([u], { type: type });
  }
  function NativeRec() { this.state = 'inactive'; this.mimeType = 'audio/aac'; this.ondataavailable = null; this.onstop = null; this.onerror = null; this._p = null; }
  NativeRec.prototype.start = function () {
    var vr = P('VoiceRecorder'), self = this; this.state = 'recording';
    this._p = vr.startRecording().catch(function (e) { if (self.onerror) self.onerror({ error: e }); throw e; });
  };
  NativeRec.prototype.stop = function () {
    var vr = P('VoiceRecorder'), self = this; if (this.state === 'inactive') return; this.state = 'inactive';
    var done = function (blob) { try { if (self.ondataavailable) self.ondataavailable({ data: blob }); } finally { if (self.onstop) self.onstop(); } };
    (this._p || Promise.resolve()).then(function () { return vr.stopRecording(); })
      .then(function (r) { var v = (r && r.value) || {}; self.mimeType = String(v.mimeType || 'audio/aac').split(';')[0]; done(v.recordDataBase64 ? b64ToBlob(String(v.recordDataBase64).replace(/^data:[^,]*,/, ''), self.mimeType) : new Blob([], { type: self.mimeType })); })
      .catch(function (e) { if (self.onerror) self.onerror({ error: e }); done(new Blob([], { type: 'audio/aac' })); });
  };

  var N = window.CapNative = {
    isNative: isNative,
    platform: platform,
    has: function (name) { return !!P(name); },
    haptic: function (kind) {
      var h = P('Haptics');
      if (!h) { try { if (navigator.vibrate) navigator.vibrate(kind === 'heavy' ? 30 : 12); } catch (e) {} return; }
      try {
        if (kind === 'success' || kind === 'warning' || kind === 'error') h.notification({ type: kind.toUpperCase() });
        else h.impact({ style: kind === 'heavy' ? 'HEAVY' : kind === 'medium' ? 'MEDIUM' : 'LIGHT' });
      } catch (e) {}
    },
    keepAwake: function (on) {
      var k = P('KeepAwake'); if (!k || N._awake === !!on) return; N._awake = !!on;
      try { (on ? k.keepAwake() : k.allowSleep()).catch(function () {}); } catch (e) {}
    },
    /* уведомления: 'on' | 'off' | 'denied' | 'unsupported'; ask=true — показать системный вопрос (только из нажатия) */
    notifyPermission: function (ask) {
      var ln = P('LocalNotifications'); if (!ln) return Promise.resolve('unsupported');
      return ln.checkPermissions().then(function (s) {
        if (s.display === 'granted') return 'on';
        if (s.display === 'denied') return 'denied';
        if (!ask) return 'off';
        return ln.requestPermissions().then(function (r) { return r.display === 'granted' ? 'on' : 'denied'; });
      }).catch(function () { return 'unsupported'; });
    },
    /* items: [{ at: ms, title, body }] — заменяет все ранее запланированные уведомления приложения */
    schedule: function (items) {
      var ln = P('LocalNotifications'); if (!ln) return Promise.resolve(false);
      var now = Date.now();
      var list = (items || []).filter(function (x) { return x && x.at > now + 500 && x.title; }).slice(0, NOTE_MAX).map(function (x, i) {
        return { id: NOTE_BASE + i, title: String(x.title).slice(0, 120), body: String(x.body || '').slice(0, 240), schedule: { at: new Date(x.at), allowWhileIdle: true }, extra: { kind: x.kind || '' } };
      });
      return N.cancelAll().then(function () { return list.length ? ln.schedule({ notifications: list }) : null; }).then(function () { return true; }).catch(function () { return false; });
    },
    cancelAll: function () {
      var ln = P('LocalNotifications'); if (!ln) return Promise.resolve();
      var ids = []; for (var i = 0; i < NOTE_MAX; i++) ids.push({ id: NOTE_BASE + i });
      return ln.cancel({ notifications: ids }).catch(function () {});
    },
    mic: {
      available: function () { return !!P('VoiceRecorder'); },
      /* разрешение на микрофон: true | false */
      ready: function () {
        var vr = P('VoiceRecorder'); if (!vr) return Promise.resolve(false);
        return vr.hasAudioRecordingPermission().then(function (r) { return r && r.value ? true : vr.requestAudioRecordingPermission().then(function (q) { return !!(q && q.value); }); }).catch(function () { return false; });
      },
      recorder: function () { return new NativeRec(); },
    },
    /* экран приложения сменился: экран не гаснет в играх и во время рисования образа */
    onScreen: function (id) { N.keepAwake(id === 'scr-game' || id === 'scr-makeover' || id === 'scr-play'); },
  };

  if (!isNative) return;
  document.documentElement.classList.add('native', 'native-' + platform);
  var sb = P('StatusBar');
  if (sb) { try { sb.setStyle({ style: 'LIGHT' }).catch(function () {}); if (platform === 'android') sb.setBackgroundColor({ color: '#FAFBFC' }).catch(function () {}); } catch (e) {} }
  window.addEventListener('load', function () { var sp = P('SplashScreen'); if (sp) setTimeout(function () { sp.hide().catch(function () {}); }, 300); });
  var app = P('App');
  if (app && platform === 'android') {
    app.addListener('backButton', function () {
      var modal = document.querySelector('.modal:not(.hidden) [id$="-cancel"], .modal:not(.hidden) [data-close]');
      if (modal) { modal.click(); return; }
      var scr = document.querySelector('.screen.active');
      var back = scr && scr.querySelector('[data-back], #btn-game-back, #btn-arc-back, .topbar .icon-btn');
      if (scr && scr.id !== 'scr-home' && back) back.click(); else app.minimizeApp().catch(function () {});
    });
  }
})();
