/** A course elevation profile: [distanceKm, elevationM] pairs, evenly spaced, starting at 0. */
export interface CourseProfile {
  name: string;
  sourceFile: string | null;
  distanceKm: number;
  hasElevation: boolean;
  points: [number, number][];
  /**
   * [lat, lon] for each entry in `points` (same spacing). Kept only on the phone so the course can be
   * exported to Garmin; absent for courses imported before v1 export support or files without positions.
   */
  coords?: [number, number][];
  gainM: number;
  lossM: number;
  minM: number;
  maxM: number;
}

/** Linear interpolation of elevation at `km` (clamped to the course ends). */
export function elevationAt(points: [number, number][], km: number): number {
  const n = points.length;
  if (n === 0) return 0;
  if (km <= points[0][0]) return points[0][1];
  if (km >= points[n - 1][0]) return points[n - 1][1];
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (points[mid][0] <= km) lo = mid;
    else hi = mid;
  }
  const [x0, y0] = points[lo];
  const [x1, y1] = points[hi];
  return x1 === x0 ? y0 : y0 + ((y1 - y0) * (km - x0)) / (x1 - x0);
}

/**
 * Total climb and descent of a profile. Changes smaller than `thresholdM` are ignored
 * (hysteresis), so leftover GPS jitter does not add up to fake climbing.
 */
export function gainLoss(points: [number, number][], thresholdM = 0): { gainM: number; lossM: number } {
  let gainM = 0;
  let lossM = 0;
  if (points.length === 0) return { gainM, lossM };
  let ref = points[0][1];
  for (let k = 1; k < points.length; k++) {
    const d = points[k][1] - ref;
    if (d > thresholdM) {
      gainM += d;
      ref = points[k][1];
    } else if (d < -thresholdM) {
      lossM -= d;
      ref = points[k][1];
    }
  }
  return { gainM, lossM };
}
