// Run persistence: survives phone calls, screen locks, app switches and the app being killed.
// Pure logic with injected storage and time so it can be unit-tested.
import { finish, type TrackerState } from './tracker';

export const RUN_KEY = 'paceiq.activeRun';
export const SESSION_VERSION = 1;
/** An unfinished run older than this is never reopened as live; it is shown as "Run not finished". */
export const RESUME_MAX_AGE_MS = 6 * 60 * 60 * 1000;
/** Save at least this often while running (plus on every split and when the app leaves the foreground). */
export const SAVE_EVERY_MS = 10_000;
/** Cap stored GPS points (about 5.5 h at one accepted fix per second). */
export const MAX_POINTS = 20_000;

/** [lat, lon, timestamp ms] of an accepted fix. */
export type Point = [number, number, number];

export interface RunSession {
  v: number;
  planId: string;
  tracker: TrackerState;
  points: Point[];
  /** Wall-clock time of the last save (ms). */
  savedAt: number;
}

export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/** Parses and sanitises a stored session; returns null for anything unusable. */
export function parseSession(raw: string | null): RunSession | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw);
    if (!s || s.v !== SESSION_VERSION || typeof s.planId !== 'string' || !isNum(s.savedAt)) return null;
    const t = s.tracker;
    if (!t || !['running', 'paused', 'finished'].includes(t.status) || !isNum(t.bankedMs) || !isNum(t.distanceKm)) return null;
    if (t.resumedAt != null && !isNum(t.resumedAt)) return null;
    const points = Array.isArray(s.points) ? s.points.filter((p: unknown) => Array.isArray(p) && p.length === 3 && p.every(isNum)) : [];
    return {
      v: SESSION_VERSION,
      planId: s.planId,
      savedAt: s.savedAt,
      points,
      tracker: {
        status: t.status,
        distanceKm: t.distanceKm,
        bankedMs: t.bankedMs,
        resumedAt: t.resumedAt ?? null,
        lastFix: null, // re-anchor GPS after a restore (no distance across the gap)
        jumpStreak: 0,
        recent: [],
        splitMarksSec: Array.isArray(t.splitMarksSec) ? t.splitMarksSec.filter(isNum) : [],
        acceptedFixes: isNum(t.acceptedFixes) ? t.acceptedFixes : 0,
        rejectedFixes: isNum(t.rejectedFixes) ? t.rejectedFixes : 0,
      },
    };
  } catch {
    return null;
  }
}

export const loadSession = async (storage: KeyValueStorage) => parseSession(await storage.getItem(RUN_KEY));
export const clearSession = (storage: KeyValueStorage) => storage.removeItem(RUN_KEY);

export type ResumeDecision =
  | { kind: 'none' }
  | { kind: 'resume'; session: RunSession }
  /** Too old to resume (or finished): show the summary, frozen at the last save, marked "Run not finished". */
  | { kind: 'summary'; session: RunSession; tracker: TrackerState; notFinished: boolean };

/** What to do with a stored session on launch. */
export function resumeDecision(session: RunSession | null, now: number): ResumeDecision {
  if (!session) return { kind: 'none' };
  if (session.tracker.status === 'finished') return { kind: 'summary', session, tracker: session.tracker, notFinished: false };
  if (now - session.savedAt < RESUME_MAX_AGE_MS) return { kind: 'resume', session };
  return { kind: 'summary', session, tracker: endAt(session), notFinished: true };
}

/** Ends an unfinished run at its last save: time after the app stopped is never counted. */
export function endAt(session: RunSession): TrackerState {
  return finish(session.tracker, session.savedAt);
}

/**
 * Decides when to write the run: on every new split, at least every SAVE_EVERY_MS, and immediately on flush()
 * (called when the app goes to the background or becomes inactive). Writes are serialised.
 */
export function createRunSaver(storage: KeyValueStorage, now: () => number) {
  let lastSaveAt = 0;
  let lastSplits = -1;
  let latest: Omit<RunSession, 'v' | 'savedAt'> | null = null;
  let chain: Promise<void> = Promise.resolve();
  const write = () => {
    if (!latest) return chain;
    const at = now();
    const session: RunSession = { v: SESSION_VERSION, ...latest, points: latest.points.slice(-MAX_POINTS), savedAt: at };
    lastSaveAt = at;
    lastSplits = latest.tracker.splitMarksSec.length;
    chain = chain.then(() => storage.setItem(RUN_KEY, JSON.stringify(session))).catch(() => {});
    return chain;
  };
  return {
    /** Call on every tracker change; saves only when a split completed or SAVE_EVERY_MS passed. */
    update(planId: string, tracker: TrackerState, points: Point[]) {
      latest = { planId, tracker, points };
      if (tracker.status === 'idle') return chain;
      if (tracker.splitMarksSec.length !== lastSplits || now() - lastSaveAt >= SAVE_EVERY_MS) return write();
      return chain;
    },
    /** Save now (background/inactive, pause, finish). */
    flush: () => write(),
    clear: () => {
      latest = null;
      chain = chain.then(() => storage.removeItem(RUN_KEY)).catch(() => {});
      return chain;
    },
  };
}

/** Minimal AppState surface (mockable in tests). */
export interface AppStateLike {
  addEventListener(type: 'change', fn: (state: string) => void): { remove(): void };
}

/** Calls onLeave immediately whenever the app goes to the background or becomes inactive (calls, Control Center, lock). */
export function onAppLeave(appState: AppStateLike, onLeave: () => void) {
  return appState.addEventListener('change', (state) => {
    if (state === 'background' || state === 'inactive') onLeave();
  });
}
