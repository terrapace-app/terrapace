// Interruptions (calls, alarms, screen lock, Control Center, app switches, the app being killed, weak GPS, low power).
// Mocked AppState, mocked time and in-memory storage. Not a substitute for real-device testing.
import { createDraftSaver, DRAFT_DEBOUNCE_MS, DRAFT_KEY, loadDraft } from '../../storage/draft';
import { newPlanDraft } from '../../storage/defaults';
import { gpsHealth, NO_FIX_MS, powerWarning, readout } from '../gps';
import { createRunSaver, endAt, loadSession, onAppLeave, parseSession, RESUME_MAX_AGE_MS, resumeDecision, RUN_KEY, SAVE_EVERY_MS, type KeyValueStorage, type RunSession } from '../session';
import { addFix, createTracker, elapsedSec, pause, resume, start, type TrackerState } from '../tracker';

function memoryStorage(): KeyValueStorage & { data: Map<string, string>; writes: number } {
  const data = new Map<string, string>();
  const s = {
    data,
    writes: 0,
    getItem: async (k: string) => data.get(k) ?? null,
    setItem: async (k: string, v: string) => {
      s.writes++;
      data.set(k, v);
    },
    removeItem: async (k: string) => {
      data.delete(k);
    },
  };
  return s;
}

function mockAppState() {
  const listeners: ((s: string) => void)[] = [];
  return {
    addEventListener: (_: 'change', fn: (s: string) => void) => {
      listeners.push(fn);
      return { remove: () => listeners.splice(listeners.indexOf(fn), 1) };
    },
    emit: (s: string) => listeners.slice().forEach((fn) => fn(s)),
  };
}

const T0 = Date.UTC(2026, 11, 1, 8, 0, 0);
const KM = 1;
// A fix d metres north of the start, at time t.
const fixAt = (m: number, t: number) => ({ lat: 51.5 + m / 111_195, lon: -0.12, accuracyM: 5, timestamp: t });

describe('run timer across background/foreground (calls, alarms, screen lock, Control Center)', () => {
  test('elapsed time comes from timestamps: no ticks while in the background, no drift', () => {
    let t = start(createTracker(), T0);
    expect(elapsedSec(t, T0 + 60_000)).toBe(60);
    // App goes to the background for 3 minutes (phone call): no timer ticks happen at all.
    const app = mockAppState();
    let leftAt = 0;
    const sub = onAppLeave(app, () => (leftAt = T0 + 60_000));
    app.emit('inactive'); // incoming call banner / Control Center
    app.emit('background');
    expect(leftAt).toBe(T0 + 60_000);
    app.emit('active');
    expect(elapsedSec(t, T0 + 240_000)).toBe(240); // exactly wall-clock time, not "ticks seen"
    sub.remove();
    // Pause during the call, resume after: the paused time is not counted.
    t = pause(t, T0 + 240_000);
    t = resume(t, T0 + 300_000);
    expect(elapsedSec(t, T0 + 360_000)).toBe(300);
  });

  test('leaving the foreground saves the run immediately', async () => {
    const storage = memoryStorage();
    let now = T0;
    const saver = createRunSaver(storage, () => now);
    const t = start(createTracker(), T0);
    await saver.update('plan-1', t, []);
    const writesAfterStart = storage.writes;
    now = T0 + 2000; // well inside the 10 s window: no periodic save yet
    await saver.update('plan-1', t, []);
    expect(storage.writes).toBe(writesAfterStart);
    const app = mockAppState();
    onAppLeave(app, () => saver.flush());
    app.emit('background');
    await saver.flush();
    expect(storage.writes).toBeGreaterThan(writesAfterStart);
    expect(parseSession(storage.data.get(RUN_KEY)!)!.savedAt).toBe(T0 + 2000);
  });

  test('saves on every split and at least every 10 s', async () => {
    const storage = memoryStorage();
    let now = T0;
    const saver = createRunSaver(storage, () => now);
    let t: TrackerState = start(createTracker(), T0);
    await saver.update('p', t, []);
    const base = storage.writes;
    t = addFix(t, fixAt(0, T0 + 1000), KM);
    t = addFix(t, fixAt(1005, T0 + 300_000), KM); // crosses km 1 → split
    now = T0 + 3000;
    await saver.update('p', t, []);
    expect(storage.writes).toBe(base + 1);
    now = T0 + 3000 + SAVE_EVERY_MS;
    await saver.update('p', t, []);
    expect(storage.writes).toBe(base + 2);
  });
});

