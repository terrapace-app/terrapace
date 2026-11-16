/**
 * Pace factors. Each returns a multiplier on flat, cool, sea-level, paved-road pace
 * (1.00 = no change, 1.05 = 5% slower). Sources and derivations: docs/pacing-model.md.
 */

// ---------------------------------------------------------------------------
// Hills
// ---------------------------------------------------------------------------

/**
 * Energy cost of running (J·kg⁻¹·m⁻¹) vs gradient i (rise/run, −0.45…+0.45).
 * Minetti et al. 2002, J Appl Physiol 93:1039–1046.
 */
export function minettiCostOfRunning(i: number): number {
  const g = Math.max(-0.45, Math.min(0.45, i));
  return 155.4 * g ** 5 - 30.4 * g ** 4 - 43.3 * g ** 3 + 46.3 * g ** 2 + 19.5 * g + 3.6;
}

/** Daniels' rule, as % pace per 1% grade: 12–15 s/mi up, 8 s/mi down, at ~6:00/mi. */
export const UPHILL_PCT_PER_PCT = 3.75;
export const DOWNHILL_PCT_PER_PCT = 2.2;
/** Grades within ±10% use the linear rule; steeper grades follow Minetti's curve. */
export const LINEAR_GRADE_LIMIT = 0.1;
/** Downhill benefit stops growing beyond −10% and is held until Minetti's minimum-cost gradient. */
export const DOWNHILL_PLATEAU_END = -0.2;

/** Pace multiplier for a gradient i (rise/run). */
export function gradeFactor(i: number): number {
  if (!Number.isFinite(i)) return 1;
  if (i >= 0) {
    if (i <= LINEAR_GRADE_LIMIT) return 1 + UPHILL_PCT_PER_PCT * i;
    const atLimit = 1 + UPHILL_PCT_PER_PCT * LINEAR_GRADE_LIMIT;
    return atLimit * (minettiCostOfRunning(i) / minettiCostOfRunning(LINEAR_GRADE_LIMIT));
  }
  if (i >= -LINEAR_GRADE_LIMIT) return 1 + DOWNHILL_PCT_PER_PCT * i;
  const plateau = 1 - DOWNHILL_PCT_PER_PCT * LINEAR_GRADE_LIMIT;
  if (i >= DOWNHILL_PLATEAU_END) return plateau;
  return plateau * (minettiCostOfRunning(i) / minettiCostOfRunning(DOWNHILL_PLATEAU_END));
}

// ---------------------------------------------------------------------------
// Heat (temperature + dew point)
// ---------------------------------------------------------------------------

/** Dew point (°C) via the Magnus formula, Alduchov & Eskridge 1996 constants. */
export function dewPointC(tempC: number, humidityPct: number): number {
  const rh = Math.max(1, Math.min(100, humidityPct));
  const a = 17.625;
  const b = 243.04;
  const gamma = Math.log(rh / 100) + (a * tempC) / (b + tempC);
  return (b * gamma) / (a - gamma);
}

export const cToF = (c: number) => (c * 9) / 5 + 32;

/** Hadley chart: (temp °F + dew point °F) → % slowdown; linear between band edges. */
const HEAT_TABLE: [number, number][] = [
  [100, 0],
  [110, 0.5],
  [120, 1],
  [130, 2],
  [140, 3],
  [150, 4.5],
  [160, 6],
  [170, 8],
  [180, 10],
];
/** Above this sum the chart says hard running is not recommended. */
export const HEAT_DANGER_SUM_F = 180;

export function heatSumF(tempC: number, humidityPct: number): number {
  return cToF(tempC) + cToF(dewPointC(tempC, humidityPct));
}

export function heatFactor(tempC: number | null | undefined, humidityPct: number | null | undefined): number {
  if (tempC == null || humidityPct == null || !Number.isFinite(tempC) || !Number.isFinite(humidityPct)) return 1;
  const sum = heatSumF(tempC, humidityPct);
  if (sum <= HEAT_TABLE[0][0]) return 1;
  const last = HEAT_TABLE[HEAT_TABLE.length - 1];
  if (sum >= last[0]) return 1 + last[1] / 100;
  for (let k = 1; k < HEAT_TABLE.length; k++) {
    const [x1, y1] = HEAT_TABLE[k];
    if (sum <= x1) {
      const [x0, y0] = HEAT_TABLE[k - 1];
      return 1 + (y0 + ((y1 - y0) * (sum - x0)) / (x1 - x0)) / 100;
    }
  }
  return 1;
}

// ---------------------------------------------------------------------------
// Altitude
// ---------------------------------------------------------------------------

/** Wehrlin & Hallén 2006: VO2max falls ~6.3% per 1000 m above 300 m. */
export const ALTITUDE_THRESHOLD_M = 300;
export const VO2MAX_LOSS_PER_1000M = 0.063;
/** Highest altitude the source study measured; above it the factor is an extrapolation. */
export const ALTITUDE_STUDIED_MAX_M = 2800;

export function altitudeFactor(altM: number | null | undefined): number {
  if (altM == null || !Number.isFinite(altM)) return 1;
  const over = Math.max(0, altM - ALTITUDE_THRESHOLD_M);
  const loss = Math.min(0.5, (VO2MAX_LOSS_PER_1000M * over) / 1000);
  return 1 / (1 - loss);
}

// ---------------------------------------------------------------------------
// Surface
// ---------------------------------------------------------------------------

export type Surface = 'road' | 'packed' | 'technical' | 'soft';

export const SURFACES: Record<Surface, { label: string; short: string; factor: number; sourced: boolean }> = {
  road: { label: 'Road / track', short: 'Road', factor: 1.0, sourced: true },
  packed: { label: 'Packed dirt / gravel', short: 'Packed', factor: 1.03, sourced: false },
  technical: { label: 'Rocky / rooty singletrack', short: 'Technical', factor: 1.1, sourced: false },
  soft: { label: 'Sand / mud / scree', short: 'Soft', factor: 1.25, sourced: false },
};

export function surfaceFactor(s: Surface | null | undefined): number {
  return s && SURFACES[s] ? SURFACES[s].factor : 1;
}
