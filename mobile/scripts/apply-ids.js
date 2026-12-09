/* Переносит bundle id, имя и версию из app.config.json в проект Xcode (Android читает app.config.json сам при сборке).
   Запуск: node scripts/apply-ids.js  (после правки app.config.json) */
const fs = require('fs'), path = require('path');
const cfg = require('../app.config.json');
const pbx = path.join(__dirname, '..', 'ios', 'App', 'App.xcodeproj', 'project.pbxproj');
let s = fs.readFileSync(pbx, 'utf8');
s = s.replace(/PRODUCT_BUNDLE_IDENTIFIER = [^;]+;/g, 'PRODUCT_BUNDLE_IDENTIFIER = ' + cfg.appId + ';')
     .replace(/MARKETING_VERSION = [^;]+;/g, 'MARKETING_VERSION = ' + cfg.versionName + ';')
     .replace(/CURRENT_PROJECT_VERSION = [^;]+;/g, 'CURRENT_PROJECT_VERSION = ' + cfg.versionCode + ';');
fs.writeFileSync(pbx, s);
const strings = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'res', 'values', 'strings.xml');
let x = fs.readFileSync(strings, 'utf8');
x = x.replace(/<string name="app_name">[^<]*<\/string>/, '<string name="app_name">' + cfg.appName + '</string>')
     .replace(/<string name="title_activity_main">[^<]*<\/string>/, '<string name="title_activity_main">' + cfg.appName + '</string>')
     .replace(/<string name="package_name">[^<]*<\/string>/, '<string name="package_name">' + cfg.appId + '</string>')
     .replace(/<string name="custom_url_scheme">[^<]*<\/string>/, '<string name="custom_url_scheme">' + cfg.appId + '</string>');
fs.writeFileSync(strings, x);
console.log('ids applied:', cfg.appId, cfg.versionName, '(' + cfg.versionCode + ')');
