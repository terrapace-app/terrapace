import AsyncStorage from '@react-native-async-storage/async-storage';
import { useBatteryLevel, useLowPowerMode } from 'expo-battery';
import { activateKeepAwakeAsync, deactivateKeepAwake, isAvailableAsync } from 'expo-keep-awake';
import * as Location from 'expo-location';
import { router, Stack, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, Linking, Text, View } from 'react-native';
import { confirmAction } from '../../components/confirm';
import { Icon } from '../../components/Icon';
import { Banner, Button, Card, Row, Screen, Stat, T } from '../../components/ui';
import { generatePlan, plannedTimeAt } from '../../pacing/plan';
import { formatDelta, formatDistance, formatDuration, formatPace, kmToUnit, unitKm } from '../../pacing/units';
import { gpsHealth, powerWarning, readout } from '../../run/gps';
import { clearSession, createRunSaver, endAt, loadSession, onAppLeave, resumeDecision, type Point, type RunSession } from '../../run/session';
import { addFix, createTracker, currentPaceSecPerKm, elapsedSec, finish, pause, resume, splitDurations, start, type TrackerState } from '../../run/tracker';
import { displayName } from '../../storage/defaults';
import { usePalette, useStore } from '../../storage/store';
import { space } from '../../theme/tokens';

type Permission = 'unknown' | 'granted' | 'denied' | 'services-off';
/** A gap this long between fixes while running means the phone stopped delivering GPS (e.g. app in background). */
const GAP_WARNING_SEC = 20;
/** Wall clock, isolated so event handlers read time outside render. */
const clock = () => Date.now();

export default function RunScreen() {
  const { id, mode } = useLocalSearchParams<{ id: string; mode?: string }>();
  const { plans } = useStore();
  const plan = plans.find((x) => x.id === id);
  // Restoring after an interruption: load the saved run first.
  const [restored, setRestored] = useState<RunSession | null | 'loading'>(mode ? 'loading' : null);
  useEffect(() => {
    if (!mode) return;
    loadSession(AsyncStorage).then((s) => setRestored(s && s.planId === id ? s : null));
  }, [mode, id]);
  if (restored === 'loading') return <Screen><T kind="secondary">Restoring your run…</T></Screen>;
  if (plan && restored && mode === 'summary') {
    const d = resumeDecision(restored, clock());
    return <Summary tracker={d.kind === 'summary' ? d.tracker : endAt(restored)} planId={plan.id} notFinished={d.kind !== 'summary' || d.notFinished} onDone={() => clearSession(AsyncStorage)} />;
  }
  if (!plan) {
    return (
      <Screen>
        <Banner title="Plan not found">It may have been deleted.</Banner>
        <Button title="Back to plans" onPress={() => router.replace('/')} />
      </Screen>
    );
  }
  return <Run planId={plan.id} restored={restored && mode === 'resume' ? restored : null} />;
}

