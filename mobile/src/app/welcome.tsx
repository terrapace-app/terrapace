import { router } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from '../components/Icon';
import { Button, Card, Screen, T } from '../components/ui';
import { usePalette, useStore } from '../storage/store';
import { space } from '../theme/tokens';
import { DISCLAIMER } from '../content/legal';

const POINTS: { icon: IconName; title: string; body: string }[] = [
  { icon: 'flag', title: 'Plan any race', body: '5K to ultra, road or trail, with your goal time.' },
  { icon: 'mountain', title: 'Splits that fit the course', body: 'Import GPX from your trail app or watch. Each split is adjusted for hills, heat, altitude and surface, with the reason shown.' },
  { icon: 'gps', title: 'Run with your plan', body: 'Live target pace and time ahead or behind, using GPS on your phone.' },
];

export default function Welcome() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { updateSettings } = useStore();
  return (
    <View style={{ flex: 1, backgroundColor: p.bg, paddingTop: insets.top }}>
      <Screen>
        <T kind="title" style={{ fontSize: 34, marginTop: space.xl }}>
          Terra<T kind="title" style={{ fontSize: 34, color: p.accentText }}>Pace</T>
        </T>
        <T kind="secondary" style={{ marginBottom: space.xl, marginTop: space.xs }}>
          Race-day pacing plans that adapt to your course and conditions.
        </T>
        {POINTS.map((pt) => (
          <View key={pt.title} style={{ flexDirection: 'row', gap: space.md, marginBottom: space.lg }}>
            <Icon name={pt.icon} color={p.accentText} size={26} />
            <View style={{ flex: 1 }}>
              <T kind="heading" style={{ fontSize: 17 }}>
                {pt.title}
              </T>
              <T kind="secondary">{pt.body}</T>
            </View>
          </View>
        ))}
        <Card style={{ marginTop: space.md }}>
          <T kind="label" style={{ marginBottom: space.sm }}>
            Before you start
          </T>
          <T kind="secondary">{DISCLAIMER}</T>
        </Card>
        <Button
          title="I understand — let's go"
          onPress={() => {
            updateSettings({ disclaimerAcceptedAt: Date.now() });
            router.replace('/');
          }}
        />
        <T kind="caption" style={{ textAlign: 'center', marginTop: space.md }}>
          No account needed. Your plans stay on this phone.
        </T>
      </Screen>
    </View>
  );
}
