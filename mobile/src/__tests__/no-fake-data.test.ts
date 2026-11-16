/// <reference types="node" />
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';

/**
 * Guard: v1 must not contain demo/simulated data, wearable integrations or third-party brand names
 * (store policy + user rule). Garmin may appear only in the user-initiated file export feature.
 */
const SRC = join(__dirname, '..');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return f === '__tests__' ? [] : files(p);
    return /\.(ts|tsx)$/.test(f) ? [p] : [];
  });
}

const RULES: { pattern: RegExp; why: string; allow?: RegExp }[] = [
  { pattern: /\b(demo|fake|mock|simulat\w*)\b/i, why: 'no demo/fake/simulated data', allow: /fake climbing/ },
  { pattern: /Math\.random/, why: 'no random (made-up) values', allow: /toString\(36\)/ },
  { pattern: /heart.?rate|\bbpm\b|\bhrv\b|readiness|sleep score/i, why: 'no wearable biometrics in v1' },
  { pattern: /alltrails|fitbit|strava|coros|suunto|polar flow|wahoo|nike run/i, why: 'no third-party brand names' },
];
const GARMIN_ALLOWED = ['app/export/[id].tsx', 'app/plan/[id].tsx', 'app/index.tsx', 'app/_layout.tsx', 'course/profile.ts'];

describe('no fake or simulated wearable data', () => {
  const all = files(SRC);
  it('scans the app source', () => expect(all.length).toBeGreaterThan(20));

  it.each(RULES.map((r) => [r.why, r] as const))('%s', (_, rule) => {
    const hits: string[] = [];
    for (const f of all) {
      readFileSync(f, 'utf8')
        .split('\n')
        .forEach((line, i) => {
          if (rule.pattern.test(line) && !(rule.allow && rule.allow.test(line))) hits.push(`${relative(SRC, f)}:${i + 1}: ${line.trim()}`);
        });
    }
    expect(hits).toEqual([]);
  });

  it('mentions Garmin only in the file-export feature', () => {
    const offenders = all.filter((f) => /garmin/i.test(readFileSync(f, 'utf8'))).map((f) => relative(SRC, f).replace(/\\/g, '/')).filter((f) => !GARMIN_ALLOWED.includes(f));
    expect(offenders).toEqual([]);
  });
});
