// GPS health while running: when the fix is poor or missing, the ahead/behind and current-pace numbers are hidden
// (a wrong number on race day is worse than no number).
export const WEAK_ACCURACY_M = 30;
export const NO_FIX_MS = 15_000;

export type GpsHealth = 'waiting' | 'ok' | 'weak';

export function gpsHealth(input: { status: string; acceptedFixes: number; lastFixAt: number | null; accuracyM: number | null; now: number }): GpsHealth {
  if (input.status !== 'running') return 'ok';
  if (input.acceptedFixes === 0 && input.lastFixAt == null) return 'waiting';
  if (input.lastFixAt == null || input.now - input.lastFixAt > NO_FIX_MS) return 'weak';
  if (input.accuracyM != null && input.accuracyM > WEAK_ACCURACY_M) return 'weak';
  return 'ok';
}

/** Which live numbers can be trusted right now. */
export function readout(health: GpsHealth) {
  const trusted = health === 'ok';
  return { showAheadBehind: trusted, showCurrentPace: trusted };
}

/** One-line power warning (Low Power / battery saver, or battery under 15 %). Battery level is 0–1, or −1 if unknown. */
export function powerWarning(lowPowerMode: boolean, batteryLevel: number): string | null {
  if (lowPowerMode) return 'Low Power Mode is on — GPS and screen-on may be limited.';
  if (batteryLevel >= 0 && batteryLevel < 0.15) return `Battery ${Math.round(batteryLevel * 100)} % — GPS and screen-on may be limited.`;
  return null;
}
