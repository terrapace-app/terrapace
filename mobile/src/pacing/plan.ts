import type { CourseProfile } from '../course/profile';
import { elevationAt } from '../course/profile';
import {
  ALTITUDE_STUDIED_MAX_M,
  HEAT_DANGER_SUM_F,
  SURFACES,
  type Surface,
  altitudeFactor,
  dewPointC,
  gradeFactor,
  heatFactor,
  heatSumF,
  surfaceFactor,
} from './factors';
import { MAX_DISTANCE_KM, MIN_DISTANCE_KM, type Units, unitKm } from './units';

/**
 * 'course': the goal time is for this course and day — splits are reshaped to add up to it.
 * 'flat':   the goal time is a flat, cool, sea-level road time — splits predict this course.
 */
export type GoalMode = 'course' | 'flat';

export interface PlanInput {
  distanceKm: number;
  goalSec: number;
  units: Units;
  goalMode: GoalMode;
  surface: Surface;
  tempC: number | null;
  humidityPct: number | null;
  /** Used for the whole race when the course has no elevation data. */
  altitudeM: number | null;
  course: CourseProfile | null;
}

export type ReasonKind = 'hill' | 'altitude' | 'surface' | 'heat' | 'rebalance';

export interface Reason {
  kind: ReasonKind;
  label: string;
  /** Effect on this split's pace, seconds per display unit (+ = slower). */
  secPerUnit: number;
}

export interface Split {
  index: number;
  startKm: number;
  endKm: number;
  lengthKm: number;
  gainM: number;
  lossM: number;
  avgAltM: number | null;
  paceSecPerUnit: number;
  splitSec: number;
  cumulativeSec: number;
  /** Pace minus the even pace (goal ÷ distance), seconds per display unit. */
  vsEvenSecPerUnit: number;
  reasons: Reason[];
}

export type Warning =
  | { kind: 'heat-danger'; sumF: number }
  | { kind: 'altitude-extrapolated'; maxAltM: number }
  | { kind: 'course-mismatch'; courseKm: number; planKm: number }
  | { kind: 'goal-too-fast'; paceSecPerKm: number }
  | { kind: 'goal-too-slow'; paceSecPerKm: number };

export interface PlanResult {
  splits: Split[];
  totalSec: number;
  evenPaceSecPerUnit: number;
  /** course mode: what this effort would be on a flat, cool, sea-level road. */
  flatEquivalentSec: number;
  /** Length-weighted average of all factors combined (1.00 = flat road equivalent). */
  overallFactor: number;
  heat: { factor: number; dewPointC: number | null; sumF: number | null };
  surfaceFactor: number;
  warnings: Warning[];
}

export const SUBSTEP_KM = 0.1;
/** Course/plan distance difference that triggers a warning. */
export const MISMATCH_TOLERANCE = 0.05;
/** Faster than ~2:40/km is beyond world-record marathon pace; slower than 20:00/km is walking. */
export const FASTEST_SEC_PER_KM = 160;
export const SLOWEST_SEC_PER_KM = 1200;

export function validatePlanInput(p: Pick<PlanInput, 'distanceKm' | 'goalSec' | 'tempC' | 'humidityPct' | 'altitudeM'>): string[] {
  const errors: string[] = [];
  if (!Number.isFinite(p.distanceKm) || p.distanceKm < MIN_DISTANCE_KM || p.distanceKm > MAX_DISTANCE_KM)
    errors.push(`Distance must be between ${MIN_DISTANCE_KM} and ${MAX_DISTANCE_KM} km.`);
  if (!Number.isFinite(p.goalSec) || p.goalSec < 60) errors.push('Enter a goal time of at least 1 minute.');
  if (p.tempC != null && (p.tempC < -30 || p.tempC > 50)) errors.push('Temperature must be between −30 and 50 °C.');
  if (p.humidityPct != null && (p.humidityPct < 0 || p.humidityPct > 100)) errors.push('Humidity must be between 0 and 100%.');
  if (p.altitudeM != null && (p.altitudeM < -500 || p.altitudeM > 6000)) errors.push('Altitude must be between −500 and 6000 m.');
  return errors;
}

