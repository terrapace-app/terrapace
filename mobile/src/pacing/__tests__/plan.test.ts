import type { CourseProfile } from '../../course/profile';
import { type PlanInput, generatePlan, plannedTimeAt, validatePlanInput } from '../plan';
import { KM_PER_MI } from '../units';

const base: PlanInput = {
  distanceKm: 10,
  goalSec: 50 * 60,
  units: 'km',
  goalMode: 'course',
  surface: 'road',
  tempC: null,
  humidityPct: null,
  altitudeM: null,
  course: null,
};

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** A course that climbs 100 m over km 4–5 and descends it over km 5–6. */
function hillCourse(distanceKm = 10): CourseProfile {
  const points: [number, number][] = [];
  for (let d = 0; d <= distanceKm + 1e-9; d += 0.05) {
    const e = d < 4 ? 0 : d < 5 ? (d - 4) * 100 : d < 6 ? 100 - (d - 5) * 100 : 0;
    points.push([+d.toFixed(3), e]);
  }
  return { name: 'Hill', sourceFile: null, distanceKm, hasElevation: true, points, gainM: 100, lossM: 100, minM: 0, maxM: 100 };
}

describe('generatePlan — even conditions', () => {
  it('produces even splits that add up to the goal', () => {
    const r = generatePlan(base);
    expect(r.splits).toHaveLength(10);
    r.splits.forEach((s) => expect(s.paceSecPerUnit).toBeCloseTo(300, 6));
    expect(r.totalSec).toBeCloseTo(3000, 6);
    expect(r.splits.every((s) => s.reasons.length === 0)).toBe(true);
  });

  it('handles a partial final split (half marathon in miles)', () => {
    const r = generatePlan({ ...base, distanceKm: 21.0975, goalSec: 7200, units: 'mi' });
    expect(r.splits).toHaveLength(14);
    expect(r.splits[13].lengthKm).toBeCloseTo(21.0975 - 13 * KM_PER_MI, 6);
    expect(r.totalSec).toBeCloseTo(7200, 6);
    expect(r.splits[0].paceSecPerUnit).toBeCloseTo((7200 / 21.0975) * KM_PER_MI, 6);
  });

  it('handles distances shorter than one unit', () => {
    const r = generatePlan({ ...base, distanceKm: 0.8, goalSec: 180 });
    expect(r.splits).toHaveLength(1);
    expect(r.totalSec).toBeCloseTo(180, 6);
  });

  it('handles very long ultras', () => {
    const r = generatePlan({ ...base, distanceKm: 250, goalSec: 40 * 3600 });
    expect(r.splits).toHaveLength(250);
    expect(r.totalSec).toBeCloseTo(40 * 3600, 3);
  });
});

describe('generatePlan — course mode (goal is for this course & day)', () => {
  it('slows the climb, speeds the descent, and still hits the goal exactly', () => {
    const r = generatePlan({ ...base, course: hillCourse() });
    const [k4, k5, k6] = [r.splits[3], r.splits[4], r.splits[5]];
    expect(r.totalSec).toBeCloseTo(3000, 6);
    expect(k5.paceSecPerUnit).toBeGreaterThan(300);
    expect(k6.paceSecPerUnit).toBeLessThan(300);
    expect(k5.paceSecPerUnit).toBeGreaterThan(k4.paceSecPerUnit);
    expect(k5.reasons.find((x) => x.kind === 'hill')!.secPerUnit).toBeGreaterThan(0);
    expect(k6.reasons.find((x) => x.kind === 'hill')!.secPerUnit).toBeLessThan(0);
  });

  it('keeps the rebalance residual tiny, so the visible reasons explain each split (mountain course)', () => {
    const points: [number, number][] = [];
    for (let d = 0; d <= 15.0001; d += 0.05) points.push([+d.toFixed(3), d < 7.5 ? 1450 + d * 120 : 1450 + (15 - d) * 120]);
    const mountain: CourseProfile = { name: 'M', sourceFile: null, distanceKm: 15, hasElevation: true, points, gainM: 900, lossM: 900, minM: 1450, maxM: 2350 };
    const r = generatePlan({ ...base, distanceKm: 15, goalSec: 9000, course: mountain });
    for (const s of r.splits) {
      const rebalance = s.reasons.find((x) => x.kind === 'rebalance')?.secPerUnit ?? 0;
      expect(Math.abs(rebalance)).toBeLessThan(Math.max(5, Math.abs(s.vsEvenSecPerUnit) * 0.1));
    }
  });

  it('explains every split exactly: reasons add up to the difference from even pace', () => {
    const r = generatePlan({ ...base, course: hillCourse(), tempC: 26, humidityPct: 70, surface: 'packed' });
    for (const s of r.splits) expect(sum(s.reasons.map((x) => x.secPerUnit))).toBeCloseTo(s.vsEvenSecPerUnit, 0);
  });

  it('does not change split shape for conditions that are the same all race', () => {
    const hot = generatePlan({ ...base, tempC: 28, humidityPct: 70, surface: 'technical', altitudeM: 1500 });
    hot.splits.forEach((s) => expect(s.paceSecPerUnit).toBeCloseTo(300, 6));
    expect(hot.flatEquivalentSec).toBeLessThan(3000);
  });

  it('only lists reasons that differ between splits (no heat/surface noise on every row)', () => {
    const hot = generatePlan({ ...base, tempC: 28, humidityPct: 70, surface: 'technical', altitudeM: 1500 });
    hot.splits.forEach((s) => expect(s.reasons).toEqual([]));
    const hilly = generatePlan({ ...base, course: hillCourse(), tempC: 28, humidityPct: 70 });
    const kinds = new Set(hilly.splits.flatMap((s) => s.reasons.map((r) => r.kind)));
    expect(kinds.has('heat')).toBe(false);
    expect(kinds.has('hill')).toBe(true);
  });
});

