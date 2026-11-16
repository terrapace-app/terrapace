import { elevationAt } from '../course/profile';
import { generatePlan, plannedTimeAt } from '../pacing/plan';
import { formatPace } from '../pacing/units';
import { displayName } from '../storage/defaults';
import type { SavedPlan } from '../storage/types';
import { encodeFitCourse } from './fit';

export type ExportProblem = 'no-course' | 'no-positions';

export function exportProblem(plan: SavedPlan): ExportProblem | null {
  if (!plan.course) return 'no-course';
  if (!plan.course.coords || plan.course.coords.length < 2) return 'no-positions';
  return null;
}

interface Sample {
  lat: number;
  lon: number;
  altM: number | null;
  distM: number;
  elapsedSec: number;
}

/** Route samples with planned elapsed time from the plan's adaptive splits. */
type Mark = Sample & { name: string; desc: string };

function samples(plan: SavedPlan): { route: Sample[]; marks: Mark[]; finish: Mark } {
  const course = plan.course!;
  const coords = course.coords!;
  const result = generatePlan(plan);
  const scale = plan.distanceKm / course.distanceKm; // course km → plan km
  const route = course.points.map(([km, ele], i) => ({
    lat: coords[i][0],
    lon: coords[i][1],
    altM: course.hasElevation ? ele : null,
    distM: km * 1000,
    elapsedSec: plannedTimeAt(result.splits, km * scale),
  }));
  const unit = plan.units === 'mi' ? 'mi' : 'km';
  const mark = (planKm: number, elapsedSec: number, name: string, desc: string) => {
    const courseKm = planKm / scale;
    return {
      ...positionAt(course.points, coords, courseKm),
      altM: course.hasElevation ? elevationAt(course.points, courseKm) : null,
      distM: courseKm * 1000,
      elapsedSec,
      name,
      desc,
    };
  };
  // One marker at the START of each split, named with that split's target pace.
  const marks = result.splits.map((s, i) => {
    const why = s.reasons.filter((r) => r.kind !== 'rebalance').map((r) => r.label).join(', ');
    return mark(
      s.startKm,
      i === 0 ? 0 : result.splits[i - 1].cumulativeSec,
      `${unit.toUpperCase()}${s.index} ${formatPace(s.paceSecPerUnit)}`,
      `${unit === 'mi' ? 'Mile' : 'KM'} ${s.index}: target ${formatPace(s.paceSecPerUnit)}/${unit}${why ? ` (${why})` : ''}.`,
    );
  });
  const last = result.splits[result.splits.length - 1];
  const finish = mark(last.endKm, last.cumulativeSec, 'Finish', 'Finish');
  return { route, marks, finish };
}

function positionAt(points: [number, number][], coords: [number, number][], km: number): { lat: number; lon: number } {
  const n = points.length;
  if (km <= points[0][0]) return { lat: coords[0][0], lon: coords[0][1] };
  for (let i = 1; i < n; i++) {
    if (km <= points[i][0]) {
      const t = (km - points[i - 1][0]) / (points[i][0] - points[i - 1][0] || 1);
      return { lat: coords[i - 1][0] + (coords[i][0] - coords[i - 1][0]) * t, lon: coords[i - 1][1] + (coords[i][1] - coords[i - 1][1]) * t };
    }
  }
  return { lat: coords[n - 1][0], lon: coords[n - 1][1] };
}

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Planned start used for timestamps: the next whole hour. Only the differences between timestamps matter. */
export function plannedStart(now = new Date()): Date {
  const d = new Date(now);
  d.setUTCMinutes(0, 0, 0);
  d.setUTCHours(d.getUTCHours() + 1);
  return d;
}

export function buildGpx(plan: SavedPlan, start = plannedStart()): string {
  const { route, marks, finish } = samples(plan);
  const name = displayName(plan);
  const iso = (sec: number) => new Date(start.getTime() + Math.round(sec) * 1000).toISOString().replace('.000Z', 'Z');
  const ele = (m: number | null) => (m == null ? '' : `<ele>${m.toFixed(1)}</ele>`);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="TerraPace" xmlns="http://www.topografix.com/GPX/1/1">',
    `<metadata><name>${xml(name)}</name><desc>${xml(`TerraPace plan · goal ${Math.floor(plan.goalSec / 3600)}:${String(Math.floor((plan.goalSec % 3600) / 60)).padStart(2, '0')}:${String(plan.goalSec % 60).padStart(2, '0')}. Timestamps follow the planned pace.`)}</desc></metadata>`,
    ...[...marks, finish].map((m) => `<wpt lat="${m.lat.toFixed(6)}" lon="${m.lon.toFixed(6)}">${ele(m.altM)}<time>${iso(m.elapsedSec)}</time><name>${xml(m.name)}</name><desc>${xml(m.desc)}</desc><type>Generic</type></wpt>`),
    `<trk><name>${xml(name)}</name><type>running</type><trkseg>`,
    ...route.map((r) => `<trkpt lat="${r.lat.toFixed(6)}" lon="${r.lon.toFixed(6)}">${ele(r.altM)}<time>${iso(r.elapsedSec)}</time></trkpt>`),
    '</trkseg></trk>',
    '</gpx>',
    '',
  ].join('\n');
}

export function buildFit(plan: SavedPlan, start = plannedStart()): Uint8Array {
  const { route, marks } = samples(plan);
  return encodeFitCourse({
    name: displayName(plan),
    start,
    records: route,
    coursePoints: marks.map((m) => ({ lat: m.lat, lon: m.lon, distM: m.distM, elapsedSec: m.elapsedSec, name: m.name })),
  });
}

export function exportFileBase(plan: SavedPlan): string {
  return (
    displayName(plan)
      .replace(/[^A-Za-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'terrapace-plan'
  );
}