export function generatePlan(input: PlanInput): PlanResult {
  const { distanceKm, goalSec, units, course } = input;
  const uKm = unitKm(units);
  const basePaceKm = goalSec / distanceKm;
  const useCourseElevation = !!course && course.hasElevation && course.points.length >= 2;
  const scale = course ? course.distanceKm / distanceKm : 1;

  const H = heatFactor(input.tempC, input.humidityPct);
  const S = surfaceFactor(input.surface);
  const fixedAltFactor = altitudeFactor(input.altitudeM);

  // 1. Per-split hill and altitude factors, integrated over 100 m substeps.
  const n = Math.max(1, Math.ceil(distanceKm / uKm - 1e-9));
  let maxAlt = useCourseElevation ? -Infinity : (input.altitudeM ?? 0);
  const raw = Array.from({ length: n }, (_, i) => {
    const startKm = i * uKm;
    const endKm = Math.min(distanceKm, (i + 1) * uKm);
    const lengthKm = endKm - startKm;
    let G = 1;
    let A = fixedAltFactor;
    let gainM = 0;
    let lossM = 0;
    let avgAltM: number | null = input.altitudeM;
    if (useCourseElevation) {
      const steps = Math.max(1, Math.ceil(lengthKm / SUBSTEP_KM - 1e-9));
      const stepKm = lengthKm / steps;
      let gSum = 0;
      let aSum = 0;
      let altSum = 0;
      for (let k = 0; k < steps; k++) {
        const a = (startKm + k * stepKm) * scale;
        const b = (startKm + (k + 1) * stepKm) * scale;
        const ea = elevationAt(course!.points, a);
        const eb = elevationAt(course!.points, b);
        const runM = (b - a) * 1000;
        gSum += gradeFactor(runM > 0 ? (eb - ea) / runM : 0);
        const mid = (ea + eb) / 2;
        aSum += altitudeFactor(mid);
        altSum += mid;
        maxAlt = Math.max(maxAlt, ea, eb);
        if (eb > ea) gainM += eb - ea;
        else lossM += ea - eb;
      }
      G = gSum / steps;
      A = aSum / steps;
      avgAltM = altSum / steps;
    }
    return { startKm, endKm, lengthKm, G, A, gainM, lossM, avgAltM, F: G * A * S * H };
  });

  // 2. Reshape (course mode) or predict (flat mode).
  const weighted = raw.reduce((acc, r) => acc + r.F * r.lengthKm, 0) / distanceKm;
  const courseMode = input.goalMode === 'course';
  const norm = courseMode ? weighted : 1;

  // Course-average hill and altitude factors: in course mode a split is explained relative to these.
  const meanG = raw.reduce((acc, r) => acc + r.G * r.lengthKm, 0) / distanceKm;
  const meanA = raw.reduce((acc, r) => acc + r.A * r.lengthKm, 0) / distanceKm;

  const dp = input.tempC != null && input.humidityPct != null ? dewPointC(input.tempC, input.humidityPct) : null;
  const sumF = input.tempC != null && input.humidityPct != null ? heatSumF(input.tempC, input.humidityPct) : null;

  let cumulative = 0;
  const splits: Split[] = raw.map((r, i) => {
    const pace = (basePaceKm * r.F) / norm;
    const splitSec = pace * r.lengthKm;
    cumulative += splitSec;
    const u = (secPerKm: number) => secPerKm * uKm;
    // Flat mode: each factor is measured against a flat, cool, sea-level road.
    // Course mode: constant factors (surface, heat, manual altitude) cancel out when the plan is scaled to
    // the goal, and hills/altitude are measured against this course's average — so the reasons add up to
    // the split's difference from even pace, with only a tiny 'rebalance' residual.
    const g = courseMode ? r.G / meanG : r.G;
    const a = courseMode ? r.A / meanA : r.A;
    const hill = basePaceKm * (g - 1);
    const alt = basePaceKm * g * (a - 1);
    const surf = courseMode ? 0 : basePaceKm * g * a * (S - 1);
    const heat = courseMode ? 0 : basePaceKm * g * a * S * (H - 1);
    const rebalance = pace - basePaceKm * g * a * (courseMode ? 1 : S * H);
    const reasons: Reason[] = [];
    const add = (kind: ReasonKind, label: string, secPerKm: number) => {
      if (Math.abs(u(secPerKm)) >= 0.5) reasons.push({ kind, label, secPerUnit: u(secPerKm) });
    };
    const gain = Math.round(r.gainM);
    const loss = Math.round(r.lossM);
    const hillLabel = hill > 0 ? `Climbing +${gain} m${loss ? ` / −${loss} m` : ''}` : `Descending −${loss} m${gain ? ` / +${gain} m` : ''}`;
    add('hill', hillLabel, hill);
    add('altitude', `Altitude ~${Math.round(r.avgAltM ?? 0)} m`, alt);
    add('surface', SURFACES[input.surface].label, surf);
    add('heat', `Heat ${input.tempC}°C, dew point ${dp != null ? Math.round(dp) : '–'}°C`, heat);
    add('rebalance', 'Rebalanced to hold your goal time', rebalance);
    return {
      index: i + 1,
      startKm: r.startKm,
      endKm: r.endKm,
      lengthKm: r.lengthKm,
      gainM: r.gainM,
      lossM: r.lossM,
      avgAltM: r.avgAltM,
      paceSecPerUnit: u(pace),
      splitSec,
      cumulativeSec: cumulative,
      vsEvenSecPerUnit: u(pace - basePaceKm),
      reasons,
    };
  });

  const warnings: Warning[] = [];
  if (sumF != null && sumF > HEAT_DANGER_SUM_F) warnings.push({ kind: 'heat-danger', sumF });
  if (maxAlt > ALTITUDE_STUDIED_MAX_M) warnings.push({ kind: 'altitude-extrapolated', maxAltM: maxAlt });
  if (course && Math.abs(course.distanceKm - distanceKm) / distanceKm > MISMATCH_TOLERANCE)
    warnings.push({ kind: 'course-mismatch', courseKm: course.distanceKm, planKm: distanceKm });
  if (basePaceKm < FASTEST_SEC_PER_KM) warnings.push({ kind: 'goal-too-fast', paceSecPerKm: basePaceKm });
  if (basePaceKm > SLOWEST_SEC_PER_KM) warnings.push({ kind: 'goal-too-slow', paceSecPerKm: basePaceKm });

  return {
    splits,
    totalSec: cumulative,
    evenPaceSecPerUnit: basePaceKm * uKm,
    flatEquivalentSec: goalSec / weighted,
    overallFactor: weighted,
    heat: { factor: H, dewPointC: dp, sumF },
    surfaceFactor: S,
    warnings,
  };
}

/** Planned elapsed time at `km` along the plan (linear within a split). */
export function plannedTimeAt(splits: Split[], km: number): number {
  if (km <= 0 || splits.length === 0) return 0;
  let prev = 0;
  for (const s of splits) {
    if (km <= s.endKm) return prev + (s.splitSec * (km - s.startKm)) / s.lengthKm;
    prev = s.cumulativeSec;
  }
  const last = splits[splits.length - 1];
  return last.cumulativeSec + (last.splitSec / last.lengthKm) * (km - last.endKm);
}