describe('generatePlan — flat mode (goal is a flat-road time)', () => {
  it('predicts a slower finish for heat, altitude and surface', () => {
    const r = generatePlan({ ...base, goalMode: 'flat', tempC: 28, humidityPct: 70, altitudeM: 1800, surface: 'technical' });
    expect(r.totalSec).toBeGreaterThan(3000);
    const kinds = r.splits[0].reasons.map((x) => x.kind).sort();
    expect(kinds).toEqual(['altitude', 'heat', 'surface']);
  });

  it('net-uphill courses predict slower than flat; hills cost more than they return', () => {
    const r = generatePlan({ ...base, goalMode: 'flat', course: hillCourse() });
    expect(r.totalSec).toBeGreaterThan(3000);
  });

  it('reasons add up to the difference from even pace', () => {
    const r = generatePlan({ ...base, goalMode: 'flat', course: hillCourse(), tempC: 30, humidityPct: 60 });
    for (const s of r.splits) expect(sum(s.reasons.map((x) => x.secPerUnit))).toBeCloseTo(s.vsEvenSecPerUnit, 0);
  });
});

describe('reason labels', () => {
  it('omits a zero climb or descent from the label', () => {
    const r = generatePlan({ ...base, course: hillCourse() });
    const k5 = r.splits[4].reasons.find((x) => x.kind === 'hill')!;
    expect(k5.label).toBe('Climbing +100 m');
  });
});

describe('course mapping and warnings', () => {
  it('stretches a course onto the plan distance and warns when they differ by more than 5%', () => {
    const r = generatePlan({ ...base, course: hillCourse(9) });
    expect(r.warnings.some((w) => w.kind === 'course-mismatch')).toBe(true);
    expect(r.totalSec).toBeCloseTo(3000, 6);
  });
  it('ignores courses without elevation but uses manual altitude', () => {
    const flat: CourseProfile = { ...hillCourse(), hasElevation: false };
    const r = generatePlan({ ...base, goalMode: 'flat', course: flat, altitudeM: 1300 });
    r.splits.forEach((s) => expect(s.paceSecPerUnit).toBeCloseTo(300 / (1 - 0.063), 4));
  });
  it('warns about dangerous heat, extrapolated altitude and implausible goals', () => {
    expect(generatePlan({ ...base, tempC: 38, humidityPct: 80 }).warnings.map((w) => w.kind)).toContain('heat-danger');
    expect(generatePlan({ ...base, altitudeM: 3500 }).warnings.map((w) => w.kind)).toContain('altitude-extrapolated');
    expect(generatePlan({ ...base, goalSec: 1200 }).warnings.map((w) => w.kind)).toContain('goal-too-fast');
    expect(generatePlan({ ...base, goalSec: 4 * 3600 }).warnings.map((w) => w.kind)).toContain('goal-too-slow');
  });
});

describe('plannedTimeAt', () => {
  it('interpolates within splits and matches the goal at the finish', () => {
    const r = generatePlan(base);
    expect(plannedTimeAt(r.splits, 0)).toBe(0);
    expect(plannedTimeAt(r.splits, 2.5)).toBeCloseTo(750, 6);
    expect(plannedTimeAt(r.splits, 10)).toBeCloseTo(3000, 6);
  });
});

describe('validatePlanInput', () => {
  it('accepts a normal plan', () => expect(validatePlanInput(base)).toEqual([]));
  it('rejects out-of-range values', () => {
    expect(validatePlanInput({ ...base, distanceKm: 0 })).toHaveLength(1);
    expect(validatePlanInput({ ...base, goalSec: 0 })).toHaveLength(1);
    expect(validatePlanInput({ ...base, humidityPct: 120, tempC: 70 })).toHaveLength(2);
  });
});
