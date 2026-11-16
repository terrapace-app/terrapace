export const KM_PER_MI = 1.609344;

export type Units = 'km' | 'mi';

export const unitKm = (u: Units) => (u === 'mi' ? KM_PER_MI : 1);

/** Converts a pace in seconds per km to seconds per display unit. */
export const paceToUnit = (secPerKm: number, u: Units) => secPerKm * unitKm(u);

export const kmToUnit = (km: number, u: Units) => km / unitKm(u);
export const unitToKm = (v: number, u: Units) => v * unitKm(u);

/** "m:ss" — rounds to the nearest second without ever printing ":60". */
export function formatPace(secPerUnit: number): string {
  if (!Number.isFinite(secPerUnit) || secPerUnit <= 0) return '--:--';
  const total = Math.round(secPerUnit);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** "h:mm:ss", or "m:ss" under an hour. Negative values are formatted by magnitude. */
export function formatDuration(sec: number): string {
  if (!Number.isFinite(sec)) return '--:--';
  const total = Math.round(Math.abs(sec));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

/** Signed delta like "+0:12" / "−1:05" (true minus sign for readability). */
export function formatDelta(sec: number): string {
  const r = Math.round(sec);
  if (r === 0) return '±0:00';
  return `${r > 0 ? '+' : '−'}${formatDuration(r)}`;
}

export function hmsToSeconds(h: number, m: number, s: number): number {
  return (h || 0) * 3600 + (m || 0) * 60 + (s || 0);
}

export function secondsToHms(sec: number): { h: number; m: number; s: number } {
  const t = Math.max(0, Math.round(sec));
  return { h: Math.floor(t / 3600), m: Math.floor((t % 3600) / 60), s: t % 60 };
}

export function formatDistance(km: number, u: Units, decimals = 2): string {
  return `${kmToUnit(km, u).toFixed(decimals)} ${u}`;
}

export type RaceKind = '5k' | '10k' | 'half' | 'marathon' | 'custom' | 'trail';

export const RACE_PRESETS: { kind: RaceKind; label: string; km: number | null }[] = [
  { kind: '5k', label: '5K', km: 5 },
  { kind: '10k', label: '10K', km: 10 },
  { kind: 'half', label: 'Half', km: 21.0975 },
  { kind: 'marathon', label: 'Marathon', km: 42.195 },
  { kind: 'custom', label: 'Custom', km: null },
  { kind: 'trail', label: 'Trail', km: null },
];

export const MIN_DISTANCE_KM = 0.4;
export const MAX_DISTANCE_KM = 250;
