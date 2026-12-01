# Interruptions: what happens when the phone gets in the way

The 13 common interruptions from a test checklist for mobile apps, checked against TerraPace's run mode and plan editing (1 December 2026).

**Status of everything below: covered by automated tests, not yet tested on a real device.** The real-device checks are listed in the "Real-device test" section of the project's to-do list. Until those are done, none of this is claimed on the website or in the store listing.

Code: `mobile/src/run/session.ts` (save/resume), `mobile/src/run/gps.ts` (GPS health, power warning), `mobile/src/storage/draft.ts` (plan drafts), `mobile/src/components/Interrupted.tsx` (prompt on launch).
Tests: `mobile/src/run/__tests__/interruptions.test.ts`.

| # | Interruption | TerraPace equivalent | Before | Fix | Test |
|---|---|---|---|---|---|
| 1 | Phone call mid-checkout | Call during a run | Timer was already computed from wall-clock timestamps (no drift). The run lived only in memory. | The run is saved the moment the app becomes inactive or goes to the background. The timer is unchanged (timestamps, not ticks). | `run timer across background/foreground` · `leaving the foreground saves the run immediately` |
| 2 | Battery dies mid-save | Phone dies or app killed mid-run / mid-edit | The run and any unsaved plan edits were lost. | The run is saved on every split, about every 10 s and on leaving the foreground. Plan drafts are saved 500 ms after the last edit and on leaving the foreground. | `saves on every split and at least every 10 s` · `plan draft autosave and restore` |
| 3 | Switching apps mid-upload | Switching apps mid-run (TerraPace makes no uploads) | GPS pauses in the background (foreground-only location in v1). The timer kept counting; a "GPS paused" warning showed on return. The run was not saved. | Saved on leaving the foreground. GPS re-anchors on return: no distance is invented across the gap. The warning still shows. | `leaving the foreground saves the run immediately` · `fresh run … keep the clock running` |
| 4 | Switching apps to copy a 2FA code | Doesn't apply: no accounts, logins or codes | n/a | n/a. The closest case, switching apps mid plan edit, keeps the form (the screen stays mounted) and the draft is saved. | `app goes to background … saved immediately; restored after a kill` |
| 5 | Screen locks during a video | Screen lock during a run | The screen is kept awake during a run. A manual lock stops GPS (background GPS is planned for v1.1). The timer kept counting. The run was not saved. | Saved on lock (background). On unlock, GPS resumes with the "GPS paused" warning. Background GPS while locked is still v1.1. | `run timer across background/foreground` |
| 6 | Face ID fails | Doesn't apply: no authentication | n/a | n/a | n/a |
| 7 | Low Power Mode turns on | Low Power Mode / battery saver mid-run | No awareness. | A one-line warning on the run screen: "Low Power Mode is on — GPS and screen-on may be limited." The same warning shows below 15 % battery (`expo-battery`). | `low power / low battery warning` |
| 8 | Alarm while recording | Alarm or timer goes off mid-run | Same as a call. | Same as a call: saved on inactive, timer unaffected. | `run timer across background/foreground` |
| 9 | Pulling down Control Center | Control Center / notification shade during a run or an edit | Form and run stayed in memory (not wiped), but nothing was saved. | Saved immediately (inactive). Forms are never reset by this. | `app goes to background (Control Center, app switch): saved immediately` |
| 10 | A text banner covers your button | Notification banner over the run controls | Pause and Finish sit at the bottom of the run screen, inside the safe area. Banners drop from the top. | Kept the main controls at the bottom, away from the top banner zone. | Not covered by automated tests (layout); real-device check |
| 11 | Plugging in headphones mid-video | Doesn't apply: no audio in v1 (voice cues are planned later) | n/a | n/a | n/a |
| 12 | The OS kills the app in the background | App killed mid-run or mid-edit (iOS or Android) | Lost. | On launch, the plans screen shows "Resume run?" (Resume / End & see summary) for a run under 6 h old, or "Unsaved changes" (Continue editing / Discard) for a draft. Resuming keeps the distance so far; the clock reflects real elapsed time. | `fresh run (under 6 h)` · `restored after a kill` |
| 13 | Coming back three days later | Opening the app days after an interrupted run or edit | n/a (nothing was saved). | A run older than 6 h is never reopened as live. It shows as a summary marked "Run not finished", frozen at the last save. A draft is offered to continue or discard. | `older than 6 h: never live again` · `End & see summary … stops the clock at the last save` |
| + | GPS weak or lost (added) | Accuracy worse than ~30 m, or no fix for 15 s | Ahead/behind kept showing numbers computed from bad or stale fixes. | Ahead/behind shows "GPS weak" and current pace shows "--:--" until a good fix returns. | `GPS weak hides ahead/behind` |

Known limits:
- GPS stops while the screen is locked or the app is in the background. It needs a development build and a foreground service (v1.1). The timer and the saved run are not affected.
- On older Android devices, Low Power Mode may report "off" even when battery saver is on (an `expo-battery` platform limit).
- Run history is still not saved after a run is finished (unchanged in v1).
