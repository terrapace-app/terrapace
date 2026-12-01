import * as DocumentPicker from 'expo-document-picker';
import { router, Stack, useLocalSearchParams, usePreventRemove } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo, useRef, useState } from 'react';
import { onAppLeave } from '../../run/session';
import { createDraftSaver, loadDraft } from '../../storage/draft';
import { ActivityIndicator, Alert, AppState, Pressable, Text, TextInput, View } from 'react-native';
import { ElevationChart } from '../../components/ElevationChart';
import { Icon } from '../../components/Icon';
import { Banner, Button, Card, Chip, NumberField, Row, Screen, Segmented, Stat, T } from '../../components/ui';
import { GpxError, MAX_GPX_BYTES, courseFromGpxText } from '../../course/gpx';
import { readPickedText } from '../../course/readFile';
import { SURFACES, type Surface } from '../../pacing/factors';
import { type PlanResult, type Reason, type Split, type Warning, generatePlan, validatePlanInput } from '../../pacing/plan';
import {
  KM_PER_MI,
  RACE_PRESETS,
  type RaceKind,
  type Units,
  formatDelta,
  formatDistance,
  formatDuration,
  formatPace,
  hmsToSeconds,
  kmToUnit,
  secondsToHms,
  unitToKm,
} from '../../pacing/units';
import { altFromDisplay, altToDisplay, altUnit, displayName, newPlanDraft, tempFromDisplay, tempToDisplay, tempUnit } from '../../storage/defaults';
import { clearPendingCourse, peekPendingCourse } from '../../storage/pendingImport';
import { usePalette, useStore } from '../../storage/store';
import type { SavedPlan } from '../../storage/types';
import { MIN_TOUCH, radius, space } from '../../theme/tokens';

type Tab = 'setup' | 'splits';

/** Starts a new plan from a course shared from another app, if one is waiting. */
function draftFromPending(draft: SavedPlan): SavedPlan {
  const course = peekPendingCourse();
  if (!course) return draft;
  const hilly = course.hasElevation && course.gainM / Math.max(1, course.distanceKm) > 15;
  return {
    ...draft,
    course,
    name: course.name,
    raceKind: hilly ? 'trail' : 'custom',
    surface: hilly ? 'packed' : 'road',
    distanceKm: Math.min(250, Math.max(0.4, +course.distanceKm.toFixed(3))),
    goalSec: Math.round(course.distanceKm * (hilly ? 480 : 360)),
  };
}

