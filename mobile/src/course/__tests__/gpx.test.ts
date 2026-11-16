import { GpxError, buildCourse, courseFromGpxText, haversineM, parseGpx } from '../gpx';
import { elevationAt } from '../profile';

/** Builds a straight north-bound GPX track with the given elevation function. */
function makeGpx(km: number, ele: ((d: number) => number) | null, tag: 'trkpt' | 'rtept' = 'trkpt', name = 'Test Course') {
  const stepM = 10;
  const degPerM = 1 / 111195;
  const pts: string[] = [];
  for (let d = 0; d <= km * 1000; d += stepM) {
    const e = ele ? `<ele>${ele(d / 1000).toFixed(2)}</ele>` : '';
    pts.push(`<${tag} lat="${(45 + d * degPerM).toFixed(7)}" lon='7.0'>${e}</${tag}>`);
  }
  const body = tag === 'trkpt' ? `<trk><name>${name}</name><trkseg>${pts.join('')}</trkseg></trk>` : `<rte><name>${name}</name>${pts.join('')}</rte>`;
  return `<?xml version="1.0"?><gpx version="1.1" creator="test">${body}</gpx>`;
}

describe('parseGpx', () => {
  it('reads track points with elevation and the track name', () => {
    const p = parseGpx(makeGpx(1, () => 100));
    expect(p.name).toBe('Test Course');
    expect(p.points.length).toBe(101);
    expect(p.points[0].ele).toBe(100);
  });
  it('falls back to route points', () => {
    expect(parseGpx(makeGpx(1, () => 5, 'rtept')).points.length).toBe(101);
  });
  it('decodes XML entities in names', () => {
    expect(parseGpx(makeGpx(1, () => 0, 'trkpt', 'Hills &amp; Dales')).name).toBe('Hills & Dales');
  });
  it('rejects non-GPX text', () => {
    expect(() => parseGpx('{"not":"gpx"}')).toThrow(GpxError);
  });
});

describe('buildCourse', () => {
  it('measures distance accurately', () => {
    const c = courseFromGpxText(makeGpx(5, () => 50), 'flat.gpx');
    expect(c.distanceKm).toBeCloseTo(5, 1);
    expect(c.gainM).toBe(0);
  });

  it('smooths GPS noise so jitter does not create fake climbing', () => {
    let seed = 1;
    const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 6; // ±3 m
    const c = courseFromGpxText(makeGpx(5, () => 100 + noise()), 'noisy.gpx');
    expect(c.gainM).toBeLessThan(15);
  });

  it('keeps real climbs (100 m over 1 km)', () => {
    const c = courseFromGpxText(makeGpx(3, (d) => (d < 1 ? 0 : d < 2 ? (d - 1) * 100 : 100)), 'climb.gpx');
    expect(c.gainM).toBeGreaterThan(90);
    expect(c.gainM).toBeLessThan(105);
    expect(elevationAt(c.points, 2.5)).toBeCloseTo(100, 0);
  });

  it('marks courses without elevation', () => {
    const c = courseFromGpxText(makeGpx(2, null), 'noele.gpx');
    expect(c.hasElevation).toBe(false);
    expect(c.distanceKm).toBeCloseTo(2, 1);
  });

  it('fills gaps where some points lack elevation', () => {
    const parsed = parseGpx(makeGpx(1, () => 10));
    parsed.points[50].ele = null;
    const c = buildCourse(parsed, 'gap.gpx');
    expect(c.hasElevation).toBe(true);
    expect(c.minM).toBe(10);
  });

  it('rejects files without points and courses under 200 m', () => {
    expect(() => courseFromGpxText('<gpx></gpx>', 'empty.gpx')).toThrow(/No track or route points/);
    expect(() => courseFromGpxText(makeGpx(0.1, () => 0), 'tiny.gpx')).toThrow(/shorter than 200 m/);
  });

  it('uses the file name when the GPX has no name', () => {
    const text = makeGpx(1, () => 0).replace(/<name>.*?<\/name>/, '');
    expect(courseFromGpxText(text, 'Sunday Loop.gpx').name).toBe('Sunday Loop');
  });
});

describe('haversineM', () => {
  it('measures one degree of latitude as ~111.2 km', () => {
    expect(haversineM({ lat: 0, lon: 0 }, { lat: 1, lon: 0 }) / 1000).toBeCloseTo(111.2, 1);
  });
});
