# TerraPace pacing model (v1)

Code: `mobile/src/pacing/factors.ts` (factors) and `mobile/src/pacing/plan.ts` (splits).
Tests: `mobile/src/pacing/__tests__/`. The in-app summary is `mobile/src/content/methods.ts`; keep it in sync with this file.

Every factor is a multiplier on **flat, cool, sea-level, paved-road pace** (1.00 = no change).

## 1. Hills: `gradeFactor(i)`, where i = rise ÷ run

| Grade range | Formula | Source |
|---|---|---|
| 0 … +10% | `1 + 3.75 × i` (+3.75% pace per 1% grade) | Daniels' rule: 12–15 s/mile per 1% uphill. At 6:00/mile that is 3.3–4.2%; we use the midpoint. |
| −10% … 0 | `1 + 2.2 × i` (−2.2% per 1% grade) | Daniels' rule: ~8 s/mile back per 1% downhill. At 6:00/mile that is 2.2%. |
| > +10% | `f(0.10) × Cr(i) / Cr(0.10)` | Minetti et al. 2002, energy cost of running Cr(i) |
| −20% … −10% | held at `f(−0.10)` = 0.78 | TerraPace choice (see below) |
| < −20% | `f(−0.10) × Cr(i) / Cr(−0.20)` | Minetti 2002: cost rises again past the minimum near −20% |

`Cr(i) = 155.4 i⁵ − 30.4 i⁴ − 43.3 i³ + 46.3 i² + 19.5 i + 3.6` (J·kg⁻¹·m⁻¹, valid −0.45…+0.45).

**Why not pure Minetti everywhere?** Minetti gives equal-*energy* pace. On road-race grades it would tell a runner to go ~5% faster per 1% of downhill, which means banking 25 s/mile on Boston's early downhills. That is the classic quad-wrecking mistake. Daniels' rule comes from real race splits, including Boston, and is gentler. Minetti is used only where Daniels' linear rule stops making sense (steep trail climbs, where people power-hike).

**Why hold the downhill benefit between −10% and −20%?** On steep descents runners are limited by braking, footing and eccentric muscle load, not by energy. This is a **TerraPace estimate**, not a measured value.

**Integration:** each split is evaluated in 100 m substeps and the factors are averaged, so rolling terrain inside a split counts (up-and-down costs more than flat).

**Verification status:**
- I could not access the Minetti full text (paywalled). The coefficients are the widely reproduced fit. A test checks them against the abstract's measured endpoint: the formula gives Cr(+0.45) = 19.4 vs 18.93 ± 1.74 measured, within 3% (`factors.test.ts`). The flat value is 3.6.
- The Daniels figures come from secondary sources quoting *Daniels' Running Formula*. Daniels reportedly derived them from Boston Marathon splits of fairly fast runners (5:00–6:00/mile).

## 2. Heat: `heatFactor(tempC, humidity)`

1. Dew point by the Magnus formula (a = 17.625, b = 243.04 °C; Alduchov & Eskridge 1996).
2. Sum = temperature (°F) + dew point (°F).
3. Slowdown by Mark Hadley's chart, interpolated linearly between band edges:

| Sum (°F) | ≤100 | 110 | 120 | 130 | 140 | 150 | 160 | 170 | 180 |
|---|---|---|---|---|---|---|---|---|---|
| Slowdown | 0% | 0.5% | 1% | 2% | 3% | 4.5% | 6% | 8% | 10% |

Above 180 the factor is capped at 10% and the app warns that hard running is not recommended.
**Status:** a coaching guideline, not a lab study. Peer-reviewed work agrees on direction and rough size: Ely et al. 2007, *Med Sci Sports Exerc* 39:487–493, found marathon times slow progressively as WBGT rises, with slower runners affected more.

## 3. Altitude: `altitudeFactor(altM)`

`1 / (1 − 0.063 × max(0, alt − 300 m) / 1000 m)`

Wehrlin & Hallén 2006, *Eur J Appl Physiol* 96:404–412. In endurance athletes, VO2max fell linearly by 6.3% per 1,000 m from 300 m to 2,800 m. We assume race speed falls in proportion to VO2max.
- **Measured up to 2,800 m.** Above that the app labels the value an estimate.
- Unacclimatised runners. Acclimatised runners lose less.
- The study's fixed-speed time-to-exhaustion fell 14.5% per 1,000 m. That is not race pace, so we don't use it.

With a GPX that has elevation, altitude is evaluated per 100 m substep. Without one, the manual "course altitude" applies to the whole race.

## 4. Surface: `surfaceFactor`

| Surface | Factor | Status |
|---|---|---|
| Road / track | 1.00 | baseline |
| Packed dirt / gravel | 1.03 | TerraPace estimate |
| Rocky / rooty singletrack | 1.10 | TerraPace estimate |
| Sand / mud / scree | 1.25 | TerraPace estimate, deliberately below the lowest published sand cost |

Published sand running costs: 1.6× hard ground (Lejeune, Willems & Heglund 1998, *J Exp Biol* 201:2071–2080); up to 1.34× (Davies & Mackinnon 2006); up to 1.8× (Zamparo et al. 1992). Runners on soft ground usually shorten their stride and accept a higher effort rather than slowing by the full cost ratio, so we stay below these values.

## 5. From factors to splits: `generatePlan`

For split *i* (one km or mile, last one partial), the combined factor is `F_i = G_i × A_i × S × H`.

- **"For this race" (default):** `pace_i = goalPace × F_i / F̄`, where F̄ is the distance-weighted mean of F. Splits add up exactly to the goal. Factors that are the same everywhere (surface, heat, manual altitude) cancel out of the split shape. They show up instead in the **flat-road equivalent** time, `goal ÷ F̄`.
- **"A flat-road time":** `pace_i = goalPace × F_i`. The splits predict this course.

**Reasons per split** are an exact sequential attribution:
- hill, then altitude, then surface, then heat (flat mode)
- or hill and altitude measured against the course average (course mode)

Plus a small "rebalance" remainder in course mode. They always sum to the split's difference from even pace (tested).

**Warnings:**
- dangerous heat (sum > 180 °F)
- altitude above 2,800 m
- course vs race distance differing by more than 5% (the course is stretched to fit)
- goal faster than 2:40/km or slower than 20:00/km

## 6. GPX processing (`mobile/src/course/gpx.ts`)

1. Reads track points, or route points if there are no track points.
2. Haversine distance.
3. Fills elevation gaps by interpolation.
4. Resamples every 20 m, then applies a 200 m centred moving average to remove GPS noise.
5. Gain and loss use a 3 m hysteresis.
6. Stored at 50 m spacing as [km, elevation] pairs, plus the matching [lat, lon] (on the phone only) so the course can be exported as GPX or FIT for Garmin Connect. Nothing is uploaded.

## Not modelled in v1
Wind, heart rate, fatigue and drift, fuelling, acclimatisation, pacing strategy (negative splits), and personal calibration.