export default function PlanScreen() {
  const { id, restore } = useLocalSearchParams<{ id: string; restore?: string }>();
  const { plans, settings, savePlan } = useStore();
  const p = usePalette();
  const saved = plans.find((x) => x.id === id) ?? null;
  const [draft, setDraft] = useState<SavedPlan>(() => saved ?? draftFromPending(newPlanDraft(settings.units)));
  // A course received from another app has now been turned into this draft.
  useEffect(() => {
    if (!saved) clearPendingCourse();
  }, [saved]);
  const [tab, setTab] = useState<Tab>(saved ? 'splits' : 'setup');
  const isSaved = plans.some((x) => x.id === draft.id);
  const savedVersion = plans.find((x) => x.id === draft.id);
  const dirty = !savedVersion || JSON.stringify({ ...savedVersion, updatedAt: 0 }) !== JSON.stringify({ ...draft, updatedAt: 0 });

  const errors = validatePlanInput(draft);
  const result = useMemo<PlanResult | null>(() => (errors.length ? null : generatePlan(draft)), [draft, errors.length]);

  // Autosave drafts (debounced, and immediately when the app leaves the foreground) so nothing is lost if the app is closed.
  const drafts = useMemo(() => createDraftSaver(AsyncStorage, Date.now), []);
  const edited = useRef(false);
  const [restoredNotice, setRestoredNotice] = useState(false);
  useEffect(() => {
    if (!restore) return;
    loadDraft(AsyncStorage, id === 'new' ? undefined : id).then((d) => {
      if (!d) return;
      edited.current = true;
      setDraft(d.draft);
      setRestoredNotice(true);
    });
  }, [restore, id]);
  useEffect(() => {
    if (!edited.current) return;
    if (dirty) drafts.change(draft);
    else drafts.clear();
  }, [draft, dirty, drafts]);
  useEffect(() => {
    const sub = onAppLeave(AppState, () => {
      if (edited.current) drafts.flush();
    });
    return () => sub.remove();
  }, [drafts]);

  const set = (patch: Partial<SavedPlan>) => {
    edited.current = true;
    setDraft((d) => ({ ...d, ...patch }));
  };

  const save = () => {
    if (errors.length) {
      setTab('setup');
      Alert.alert('Check your plan', errors.join('\n'));
      return false;
    }
    savePlan(draft);
    drafts.clear();
    return true;
  };

  usePreventRemove(dirty, ({ repeat }) => {
    Alert.alert(isSaved ? 'Save changes?' : 'Save this plan?', isSaved ? 'You have unsaved changes.' : 'This plan has not been saved yet.', [
      { text: 'Keep editing', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          if (savedVersion) setDraft(savedVersion);
          drafts.clear();
          setTimeout(repeat, 0);
        },
      },
      {
        text: 'Save',
        onPress: () => {
          if (save()) setTimeout(repeat, 0);
        },
      },
    ]);
  });

  if (id !== 'new' && !saved && !isSaved) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Plan not found' }} />
        <Banner title="This plan no longer exists">It may have been deleted.</Banner>
        <Button title="Back to plans" onPress={() => router.replace('/')} />
      </Screen>
    );
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: isSaved ? 'Edit plan' : 'New plan',
          headerRight: () =>
            dirty ? (
              <Pressable accessibilityRole="button" onPress={save} hitSlop={10} style={{ minHeight: MIN_TOUCH - 4, justifyContent: 'center', paddingHorizontal: 12 }}>
                <Text style={{ color: p.accentText, fontSize: 17, fontWeight: '700' }}>Save</Text>
              </Pressable>
            ) : null,
        }}
      />
      <View style={{ paddingHorizontal: space.lg, paddingTop: space.sm, backgroundColor: p.bg }}>
        <Segmented
          label="Plan section"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'setup', label: 'Setup' },
            { value: 'splits', label: `Splits${result ? ` (${result.splits.length})` : ''}` },
          ]}
        />
        {restoredNotice && (
          <Pressable accessibilityRole="button" accessibilityHint="Dismiss" onPress={() => setRestoredNotice(false)} style={{ marginTop: space.sm }}>
            <Banner kind="info" title="Restored unsaved changes">TerraPace was closed while you were editing. Save to keep them.</Banner>
          </Pressable>
        )}
      </View>
      {tab === 'setup' ? (
        <Setup draft={draft} set={set} errors={errors} result={result} onShowSplits={() => setTab('splits')} />
      ) : (
        <Splits
          draft={draft}
          result={result}
          errors={errors}
          onEdit={() => setTab('setup')}
          onStartRun={() => (save() ? router.push(`/run/${draft.id}`) : undefined)}
          onExport={() => (save() ? router.push(`/export/${draft.id}`) : undefined)}
          dirty={dirty}
        />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

function Setup({
  draft,
  set,
  errors,
  result,
  onShowSplits,
}: {
  draft: SavedPlan;
  set: (patch: Partial<SavedPlan>) => void;
  errors: string[];
  result: PlanResult | null;
  onShowSplits: () => void;
}) {
  const p = usePalette();
  const u = draft.units;
  const hms = secondsToHms(draft.goalSec);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const editableDistance = draft.raceKind === 'custom' || draft.raceKind === 'trail';
  const distErr = errors.find((e) => e.startsWith('Distance'));
  const timeErr = errors.find((e) => e.startsWith('Enter a goal'));

  const pickRace = (kind: RaceKind) => {
    const preset = RACE_PRESETS.find((r) => r.kind === kind)!;
    const patch: Partial<SavedPlan> = { raceKind: kind };
    if (preset.km != null) patch.distanceKm = preset.km;
    else if (draft.course) patch.distanceKm = +draft.course.distanceKm.toFixed(3);
    if (kind === 'trail' && draft.surface === 'road') patch.surface = 'packed';
    if (kind !== 'trail' && draft.raceKind === 'trail' && draft.surface === 'packed') patch.surface = 'road';
    set(patch);
  };

  const importGpx = async () => {
    setImportError(null);
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true, multiple: false });
      if (res.canceled || !res.assets?.length) return;
      const asset = res.assets[0];
      if (asset.size != null && asset.size > MAX_GPX_BYTES) throw new GpxError('too-large', 'This file is larger than 25 MB.');
      setImporting(true);
      const text = await readPickedText(asset);
      const course = courseFromGpxText(text, asset.name ?? null);
      const patch: Partial<SavedPlan> = { course };
      if (editableDistance) patch.distanceKm = +course.distanceKm.toFixed(3);
      if (!draft.name.trim()) patch.name = course.name;
      set(patch);
    } catch (e) {
      console.warn('[GPX import]', e);
      setImportError(
        e instanceof GpxError
          ? `${e.message} Export the route as a .gpx file from your running or mapping app and try again.`
          : `This file could not be read. Make sure it is a .gpx file and try again.\n\nDetails: ${e instanceof Error ? e.message : String(e)}`,
      );
    } finally {
      setImporting(false);
    }
  };

  return (
    <Screen>
      <Card>
        <T kind="label" style={{ marginBottom: space.sm }}>
          Plan name
        </T>
        <TextInput
          accessibilityLabel="Plan name"
          value={draft.name}
          onChangeText={(name) => set({ name: name.slice(0, 80) })}
          placeholder={displayName({ ...draft, name: '' })}
          placeholderTextColor={p.muted}
          style={{ color: p.text, fontSize: 17, backgroundColor: p.cardAlt, borderRadius: radius.sm, borderWidth: 1, borderColor: p.border, paddingHorizontal: space.md, minHeight: MIN_TOUCH }}
        />
      </Card>

      <Card>
        <T kind="label" style={{ marginBottom: space.sm }}>
          Race
        </T>
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.md }}>
          {RACE_PRESETS.map((r) => (
            <Chip key={r.kind} label={r.label} selected={draft.raceKind === r.kind} onPress={() => pickRace(r.kind)} />
          ))}
        </View>
        {editableDistance ? (
          <NumberField
            label="Distance"
            unit={u}
            decimals={2}
            value={Number.isFinite(draft.distanceKm) ? +kmToUnit(draft.distanceKm, u).toFixed(3) : null}
            onChange={(v) => set({ distanceKm: v == null ? NaN : unitToKm(v, u) })}
            error={distErr}
          />
        ) : (
          <T kind="secondary" style={{ marginBottom: space.md }}>
            {u === 'mi'
              ? `Distance: ${kmToUnit(draft.distanceKm, 'mi').toFixed(2)} mi (${+draft.distanceKm.toFixed(3)} km)`
              : `Distance: ${+draft.distanceKm.toFixed(3)} km (${kmToUnit(draft.distanceKm, 'mi').toFixed(2)} mi)`}
          </T>
        )}
        <T kind="label" style={{ marginBottom: space.sm }}>
          Units
        </T>
        <Segmented<Units>
          label="Units"
          value={u}
          onChange={(units) => set({ units })}
          options={[
            { value: 'km', label: 'Kilometres' },
            { value: 'mi', label: 'Miles' },
          ]}
        />
      </Card>

      <Card>
        <T kind="label" style={{ marginBottom: space.sm }}>
          Goal time
        </T>
        <Row style={{ gap: space.sm, alignItems: 'flex-start' }}>
          <NumberField label="Hours" integer value={hms.h} onChange={(h) => set({ goalSec: hmsToSeconds(h ?? 0, hms.m, hms.s) })} />
          <NumberField label="Min" integer value={hms.m} onChange={(m) => set({ goalSec: hmsToSeconds(hms.h, Math.min(59, m ?? 0), hms.s) })} />
          <NumberField label="Sec" integer value={hms.s} onChange={(s) => set({ goalSec: hmsToSeconds(hms.h, hms.m, Math.min(59, s ?? 0)) })} />
        </Row>
        {timeErr ? (
          <Text style={{ color: p.danger, fontSize: 14 }}>{timeErr}</Text>
        ) : (
          <T kind="secondary">
            Even pace {formatPace((draft.goalSec / draft.distanceKm) * (u === 'mi' ? KM_PER_MI : 1))}/{u} ·{' '}
            {formatPace((draft.goalSec / draft.distanceKm) * (u === 'mi' ? 1 : KM_PER_MI))}/{u === 'mi' ? 'km' : 'mi'}
          </T>
        )}
      </Card>

      <Card>
        <T kind="label" style={{ marginBottom: space.sm }}>
          Course (optional)
        </T>
        {draft.course ? (
          <>
            <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}>
                <T kind="heading" style={{ fontSize: 16 }} numberOfLines={2}>
                  {draft.course.name}
                </T>
                <T kind="secondary">
                  {formatDistance(draft.course.distanceKm, u, 2)}
                  {draft.course.hasElevation ? ` · +${draft.course.gainM} m / −${draft.course.lossM} m · ${draft.course.minM}–${draft.course.maxM} m` : ' · no elevation data'}
                </T>
              </View>
            </Row>
            {draft.course.hasElevation && (
              <View style={{ marginVertical: space.md }}>
                <ElevationChart points={draft.course.points} planKm={draft.distanceKm} units={u} />
              </View>
            )}
            {!draft.course.hasElevation && (
              <Banner kind="info">This file has no elevation, so hills can’t be used. Enter the course altitude below if it is high.</Banner>
            )}
            {Math.abs(draft.course.distanceKm - draft.distanceKm) / draft.distanceKm > 0.05 && (
              <Banner title="Course and race distance differ">
                {`The course is ${formatDistance(draft.course.distanceKm, u, 2)} but the race is ${formatDistance(draft.distanceKm, u, 2)}. The course will be stretched to fit.`}
              </Banner>
            )}
            <Row style={{ flexWrap: 'wrap' }}>
              {Math.abs(draft.course.distanceKm - draft.distanceKm) > 0.01 && (
                <Button
                  kind="secondary"
                  title="Use course distance"
                  onPress={() => set({ distanceKm: +draft.course!.distanceKm.toFixed(3), raceKind: draft.raceKind === 'trail' ? 'trail' : 'custom' })}
                  style={{ flexGrow: 1 }}
                />
              )}
              <Button kind="secondary" icon="upload" title="Replace" onPress={importGpx} style={{ flexGrow: 1 }} />
              <Button kind="danger" title="Remove" onPress={() => set({ course: null })} style={{ flexGrow: 1 }} />
            </Row>
          </>
        ) : (
          <>
            <T kind="secondary" style={{ marginBottom: space.md }}>
              Import GPX from your trail app, watch or route planner (export or share the route as a .gpx file) to shape splits around the hills. You can also share a .gpx file straight to TerraPace from another app.
            </T>
            <Button kind="secondary" icon="upload" title={importing ? 'Reading file…' : 'Import GPX file'} onPress={importGpx} disabled={importing} />
          </>
        )}
        {importing && <ActivityIndicator color={p.accentText} style={{ marginTop: space.md }} />}
        {importError && (
          <View style={{ marginTop: space.md }}>
            <Banner title="Couldn't import that file">{importError}</Banner>
          </View>
        )}
      </Card>

      <Card>
        <T kind="label" style={{ marginBottom: space.sm }}>
          Race-day conditions (optional)
        </T>
        <Row style={{ gap: space.sm, alignItems: 'flex-start' }}>
          <NumberField
            label="Temperature"
            unit={tempUnit(u)}
            allowNegative
            decimals={0}
            value={tempToDisplay(draft.tempC, u)}
            onChange={(v) => set({ tempC: tempFromDisplay(v, u) })}
            error={errors.find((e) => e.startsWith('Temperature'))}
          />
          <NumberField
            label="Humidity"
            unit="%"
            integer
            value={draft.humidityPct}
            onChange={(v) => set({ humidityPct: v })}
            error={errors.find((e) => e.startsWith('Humidity'))}
          />
        </Row>
        {draft.tempC != null && draft.humidityPct == null && <T kind="caption" style={{ marginBottom: space.sm }}>Add humidity too — the heat adjustment needs both.</T>}
        <NumberField
          label={draft.course?.hasElevation ? 'Altitude (taken from the course file)' : 'Course altitude'}
          unit={altUnit(u)}
          allowNegative
          decimals={0}
          value={draft.course?.hasElevation ? null : altToDisplay(draft.altitudeM, u)}
          placeholder={draft.course?.hasElevation ? 'From GPX' : 'e.g. 1600'}
          onChange={(v) => !draft.course?.hasElevation && set({ altitudeM: altFromDisplay(v, u) })}
          error={errors.find((e) => e.startsWith('Altitude'))}
        />
        <T kind="label" style={{ marginBottom: space.sm }}>
          Surface
        </T>
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {(Object.keys(SURFACES) as Surface[]).map((s) => (
            <Chip key={s} label={SURFACES[s].short} selected={draft.surface === s} onPress={() => set({ surface: s })} />
          ))}
        </View>
        <T kind="caption" style={{ marginTop: space.sm }}>
          {SURFACES[draft.surface].label} · ×{SURFACES[draft.surface].factor.toFixed(2)}
        </T>
      </Card>

      <Card>
        <T kind="label" style={{ marginBottom: space.sm }}>
          My goal time is…
        </T>
        <Segmented
          label="Goal time meaning"
          value={draft.goalMode}
          onChange={(goalMode) => set({ goalMode })}
          options={[
            { value: 'course', label: 'For this race' },
            { value: 'flat', label: 'A flat-road time' },
          ]}
        />
        <T kind="secondary" style={{ marginTop: space.sm }}>
          {draft.goalMode === 'course'
            ? 'Splits are reshaped for hills and conditions but still add up to your goal.'
            : 'Your goal is what you could run on a flat road on a cool day. Splits predict how long this course and weather will take.'}
        </T>
      </Card>

      {result && <WarningsList warnings={result.warnings} units={u} />}
      <Button title="See splits" icon="chevron" onPress={onShowSplits} disabled={!result} />
    </Screen>
  );
}

