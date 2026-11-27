# Garmin Connect Developer Program: application text (draft)

You submit this yourself at **developer.garmin.com → Garmin Connect Developer Program → Request access**. Fill in the bracketed items first.

Garmin expects a business applicant, a public website and a public privacy policy. Approval is at Garmin's discretion and can take several weeks.

## Before you apply
1. Have a public privacy policy URL (Phase 6 hosts one for the app).
2. Have a website or landing page for TerraPace. A simple GitHub Pages page is enough to start.
3. Decide the applicant name: your legal name or business name.
4. Contact email: terrapaceapp@gmail.com (check it regularly).

---

## Company / developer
- **Name:** [your legal or business name]
- **Website:** [https://…]
- **Contact:** terrapaceapp@gmail.com
- **Country:** [country]
- **App:** TerraPace, an Android app on Google Play (iOS planned)

## What TerraPace does
TerraPace is a race-pacing app for road and trail runners. A runner enters a race distance and goal time and imports the course as a GPX file. TerraPace then produces a per-kilometre or per-mile pace plan adjusted for hills, heat, altitude and trail surface, and shows the reason for each adjustment. Runners use the plan during the race with live GPS on their phone.

Version 1 is free, works offline, and stores everything on the user's phone. It has no accounts and no server. Today, runners move plans to Garmin devices by exporting a GPX or FIT course file and importing it into Garmin Connect by hand.

## Why we're applying
We want to replace the manual export/import with a direct, user-authorised connection:

1. **Send courses and pace plans to Garmin Connect.** After the user connects their account, TerraPace would publish the planned course, with timing that follows the pace plan and split markers, and optionally a structured pace-target workout. It then appears in Garmin Connect and syncs to the watch.
2. **Read completed runs** (optional, after the race). TerraPace would compare the actual splits with the plan and show where the runner gained or lost time.

## Data we would access, and why
| Data | Purpose | Retention |
|---|---|---|
| Permission to create courses / workouts in the user's account | Deliver the user's own pace plan to their watch | We store no Garmin data for this |
| Completed running activities: start time, distance, duration, laps/splits, GPS track, elevation, and heart rate if present | Plan-vs-actual comparison for runs the user chooses | Processed to show the comparison; kept on the user's device unless they enable backup in a later version; deleted when they disconnect or delete their data |

We would **not** request sleep, stress, body composition, women's health, or other wellness data. We only request what the two features above need.

## Privacy and security
- **Authorisation:** OAuth, started by the user. The user can disconnect at any time in the app or in Garmin Connect, and disconnecting deletes the stored tokens.
- **Data use:** Garmin data is used only to provide the features above, to that user. It is never sold, never used for advertising, and never shared with third parties.
- **Storage:** tokens are stored in the platform's secure storage (Android Keystore / iOS Keychain). Any server component would encrypt data in transit (TLS) and at rest.
- **Deletion:** users can delete all their data from inside the app.
- **Privacy policy:** [URL]. It will be updated to describe the Garmin connection before the feature ships.
- **Attribution:** we will follow Garmin's brand and attribution guidelines, and the app will say TerraPace is not affiliated with Garmin.

## Timeline
- v1 (now): offline app with manual GPX/FIT course export.
- v1.1 (after approval): "Connect Garmin" with course and workout publishing, then optional activity import.

## Expected users
[Estimate, e.g. "We expect up to N users in the first year". Be honest; small numbers are fine.]
