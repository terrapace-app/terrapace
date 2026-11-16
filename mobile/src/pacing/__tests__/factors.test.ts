import {
  SURFACES,
  altitudeFactor,
  dewPointC,
  gradeFactor,
  heatFactor,
  heatSumF,
  minettiCostOfRunning,
  surfaceFactor,
} from '../factors';

describe('Minetti 2002 cost of running', () => {
  it('matches the paper: 3.6 J/kg/m on the flat', () => {
    expect(minettiCostOfRunning(0)).toBeCloseTo(3.6, 6);
  });
  it('is within 3% of the measured +45% value (18.93 J/kg/m, abstract)', () => {
    expect(Math.abs(minettiCostOfRunning(0.45) - 18.93) / 18.93).toBeLessThan(0.03);
  });
  it('has its minimum on moderate downhills (around −20%)', () => {
    const at = (g: number) => minettiCostOfRunning(g);
    expect(at(-0.2)).toBeLessThan(at(-0.1));
    expect(at(-0.2)).toBeLessThan(at(-0.3));
  });
});

describe('gradeFactor', () => {
  it('is 1 on the flat', () => expect(gradeFactor(0)).toBe(1));
  it("follows Daniels' rule on gentle grades: +3.75% per 1% up, −2.2% per 1% down", () => {
    expect(gradeFactor(0.01)).toBeCloseTo(1.0375, 6);
    expect(gradeFactor(-0.01)).toBeCloseTo(0.978, 6);
  });
  it('costs more going up than it gives back going down', () => {
    expect(gradeFactor(0.04) - 1).toBeGreaterThan(1 - gradeFactor(-0.04));
  });
  it('is continuous at the ±10% switch points', () => {
    expect(gradeFactor(0.1 + 1e-9)).toBeCloseTo(gradeFactor(0.1), 5);
    expect(gradeFactor(-0.1 - 1e-9)).toBeCloseTo(gradeFactor(-0.1), 5);
    expect(gradeFactor(-0.2 - 1e-9)).toBeCloseTo(gradeFactor(-0.2), 5);
  });
  it('keeps increasing on steep climbs', () => {
    expect(gradeFactor(0.2)).toBeGreaterThan(gradeFactor(0.15));
    expect(gradeFactor(0.3)).toBeGreaterThan(gradeFactor(0.2));
  });
  it('caps the downhill benefit between −10% and −20%, then gets slower again', () => {
    expect(gradeFactor(-0.15)).toBe(gradeFactor(-0.1));
    expect(gradeFactor(-0.3)).toBeGreaterThan(gradeFactor(-0.2));
  });
  it('never returns a non-positive factor', () => {
    for (let g = -0.6; g <= 0.6; g += 0.01) expect(gradeFactor(g)).toBeGreaterThan(0.5);
  });
});

describe('heat (Hadley temperature + dew point chart)', () => {
  it('computes dew point with the Magnus formula', () => {
    expect(dewPointC(20, 100)).toBeCloseTo(20, 1);
    expect(dewPointC(25, 50)).toBeCloseTo(13.9, 0);
  });
  it('has no effect in cool, dry weather', () => {
    expect(heatFactor(10, 50)).toBe(1);
  });
  it('matches chart band edges', () => {
    // 90 °F (32.2 °C) with 70 °F dew point → sum 160 → 6%
    const t = (90 - 32) * (5 / 9);
    const rh = 52.2; // gives ~70 °F dew point at 90 °F
    expect(heatSumF(t, rh)).toBeCloseTo(160, 0);
    expect(heatFactor(t, rh)).toBeCloseTo(1.06, 2);
  });
  it('increases with temperature and humidity', () => {
    expect(heatFactor(28, 60)).toBeGreaterThan(heatFactor(22, 60));
    expect(heatFactor(25, 90)).toBeGreaterThan(heatFactor(25, 40));
  });
  it('caps at 10% beyond the chart', () => expect(heatFactor(45, 90)).toBeCloseTo(1.1, 6));
  it('ignores missing inputs', () => {
    expect(heatFactor(null, 50)).toBe(1);
    expect(heatFactor(30, null)).toBe(1);
  });
});

describe('altitude (Wehrlin & Hallén 2006)', () => {
  it('has no effect at or below 300 m', () => {
    expect(altitudeFactor(0)).toBe(1);
    expect(altitudeFactor(300)).toBe(1);
  });
  it('slows ~6.7% at 1300 m (6.3% lower VO2max)', () => {
    expect(altitudeFactor(1300)).toBeCloseTo(1 / (1 - 0.063), 6);
  });
  it('grows with altitude', () => expect(altitudeFactor(2800)).toBeGreaterThan(altitudeFactor(1800)));
});

describe('surface', () => {
  it('orders surfaces from fastest to slowest', () => {
    expect(surfaceFactor('road')).toBe(1);
    expect(surfaceFactor('packed')).toBeLessThan(surfaceFactor('technical'));
    expect(surfaceFactor('technical')).toBeLessThan(surfaceFactor('soft'));
  });
  it('keeps soft ground below the lowest published sand cost (1.34×)', () => {
    expect(SURFACES.soft.factor).toBeLessThan(1.34);
  });
});
