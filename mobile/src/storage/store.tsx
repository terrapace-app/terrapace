import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, useColorScheme } from 'react-native';
import { type Palette, dark, light } from '../theme/tokens';
import { deserializePlans, deserializeSettings, duplicateOf, serializePlans } from './serialize';
import { DEFAULT_SETTINGS, type SavedPlan, type Settings } from './types';

// Internal storage keys keep the app's original working name so data saved by earlier builds isn't lost.
const KEYS = { plans: 'paceiq.plans', settings: 'paceiq.settings' } as const;

interface Store {
  ready: boolean;
  plans: SavedPlan[];
  settings: Settings;
  savePlan: (p: SavedPlan) => void;
  deletePlan: (id: string) => void;
  duplicatePlan: (id: string) => SavedPlan | null;
  updateSettings: (patch: Partial<Settings>) => void;
  deleteAllData: () => Promise<void>;
}

const StoreContext = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [plans, setPlans] = useState<SavedPlan[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  // Writes are chained so they land in order even when the user taps quickly.
  const writeQueue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [p, s] = await Promise.all([AsyncStorage.getItem(KEYS.plans), AsyncStorage.getItem(KEYS.settings)]);
        if (!alive) return;
        setPlans(deserializePlans(p));
        setSettings(deserializeSettings(s));
      } catch {
        // Storage unavailable: start empty rather than crash.
      } finally {
        if (alive) setReady(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const persist = useCallback((key: string, value: string) => {
    writeQueue.current = writeQueue.current
      .then(() => AsyncStorage.setItem(key, value))
      .catch(() => {
        Alert.alert('Could not save', 'Your phone did not let TerraPace save this change. Check that your device has free storage, then try again.');
      });
  }, []);

  const setAndPersistPlans = useCallback(
    (update: (prev: SavedPlan[]) => SavedPlan[]) => {
      setPlans((prev) => {
        const next = update(prev);
        persist(KEYS.plans, serializePlans(next));
        return next;
      });
    },
    [persist],
  );

  const store = useMemo<Store>(
    () => ({
      ready,
      plans,
      settings,
      savePlan: (p) =>
        setAndPersistPlans((prev) => {
          const saved = { ...p, updatedAt: Date.now() };
          const i = prev.findIndex((x) => x.id === p.id);
          return i < 0 ? [saved, ...prev] : prev.map((x) => (x.id === p.id ? saved : x));
        }),
      deletePlan: (id) => setAndPersistPlans((prev) => prev.filter((x) => x.id !== id)),
      duplicatePlan: (id) => {
        const src = plans.find((x) => x.id === id);
        if (!src) return null;
        const copy = duplicateOf(src);
        setAndPersistPlans((prev) => {
          const i = prev.findIndex((x) => x.id === id);
          const next = prev.slice();
          next.splice(i + 1, 0, copy);
          return next;
        });
        return copy;
      },
      updateSettings: (patch) =>
        setSettings((prev) => {
          const next = { ...prev, ...patch };
          persist(KEYS.settings, JSON.stringify(next));
          return next;
        }),
      deleteAllData: async () => {
        await writeQueue.current;
        await AsyncStorage.multiRemove([KEYS.plans, KEYS.settings]);
        setPlans([]);
        setSettings({ ...DEFAULT_SETTINGS });
      },
    }),
    [ready, plans, settings, setAndPersistPlans, persist],
  );

  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
  const s = useContext(StoreContext);
  if (!s) throw new Error('useStore must be used inside StoreProvider');
  return s;
}

export function usePalette(): Palette {
  const { settings } = useStore();
  const system = useColorScheme();
  const mode = settings.theme === 'system' ? (system === 'light' ? 'light' : 'dark') : settings.theme;
  return mode === 'light' ? light : dark;
}
