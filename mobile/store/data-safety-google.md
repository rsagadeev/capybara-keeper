# Google Play Console → App content → Data safety — answers for v0.9.29

**Does your app collect or share any of the required user data types?** → **Yes**
**Is all of the user data collected by your app encrypted in transit?** → **Yes** (HTTPS only)
**Do you provide a way for users to request that their data is deleted?** → **Yes** — in app: Settings → "Reset all data" (deletes the server subscription, leaderboard entry and active session); or by e‑mail to the contact address in the privacy policy.
**Has your app been independently validated (MASA)?** → No.

"Shared" = transferred to a third party. Transfers to a **service provider** acting on our behalf (OpenAI for speech‑to‑text, image generation, moderation; Render for hosting) are **not** "sharing" under Google's definitions — so Shared = No everywhere.

| Category → type | Collected | Shared | Ephemeral processing? | Required / optional | Purpose |
|---|---|---|---|---|---|
| Audio → Voice or sound recordings | Yes | No | **Yes** (not stored) | Optional (feature "Transform me" / voice) | App functionality |
| Photos and videos → Photos | Yes | No | **Yes** (memory ≤10 min) | Optional | App functionality |
| Personal info → Name | Yes | No | No | Optional (only when the leaderboard is turned on) | App functionality |
| App activity → In‑app search history / Other user‑generated content | Yes (the spoken description text) | No | Yes | Optional | App functionality |
| App activity → Other actions (game scores) | Yes | No | No | Optional (leaderboard) | App functionality |
| Device or other IDs | Yes (random install ID, not Advertising ID) | No | No | Required (timer reminders) | App functionality |
| Location → Approximate location | Yes (country from network, leaderboard flag) | No | No | Optional | App functionality |
| App info and performance (crash logs, diagnostics) | No | – | – | – | – |
| Financial, Health, Messages, Contacts, Calendar, Files, Web browsing, Precise location, E‑mail, Phone, Advertising ID | No | – | – | – | – |

Other Play declarations:
- **Ads:** No ads. **Advertising ID:** "No" (permission `com.google.android.gms.permission.AD_ID` is removed in the manifest).
- **Government app / Financial features / Health:** No.
- **Families policy:** target audience includes children → privacy policy URL required (done), no ad SDKs (done), no precise location (done), camera/mic only on user action (done).
- **Foreground service / exact alarms:** none declared (`SCHEDULE_EXACT_ALARM` removed; reminders are inexact local notifications).
- **Photo & video permissions:** the app uses the system photo picker / camera intent; no `READ_MEDIA_IMAGES`.
