import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Linking, Pressable, Text } from 'react-native';
import { confirmAction } from '../components/confirm';
import { Icon } from '../components/Icon';
import { Button, Card, Screen, Segmented, T } from '../components/ui';
import { APP_NAME, PRIVACY_POLICY_URL, SUPPORT_EMAIL } from '../config';
import { DISCLAIMER } from '../content/legal';
import type { Units } from '../pacing/units';
import { usePalette, useStore } from '../storage/store';
import type { ThemePref } from '../storage/types';
import { MIN_TOUCH, space } from '../theme/tokens';

function LinkRow({ label, onPress }: { label: string; onPress: () => void }) {
  const p = usePalette();
  return (
    <Pressable
      accessibilityRole="link"
      onPress={onPress}
      style={({ pressed }) => ({ minHeight: MIN_TOUCH + 4, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', opacity: pressed ? 0.6 : 1 })}
    >
      <Text style={{ color: p.text, fontSize: 17 }}>{label}</Text>
      <Icon name="chevron" color={p.muted} size={18} />
    </Pressable>
  );
}

export default function Settings() {
  const { settings, updateSettings, deleteAllData, plans } = useStore();
  const version = Constants.expoConfig?.version ?? '1.0.0';

  return (
    <Screen>
      <Card>
        <T kind="label" style={{ marginBottom: space.sm }}>
          Default units for new plans
        </T>
        <Segmented<Units>
          label="Default units"
          value={settings.units}
          onChange={(units) => updateSettings({ units })}
          options={[
            { value: 'km', label: 'Kilometres' },
            { value: 'mi', label: 'Miles' },
          ]}
        />
        <T kind="caption" style={{ marginTop: space.sm }}>
          Each plan keeps its own units — change them in the plan.
        </T>
      </Card>

      <Card>
        <T kind="label" style={{ marginBottom: space.sm }}>
          Theme
        </T>
        <Segmented<ThemePref>
          label="Theme"
          value={settings.theme}
          onChange={(theme) => updateSettings({ theme })}
          options={[
            { value: 'system', label: 'System' },
            { value: 'dark', label: 'Dark' },
            { value: 'light', label: 'Light' },
          ]}
        />
      </Card>

      <Card>
        <LinkRow label="How pacing works" onPress={() => router.push('/methods')} />
        <LinkRow label="Privacy policy" onPress={() => (PRIVACY_POLICY_URL ? Linking.openURL(PRIVACY_POLICY_URL) : router.push('/privacy'))} />
        {SUPPORT_EMAIL ? <LinkRow label="Contact support" onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`)} /> : null}
      </Card>

      <Card>
        <T kind="label" style={{ marginBottom: space.sm }}>
          Not medical advice
        </T>
        <T kind="secondary">{DISCLAIMER}</T>
      </Card>

      <Card>
        <T kind="label" style={{ marginBottom: space.sm }}>
          About
        </T>
        <T kind="secondary">{`${APP_NAME} ${version}`}</T>
        <T kind="secondary">Works offline. No account, no ads, no tracking. Your plans are stored only on this phone.</T>
      </Card>

      <Button
        kind="danger"
        title="Delete all data"
        icon="trash"
        onPress={() =>
          confirmAction({
            title: 'Delete all data?',
            message: `This removes ${plans.length} saved plan${plans.length === 1 ? '' : 's'} and your settings from this phone. This can't be undone.`,
            confirmText: 'Delete everything',
            destructive: true,
            onConfirm: async () => {
              await deleteAllData();
              router.replace('/welcome');
            },
          })
        }
      />
    </Screen>
  );
}