function WarningsList({ warnings, units }: { warnings: Warning[]; units: Units }) {
  return (
    <>
      {warnings.map((w) => {
        switch (w.kind) {
          case 'heat-danger':
            return (
              <Banner key={w.kind} title="Dangerous heat">
                Temperature plus dew point is above 180 °F. Hard running is not recommended in these conditions. The plan caps the heat adjustment at 10%.
              </Banner>
            );
          case 'altitude-extrapolated':
            return (
              <Banner key={w.kind} title="Very high altitude">
                {`The course reaches ${Math.round(w.maxAltM)} m. The altitude research covers up to 2,800 m, so above that the adjustment is an estimate. Acclimatise and be cautious.`}
              </Banner>
            );
          case 'course-mismatch':
            return null; // shown on the course card
          case 'goal-too-fast':
            return (
              <Banner key={w.kind} title="Check your goal time">
                {`That is ${formatPace(units === 'mi' ? w.paceSecPerKm * KM_PER_MI : w.paceSecPerKm)}/${units} — faster than world-record pace.`}
              </Banner>
            );
          case 'goal-too-slow':
            return (
              <Banner key={w.kind} kind="info" title="Walking pace">
                This goal is slower than 20 min/km. The adjustments are designed for running, so treat them as rough.
              </Banner>
            );
        }
      })}
    </>
  );
}

