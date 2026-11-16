import { addFix, createTracker, currentPaceSecPerKm, elapsedSec, finish, pause, resume, splitDurations, start } from '../tracker';

const M_PER_DEG_LAT = 111195;
const T0 = 1_700_000_000_000;

/** Fix `m` metres north of the start, `sec` seconds after T0. */
const at = (m: number, sec: number, accuracyM: number | null = 5) => ({
  lat: 45 + m / M_PER_DEG_LAT,
  lon: 7,
  accuracyM,
  timestamp: T0 + sec * 1000,
});

/** Runs at `speed` m/s for `sec` seconds, one fix per second. */
function runFor(sec: number, speed: number, unitKm = 1) {
  let s = start(createTracker(), T0);
  for (let t = 0; t <= sec; t++) s = addFix(s, at(t * speed, t), unitKm);
  return s;
}

describe('run tracker', () => {
  it('accumulates distance from steady fixes', () => {
    const s = runFor(300, 3.333); // ~1 km in 5 min
    expect(s.distanceKm).toBeCloseTo(1, 2);
  });

  it('records split times at each km boundary', () => {
    const s = runFor(620, 4); // 4 m/s → 1 km every 250 s
    const d = splitDurations(s);
    expect(d).toHaveLength(2);
    expect(d[0]).toBeCloseTo(250, 0);
    expect(d[1]).toBeCloseTo(250, 0);
  });

  it('records mile splits', () => {
    const s = runFor(700, 4, 1.609344);
    expect(splitDurations(s)[0]).toBeCloseTo(1609.344 / 4, 0);
  });

  it('measures current pace over the last 30 s', () => {
    const s = runFor(120, 4);
    expect(currentPaceSecPerKm(s)).toBeCloseTo(250, 0);
  });

  it('ignores inaccurate fixes', () => {
    let s = start(createTracker(), T0);
    s = addFix(s, at(0, 0), 1);
    s = addFix(s, at(500, 10, 80), 1);
    expect(s.distanceKm).toBe(0);
    expect(s.rejectedFixes).toBe(1);
  });

  it('ignores impossible GPS jumps but recovers if they persist', () => {
    let s = start(createTracker(), T0);
    s = addFix(s, at(0, 0), 1);
    s = addFix(s, at(1000, 1), 1); // 1000 m in 1 s
    expect(s.distanceKm).toBe(0);
    s = addFix(s, at(1003, 2), 1);
    s = addFix(s, at(1006, 3), 1); // 3rd rejection resets the anchor
    s = addFix(s, at(1010, 4), 1);
    expect(s.distanceKm * 1000).toBeCloseTo(4, 0);
  });

  it('ignores standing-still jitter', () => {
    let s = start(createTracker(), T0);
    for (let t = 0; t < 60; t++) s = addFix(s, at(t % 2 ? 1.5 : 0, t), 1);
    expect(s.distanceKm).toBe(0);
  });

  it('pauses time and distance, then resumes', () => {
    let s = start(createTracker(), T0);
    s = addFix(s, at(0, 0), 1);
    s = addFix(s, at(400, 100), 1);
    s = pause(s, T0 + 100_000);
    expect(elapsedSec(s, T0 + 500_000)).toBeCloseTo(100, 6);
    s = addFix(s, at(2000, 300), 1); // moved while paused: not counted
    s = resume(s, T0 + 400_000);
    s = addFix(s, at(2000, 400), 1);
    s = addFix(s, at(2400, 500), 1);
    expect(s.distanceKm).toBeCloseTo(0.8, 2);
    expect(elapsedSec(s, T0 + 500_000)).toBeCloseTo(200, 6);
  });

  it('freezes elapsed time on finish', () => {
    let s = start(createTracker(), T0);
    s = finish(s, T0 + 60_000);
    expect(s.status).toBe('finished');
    expect(elapsedSec(s, T0 + 999_000)).toBeCloseTo(60, 6);
  });

  it('does nothing before start', () => {
    const s = addFix(createTracker(), at(0, 0), 1);
    expect(s.acceptedFixes).toBe(0);
  });
});
