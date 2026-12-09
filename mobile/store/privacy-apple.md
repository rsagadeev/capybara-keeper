# App Store Connect → App Privacy ("nutrition label") — answers for v0.9.29

Matches `mobile/ios/App/App/PrivacyInfo.xcprivacy`. Re-check if features change.

**Do you or your third‑party partners collect data from this app?** → **Yes**
**Tracking (ATT)?** → **No.** No data is used for tracking, no ads, no data brokers, no IDFA.

| Data type (Apple name) | Collected? | Linked to user? | Used for tracking? | Purpose | Why / where |
|---|---|---|---|---|---|
| Audio Data | Yes | No* | No | App Functionality | Child's voice description in "Transform me" / voice commands is sent to the server and OpenAI for speech‑to‑text; not stored by us |
| Photos or Videos | Yes | No* | No | App Functionality | Optional toy photo for "Transform me"/restyle; kept in server memory ≤10 min, processed by OpenAI |
| Other User Content | Yes | No* | No | App Functionality | Text of the description (transcript) that is moderated and used to draw the picture |
| Name | Yes | Yes | No | App Functionality | Only if a parent turns on the world leaderboard: first name / nickname shown next to the score |
| Gameplay Content | Yes | Yes | No | App Functionality | Leaderboard scores (only when enabled) |
| Device ID | Yes | Yes | No | App Functionality | Random app‑generated install ID (not IDFA/IDFV) used for the session timer reminders, leaderboard entry and "Reset all data" |
| Coarse Location | Yes | Yes | No | App Functionality | Country flag next to a leaderboard entry, derived from the network (no GPS), only when the leaderboard is on |
| Diagnostics (Crash / Performance / Other) | **No** | – | – | – | No analytics or crash SDKs. (Server request logs ≤30 days are operational logs, not "collected data" in Apple's sense — keep the privacy policy wording.) |
| Contact info, Health, Financial, Location (precise), Contacts, Browsing/Search history, Purchases, Identifiers (User ID), Sensitive info | No | – | – | – | – |

\* If you prefer the stricter reading, mark Audio / Photos / Other User Content as "Linked" too — the request carries the install ID. Either way none is used for tracking.

**Privacy Policy URL:** https://capybara-keeper-app.onrender.com/privacy
**User Privacy Choices URL (optional):** https://capybara-keeper-app.onrender.com/privacy#choices (or leave empty)

**Required‑reason APIs** declared in PrivacyInfo.xcprivacy: UserDefaults (CA92.1), File timestamp (C617.1). Capacitor's own privacy manifest covers the framework.
