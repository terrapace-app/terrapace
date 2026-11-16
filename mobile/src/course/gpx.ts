import { CourseProfile, gainLoss } from './profile';

export interface GpxPoint {
  lat: number;
  lon: number;
  ele: number | null;
}

export type GpxErrorCode = 'not-gpx' | 'no-points' | 'too-short' | 'too-large';

export class GpxError extends Error {
  constructor(public code: GpxErrorCode, message: string) {
    super(message);
    this.name = 'GpxError';
  }
}

export const MAX_GPX_BYTES = 25 * 1024 * 1024;
/** Resampling step and smoothing window used to remove GPS elevation noise. */
export const RESAMPLE_M = 20;
export const SMOOTH_WINDOW_M = 200;
/** Spacing of the stored profile. */
export const STORE_STEP_M = 50;
/** Elevation changes below this are treated as noise when totalling gain/loss. */
export const GAIN_THRESHOLD_M = 3;

const num = (s: string | undefined) => (s == null ? NaN : parseFloat(s));

/** Parses track points (trkpt) or, if there are none, route points (rtept). */
export function parseGpx(text: string): { name: string | null; points: GpxPoint[] } {
  if (text.length > MAX_GPX_BYTES) throw new GpxError('too-large', 'This file is larger than 25 MB.');
  if (!/<gpx[\s>]/i.test(text)) throw new GpxError('not-gpx', 'This file is not a GPX file.');
  const read = (tag: 'trkpt' | 'rtept') => {
    const out: GpxPoint[] = [];
    const re = new RegExp(`<${tag}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</${tag}>)`, 'gi');
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      const attrs = m[1];
      const lat = num(/\blat\s*=\s*["']([^"']+)["']/i.exec(attrs)?.[1]);
      const lon = num(/\blon\s*=\s*["']([^"']+)["']/i.exec(attrs)?.[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
      const ele = num(/<ele>\s*([^<\s]+)\s*<\/ele>/i.exec(m[2] ?? '')?.[1]);
      out.push({ lat, lon, ele: Number.isFinite(ele) ? ele : null });
    }
    return out;
  };
  let points = read('trkpt');
  if (points.length < 2) points = read('rtept');
  const nameMatch = /<(?:trk|rte|metadata)\b[^>]*>[\s\S]*?<name>\s*(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?\s*<\/name>/i.exec(text);
  return { name: nameMatch ? decodeEntities(nameMatch[1].trim()) || null : null, points };
}

function decodeEntities(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

export function haversineM(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const R = 6371008.8;
  const r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r;
  const dLon = (b.lon - a.lon) * r;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** Builds a smoothed, evenly spaced elevation profile from parsed GPX points. */
export function buildCourse(parsed: { name: string | null; points: GpxPoint[] }, sourceFile: string | null): CourseProfile {
  const pts = parsed.points;
  if (pts.length < 2) throw new GpxError('no-points', 'No track or route points were found in this file.');

  const cum: number[] = [0];
  for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + haversineM(pts[k - 1], pts[k]));
  const totalM = cum[cum.length - 1];
  if (totalM < 200) throw new GpxError('too-short', 'This course is shorter than 200 m.');

  const withEle = pts.filter((p) => p.ele != null).length;
  const hasElevation = withEle >= Math.max(2, pts.length * 0.5);
  const fallbackName = sourceFile ? sourceFile.replace(/\.gpx$/i, '') : 'Imported course';
  const name = (parsed.name || fallbackName).slice(0, 80);

  if (!hasElevation) {
    const distanceKm = totalM / 1000;
    // No elevation: keep a flat profile, plus positions every ~50 m so the route can still be exported.
    const step = Math.max(1, Math.round(pts.length / Math.max(2, totalM / STORE_STEP_M)));
    const idx = pts.map((_, k) => k).filter((k) => k % step === 0 || k === pts.length - 1);
    return {
      name,
      sourceFile,
      distanceKm,
      hasElevation: false,
      points: idx.map((k) => [Math.round(cum[k]) / 1000, 0] as [number, number]),
      coords: idx.map((k) => [+pts[k].lat.toFixed(6), +pts[k].lon.toFixed(6)] as [number, number]),
      gainM: 0,
      lossM: 0,
      minM: 0,
      maxM: 0,
    };
  }

  // Elevation at each original point, filling gaps by interpolating between known neighbours.
  const ele = fillGaps(pts.map((p) => p.ele));

  // Resample onto an even distance grid.
  const n = Math.max(2, Math.floor(totalM / RESAMPLE_M) + 1);
  const grid: number[] = [];
  const gridPos: [number, number][] = [];
  let j = 0;
  for (let k = 0; k < n; k++) {
    const d = k === n - 1 ? totalM : k * RESAMPLE_M;
    while (j < cum.length - 2 && cum[j + 1] < d) j++;
    const span = cum[j + 1] - cum[j];
    const t = Math.max(0, Math.min(1, span > 0 ? (d - cum[j]) / span : 0));
    grid.push(ele[j] + (ele[j + 1] - ele[j]) * t);
    gridPos.push([pts[j].lat + (pts[j + 1].lat - pts[j].lat) * t, pts[j].lon + (pts[j + 1].lon - pts[j].lon) * t]);
  }

  // Centred moving average over SMOOTH_WINDOW_M.
  const half = Math.max(1, Math.round(SMOOTH_WINDOW_M / RESAMPLE_M / 2));
  const smooth = grid.map((_, k) => {
    let sum = 0;
    let c = 0;
    for (let q = Math.max(0, k - half); q <= Math.min(grid.length - 1, k + half); q++) {
      sum += grid[q];
      c++;
    }
    return sum / c;
  });
  const fine: [number, number][] = smooth.map((e, k) => [(k === n - 1 ? totalM : k * RESAMPLE_M) / 1000, e]);
  const { gainM, lossM } = gainLoss(fine, GAIN_THRESHOLD_M);

  // Store at a coarser spacing to keep saved plans small.
  const every = Math.max(1, Math.round(STORE_STEP_M / RESAMPLE_M));
  const keep = (k: number) => k % every === 0 || k === fine.length - 1;
  const points: [number, number][] = fine.filter((_, k) => keep(k)).map(([d, e]) => [Math.round(d * 1000) / 1000, Math.round(e * 10) / 10]);
  const coords: [number, number][] = gridPos.filter((_, k) => keep(k)).map(([la, lo]) => [+la.toFixed(6), +lo.toFixed(6)]);

  return {
    name,
    sourceFile,
    distanceKm: totalM / 1000,
    hasElevation: true,
    points,
    coords,
    gainM: Math.round(gainM),
    lossM: Math.round(lossM),
    minM: Math.round(Math.min(...smooth)),
    maxM: Math.round(Math.max(...smooth)),
  };
}

function fillGaps(values: (number | null)[]): number[] {
  const out = values.slice();
  const known = out.map((v, k) => (v == null ? -1 : k)).filter((k) => k >= 0);
  for (let k = 0; k < out.length; k++) {
    if (out[k] != null) continue;
    const prev = [...known].reverse().find((q) => q < k);
    const next = known.find((q) => q > k);
    if (prev == null) out[k] = out[next!];
    else if (next == null) out[k] = out[prev];
    else out[k] = out[prev]! + ((out[next]! - out[prev]!) * (k - prev)) / (next - prev);
  }
  return out as number[];
}

export function courseFromGpxText(text: string, sourceFile: string | null): CourseProfile {
  return buildCourse(parseGpx(text), sourceFile);
}
