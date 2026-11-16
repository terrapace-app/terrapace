import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { StoreProvider, usePalette, useStore } from '../storage/store';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <StoreProvider>
      <Navigator />
    </StoreProvider>
  );
}

function Navigator() {
  const { ready } = useStore();
  const p = usePalette();

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(p.bg).catch(() => {});
  }, [p.bg]);

  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);

  if (!ready) return null;

  return (
    <>
      <StatusBar style={p.statusBar} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: p.bg },
          headerTintColor: p.text,
          headerTitleStyle: { color: p.text, fontWeight: '700' },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: p.bg },
        }}
      >
        <Stack.Screen name="index" options={{ title: 'TerraPace' }} />
        <Stack.Screen name="welcome" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="plan/[id]" options={{ title: 'Race plan' }} />
        <Stack.Screen name="run/[id]" options={{ title: 'Run', gestureEnabled: false }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="privacy" options={{ title: 'Privacy policy' }} />
        <Stack.Screen name="methods" options={{ title: 'How pacing works' }} />
        <Stack.Screen name="export/[id]" options={{ title: 'Export for Garmin' }} />
        <Stack.Screen name="import" options={{ title: 'Import GPX', gestureEnabled: false }} />
      </Stack>
    </>
  );
}
