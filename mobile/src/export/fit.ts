/**
 * Minimal FIT "course" file encoder (FIT protocol 1.0, little-endian).
 * Message layout follows the FIT SDK course-file cookbook:
 *   file_id → course → lap → event(start) → record… → course_point… → event(stop)
 * Record timestamps carry the planned pace, so a watch's Virtual Partner follows the plan.
 */

export interface FitCourseInput {
  name: string;
  /** Planned start time (Date) — record timestamps are start + planned elapsed seconds. */
  start: Date;
  /** Route samples in order: lat/lon (deg), altitude (m or null), distance along route (m), planned elapsed (s). */
  records: { lat: number; lon: number; altM: number | null; distM: number; elapsedSec: number }[];
  /** Split markers shown on the watch. Name is truncated to 15 characters. */
  coursePoints: { lat: number; lon: number; distM: number; elapsedSec: number; name: string }[];
}

const FIT_EPOCH_MS = Date.UTC(1989, 11, 31, 0, 0, 0);
export const toFitTime = (d: Date | number) => Math.round(((typeof d === 'number' ? d : d.getTime()) - FIT_EPOCH_MS) / 1000);
export const toSemicircles = (deg: number) => Math.round(deg * (2 ** 31 / 180));

// Base types
const ENUM = 0x00;
const UINT8 = 0x02;
const UINT16 = 0x84;
const SINT32 = 0x85;
const UINT32 = 0x86;
const STRING = 0x07;
const SIZE: Record<number, number> = { [ENUM]: 1, [UINT8]: 1, [UINT16]: 2, [SINT32]: 4, [UINT32]: 4 };

type Field = [num: number, baseType: number, size?: number];

const CRC_TABLE = [0x0000, 0xcc01, 0xd801, 0x1400, 0xf001, 0x3c00, 0x2800, 0xe401, 0xa001, 0x6c00, 0x7800, 0xb401, 0x5000, 0x9c01, 0x8801, 0x4400];

export function fitCrc(bytes: Uint8Array, crc = 0): number {
  for (const b of bytes) {
    let tmp = CRC_TABLE[crc & 0xf];
    crc = (crc >> 4) & 0x0fff;
    crc = crc ^ tmp ^ CRC_TABLE[b & 0xf];
    tmp = CRC_TABLE[crc & 0xf];
    crc = (crc >> 4) & 0x0fff;
    crc = crc ^ tmp ^ CRC_TABLE[(b >> 4) & 0xf];
  }
  return crc;
}

class Writer {
  private buf: number[] = [];
  u8(v: number) {
    this.buf.push(v & 0xff);
  }
  u16(v: number) {
    this.u8(v);
    this.u8(v >> 8);
  }
  u32(v: number) {
    this.u16(v & 0xffff);
    this.u16((v >>> 16) & 0xffff);
  }
  s32(v: number) {
    this.u32(v >>> 0);
  }
  str(s: string, size: number) {
    // ASCII-safe: non-ASCII characters are replaced so byte length == character length.
    const clean = s.replace(/[^\x20-\x7e]/g, '?').slice(0, size - 1);
    for (let i = 0; i < size; i++) this.u8(i < clean.length ? clean.charCodeAt(i) : 0);
  }
  value(baseType: number, size: number, v: number | string) {
    if (baseType === STRING) return this.str(String(v), size);
    if (baseType === SINT32) return this.s32(v as number);
    if (size === 1) return this.u8(v as number);
    if (size === 2) return this.u16(v as number);
    return this.u32(v as number);
  }
  bytes() {
    return Uint8Array.from(this.buf);
  }
}

export function encodeFitCourse(input: FitCourseInput): Uint8Array {
  if (input.records.length < 2) throw new Error('A course needs at least two points.');
  const w = new Writer();
  const defs = new Map<number, Field[]>();

  const define = (local: number, global: number, fields: Field[]) => {
    defs.set(local, fields);
    w.u8(0x40 | local);
    w.u8(0); // reserved
    w.u8(0); // little-endian
    w.u16(global);
    w.u8(fields.length);
    for (const [num, type, size] of fields) {
      w.u8(num);
      w.u8(size ?? SIZE[type]);
      w.u8(type);
    }
  };
  const data = (local: number, values: (number | string)[]) => {
    const fields = defs.get(local)!;
    w.u8(local);
    fields.forEach(([, type, size], i) => w.value(type, size ?? SIZE[type], values[i]));
  };

  const t0 = toFitTime(input.start);
  const first = input.records[0];
  const last = input.records[input.records.length - 1];
  const totalSec = last.elapsedSec;
  const alt = (m: number | null) => (m == null ? 0xffff : Math.max(0, Math.min(0xfffe, Math.round((m + 500) * 5))));

  // file_id: type=course(6), manufacturer=development(255)
  define(0, 0, [[0, ENUM], [1, UINT16], [2, UINT16], [4, UINT32]]);
  data(0, [6, 255, 0, t0]);

  // course: sport=running(1), name
  define(1, 31, [[4, ENUM], [5, STRING, 24]]);
  data(1, [1, input.name || 'TerraPace course']);

  // lap summarising the whole course
  define(2, 19, [[253, UINT32], [2, UINT32], [3, SINT32], [4, SINT32], [5, SINT32], [6, SINT32], [7, UINT32], [8, UINT32], [9, UINT32]]);
  data(2, [
    t0,
    t0,
    toSemicircles(first.lat),
    toSemicircles(first.lon),
    toSemicircles(last.lat),
    toSemicircles(last.lon),
    Math.round(totalSec * 1000),
    Math.round(totalSec * 1000),
    Math.round(last.distM * 100),
  ]);

  // event: timer start / stop_all
  define(3, 21, [[253, UINT32], [0, ENUM], [1, ENUM], [4, UINT8]]);
  data(3, [t0, 0, 0, 0]);

  // records
  define(4, 20, [[253, UINT32], [0, SINT32], [1, SINT32], [2, UINT16], [5, UINT32]]);
  for (const r of input.records) data(4, [t0 + Math.round(r.elapsedSec), toSemicircles(r.lat), toSemicircles(r.lon), alt(r.altM), Math.round(r.distM * 100)]);

  // course points (generic = 0)
  define(5, 32, [[1, UINT32], [2, SINT32], [3, SINT32], [4, UINT32], [5, ENUM], [6, STRING, 16]]);
  for (const c of input.coursePoints) data(5, [t0 + Math.round(c.elapsedSec), toSemicircles(c.lat), toSemicircles(c.lon), Math.round(c.distM * 100), 0, c.name]);

  data(3, [t0 + Math.round(totalSec), 0, 4, 0]);

  const body = w.bytes();
  const header = new Uint8Array(14);
  const dv = new DataView(header.buffer);
  header[0] = 14;
  header[1] = 0x10; // protocol 1.0
  dv.setUint16(2, 2093, true); // profile version 20.93
  dv.setUint32(4, body.length, true);
  header.set([0x2e, 0x46, 0x49, 0x54], 8); // ".FIT"
  dv.setUint16(12, fitCrc(header.subarray(0, 12)), true);

  const out = new Uint8Array(14 + body.length + 2);
  out.set(header, 0);
  out.set(body, 14);
  const crc = fitCrc(out.subarray(0, 14 + body.length));
  out[out.length - 2] = crc & 0xff;
  out[out.length - 1] = crc >> 8;
  return out;
}
