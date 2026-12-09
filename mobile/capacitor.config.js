/* Capacitor: настройки берутся из app.config.json (bundle id, имя, адрес сервера) — поменять можно там в одном месте.
   После правки app.config.json запустите `npm run sync` (и `node scripts/apply-ids.js`, если менялся appId). */
const cfg = require('./app.config.json');
module.exports = {
  appId: cfg.appId,
  appName: cfg.appName,
  webDir: 'www',
  loggingBehavior: 'debug',
  backgroundColor: '#FAFBFC',
  android: { allowMixedContent: false, webContentsDebuggingEnabled: false },
  ios: { contentInset: 'never', limitsNavigationsToAppBoundDomains: false, scheme: 'Capybara' },
  plugins: {
    SplashScreen: { launchShowDuration: 1500, launchAutoHide: true, backgroundColor: '#FFF4E0', showSpinner: false, androidScaleType: 'CENTER_CROP', splashFullScreen: false, splashImmersive: false },
    StatusBar: { style: 'LIGHT', backgroundColor: '#FAFBFC', overlaysWebView: false },
    LocalNotifications: { smallIcon: 'ic_stat_capy', iconColor: '#E59A3A' },
  },
};
