# Google Play Console: answers for the "App content" forms

These match what the app actually does (v1: offline, no account, no network). If a feature changes, update these first.

## Privacy policy
URL of the hosted page (see the submission guide, step 3).

## Ads
**No, my app does not contain ads.**

## App access
**All functionality is available without any special access.** (No login.)

## Content rating (IARC questionnaire)
- Category: **All other app types** (a fitness/utility app, not a game, not social).
- Violence, fear, sexuality, language, controlled substances, gambling: **No** to all.
- Users can interact or exchange content: **No.**
- Shares the user's current physical location with other users: **No.**
- Allows purchase of digital goods: **No.**
- Unrestricted web access: **No.**

Expected result: **Everyone / PEGI 3 / USK 0.**

## Target audience and content
- Target age groups: **18 and over** (simplest; avoids the Families policy). 13–17 is also defensible, but adds Families requirements.
- Appeals to children: **No.**

## News app
**No.**

## COVID-19 contact tracing / status
**No.**

## Data safety
**Does your app collect or share any of the required user data types?** → **No.**

Why this is accurate under Google's definitions:
- **Location** is used only on the device during a run and is never sent off the device. Google's guidance: data processed only on-device, never transmitted, is not "collected".
- **Files** (GPX) are read on the device; a simplified route is stored locally only.
- There's no analytics SDK, crash reporter, ads SDK or server, so nothing is transmitted.
- Exported course files are shared by the user via the system share sheet to destinations they choose. That's user-initiated sharing, not app collection.

Follow-up questions if shown:
- Is all user data encrypted in transit? → **Not applicable** (no data transmitted). If forced to answer: Yes.
- Do you provide a way for users to request data deletion? → **Yes**: in-app "Settings → Delete all data", or uninstall.

> If you later add crash reporting, analytics, accounts or Garmin sync, these answers must change **before** that release.

## Health apps declaration
- Choose **Activity and fitness** (or the closest "fitness / training" option).
- The app is **not** a medical device and makes no medical claims; the disclaimer is shown on first launch and in Settings.
- It does not use Health Connect in v1.

## Government apps / Financial features
**No.**

## Permissions
Final manifest, verified with a local `expo prebuild` on 2026-11-16:
- `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`: **foreground only**, used during a run. No background-location declaration is needed: background location is explicitly removed in `app.json`.
- `INTERNET`: standard React Native permission. The v1 app sends no data.
- `VIBRATE`: standard, harmless.
- **Removed:** background location, microphone, storage read/write, "draw over other apps". Files are opened and shared through Android's system picker and share sheet, which need no storage permission.
- No camera, contacts, SMS or phone permissions.

## Store listing: "Contains ads", "In-app purchases"
**No** / **No.**
