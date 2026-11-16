import { haversineM } from '../course/gpx';

export interface Fix {
  lat: number;
  lon: number;
  accuracyM: number | null;
  /** ms since epoch */
  timestamp: number;
}

export type RunStatus = 'idle' | 'running' | 'paused' | 'finished';

export interface TrackerState {
  status: RunStatus;
  distanceKm: number;
  /** Running time accumulated before the current running stretch (ms). */
  bankedMs: number;
  /** Wall-clock time the current running stretch began, or null when not running. */
  resumedAt: number | null;
  lastFix: Fix | null;
  /** Consecutive fixes rejected as impossible jumps since the last accepted one. */
  jumpStreak: number;
  /** (elapsed seconds, km) samples from the last PACE_WINDOW_SEC, for current pace. */
  recent: { sec: number; km: number }[];
  /** Elapsed seconds at each completed unit boundary. */
  splitMarksSec: number[];
  acceptedFixes: number;
  rejectedFixes: number;
}

/** Fixes worse than this are ignored. */
export const MAX_ACCURACY_M = 30;
/** 12 m/s ≈ 2:19/mi — faster than any runner; anything faster is a GPS jump. */
export const MAX_SPEED_MS = 12;
/** Movement below this is treated as standing-still jitter (the fix is not used as the new anchor). */
export const MIN_STEP_M = 3;
export const PACE_WINDOW_SEC = 30;
/** After this many rejected jumps in a row, accept the new position as the anchor (no distance added). */
export const JUMP_RESET = 3;

export function createTracker(): TrackerState {
  return {
    status: 'idle',
    distanceKm: 0,
    bankedMs: 0,
    resumedAt: null,
    lastFix: null,
    jumpStreak: 0,
    recent: [],
    splitMarksSec: [],
    acceptedFixes: 0,
    rejectedFixes: 0,
  };
}

export function elapsedSec(s: TrackerState, now: number): number {
  const live = s.status === 'running' && s.resumedAt != null ? Math.max(0, now - s.resumedAt) : 0;
  return (s.bankedMs + live) / 1000;
}

export function start(s: TrackerState, now: number): TrackerState {
  if (s.status !== 'idle') return s;
  return { ...s, status: 'running', resumedAt: now };
}

export function pause(s: TrackerState, now: number): TrackerState {
  if (s.status !== 'running') return s;
  return { ...s, status: 'paused', bankedMs: elapsedSec(s, now) * 1000, resumedAt: null, lastFix: null, recent: [] };
}

export function resume(s: TrackerState, now: number): TrackerState {
  if (s.status !== 'paused') return s;
  return { ...s, status: 'running', resumedAt: now, lastFix: null, jumpStreak: 0 };
}

export function finish(s: TrackerState, now: number): TrackerState {
  if (s.status === 'finished' || s.status === 'idle') return { ...s, status: 'finished' };
  return { ...s, status: 'finished', bankedMs: elapsedSec(s, now) * 1000, resumedAt: null };
}

/** Adds a GPS fix while running; filters inaccurate fixes and impossible jumps. */
export function addFix(s: TrackerState, fix: Fix, unitKm: number): TrackerState {
  if (s.status !== 'running') return s;
  if (fix.accuracyM != null && fix.accuracyM > MAX_ACCURACY_M) return { ...s, rejectedFixes: s.rejectedFixes + 1 };
  if (!s.lastFix) return { ...s, lastFix: fix, acceptedFixes: s.acceptedFixes + 1 };

  const dtSec = (fix.timestamp - s.lastFix.timestamp) / 1000;
  if (dtSec <= 0) return s;
  const stepM = haversineM(s.lastFix, fix);
  if (stepM / dtSec > MAX_SPEED_MS) {
    const streak = s.jumpStreak + 1;
    if (streak >= JUMP_RESET) return { ...s, lastFix: fix, jumpStreak: 0, rejectedFixes: s.rejectedFixes + 1 };
    return { ...s, jumpStreak: streak, rejectedFixes: s.rejectedFixes + 1 };
  }
  if (stepM < MIN_STEP_M) return { ...s, jumpStreak: 0 };

  const prevKm = s.distanceKm;
  const km = prevKm + stepM / 1000;
  const prevSec = elapsedAt(s, s.lastFix.timestamp);
  const sec = elapsedAt(s, fix.timestamp);

  const marks = s.splitMarksSec.slice();
  while (km >= (marks.length + 1) * unitKm) {
    const boundary = (marks.length + 1) * unitKm;
    const t = (boundary - prevKm) / (km - prevKm);
    marks.push(prevSec + (sec - prevSec) * t);
  }
  const recent = s.recent.concat({ sec, km }).filter((p) => sec - p.sec <= PACE_WINDOW_SEC);
  return { ...s, distanceKm: km, lastFix: fix, jumpStreak: 0, recent, splitMarksSec: marks, acceptedFixes: s.acceptedFixes + 1 };
}

/** Elapsed running seconds at a wall-clock timestamp within the current running stretch. */
function elapsedAt(s: TrackerState, timestamp: number): number {
  if (s.resumedAt == null) return s.bankedMs / 1000;
  return (s.bankedMs + Math.max(0, timestamp - s.resumedAt)) / 1000;
}

/** Current pace (seconds per km) over the recent window, or null when not enough movement. */
export function currentPaceSecPerKm(s: TrackerState): number | null {
  if (s.recent.length < 2) return null;
  const a = s.recent[0];
  const b = s.recent[s.recent.length - 1];
  const km = b.km - a.km;
  if (km < 0.02 || b.sec - a.sec < 5) return null;
  return (b.sec - a.sec) / km;
}

/** Durations of completed splits (seconds). */
export function splitDurations(s: TrackerState): number[] {
  return s.splitMarksSec.map((t, i) => t - (i === 0 ? 0 : s.splitMarksSec[i - 1]));
}