// ---------------------------------------------------------------------------
// Splits
// ---------------------------------------------------------------------------

function Splits({
  draft,
  result,
  errors,
  onEdit,
  onStartRun,
  onExport,
  dirty,
}: {
  draft: SavedPlan;
  result: PlanResult | null;
  errors: string[];
  onEdit: () => void;
  onStartRun: () => void;
  onExport: () => void;
  dirty: boolean;
}) {
  const p = usePalette();
  const [open, setOpen] = useState<number | null>(null);
  const u = draft.units;

  if (!result) {
    return (
      <Screen>
        <Banner title="Finish the setup first">{errors.join('\n')}</Banner>
        <Button title="Go to setup" onPress={onEdit} />
      </Screen>
    );
  }

  const courseMode = draft.goalMode === 'course';
  const heatPct = (result.heat.factor - 1) * 100;
  const surfacePct = (result.surfaceFactor - 1) * 100;

  return (
    <Screen>
      <Card>
        <Row style={{ marginBottom: space.md }}>
          <Stat label={courseMode ? 'Goal' : 'Flat-road goal'} value={formatDuration(draft.goalSec)} />
          <Stat
            label={courseMode ? 'Flat-road equivalent' : 'Predicted finish'}
            value={formatDuration(courseMode ? result.flatEquivalentSec : result.totalSec)}
            color={courseMode ? undefined : result.totalSec > draft.goalSec + 5 ? p.behind : undefined}
          />
        </Row>
        <Row>
          <Stat label={`Even pace /${u}`} value={formatPace(result.evenPaceSecPerUnit)} />
          <Stat label="Overall effect" value={`${result.overallFactor >= 1 ? '+' : ''}${((result.overallFactor - 1) * 100).toFixed(1)}%`} />
        </Row>
        <T kind="caption" style={{ marginTop: space.md }}>
          {courseMode
            ? `On a flat road on a cool day, this effort would be about ${formatDuration(result.flatEquivalentSec)}.`
            : `This course and weather add about ${formatDuration(Math.max(0, result.totalSec - draft.goalSec))} to your flat-road time.`}
          {heatPct > 0.05 ? ` Heat: +${heatPct.toFixed(1)}% (dew point ${Math.round(result.heat.dewPointC ?? 0)} °C).` : ''}
          {surfacePct > 0 ? ` Surface: +${surfacePct.toFixed(0)}%.` : ''}
        </T>
      </Card>

      {draft.course?.hasElevation && (
        <Card>
          <ElevationChart points={draft.course.points} planKm={draft.distanceKm} units={u} />
        </Card>
      )}

      <WarningsList warnings={result.warnings.filter((w) => w.kind !== 'course-mismatch')} units={u} />

      <View style={{ flexDirection: 'row', paddingHorizontal: space.md, paddingBottom: space.sm }}>
        <Text style={[headerCell(p), { width: 52 }]}>{u === 'mi' ? 'Mile' : 'KM'}</Text>
        <Text style={[headerCell(p), { width: 64 }]}>Pace</Text>
        <Text style={[headerCell(p), { width: 66 }]}>vs even</Text>
        <Text style={[headerCell(p), { flex: 1 }]}>Why</Text>
      </View>
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        {result.splits.map((s, i) => (
          <SplitRow key={s.index} split={s} units={u} last={i === result.splits.length - 1} open={open === s.index} onToggle={() => setOpen(open === s.index ? null : s.index)} />
        ))}
      </Card>

      <Pressable accessibilityRole="link" onPress={() => router.push('/methods')} style={{ minHeight: MIN_TOUCH, justifyContent: 'center', marginBottom: space.md }}>
        <Text style={{ color: p.accentText, fontSize: 15, fontWeight: '600', textAlign: 'center' }}>How are these numbers calculated?</Text>
      </Pressable>

      <Button title={dirty ? 'Save and start run' : 'Start run'} icon="gps" onPress={onStartRun} />
      <Button title="Export for Garmin" kind="secondary" icon="upload" onPress={onExport} style={{ marginTop: space.sm }} />
    </Screen>
  );
}

