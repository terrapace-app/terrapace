import { SURFACES } from '../pacing/factors';
import { MAX_DISTANCE_KM, MIN_DISTANCE_KM, RACE_PRESETS } from '../pacing/units';
import { DEFAULT_SETTINGS, type SavedPlan, type Settings } from './types';

/** Bump when the stored shape changes, and add a migration below. */
export const PLANS_VERSION = 1;

interface Envelope<T> {
  version: number;
  data: T;
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const numOrNull = (v: unknown) => (isNum(v) ? v : null);

/** Returns a valid plan, or null if the record is unusable. Never throws. */
export function sanitizePlan(raw: unknown): SavedPlan | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Record<string, unknown>;
  if (typeof p.id !== 'string' || !isNum(p.distanceKm) || !isNum(p.goalSec)) return null;
  if (p.distanceKm < MIN_DISTANCE_KM || p.distanceKm > MAX_DISTANCE_KM || p.goalSec < 60) return null;
  const course = p.course as SavedPlan['course'];
  const courseOk =
    course && typeof course === 'object' && isNum(course.distanceKm) && Array.isArray(course.points) && course.points.length >= 2;
  return {
    id: p.id,
    name: typeof p.name === 'string' ? p.name.slice(0, 80) : '',
    raceKind: RACE_PRESETS.some((r) => r.kind === p.raceKind) ? (p.raceKind as SavedPlan['raceKind']) : 'custom',
    distanceKm: p.distanceKm,
    goalSec: p.goalSec,
    units: p.units === 'mi' ? 'mi' : 'km',
    goalMode: p.goalMode === 'flat' ? 'flat' : 'course',
    surface: typeof p.surface === 'string' && p.surface in SURFACES ? (p.surface as SavedPlan['surface']) : 'road',
    tempC: numOrNull(p.tempC),
    humidityPct: numOrNull(p.humidityPct),
    altitudeM: numOrNull(p.altitudeM),
    course: courseOk
      ? {
          ...course,
          coords: Array.isArray(course.coords) && course.coords.length === course.points.length ? course.coords : undefined,
        }
      : null,
    createdAt: isNum(p.createdAt) ? p.createdAt : Date.now(),
    updatedAt: isNum(p.updatedAt) ? p.updatedAt : Date.now(),
  };
}

export function serializePlans(plans: SavedPlan[]): string {
  const env: Envelope<SavedPlan[]> = { version: PLANS_VERSION, data: plans };
  return JSON.stringify(env);
}

export function deserializePlans(text: string | null): SavedPlan[] {
  if (!text) return [];
  try {
    const env = JSON.parse(text) as Envelope<unknown>;
    const list = Array.isArray(env?.data) ? env.data : [];
    return list.map(sanitizePlan).filter((p): p is SavedPlan => p !== null);
  } catch {
    return [];
  }
}

export function deserializeSettings(text: string | null): Settings {
  if (!text) return { ...DEFAULT_SETTINGS };
  try {
    const s = JSON.parse(text) as Partial<Settings>;
    return {
      units: s.units === 'mi' ? 'mi' : 'km',
      theme: s.theme === 'dark' || s.theme === 'light' ? s.theme : 'system',
      disclaimerAcceptedAt: isNum(s.disclaimerAcceptedAt) ? s.disclaimerAcceptedAt : null,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function newId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export function duplicateOf(p: SavedPlan, now = Date.now()): SavedPlan {
  const base = (p.name || 'Plan').replace(/ \(copy( \d+)?\)$/, '');
  return { ...p, id: newId(), name: `${base} (copy)`.slice(0, 80), createdAt: now, updatedAt: now };
}
