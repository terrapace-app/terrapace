import { Redirect, router, Stack } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { confirmAction } from '../components/confirm';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from '../components/Icon';
import { Interrupted } from '../components/Interrupted';
import { Button, Card, EmptyState, IconButton, Screen, T } from '../components/ui';
import { formatDistance, formatDuration, formatPace, paceToUnit } from '../pacing/units';
import { displayName } from '../storage/defaults';
import { peekPendingCourse } from '../storage/pendingImport';
import { usePalette, useStore } from '../storage/store';
import type { SavedPlan } from '../storage/types';
import { MIN_TOUCH, radius, space } from '../theme/tokens';

export default function Plans() {
  const { plans, settings, deletePlan, duplicatePlan } = useStore();
  const p = usePalette();
  const [menuFor, setMenuFor] = useState<SavedPlan | null>(null);

  if (!settings.disclaimerAcceptedAt) return <Redirect href="/welcome" />;
  if (peekPendingCourse()) return <Redirect href="/plan/new" />;

  const confirmDelete = (plan: SavedPlan) =>
    confirmAction({
      title: 'Delete plan?',
      message: `"${displayName(plan)}" will be removed from this phone. This can't be undone.`,
      confirmText: 'Delete',
      destructive: true,
      onConfirm: () => deletePlan(plan.id),
    });

  return (
    <>
      <Stack.Screen options={{ headerRight: () => <IconButton icon="settings" label="Settings" onPress={() => router.push('/settings')} /> }} />
      <Screen>
        <Interrupted />
        {plans.length === 0 ? (
          <EmptyState
            icon="flag"
            title="No race plans yet"
            body="Create your first plan: pick a race, set a goal time, and optionally import the course as a GPX file."
            action={<Button title="Create a race plan" icon="plus" onPress={() => router.push('/plan/new')} style={{ alignSelf: 'stretch' }} />}
          />
        ) : (
          <>
            <Button title="New race plan" icon="plus" onPress={() => router.push('/plan/new')} style={{ marginBottom: space.lg }} />
            <T kind="label" style={{ marginBottom: space.sm }}>
              Saved plans ({plans.length})
            </T>
            {plans.map((plan) => (
              <PlanRow key={plan.id} plan={plan} onMenu={() => setMenuFor(plan)} />
            ))}
          </>
        )}
      </Screen>
      <ActionSheet
        plan={menuFor}
        onClose={() => setMenuFor(null)}
        actions={[
          { icon: 'gps', label: 'Start run', onPress: (x) => router.push(`/run/${x.id}`) },
          { icon: 'edit', label: 'Edit', onPress: (x) => router.push(`/plan/${x.id}`) },
          { icon: 'upload', label: 'Export for Garmin', onPress: (x) => router.push(`/export/${x.id}`) },
          {
            icon: 'copy',
            label: 'Duplicate',
            onPress: (x) => {
              const copy = duplicatePlan(x.id);
              if (copy) router.push(`/plan/${copy.id}`);
            },
          },
          { icon: 'trash', label: 'Delete', destructive: true, onPress: confirmDelete },
        ]}
        palette={p}
      />
    </>
  );
}

function PlanRow({ plan, onMenu }: { plan: SavedPlan; onMenu: () => void }) {
  const p = usePalette();
  const pace = paceToUnit(plan.goalSec / plan.distanceKm, plan.units);
  return (
    <Card style={{ padding: 0 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Opens the plan"
          onPress={() => router.push(`/plan/${plan.id}`)}
          style={({ pressed }) => ({ flex: 1, padding: space.lg, opacity: pressed ? 0.7 : 1 })}
        >
          <Text style={{ color: p.text, fontSize: 17, fontWeight: '700' }} numberOfLines={2}>
            {displayName(plan)}
          </Text>
          <Text style={{ color: p.textSecondary, fontSize: 15, marginTop: 4 }}>
            {formatDistance(plan.distanceKm, plan.units, plan.distanceKm < 10 ? 2 : 1)} · {formatDuration(plan.goalSec)} · {formatPace(pace)}/{plan.units}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: space.sm }}>
            {plan.course && <Tag text={plan.course.hasElevation ? `+${plan.course.gainM} m course` : 'Course (no elevation)'} />}
            {plan.tempC != null && <Tag text={`${Math.round(plan.units === 'mi' ? (plan.tempC * 9) / 5 + 32 : plan.tempC)}°${plan.units === 'mi' ? 'F' : 'C'}`} />}
            {plan.surface !== 'road' && <Tag text="Trail" />}
          </View>
        </Pressable>
        <IconButton icon="more" label={`More actions for ${displayName(plan)}`} onPress={onMenu} />
      </View>
    </Card>
  );
}

function Tag({ text }: { text: string }) {
  const p = usePalette();
  return (
    <View style={{ backgroundColor: p.cardAlt, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 }}>
      <Text style={{ color: p.textSecondary, fontSize: 13, fontWeight: '600' }}>{text}</Text>
    </View>
  );
}

function ActionSheet({
  plan,
  onClose,
  actions,
  palette: p,
}: {
  plan: SavedPlan | null;
  onClose: () => void;
  actions: { icon: IconName; label: string; destructive?: boolean; onPress: (p: SavedPlan) => void }[];
  palette: ReturnType<typeof usePalette>;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={!!plan} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' }} onPress={onClose} accessibilityLabel="Close menu" accessibilityRole="button" />
      <View style={{ backgroundColor: p.card, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: space.lg, paddingBottom: insets.bottom + space.lg }}>
        {plan && (
          <Text style={{ color: p.muted, fontSize: 14, marginBottom: space.sm }} numberOfLines={1}>
            {displayName(plan)}
          </Text>
        )}
        {actions.map((a) => (
          <Pressable
            key={a.label}
            accessibilityRole="button"
            onPress={() => {
              const target = plan;
              onClose();
              if (target) setTimeout(() => a.onPress(target), 250);
            }}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: MIN_TOUCH + 4, opacity: pressed ? 0.6 : 1 })}
          >
            <Icon name={a.icon} color={a.destructive ? p.danger : p.text} />
            <Text style={{ color: a.destructive ? p.danger : p.text, fontSize: 17, fontWeight: '600' }}>{a.label}</Text>
          </Pressable>
        ))}
        <Button title="Cancel" kind="secondary" onPress={onClose} style={{ marginTop: space.sm }} />
      </View>
    </Modal>
  );
}