const headerCell = (p: ReturnType<typeof usePalette>) => ({ color: p.muted, fontSize: 12, fontWeight: '700' as const, letterSpacing: 0.5, textTransform: 'uppercase' as const });

const REASON_SHORT: Record<Reason['kind'], string> = { hill: 'Hill', altitude: 'Alt', surface: 'Surface', heat: 'Heat', rebalance: 'Rebalance' };

function SplitRow({ split, units, last, open, onToggle }: { split: Split; units: Units; last: boolean; open: boolean; onToggle: () => void }) {
  const p = usePalette();
  const d = split.vsEvenSecPerUnit;
  const partial = split.lengthKm < (units === 'mi' ? KM_PER_MI : 1) - 1e-6;
  const main = split.reasons.filter((r) => r.kind !== 'rebalance').sort((a, b) => Math.abs(b.secPerUnit) - Math.abs(a.secPerUnit));
  const sec = (v: number) => `${v > 0 ? '+' : '−'}${Math.abs(Math.round(v))}s`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      accessibilityLabel={`${units === 'mi' ? 'Mile' : 'Kilometre'} ${split.index}: ${formatPace(split.paceSecPerUnit)} per ${units}, ${Math.abs(Math.round(d))} seconds ${d >= 0 ? 'slower' : 'faster'} than even.`}
      onPress={onToggle}
      style={({ pressed }) => ({ borderBottomWidth: last ? 0 : 1, borderBottomColor: p.border, backgroundColor: pressed ? p.cardAlt : 'transparent', paddingHorizontal: space.md, paddingVertical: space.md })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 28 }}>
        <Text style={{ width: 52, color: p.text, fontWeight: '700', fontSize: 16 }}>
          {split.index}
          {partial ? <Text style={{ color: p.muted, fontSize: 12, fontWeight: '400' }}>{`\n${kmToUnit(split.lengthKm, units).toFixed(2)}`}</Text> : null}
        </Text>
        <Text style={{ width: 64, color: p.text, fontWeight: '800', fontSize: 17, fontVariant: ['tabular-nums'] }}>{formatPace(split.paceSecPerUnit)}</Text>
        <Text style={{ width: 66, color: Math.abs(d) < 0.5 ? p.muted : d > 0 ? p.behind : p.ahead, fontWeight: '700', fontSize: 15, fontVariant: ['tabular-nums'] }}>
          {Math.abs(d) < 0.5 ? '0s' : sec(d)}
        </Text>
        <Text style={{ flex: 1, color: p.textSecondary, fontSize: 14 }} numberOfLines={open ? undefined : 1}>
          {main.length ? main.slice(0, 2).map((r) => `${REASON_SHORT[r.kind]} ${sec(r.secPerUnit)}`).join(' · ') : 'Even'}
        </Text>
        <Icon name="chevron" color={p.muted} size={16} />
      </View>
      {open && (
        <View style={{ marginTop: space.sm, paddingLeft: 52 }}>
          {split.reasons.length === 0 && <T kind="secondary">No adjustments — run this split at even pace.</T>}
          {split.reasons.map((r) => (
            <Row key={r.kind} style={{ justifyContent: 'space-between', paddingVertical: 3 }}>
              <T kind="secondary" style={{ flex: 1 }}>
                {r.label}
              </T>
              <Text style={{ color: r.secPerUnit > 0 ? p.behind : p.ahead, fontWeight: '700', fontSize: 15, fontVariant: ['tabular-nums'] }}>{`${sec(r.secPerUnit)}/${units}`}</Text>
            </Row>
          ))}
          <T kind="caption" style={{ marginTop: space.xs }}>
            {`Split time ${formatDuration(split.splitSec)} · at ${formatDistance(split.endKm, units, 2)}: ${formatDuration(split.cumulativeSec)}`}
          </T>
          {split.reasons.some((r) => r.kind === 'rebalance') && (
            <T kind="caption">Rebalance spreads the course’s overall difficulty evenly so the splits still add up to your goal.</T>
          )}
          <T kind="caption">{`vs even: ${formatDelta(d)} per ${units}`}</T>
        </View>
      )}
    </Pressable>
  );
}
