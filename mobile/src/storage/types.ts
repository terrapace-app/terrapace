import type { CourseProfile } from '../course/profile';
import type { Surface } from '../pacing/factors';
import type { GoalMode } from '../pacing/plan';
import type { RaceKind, Units } from '../pacing/units';

export interface SavedPlan {
  id: string;
  name: string;
  raceKind: RaceKind;
  distanceKm: number;
  goalSec: number;
  units: Units;
  goalMode: GoalMode;
  surface: Surface;
  tempC: number | null;
  humidityPct: number | null;
  altitudeM: number | null;
  course: CourseProfile | null;
  createdAt: number;
  updatedAt: number;
}

export type ThemePref = 'system' | 'dark' | 'light';

export interface Settings {
  units: Units;
  theme: ThemePref;
  disclaimerAcceptedAt: number | null;
}

export const DEFAULT_SETTINGS: Settings = { units: 'km', theme: 'system', disclaimerAcceptedAt: null };
