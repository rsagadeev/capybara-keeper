# Kids‑safety review (v0.9.29)

Rules checked: Apple App Review 1.3 (Kids Category) and 5.1.4 (Kids), COPPA (US), GDPR Art. 8 / "GDPR‑K" (EU, consent age 13–16 by country), UK Age Appropriate Design Code, Google Play Families policy.

## Fixed in this version
| Area | What was done |
|---|---|
| Parental gate | In the store app every grown‑up area (parent settings, "for grown‑ups" buttons in play/reminder/arcade, settings gate) asks a multiplication question (e.g. 6 × 7) instead of a long press. On the web you can try it with `?pgate=1`. |
| AI consent | Before the first "Transform me" / house redesign, a parent must pass the gate and agree that the photo/voice are sent to an AI service. Stored once on the device; reset by "Reset all data". |
| Moderation | Voice transcripts and text already went through a blocklist + OpenAI omni‑moderation (free) + planner refusal; generated images were already moderated. **New:** the toy photo for "restyle" is moderated before generation and the result after it; flagged → kind "can't draw that" message, no picture. |
| Leaderboard | Off by default in the store app (parent can turn it on). Name field is meant for a first name or nickname; names already go through the blocklist. The web version is unchanged. |
| External links | YouTube / Roblox shortcut chips are hidden in the store app. Privacy / terms links open only after the parental gate. |
| Ads / tracking | None. Android `AD_ID` permission and `SCHEDULE_EXACT_ALARM` removed; no analytics or crash SDKs; iOS privacy manifest says no tracking. |
| Backups | Android `allowBackup=false` so the child's data is not copied to cloud backups. |
| Data deletion | "Reset all data" deletes the server push subscription, the leaderboard entry and the running session. |
| Policies | `/privacy` and `/terms` in RU/EN, written for a family app (COPPA, GDPR‑K, Apple, Google Families). |

## Remaining risks (need a decision by Ren)
1. **OpenAI is a third party (biggest risk).** Apple 1.3/5.1.4 says Kids‑Category apps must not send personal data to third parties; a child's voice and photos are personal data. → **Recommendation: do *not* choose the Kids Category.** List under Education/Lifestyle for parents, keep the parental gate and AI consent. If the Kids Category is wanted later: ask OpenAI for Zero Data Retention, or switch off "Transform me" in the store build.
2. **COPPA audio exception** needs the recording to be deleted immediately after use. We don't store it, but OpenAI's API may keep inputs up to 30 days for abuse monitoring unless ZDR is granted. The privacy policy has a yellow placeholder "CONFIRM OpenAI retention / ZDR".
3. **Consent is not "verifiable"** in the COPPA sense (a math question is a gate, not verification). That is fine outside the Kids Category if the app is positioned as used by the parent *with* the child, but it is a legal grey zone in the US — get a lawyer's look before a US launch, or turn off "Transform me" for US users.
4. **Photos may show faces.** The toy photo is moderated but faces are not blurred. Add a hint "photograph only the toy" (exists in the UI) and consider a face check later.
5. **Placeholders** in `legal/make.py`: legal entity, postal address, contact e‑mail, region, governing law, OpenAI retention. The stores reject a policy without a real contact.
6. **Server sleeps on the Render Free plan** (first request after idle takes ~30–60 s). App reviewers may see a "broken" app → move to a paid instance (~$7/month) before submitting. *Not changed — needs Ren's decision.*
7. **Reminders on Android are inexact** (can be a few minutes late on some phones in battery saver). The in‑app timer is exact while the app is open.
8. **Voice recorder plugin** (`@independo/capacitor-voice-recorder` 8.x) is officially for Capacitor 8; it builds with 9 but needs a real‑device test on iPhone and Android.
9. **Name availability:** "Capybara" alone is almost certainly taken; pick e.g. "Capybara: Screen Time Buddy".
10. **Icon art** is upscaled from a 512 px picture; a 1024 px original would look sharper in the store.
11. **iPhone only** (iPad off) — fine, but means no iPad screenshots are needed and the app won't be listed for iPad.