describe('resume after the app is killed', () => {
  async function killedRun(savedAt: number): Promise<RunSession> {
    const storage = memoryStorage();
    const saver = createRunSaver(storage, () => savedAt);
    let t = start(createTracker(), T0);
    t = addFix(t, fixAt(0, T0 + 1000), KM);
    t = addFix(t, fixAt(500, T0 + 150_000), KM);
    await saver.update('plan-1', t, [[51.5, -0.12, T0 + 1000]]);
    return (await loadSession(storage))!;
  }

  test('fresh run (under 6 h): offer Resume, keep distance and keep the clock running from the wall clock', async () => {
    const s = await killedRun(T0 + 150_000);
    const d = resumeDecision(s, T0 + 20 * 60_000);
    expect(d.kind).toBe('resume');
    if (d.kind !== 'resume') return;
    expect(d.session.tracker.distanceKm).toBeCloseTo(0.5, 2);
    expect(d.session.tracker.lastFix).toBeNull(); // GPS re-anchors: no distance invented across the gap
    expect(elapsedSec(d.session.tracker, T0 + 20 * 60_000)).toBe(1200);
    expect(d.session.points).toHaveLength(1);
  });

  test('older than 6 h: never live again — summary marked not finished, frozen at the last save', async () => {
    const s = await killedRun(T0 + 150_000);
    const d = resumeDecision(s, T0 + 150_000 + RESUME_MAX_AGE_MS + 1);
    expect(d.kind).toBe('summary');
    if (d.kind !== 'summary') return;
    expect(d.notFinished).toBe(true);
    expect(d.tracker.status).toBe('finished');
    expect(elapsedSec(d.tracker, Date.now())).toBe(150); // stops at the last save, not "now"
  });

  test('End & see summary on a fresh run also stops the clock at the last save', async () => {
    const s = await killedRun(T0 + 150_000);
    expect(elapsedSec(endAt(s), T0 + 99_999_999)).toBe(150);
  });

  test('corrupt or missing data is ignored', () => {
    expect(parseSession(null)).toBeNull();
    expect(parseSession('{not json')).toBeNull();
    expect(parseSession(JSON.stringify({ v: 1, planId: 'x', savedAt: 1, tracker: { status: 'flying' } }))).toBeNull();
    expect(resumeDecision(null, T0).kind).toBe('none');
  });
});

describe('GPS weak hides ahead/behind', () => {
  const base = { status: 'running', acceptedFixes: 10, lastFixAt: T0, accuracyM: 6, now: T0 + 1000 };
  test('good fix: numbers shown', () => {
    expect(gpsHealth(base)).toBe('ok');
    expect(readout('ok')).toEqual({ showAheadBehind: true, showCurrentPace: true });
  });
  test('accuracy worse than 30 m: hidden', () => {
    const h = gpsHealth({ ...base, accuracyM: 45 });
    expect(h).toBe('weak');
    expect(readout(h).showAheadBehind).toBe(false);
    expect(readout(h).showCurrentPace).toBe(false);
  });
  test('no fix for 15 s: hidden; restored when the fix returns', () => {
    expect(gpsHealth({ ...base, now: T0 + NO_FIX_MS + 1 })).toBe('weak');
    expect(gpsHealth({ ...base, lastFixAt: T0 + NO_FIX_MS + 1, now: T0 + NO_FIX_MS + 2 })).toBe('ok');
  });
  test('paused runs are not flagged', () => {
    expect(gpsHealth({ ...base, status: 'paused', now: T0 + 999_999 })).toBe('ok');
  });
  test('low power / low battery warning', () => {
    expect(powerWarning(true, 0.8)).toMatch(/Low Power Mode/);
    expect(powerWarning(false, 0.12)).toMatch(/Battery 12 %/);
    expect(powerWarning(false, 0.5)).toBeNull();
    expect(powerWarning(false, -1)).toBeNull(); // unknown level
  });
});

describe('plan draft autosave and restore', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('debounced ~500 ms: rapid edits write once', async () => {
    const storage = memoryStorage();
    const saver = createDraftSaver(storage, () => T0);
    const d = newPlanDraft('km');
    saver.change({ ...d, name: 'A' });
    saver.change({ ...d, name: 'AB' });
    saver.change({ ...d, name: 'ABC' });
    jest.advanceTimersByTime(DRAFT_DEBOUNCE_MS - 1);
    expect(storage.writes).toBe(0);
    jest.advanceTimersByTime(1);
    await Promise.resolve();
    await Promise.resolve();
    expect(storage.writes).toBe(1);
    expect((await loadDraft(storage, d.id))!.draft.name).toBe('ABC');
  });

  test('app goes to background (Control Center, app switch): saved immediately; restored after a kill', async () => {
    const storage = memoryStorage();
    const saver = createDraftSaver(storage, () => T0);
    const d = { ...newPlanDraft('km'), name: 'Hilly half', goalSec: 6300 };
    saver.change(d);
    const app = mockAppState();
    onAppLeave(app, () => saver.flush());
    app.emit('inactive');
    await saver.flush();
    // "Kill": a brand-new saver/screen reads storage.
    const restored = await loadDraft(storage);
    expect(restored!.draft).toEqual(d);
    expect(restored!.planId).toBe(d.id);
  });

  test('saving or discarding clears the draft', async () => {
    const storage = memoryStorage();
    const saver = createDraftSaver(storage, () => T0);
    saver.change(newPlanDraft('km'));
    await saver.flush();
    expect(storage.data.has(DRAFT_KEY)).toBe(true);
    await saver.clear();
    expect(await loadDraft(storage)).toBeNull();
  });

  test('a draft for another plan is not applied', async () => {
    const storage = memoryStorage();
    const saver = createDraftSaver(storage, () => T0);
    saver.change(newPlanDraft('km'));
    await saver.flush();
    expect(await loadDraft(storage, 'some-other-id')).toBeNull();
  });
});
