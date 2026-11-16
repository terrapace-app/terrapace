# defects.md — TerraPace Mobile bug log

Every bug goes here: the ones the user reports (**U-###**) and the ones found in self-check (**S-###**).
**Re-check every entry before each "ready to test".** Each has a check that now prevents it.

| ID | Found | Where | What went wrong | Fix | Prevention check |
|---|---|---|---|---|---|
| S-001 | Phase 1 | GPX import | Leftover GPS elevation jitter on a flat course added up to 22 m of fake climb. | 3 m hysteresis on gain/loss totals. | `gpx.test.ts` "smooths GPS noise" (<15 m on a ±3 m noisy flat course) |
| S-002 | Phase 2 | Plan setup | Clearing the custom distance showed "NaN" in the field. | Pass `null` when the distance isn't a finite number. | Manual: clear the distance field; it must show empty, plus a red "Distance must be…" message |
| S-003 | Phase 2 | Splits table | "For this race" mode showed "Heat +20s" on every row while each split was 0s vs even. Constant factors were listed and then hidden by the rebalance. | Course mode only lists factors that vary between splits; heat and surface go into the flat-road equivalent. | `plan.test.ts` "only lists reasons that differ between splits" |
| S-004 | Phase 2 | Splits table (mountain course) | A row read "Hill +343s" while the split was +97s vs even: a large hidden rebalance. | Hill and altitude measured against the course average in course mode. | `plan.test.ts` "keeps the rebalance residual tiny" |
| S-005 | Phase 2 | Splits header | "VS EVEN" and "WHY" headers touched. | Wider column. | Screenshot check of the splits header |
| S-006 | Phase 4 | Run mode | The screen-wake lock threw "has not activated yet" when unsupported, crashing the run screen on web. | Fail-safe keep-awake (`isAvailableAsync` plus try/catch). | Run-mode walkthrough with no console errors |
| S-007 | Phase 4 | Finish / Delete | Native `Alert` does nothing on web, so the confirms were untestable there. | `confirmAction` helper (native Alert on phone, `confirm` on web). | Walkthrough: finish run → summary; delete plan → empty state |
| S-008 | Phase 5 | Home header | The Settings icon looked like a sun and could be mistaken for a theme toggle. | Redrew it as a gear. | Screenshot check of the home header |
| S-009 | Phase 5 | Lint | 18 React-compiler lint errors (ref written during render, component defined inside render, setState in effect, impure calls). | Fixed each properly; no rules disabled. | `npm run lint` must report 0 problems |
| U-001 | STOP 1 (user, Android) | GPX import | Importing `hilly-half-marathon.gpx` on the phone showed "couldn't import… make sure it's GPX". The reader failed, but the real error was hidden. | `readPickedText` tries the File API, then the legacy reader, then `fetch`; the real error is logged and shown as "Details". | **Pending user retest.** Next check: import the same file from Downloads *and* from Drive/Gmail |
| S-010 | v1 additions | Garmin export | The split marker at the end of km 1 was named with km 2's pace ("KM1 10:57"), which reads wrong on a watch. | Markers sit at the start of each split and are named with that split's target; there's also a start marker at 0 m. | `export.test.ts` "course points: one at the start of each split" |
| S-011 | v1 additions | Tests | A test file inside `src/app/` would have become an app screen (Expo Router treats every file there as a route). | Moved to `src/__tests__/`. | Project rule: never put tests under `src/app/` |
| S-012 | v1 additions | Splits "why" | "Climbing +27 m / −0 m" showed a pointless zero. | Zero parts are left out of the label. | `plan.test.ts` "omits a zero climb or descent" |
| S-013 | v1 additions | Plan header | The Save button touched the right edge on 360 dp phones. | More horizontal padding. | Screenshot check at 360×640 |
| S-014 | v1 additions | Number fields | In narrow side-by-side fields (temperature/humidity), the °C and % labels were pushed out of view. | Text input can shrink (`minWidth: 0`). | Screenshot check at 360×640 (`docs/store/screenshots/04`) |
| S-015 | v1 additions | Tooling | Expo CLI warned that Node 22.11 is below the 22.13 it requires. | Installed Node 22.23.5 (checksum-verified). | Dev-server log must show no Node warning |
| S-016 | Bundle-ID step | Android manifest | Expo defaults added storage read/write and "draw over other apps" permissions the app doesn't use (Play review and Data safety risk). | Added to `blockedPermissions`; verified with a local `expo prebuild`. | Before each store build: run `npx expo prebuild -p android --no-install --clean`, check the permissions, then delete `android/` and revert `package.json` |

## Open
- **U-001: still waiting for the user's retest.** The "Testing results" line in the user's last message was the unfilled template, so it isn't confirmed fixed. If it still fails, the on-screen "Details" line says which reader failed and why.
