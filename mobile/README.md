# Capybara — mobile app (iOS + Android, Capacitor 9)

The store app wraps the same web app as https://capybara-keeper-app.onrender.com. The web files are bundled inside the app; only the API (voice, AI pictures, reminders server, leaderboard) goes to the server.

```
mobile/
  app.config.json      ← app id, name, version, server URL (edit here)
  capacitor.config.js  ← reads app.config.json
  scripts/prepare-web.js  build web → www/ (+capacitor.js, API base, no service worker)
  scripts/apply-ids.js    copy id/version into Xcode project and Android strings
  scripts/make-resources.py  icon/splash source images from the capybara art
  resources/           icon + splash sources (then `npm run assets`)
  android/             Android Studio / Gradle project
  ios/                 Xcode project (SPM, no CocoaPods)
  store/               store texts, privacy answers, kids‑safety review, screenshots
  android-out/         built APK/AAB (not in git)
```

## Commands (from `mobile/`)
| Command | What it does |
|---|---|
| `npm ci` | install Capacitor and plugins |
| `npm run web` | build the web part into `www/` |
| `npm run sync` | web + copy into Android and iOS projects |
| `npm run assets` | regenerate icons and splash from `resources/` |
| `npm run android:debug` | debug APK → `android/app/build/outputs/apk/debug/` |
| `npm run android:release` | release AAB + APK (signed if `android/keystore.properties` exists, else unsigned) |
| `node store/make-screenshots.js` | store screenshots (needs the app server running locally, `BASE_URL=http://localhost:8880/`) |

Android build on this box: `JAVA_HOME=/usr/lib/jvm/java-21-openjdk-amd64 ANDROID_HOME=/workspace/android-sdk`.

## Changing the app id / name / version
Edit `app.config.json` (`appId`, `appName`, `versionName`, `versionCode`), then `node scripts/apply-ids.js && npx cap sync`. The id must match the App Store Connect app and the Play Console package **before the first upload** — it cannot be changed afterwards.

## Android signing (Google Play)
1. Create an upload key once: `keytool -genkeypair -v -keystore capybara-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000`. **Keep the file and passwords safe** (losing it means asking Google to reset the upload key).
2. Local build: create `android/keystore.properties` (git‑ignored):
   ```
   storeFile=/full/path/capybara-upload.jks
   storePassword=…
   keyAlias=upload
   keyPassword=…
   ```
3. In Play Console use **Play App Signing** (default) — Google holds the app signing key, you upload with the upload key.

## iOS
No Mac needed if you use **Codemagic** (`../codemagic.yaml`). With a Mac: `npm ci && npm run sync && npx cap open ios`, set your Team in Signing & Capabilities, Product → Archive → Distribute.

## Codemagic — what Ren must add (one time)
Connect the GitHub repo `rsagadeev/capybara-keeper` in Codemagic, then:
1. **Teams → Integrations → Developer Portal / App Store Connect**: add an App Store Connect API key (App Store Connect → Users and Access → Integrations → Keys, role *App Manager*): **Issuer ID**, **Key ID**, the **.p8 file**. Name the integration **`capybara_asc`**.
2. **Code signing identities → iOS certificates**: generate (or upload) an *Apple Distribution* certificate; **iOS provisioning profiles**: fetch/create an *App Store* profile for `com.capybarakeeper.app`. (First register the bundle id in developer.apple.com → Identifiers, and create the app in App Store Connect.)
3. In `codemagic.yaml` replace `APP_STORE_APPLE_ID: "0000000000"` with the app's Apple ID (App Store Connect → App Information).
4. **Code signing identities → Android keystores**: upload the upload `.jks` with its passwords and alias, reference name **`capybara_upload`**.
5. (Optional, for automatic upload to Play) **Environment variables → group `google_play`**: variable `GCLOUD_SERVICE_ACCOUNT_CREDENTIALS` (secret) = JSON key of a Google Cloud service account invited in Play Console with release rights. The very first AAB must be uploaded to Play by hand. Without this group, remove `- google_play` and the `publishing.google_play` block and take the AAB from the build artifacts.
6. Start workflow **iOS → TestFlight** / **Android → Google Play (internal)**.

## Before submitting
- Fill the placeholders in `../legal/make.py` (entity, address, e‑mail…), run `python3 legal/make.py`, deploy.
- Server on a non‑sleeping Render plan.
- Test on real phones: mic in "Transform me", reminders with the app closed, back button, notifications permission.
- Texts and answers: `store/listing.md`, `store/privacy-apple.md`, `store/data-safety-google.md`, `store/kids-safety-review.md`; screenshots in `store/screenshots/<lang>/<device>/`.
