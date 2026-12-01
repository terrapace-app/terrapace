// Shown on the plans screen after TerraPace was closed mid-run or mid-edit (killed by the system, swiped away, battery died).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { clearSession, loadSession, resumeDecision, type ResumeDecision } from '../run/session';
import { displayName } from '../storage/defaults';
import { DRAFT_KEY, loadDraft, type StoredDraft } from '../storage/draft';
import { useStore } from '../storage/store';
import { space } from '../theme/tokens';
import { Button, Card, Row, T } from './ui';

export function Interrupted() {
  const { plans } = useStore();
  const [run, setRun] = useState<ResumeDecision>({ kind: 'none' });
  const [draft, setDraft] = useState<StoredDraft | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      const decision = resumeDecision(await loadSession(AsyncStorage), Date.now());
      const d = await loadDraft(AsyncStorage);
      if (!live) return;
      setRun(decision);
      setDraft(d);
    })();
    return () => {
      live = false;
    };
  }, []);

  const runPlan = run.kind === 'none' ? null : plans.find((x) => x.id === run.session.planId);
  useEffect(() => {
    // The plan behind a stored run was deleted: nothing to show it against.
    if (run.kind !== 'none' && !runPlan && plans.length >= 0) {
      const t = setTimeout(() => {
        clearSession(AsyncStorage);
        setRun({ kind: 'none' });
      }, 0);
      return () => clearTimeout(t);
    }
  }, [run, runPlan, plans.length]);

  const saved = draft ? plans.find((x) => x.id === draft.planId) : undefined;
  const draftDiffers = draft && (!saved || JSON.stringify({ ...saved, updatedAt: 0 }) !== JSON.stringify({ ...draft.draft, updatedAt: 0 }));

  return (
    <>
      {run.kind !== 'none' && runPlan && (
        <Card>
          <T kind="heading">{run.kind === 'resume' ? 'Resume run?' : 'Run not finished'}</T>
          <T kind="secondary" style={{ marginBottom: space.md }}>
            {run.kind === 'resume'
              ? `TerraPace was closed during your run on “${displayName(runPlan)}”. The timer kept counting; distance while the app was closed may be missing.`
              : `Your run on “${displayName(runPlan)}” was interrupted too long ago to continue. You can still see what was recorded.`}
          </T>
          {run.kind === 'resume' ? (
            <Row style={{ gap: space.md }}>
              <Button title="Resume" icon="play" onPress={() => router.push(`/run/${runPlan.id}?mode=resume`)} style={{ flex: 1 }} />
              <Button title="End & see summary" kind="secondary" onPress={() => router.push(`/run/${runPlan.id}?mode=summary`)} style={{ flex: 1 }} />
            </Row>
          ) : (
            <Button title="See summary" kind="secondary" onPress={() => router.push(`/run/${runPlan.id}?mode=summary`)} />
          )}
        </Card>
      )}
      {draft && draftDiffers && (
        <Card>
          <T kind="heading">Unsaved changes</T>
          <T kind="secondary" style={{ marginBottom: space.md }}>{`TerraPace was closed while you were editing “${displayName(draft.draft)}”.`}</T>
          <Row style={{ gap: space.md }}>
            <Button title="Continue editing" icon="edit" onPress={() => router.push(saved ? `/plan/${draft.planId}?restore=1` : '/plan/new?restore=1')} style={{ flex: 1 }} />
            <Button
              title="Discard"
              kind="secondary"
              onPress={() => {
                AsyncStorage.removeItem(DRAFT_KEY);
                setDraft(null);
              }}
              style={{ flex: 1 }}
            />
          </Row>
        </Card>
      )}
    </>
  );
}
