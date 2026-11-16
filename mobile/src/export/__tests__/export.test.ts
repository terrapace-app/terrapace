import { buildCourse, parseGpx } from '../../course/gpx';
import { generatePlan } from '../../pacing/plan';
import type { SavedPlan } from '../../storage/types';
import { buildFit, buildGpx, exportFileBase, exportProblem } from '../course';
import { encodeFitCourse, fitCrc, toFitTime } from '../fit';

/** Independent FIT reader for tests: validates CRCs and returns messages by global number. */
function readFit(bytes: Uint8Array) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const headerSize = bytes[0];
  expect(headerSize).toBe(14);
  expect(String.fromCharCode(...bytes.subarray(8, 12))).toBe('.FIT');
  expect(dv.getUint16(12, true)).toBe(fitCrc(bytes.subarray(0, 12)));
  const dataSize = dv.getUint32(4, true);
  expect(bytes.length).toBe(14 + dataSize + 2);
  expect(dv.getUint16(bytes.length - 2, true)).toBe(fitCrc(bytes.subarray(0, bytes.length - 2)));
  const defs: Record<number, { global: number; fields: { num: number; size: number; type: number }[] }> = {};
  const msgs: { global: number; f: Record<number, number | string> }[] = [];
  let off = 14;
  while (off < 14 + dataSize) {
    const h = bytes[off++];
    const local = h & 0x0f;
    if (h & 0x40) {
      const global = dv.getUint16(off + 2, true);
      const n = bytes[off + 4];
      off += 5;
      const fields = [];
      for (let i = 0; i < n; i++, off += 3) fields.push({ num: bytes[off], size: bytes[off + 1], type: bytes[off + 2] });
      defs[local] = { global, fields };
    } else {
      const d = defs[local];
      const f: Record<number, number | string> = {};
      for (const fd of d.fields) {
        if (fd.type === 0x07) f[fd.num] = String.fromCharCode(...bytes.subarray(off, off + fd.size)).replace(/\0.*$/, '');
        else if (fd.type === 0x85) f[fd.num] = dv.getInt32(off, true);
        else if (fd.size === 4) f[fd.num] = dv.getUint32(off, true);
        else if (fd.size === 2) f[fd.num] = dv.getUint16(off, true);
        else f[fd.num] = bytes[off];
        off += fd.size;
      }
      msgs.push({ global: d.global, f });
    }
  }
  return msgs;
}

function track(km: number, ele: (d: number) => number) {
  const pts: string[] = [];
  for (let d = 0; d <= km * 1000; d += 10) pts.push(`<trkpt lat="${(45 + d / 111195).toFixed(7)}" lon="7"><ele>${ele(d / 1000).toFixed(1)}</ele></trkpt>`);
  return `<gpx><trk><name>Test</name><trkseg>${pts.join('')}</trkseg></trk></gpx>`;
}

const plan = (over: Partial<SavedPlan> = {}): SavedPlan => ({
  id: 'p',
  name: 'Hill 5K',
  raceKind: '5k',
  distanceKm: 5,
  goalSec: 25 * 60,
  units: 'km',
  goalMode: 'course',
  surface: 'road',
  tempC: null,
  humidityPct: null,
  altitudeM: null,
  course: buildCourse(parseGpx(track(5, (d) => (d < 2 ? 0 : d < 3 ? (d - 2) * 60 : 60))), 't.gpx'),
  createdAt: 0,
  updatedAt: 0,
  ...over,
});

describe('FIT encoder', () => {
  it('writes valid header and file CRCs', () => {
    const bytes = encodeFitCourse({
      name: 'Test',
      start: new Date(Date.UTC(2026, 0, 1)),
      records: [
        { lat: 45, lon: 7, altM: 100, distM: 0, elapsedSec: 0 },
        { lat: 45.001, lon: 7, altM: 101, distM: 111, elapsedSec: 30 },
      ],
      coursePoints: [],
    });
    readFit(bytes);
  });

  it('converts to the FIT epoch (1989-12-31)', () => {
    expect(toFitTime(Date.UTC(1989, 11, 31))).toBe(0);
    expect(toFitTime(Date.UTC(1990, 0, 1))).toBe(86400);
  });
});

describe('Garmin course export from a plan', () => {
  it('produces a FIT course: file_id(course) → course → lap → start → records → points → stop', () => {
    const p = plan();
    const msgs = readFit(buildFit(p, new Date(Date.UTC(2026, 5, 1, 8))));
    const order = msgs.map((m) => m.global);
    expect(order[0]).toBe(0);
    expect(msgs[0].f[0]).toBe(6); // file type: course
    expect(order.slice(1, 4)).toEqual([31, 19, 21]);
    expect(order[order.length - 1]).toBe(21);
    expect(msgs[msgs.length - 1].f[1]).toBe(4); // stop_all
    expect(msgs[1].f[5]).toBe('Hill 5K');

    const records = msgs.filter((m) => m.global === 20);
    expect(records.length).toBe(p.course!.points.length);
    const ts = records.map((r) => r.f[253] as number);
    for (let i = 1; i < ts.length; i++) expect(ts[i]).toBeGreaterThanOrEqual(ts[i - 1]);
    // Planned duration matches the plan within rounding.
    expect(ts[ts.length - 1] - ts[0]).toBeCloseTo(generatePlan(p).totalSec, -1);
    // Course points: one at the start of each split, named with that split's target.
    const cps = msgs.filter((m) => m.global === 32);
    expect(cps).toHaveLength(5);
    expect(cps[0].f[4]).toBe(0);
    expect(String(cps[0].f[6])).toMatch(/^KM1 \d+:\d\d$/);
    expect(String(cps[2].f[6])).toMatch(/^KM3 /);
    expect(cps[2].f[4]).toBeCloseTo(200000, -3); // 2 km, in cm
  });

  it('records slower planned pace on the climb (Virtual Partner follows the plan)', () => {
    const records = readFit(buildFit(plan())).filter((m) => m.global === 20);
    const at = (km: number) => records.find((r) => (r.f[5] as number) >= km * 100000)!.f[253] as number;
    const flatKm = at(2) - at(1);
    const climbKm = at(3) - at(2);
    expect(climbKm).toBeGreaterThan(flatKm);
  });

  it('produces a GPX course with timed track points and split waypoints', () => {
    const p = plan();
    const text = buildGpx(p, new Date(Date.UTC(2026, 5, 1, 8)));
    const parsed = parseGpx(text);
    expect(parsed.name).toBe('Hill 5K');
    expect(parsed.points.length).toBe(p.course!.points.length);
    const times = [...text.matchAll(/<trkpt[^>]*>.*?<time>([^<]+)<\/time>/g)].map((m) => Date.parse(m[1]));
    expect((times[times.length - 1] - times[0]) / 1000).toBeCloseTo(generatePlan(p).totalSec, -1);
    expect((text.match(/<wpt /g) ?? []).length).toBe(6); // 5 split starts + finish
    expect(text).toContain('<name>Finish</name>');
  });

  it('escapes XML in names', () => {
    expect(buildGpx(plan({ name: 'Hills & <Dales>' }))).toContain('Hills &amp; &lt;Dales&gt;');
  });

  it('explains when a plan cannot be exported', () => {
    expect(exportProblem(plan({ course: null }))).toBe('no-course');
    expect(exportProblem(plan({ course: { ...plan().course!, coords: undefined } }))).toBe('no-positions');
    expect(exportProblem(plan())).toBeNull();
  });

  it('makes safe file names', () => {
    expect(exportFileBase(plan({ name: 'Boston / BQ 3:25!' }))).toBe('Boston-BQ-3-25');
  });
});
