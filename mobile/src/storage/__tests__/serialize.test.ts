import { deserializePlans, deserializeSettings, duplicateOf, sanitizePlan, serializePlans } from '../serialize';
import type { SavedPlan } from '../types';

const plan: SavedPlan = {
  id: 'p1',
  name: 'Boston',
  raceKind: 'marathon',
  distanceKm: 42.195,
  goalSec: 12300,
  units: 'mi',
  goalMode: 'course',
  surface: 'road',
  tempC: 14,
  humidityPct: 55,
  altitudeM: null,
  course: null,
  createdAt: 1,
  updatedAt: 2,
};

describe('plan storage', () => {
  it('round-trips plans', () => {
    expect(deserializePlans(serializePlans([plan]))).toEqual([plan]);
  });
  it('survives corrupt or missing data', () => {
    expect(deserializePlans(null)).toEqual([]);
    expect(deserializePlans('{not json')).toEqual([]);
    expect(deserializePlans('{"version":1,"data":"x"}')).toEqual([]);
  });
  it('drops unusable records and repairs bad fields', () => {
    expect(sanitizePlan({ id: 'x', distanceKm: -1, goalSec: 100 })).toBeNull();
    const fixed = sanitizePlan({ ...plan, surface: 'lava', units: 'parsecs', tempC: 'hot' })!;
    expect(fixed.surface).toBe('road');
    expect(fixed.units).toBe('km');
    expect(fixed.tempC).toBeNull();
  });
  it('duplicates with a new id and a "(copy)" name, without stacking suffixes', () => {
    const d = duplicateOf(plan, 99);
    expect(d.id).not.toBe(plan.id);
    expect(d.name).toBe('Boston (copy)');
    expect(duplicateOf(d).name).toBe('Boston (copy)');
    expect(d.createdAt).toBe(99);
  });
});

describe('settings storage', () => {
  it('defaults sensibly and repairs bad values', () => {
    expect(deserializeSettings(null)).toEqual({ units: 'km', theme: 'system', disclaimerAcceptedAt: null });
    expect(deserializeSettings('{"units":"mi","theme":"neon"}')).toEqual({ units: 'mi', theme: 'system', disclaimerAcceptedAt: null });
  });
});
