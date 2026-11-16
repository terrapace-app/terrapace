import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Banner, Button, Card, Row, Screen, T } from '../../components/ui';
import { buildFit, buildGpx, exportFileBase, exportProblem } from '../../export/course';
import { shareFile } from '../../export/share';
import { displayName } from '../../storage/defaults';
import { usePalette, useStore } from '../../storage/store';
import { radius, space } from '../../theme/tokens';

const STEPS = [
  {
    title: 'Save the course file',
    body: 'Tap "Share GPX course" and save it to Google Drive or email it to yourself.',
  },
  {
    title: 'Import it in Garmin Connect',
    body: 'On a computer, sign in at connect.garmin.com → Training & Planning → Courses → Import. Choose the file, check the name and activity type (Running), then save the course.',
  },
  {
    title: 'Send it to your watch',
    body: 'On the course page choose "Send to Device" and sync your watch. On the watch, start a run → Navigation → Courses → pick this course. Split markers (e.g. "KM5 5:12") appear as course points.',
  },
];

export default function ExportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { plans } = useStore();
  const p = usePalette();
  const plan = plans.find((x) => x.id === id);
  const [busy, setBusy] = useState<'gpx' | 'fit' | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!plan) {
    return (
      <Screen>
        <Banner title="Plan not found">Save the plan first, then export it.</Banner>
        <Button title="Back" onPress={() => router.back()} />
      </Screen>
    );
  }

  const problem = exportProblem(plan);
  const base = exportFileBase(plan);

  const run = async (kind: 'gpx' | 'fit') => {
    setError(null);
    setBusy(kind);
    try {
      if (kind === 'gpx') await shareFile(`${base}.gpx`, buildGpx(plan), 'application/gpx+xml', 'Save or send the GPX course');
      else await shareFile(`${base}.fit`, buildFit(plan), 'application/octet-stream', 'Save or send the FIT course');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Export for Garmin' }} />
      <T kind="secondary" style={{ marginBottom: space.md }}>
        {`Export "${displayName(plan)}" as a course with your planned pace built in: each point on the route is timed to TerraPace's splits, and every split is marked with its target pace.`}
      </T>

      {problem === 'no-course' && (
        <Banner title="This plan has no course yet">Import the race route as a GPX file in the plan’s Setup tab, then come back here.</Banner>
      )}
      {problem === 'no-positions' && (
        <Banner title="Re-import the course">
          This course was imported before export was available, so its route isn’t stored. Import the same GPX file again in the plan’s Setup tab.
        </Banner>
      )}
      {problem ? (
        <Button title="Open plan setup" onPress={() => router.back()} />
      ) : (
        <>
          <Button title={busy === 'gpx' ? 'Preparing…' : 'Share GPX course (recommended)'} icon="upload" onPress={() => run('gpx')} disabled={!!busy} style={{ marginBottom: space.sm }} />
          <Button title={busy === 'fit' ? 'Preparing…' : 'Share FIT course'} kind="secondary" icon="upload" onPress={() => run('fit')} disabled={!!busy} />
          <T kind="caption" style={{ marginTop: space.sm, marginBottom: space.lg }}>
            Use the GPX file first. If Garmin Connect rejects it, try the FIT file. If your watch says &quot;Invalid course&quot; with the FIT file, use the GPX file instead.
          </T>
        </>
      )}
      {error && <Banner title="Couldn't export">{error}</Banner>}

      <T kind="label" style={{ marginBottom: space.sm }}>
        How to get it onto your watch
      </T>
      {STEPS.map((s, i) => (
        <Card key={s.title}>
          <Row style={{ alignItems: 'flex-start', gap: space.md }}>
            <View style={{ width: 32, height: 32, borderRadius: radius.pill, backgroundColor: p.accent, alignItems: 'center', justifyContent: 'center' }}>
              <T style={{ color: p.onAccent, fontWeight: '800' }}>{String(i + 1)}</T>
            </View>
            <View style={{ flex: 1 }}>
              <T kind="heading" style={{ fontSize: 16, marginBottom: 2 }}>
                {s.title}
              </T>
              <T kind="secondary">{s.body}</T>
            </View>
          </Row>
        </Card>
      ))}
      <T kind="caption">
        Garmin and Garmin Connect are trademarks of Garmin Ltd. TerraPace is not affiliated with or endorsed by Garmin. Your file is created on this phone and only goes where you send it.
      </T>
    </Screen>
  );
}