function Run({ planId, restored }: { planId: string; restored: RunSession | null }) {
  const p = usePalette();
  const { plans } = useStore();
  const plan = plans.find((x) => x.id === planId)!;
  const u = plan.units;
  const uKm = unitKm(u);
  const result = generatePlan(plan);

  const [tracker, setTracker] = useState<TrackerState>(() => restored?.tracker ?? createTracker());
  const trackerRef = useRef(tracker);
  // Accepted GPS points so far (saved with the run so an interrupted run can be resumed).
  const pointsRef = useRef<Point[]>(restored?.points ?? []);
  const saver = useMemo(() => createRunSaver(AsyncStorage, clock), []);
  useEffect(() => {
    trackerRef.current = tracker;
  }, [tracker]);
  const [now, setNow] = useState(() => clock());
  const [permission, setPermission] = useState<Permission>('unknown');
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [gapWarning, setGapWarning] = useState(restored != null && restored.tracker.status === 'running');
  const subRef = useRef<Location.LocationSubscription | null>(null);
  const lastFixAt = useRef<number | null>(null);
  const [lastFix, setLastFix] = useState<number | null>(null);

  const active = tracker.status === 'running' || tracker.status === 'paused';

  const stopWatching = useCallback(() => {
    subRef.current?.remove();
    subRef.current = null;
  }, []);

  usePreventRemove(active, ({ repeat }) => {
    Alert.alert('End this run?', 'Your run will stop and the summary will not be saved.', [
      { text: 'Keep running', style: 'cancel' },
      {
        text: 'End run',
        style: 'destructive',
        onPress: () => {
          stopWatching();
          setTracker((t) => finish(t, clock()));
          saver.clear();
          setTimeout(repeat, 0);
        },
      },
    ]);
  });

  useEffect(() => stopWatching, [stopWatching]);

  // Persist the run: every split, every ~10 s, and immediately when the app leaves the foreground.
  useEffect(() => {
    if (tracker.status === 'finished') saver.clear();
    else saver.update(planId, tracker, pointsRef.current);
  }, [tracker, planId, saver]);
  useEffect(() => {
    const sub = onAppLeave(AppState, () => {
      if (trackerRef.current.status !== 'idle' && trackerRef.current.status !== 'finished') saver.flush();
    });
    return () => sub.remove();
  }, [saver]);

  // Clock tick for elapsed time.
  useEffect(() => {
    if (tracker.status !== 'running') return;
    const t = setInterval(() => setNow(clock()), 500);
    return () => clearInterval(t);
  }, [tracker.status]);

  // Detect GPS gaps after returning from the background.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && trackerRef.current.status === 'running' && lastFixAt.current && clock() - lastFixAt.current > GAP_WARNING_SEC * 1000) setGapWarning(true);
    });
    return () => sub.remove();
  }, []);

  const watch = async () => {
    stopWatching();
    subRef.current = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0 },
      (loc) => {
        lastFixAt.current = clock();
        setLastFix(lastFixAt.current);
        setAccuracy(loc.coords.accuracy ?? null);
        setTracker((t) => {
          const n = addFix(t, { lat: loc.coords.latitude, lon: loc.coords.longitude, accuracyM: loc.coords.accuracy ?? null, timestamp: loc.timestamp }, uKm);
          const pts = pointsRef.current;
          if (n.acceptedFixes > t.acceptedFixes && (!pts.length || pts[pts.length - 1][2] !== loc.timestamp)) pts.push([loc.coords.latitude, loc.coords.longitude, loc.timestamp]);
          return n;
        });
      },
      (message) => setGpsError(message),
    );
  };

  const begin = async () => {
    setGpsError(null);
    try {
      const enabled = await Location.hasServicesEnabledAsync();
      if (!enabled) {
        setPermission('services-off');
        return;
      }
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') {
        setPermission('denied');
        return;
      }
      setPermission('granted');
      setTracker((t) => start(t, clock()));
      await watch();
    } catch {
      setGpsError('GPS could not be started. Check that Location is on and try again.');
      setTracker(createTracker());
    }
  };

  // Resumed after the app was killed while running: restart GPS straight away (time kept counting from the wall clock).
  const restartedRef = useRef(false);
  useEffect(() => {
    if (!restored || restartedRef.current || restored.tracker.status !== 'running') return;
    restartedRef.current = true;
    (async () => {
      try {
        const perm = await Location.getForegroundPermissionsAsync();
        if (perm.status === 'granted') {
          setPermission('granted');
          await watch();
        } else setGpsError('Location permission is needed to keep measuring. Pause and resume to grant it.');
      } catch {
        setGpsError('GPS could not be restarted. Pause and resume to try again.');
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restored]);

  const confirmFinish = () =>
    confirmAction({
      title: 'Finish run?',
      message: 'This stops GPS and shows your summary.',
      confirmText: 'Finish',
      cancelText: 'Keep running',
      onConfirm: () => {
        stopWatching();
        setTracker((t) => finish(t, clock()));
      },
    });

  // ---- before start
  if (tracker.status === 'idle') {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Run' }} />
        <Card>
          <T kind="heading">{displayName(plan)}</T>
          <T kind="secondary">
            {formatDistance(plan.distanceKm, u, 2)} · goal {formatDuration(plan.goalSec)} · {result.splits.length} splits
          </T>
        </Card>
        {permission === 'denied' && (
          <Banner title="Location permission is off">
            TerraPace needs location while you run to measure distance and pace. Turn it on for TerraPace in your phone’s settings, then try again.
          </Banner>
        )}
        {permission === 'denied' && <Button kind="secondary" title="Open phone settings" onPress={() => Linking.openSettings()} style={{ marginBottom: space.md }} />}
        {permission === 'services-off' && <Banner title="Location is turned off">Turn on Location (GPS) in your phone’s quick settings, then try again.</Banner>}
        {gpsError && <Banner title="GPS problem">{gpsError}</Banner>}
        <Card>
          <Row style={{ alignItems: 'flex-start', gap: space.md }}>
            <Icon name="gps" color={p.accentText} />
            <T kind="secondary" style={{ flex: 1 }}>
              TerraPace uses your location only during this run, to measure distance and pace. It stays on your phone and is not saved after the run.
            </T>
          </Row>
          <Row style={{ alignItems: 'flex-start', gap: space.md, marginTop: space.md }}>
            <Icon name="info" color={p.textSecondary} />
            <T kind="secondary" style={{ flex: 1 }}>
              Keep TerraPace open while you run — the screen stays on. If you switch apps or lock the phone, GPS pauses until you come back.
            </T>
          </Row>
        </Card>
        <Button title="Start GPS run" icon="play" onPress={begin} accessibilityHint="Asks for location permission, then starts timing" />
      </Screen>
    );
  }

  // ---- finished
  if (tracker.status === 'finished') return <Summary tracker={tracker} planId={planId} />;

  // ---- live
  return (
    <Live
      tracker={tracker}
      now={now}
      plan={plan}
      result={result}
      accuracy={accuracy}
      gpsError={gpsError}
      gapWarning={gapWarning}
      lastFixAt={lastFix}
      onDismissGap={() => setGapWarning(false)}
      onPause={() => {
        stopWatching();
        setTracker((t) => pause(t, clock()));
      }}
      onResume={async () => {
        setGpsError(null);
        setTracker((t) => resume(t, clock()));
        try {
          await watch();
        } catch {
          setGpsError('GPS could not be restarted. Check that Location is on.');
        }
      }}
      onFinish={confirmFinish}
    />
  );
}

const AWAKE_TAG = 'terrapace-run';

/** Keeps the screen on during a run. Never throws: some devices/browsers have no wake lock. */
function useScreenAwake() {
  useEffect(() => {
    let active = false;
    (async () => {
      try {
        if (await isAvailableAsync()) {
          await activateKeepAwakeAsync(AWAKE_TAG);
          active = true;
        }
      } catch {
        // Screen may dim; the run keeps working.
      }
    })();
    return () => {
      if (active) deactivateKeepAwake(AWAKE_TAG).catch(() => {});
    };
  }, []);
}

function Live({
  tracker,
  now,
  plan,
  result,
  accuracy,
  gpsError,
  gapWarning,
  lastFixAt,
  onDismissGap,
  onPause,
  onResume,
  onFinish,
}: {
  tracker: TrackerState;
  now: number;
  plan: ReturnType<typeof useStore>['plans'][number];
  result: ReturnType<typeof generatePlan>;
  accuracy: number | null;
  gpsError: string | null;
  gapWarning: boolean;
  lastFixAt: number | null;
  onDismissGap: () => void;
  onPause: () => void;
  onResume: () => void;
  onFinish: () => void;
}) {
  useScreenAwake();
  const p = usePalette();
  const u = plan.units;
  const uKm = unitKm(u);
  const elapsed = elapsedSec(tracker, now);
  const km = tracker.distanceKm;
  const idx = Math.min(result.splits.length - 1, Math.floor(km / uKm));
  const split = result.splits[idx];
  const next = result.splits[idx + 1];
  const ahead = plannedTimeAt(result.splits, km) - elapsed;
  const pace = currentPaceSecPerKm(tracker);
  const waiting = tracker.acceptedFixes === 0;
  const done = km >= plan.distanceKm;
  const splitProgressKm = km - split.startKm;
  const paused = tracker.status === 'paused';
  // Weak or missing GPS: hide ahead/behind and current pace rather than show wrong numbers.
  const health = gpsHealth({ status: tracker.status, acceptedFixes: tracker.acceptedFixes, lastFixAt, accuracyM: accuracy, now });
  const show = readout(health);
  const power = powerWarning(useLowPowerMode(), useBatteryLevel());

  return (
    <View style={{ flex: 1, backgroundColor: p.bg }}>
      <Stack.Screen options={{ title: paused ? 'Paused' : displayName(plan) }} />
      <Screen>
        {waiting && !paused && <Banner kind="info" title="Waiting for GPS…">Stand still outdoors with a clear view of the sky for a few seconds.</Banner>}
        {gpsError && <Banner title="GPS problem">{gpsError}</Banner>}
        {power && <T kind="caption" style={{ marginBottom: space.sm }}>{power}</T>}
        {gapWarning && (
          <Banner title="GPS paused while TerraPace was in the background">
            Distance during that time may be missing. Keep TerraPace on screen while you run.
          </Banner>
        )}
        {gapWarning && <Button kind="secondary" title="OK" onPress={onDismissGap} style={{ marginBottom: space.md }} />}
        {done && <Banner kind="info" title="You’ve reached the race distance">Tap Finish to see your summary.</Banner>}

        <Card style={{ alignItems: 'center', paddingVertical: space.xl }}>
          <T kind="label">{`${u === 'mi' ? 'Mile' : 'KM'} ${split.index} target`}</T>
          <Text
            accessibilityLabel={`Target pace ${formatPace(split.paceSecPerUnit)} per ${u}`}
            style={{ color: p.text, fontSize: 88, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: -2 }}
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={1.2}
          >
            {formatPace(split.paceSecPerUnit)}
          </Text>
          <T kind="secondary">{`per ${u} · ${split.reasons.filter((r) => r.kind !== 'rebalance').map((r) => r.label).join(' · ') || 'even'}`}</T>
          <Text
            accessibilityLabel={!show.showAheadBehind && !waiting ? 'GPS weak: ahead or behind is hidden until the signal returns' : `${Math.abs(Math.round(ahead))} seconds ${ahead >= 0 ? 'ahead of' : 'behind'} plan`}
            style={{ color: !show.showAheadBehind && !waiting ? p.textSecondary : ahead >= 0 ? p.ahead : p.behind, fontSize: 34, fontWeight: '800', marginTop: space.md, fontVariant: ['tabular-nums'] }}
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={1.3}
          >
            {waiting ? '—' : !show.showAheadBehind ? 'GPS weak' : Math.abs(ahead) < 1 ? 'On plan' : `${formatDuration(Math.abs(ahead))} ${ahead > 0 ? 'ahead' : 'behind'}`}
          </Text>
        </Card>

        <Card>
          <Row style={{ marginBottom: space.lg }}>
            <Stat label="Elapsed" value={formatDuration(elapsed)} />
            <Stat label={`Distance (${u})`} value={kmToUnit(km, u).toFixed(2)} />
          </Row>
          <Row>
            <Stat label={`Current pace /${u}`} value={pace && show.showCurrentPace ? formatPace(pace * uKm) : '--:--'} />
            <Stat label={`Split ${split.index} progress`} value={`${kmToUnit(Math.max(0, splitProgressKm), u).toFixed(2)} / ${kmToUnit(split.lengthKm, u).toFixed(2)}`} />
          </Row>
          {next && <T kind="caption" style={{ marginTop: space.md }}>{`Next: ${u === 'mi' ? 'mile' : 'km'} ${next.index} at ${formatPace(next.paceSecPerUnit)}/${u}`}</T>}
          <T kind="caption" style={{ marginTop: space.xs }}>{accuracy != null ? `GPS accuracy ±${Math.round(accuracy)} m` : 'GPS: searching'}</T>
        </Card>

        <Row style={{ gap: space.md }}>
          {paused ? (
            <Button title="Resume" icon="play" onPress={onResume} style={{ flex: 1 }} />
          ) : (
            <Button title="Pause" icon="pause" kind="secondary" onPress={onPause} style={{ flex: 1 }} />
          )}
          <Button title="Finish" icon="flag" kind={done ? 'primary' : 'danger'} onPress={onFinish} style={{ flex: 1 }} />
        </Row>
      </Screen>
    </View>
  );
}

function Summary({ tracker, planId, notFinished = false, onDone }: { tracker: TrackerState; planId: string; notFinished?: boolean; onDone?: () => void }) {
  const p = usePalette();
  const { plans } = useStore();
  const plan = plans.find((x) => x.id === planId)!;
  const u = plan.units;
  const result = generatePlan(plan);
  const elapsed = elapsedSec(tracker, 0); // finished: time is frozen
  const km = tracker.distanceKm;
  const durations = splitDurations(tracker);
  const vsPlan = elapsed - plannedTimeAt(result.splits, km);
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Run summary' }} />
      {notFinished && <Banner kind="info" title="Run not finished">The app was closed during this run. Times stop at the last moment TerraPace saved it.</Banner>}
      <Card>
        <Row style={{ marginBottom: space.lg }}>
          <Stat label="Time" value={formatDuration(elapsed)} />
          <Stat label="Distance" value={formatDistance(km, u, 2)} />
        </Row>
        <Row>
          <Stat label={`Average pace /${u}`} value={km > 0.01 ? formatPace((elapsed / km) * unitKm(u)) : '--:--'} />
          <Stat label="vs plan at this distance" value={km > 0.01 ? formatDelta(vsPlan) : '—'} color={km > 0.01 ? (vsPlan <= 0 ? p.ahead : p.behind) : undefined} />
        </Row>
      </Card>
      {durations.length > 0 ? (
        <Card style={{ padding: 0 }}>
          {durations.map((d, i) => {
            const target = result.splits[i];
            const diff = target ? d - target.splitSec : 0;
            return (
              <Row key={i} style={{ justifyContent: 'space-between', padding: space.md, borderBottomWidth: i === durations.length - 1 ? 0 : 1, borderBottomColor: p.border }}>
                <T style={{ width: 70, fontWeight: '700' }}>{`${u === 'mi' ? 'Mile' : 'KM'} ${i + 1}`}</T>
                <T style={{ fontVariant: ['tabular-nums'] }}>{formatDuration(d)}</T>
                <T kind="secondary" style={{ fontVariant: ['tabular-nums'] }}>{target ? `plan ${formatDuration(target.splitSec)}` : ''}</T>
                <Text style={{ color: diff <= 0 ? p.ahead : p.behind, fontWeight: '700', fontVariant: ['tabular-nums'], width: 64, textAlign: 'right' }}>{target ? formatDelta(diff) : ''}</Text>
              </Row>
            );
          })}
        </Card>
      ) : (
        <Banner kind="info" title="No full splits">{`You finished before completing the first ${u === 'mi' ? 'mile' : 'kilometre'}.`}</Banner>
      )}
      <T kind="caption" style={{ marginBottom: space.md }}>Run history isn’t saved in this version — take a screenshot if you want to keep this summary.</T>
      <Button
        title="Done"
        onPress={() => {
          onDone?.();
          if (router.canGoBack()) router.back();
          else router.replace('/');
        }}
      />
    </Screen>
  );
}
