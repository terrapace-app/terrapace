import { KM_PER_MI, formatDelta, formatDuration, formatPace, hmsToSeconds, kmToUnit, paceToUnit, secondsToHms } from '../units';

describe('formatPace', () => {
  it('formats minutes and seconds', () => {
    expect(formatPace(291)).toBe('4:51');
    expect(formatPace(60)).toBe('1:00');
  });
  it('never prints :60 when rounding', () => {
    expect(formatPace(359.6)).toBe('6:00');
  });
  it('shows a placeholder for invalid input', () => {
    expect(formatPace(0)).toBe('--:--');
    expect(formatPace(NaN)).toBe('--:--');
    expect(formatPace(Infinity)).toBe('--:--');
  });
});

describe('formatDuration / formatDelta', () => {
  it('uses h:mm:ss over an hour and m:ss under', () => {
    expect(formatDuration(3 * 3600 + 25 * 60)).toBe('3:25:00');
    expect(formatDuration(25 * 60 + 7)).toBe('25:07');
  });
  it('signs deltas', () => {
    expect(formatDelta(12)).toBe('+0:12');
    expect(formatDelta(-65)).toBe('−1:05');
    expect(formatDelta(0.2)).toBe('±0:00');
  });
});

describe('conversions', () => {
  it('converts pace and distance between km and miles', () => {
    expect(paceToUnit(300, 'mi')).toBeCloseTo(300 * KM_PER_MI, 6);
    expect(paceToUnit(300, 'km')).toBe(300);
    expect(kmToUnit(42.195, 'mi')).toBeCloseTo(26.2188, 3);
  });
  it('round-trips h:m:s', () => {
    expect(hmsToSeconds(3, 25, 0)).toBe(12300);
    expect(secondsToHms(12300)).toEqual({ h: 3, m: 25, s: 0 });
  });
});
