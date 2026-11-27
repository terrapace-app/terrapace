# TerraPace

**Race splits that fit the course.** TerraPace turns a goal time into a split-by-split race plan, adjusted for hills, heat and humidity, altitude and trail surface. Every split says *why* it is faster or slower.

An offline Android app (Expo + React Native + TypeScript), with a pacing model built on published research.

- **Try it in your browser:** https://terrapace-app.github.io/try.html (the real app compiled for the web)
- **Website and case study:** https://terrapace-app.github.io

<p align="center">
  <img src="docs/media/demo.gif" width="280" alt="TerraPace demo: create a plan, import a GPX course, see adaptive splits with reasons, export for a watch">
</p>

| Adaptive splits | GPX course | Run mode | Export for Garmin |
|---|---|---|---|
| <img src="docs/media/splits.png" width="180" alt="Splits screen with an elevation chart and the reason for each split"> | <img src="docs/media/gpx.png" width="180" alt="Course screen with an imported GPX elevation profile"> | <img src="docs/media/run.png" width="180" alt="Run mode with the target pace and time ahead or behind plan"> | <img src="docs/media/export.png" width="180" alt="Export screen for GPX and FIT course files"> |

## What it does
- **Race plan:** 5K, 10K, half, marathon, a custom distance or a trail race; a goal time; kilometres or miles.
- **Course:** import a GPX file for elevation (GPS noise is smoothed), then add temperature, humidity, altitude and trail surface.
- **Adaptive splits:** per-km or per-mile targets that still add up to the goal time. Tap a split to see why, for example *"Climbing +27 m: +29 s/km"*. A flat-road mode instead predicts the finish time on a hilly course.
- **Saved plans:** list, edit, duplicate, delete.
- **Run mode:** live GPS shows the target for the current split, your current pace and seconds ahead or behind. The screen stays on.
- **Export for Garmin:** a GPX or FIT course with the planned pace built in as timestamps and a marker at every split. The FIT encoder is validated against Garmin's official FIT SDK decoder. *TerraPace is not affiliated with Garmin.*
- **Private by default:** no account, no ads, no tracking, no network calls. Plans stay on the phone. Location is used only during a run and is never transmitted.

## How the pacing model works
Each split's target is the goal's even pace × a product of factors. Each factor multiplies flat, cool, sea-level, paved-road pace. The full model, with formulas and verification notes, is in [`docs/pacing-model.md`](docs/pacing-model.md). The code is a pure TypeScript module: [`mobile/src/pacing/`](mobile/src/pacing).

| Factor | Model | Source |
|---|---|---|
| Hills, ±10 % | +3.75 % pace per 1 % uphill, −2.2 % per 1 % downhill | Daniels' rule (*Daniels' Running Formula*), from real race splits |
| Steep climbs, over 10 % | Energy cost of running on slopes, scaled from 10 % | Minetti et al. (2002), *J Appl Physiol* 93:1039 |
| Steep descents | Benefit held at −10 % down to −20 % (braking-limited) | TerraPace estimate, labelled as such |
| Heat | Temperature + dew point (Magnus formula) → Hadley's slowdown table, capped at 10 % | Hadley's temperature + dew-point guideline; Alduchov & Eskridge (1996) |
| Altitude | About 6.3 % slower per 1,000 m above 300 m | Wehrlin & Hallén (2006), *Eur J Appl Physiol* 96:404 |
| Surface | Road 1.00 · packed trail 1.03 · technical 1.10 · soft 1.25 | Lejeune et al. (1998) (sand) as the upper bound; the others are TerraPace estimates |

Two design choices matter:
- **Course mode:** splits are rebalanced so they add up to your goal, and each split's reasons are measured *relative to the course average*. A uniformly hot day doesn't print "+20 s heat" on every row.
- **Integration:** each split is evaluated in 100 m substeps, so rolling terrain inside a split counts.

## Tech stack
- **App:** Expo SDK 58, React Native 0.88, React 19, TypeScript 6, Expo Router
- **Device APIs:** expo-location (run mode), expo-document-picker + expo-file-system (GPX), expo-sharing (export, Android share-to-import), expo-keep-awake
- **Storage:** AsyncStorage with versioned JSON, sanitised on load
- **Charts and icons:** react-native-svg (no icon font)
- **Builds:** EAS Build (Android App Bundle)
- **Website:** static HTML/CSS with a token-based design system, vanilla JS bundled by esbuild. The hero is a Blender-rendered flythrough scrubbed by scroll; the features section has a three.js phone.

## Project layout
```
mobile/            the Expo app
  src/app/         screens (Expo Router)
  src/pacing/      the pacing model (pure TypeScript)
  src/course/      GPX parsing and elevation smoothing
  src/run/         GPS tracker for run mode
  src/export/      GPX and FIT course encoders
  src/storage/     on-device data
  src/theme/       colours, with a WCAG contrast test
docs/              pacing model, privacy policy page, store listing, media
website/           the marketing site, case study and browser demo (built to website/dist)
```

## Run it
Requires Node 22.13+.
```bash
cd mobile
npm install
npx expo start          # scan the QR code with Expo Go on Android
npx expo start --web    # or run it in a browser
```

## Tests and checks
```bash
cd mobile
npm test             # Jest: pacing model, GPX, tracker, storage, export, contrast, privacy page, guard tests
npm run typecheck
npm run lint         # must report 0 problems
```
123 tests cover:
- the pacing factors and plan rebalancing
- GPX smoothing
- the GPS tracker
- storage sanitising
- GPX/FIT export
- WCAG contrast of every colour pair
- the hosted privacy page matching the in-app text
- a guard test that fails on fake data, simulated integrations or third-party brand names in the UI

The website build (`cd website && npm run build`) runs the app's test suite and a 2,001-point consistency check of the hero's pace panel, and fails if either fails.

## What's next
- GPS while the screen is locked (needs a development build and a foreground service)
- Direct watch sync (after a developer-programme approval), instead of file export
- iPhone release (the code is already cross-platform)
- Heart-rate drift and live weather, once there's a clear, sourced model for each

## Privacy
See the [privacy policy](https://terrapace-app.github.io/privacy.html). TerraPace collects no data.

## Licence
© 2026 TerraPace. All rights reserved. Not licensed for reuse.
