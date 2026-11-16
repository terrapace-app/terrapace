import { formatDuration, RACE_PRESETS, type Units } from '../pacing/units';
import { newId } from './serialize';
import type { SavedPlan } from './types';

export function newPlanDraft(units: Units, now = Date.now()): SavedPlan {
  return {
    id: newId(),
    name: '',
    raceKind: 'marathon',
    distanceKm: 42.195,
    goalSec: 4 * 3600,
    units,
    goalMode: 'course',
    surface: 'road',
    tempC: null,
    humidityPct: null,
    altitudeM: null,
    course: null,
    createdAt: now,
    updatedAt: now,
  };
}

export function displayName(p: SavedPlan): string {
  if (p.name.trim()) return p.name.trim();
  const preset = RACE_PRESETS.find((r) => r.kind === p.raceKind);
  const race = p.raceKind === 'custom' || p.raceKind === 'trail' ? `${+(p.distanceKm).toFixed(2)} km ${p.raceKind === 'trail' ? 'trail' : 'race'}` : preset?.label ?? 'Race';
  return `${race} · ${formatDuration(p.goalSec)}`;
}

/** Temperature and altitude follow the distance units: km → °C / m, mi → °F / ft. */
export const tempToDisplay = (c: number | null, u: Units) => (c == null ? null : u === 'mi' ? (c * 9) / 5 + 32 : c);
export const tempFromDisplay = (v: number | null, u: Units) => (v == null ? null : u === 'mi' ? ((v - 32) * 5) / 9 : v);
export const tempUnit = (u: Units) => (u === 'mi' ? '°F' : '°C');
export const altToDisplay = (m: number | null, u: Units) => (m == null ? null : u === 'mi' ? m * 3.28084 : m);
export const altFromDisplay = (v: number | null, u: Units) => (v == null ? null : u === 'mi' ? v / 3.28084 : v);
export const altUnit = (u: Units) => (u === 'mi' ? 'ft' : 'm');
