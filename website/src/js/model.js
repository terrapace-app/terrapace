// Course + pacing model shared by the hero (3D and static) and its HUD.
// Hill model is identical to the app: mobile/src/pacing/factors.ts (Daniels' rule ±10 %, Minetti 2002 beyond).

export const COURSE_KM = 21.0975;
const PROFILE_X = 4000; // profile units along the course
const M_PER_X = (COURSE_KM * 1000) / PROFILE_X;
const M_PER_Y = 0.6; // metres per profile height unit (real-world grades)
// Elevation control points: [x, y] with y growing downwards (road → rolling hills → mountain).
const CP = [[0, 760], [600, 756], [1200, 760], [1420, 700], [1640, 748], [1880, 664], [2120, 738], [2380, 706], [2800, 520], [3200, 300], [3480, 420], [3760, 520], [4000, 600]];

// Monotone cubic (Fritsch–Carlson) through CP: smooth, never overshoots, and 0 % grade only at real tops/bottoms.
const TAN = (() => {
  const n = CP.length, d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((CP[i + 1][1] - CP[i][1]) / (CP[i + 1][0] - CP[i][0]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  return m;
})();

export const ZONES = [
  { until: 0.3, name: 'Road', surface: 'road', factor: 1.0 },
  { until: 0.595, name: 'Rolling hills', surface: 'packed trail', factor: 1.03 },
  { until: 1.01, name: 'Mountain trail', surface: 'technical trail', factor: 1.1 },
];
export const BASE_PACE = 312; // 5:12 /km even pace ≈ 1:50 half marathon

function profY(x) {
  if (x <= 0) return CP[0][1];
  for (let i = 1; i < CP.length; i++) {
    if (x <= CP[i][0]) {
      const [x0, y0] = CP[i - 1], [x1, y1] = CP[i];
      const h = x1 - x0, t = (x - x0) / h, t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * TAN[i - 1] + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * h * TAN[i];
    }
  }
  return CP[CP.length - 1][1];
}

/** Elevation above the start (metres-ish units used for drawing) at course fraction u ∈ [0,1]. */
export const elevationAt = (u) => 760 - profY(u * PROFILE_X);

const minetti = (i) => {
  const g = Math.max(-0.45, Math.min(0.45, i));
  return 155.4 * g ** 5 - 30.4 * g ** 4 - 43.3 * g ** 3 + 46.3 * g ** 2 + 19.5 * g + 3.6;
};
export const gradeFactor = (i) => {
  if (i >= 0) return i <= 0.1 ? 1 + 3.75 * i : 1.375 * (minetti(i) / minetti(0.1));
  if (i >= -0.1) return 1 + 2.2 * i;
  return i >= -0.2 ? 0.78 : 0.78 * (minetti(i) / minetti(-0.2));
};

export const gradeAt = (u) => {
  const x = u * PROFILE_X;
  return ((profY(x - 60) - profY(x + 60)) * M_PER_Y) / (120 * M_PER_X);
};
export const zoneAt = (u) => ZONES.find((z) => u < z.until);

export const fmtPace = (s) => {
  const t = Math.round(s);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};
/** Grade label: always a signed number, so it can never contradict the terrain or the adjustments. */
export const fmtGrade = (g) => {
  const p = Math.abs(g) < 0.02 ? Math.round(g * 1000) / 10 : Math.round(g * 100); // one decimal on gentle grades
  return `Grade ${p > 0 ? '+' : p < 0 ? '−' : ''}${Math.abs(p)}%`;
};
export const fmtDelta = (s) => {
  const r = Math.round(s);
  return r === 0 ? '±0:00' : `${r > 0 ? '+' : '−'}${fmtPace(Math.abs(r))}`;
};

/** Everything the HUD shows for course fraction u. */
export function paceAt(u) {
  const z = zoneAt(u);
  const g = Math.round(gradeAt(u) * 1000) / 1000; // the shown grade (0.1 %) drives the numbers, so they always agree
  const gf = gradeFactor(g);
  return {
    zone: z,
    km: u * COURSE_KM,
    grade: g,
    target: BASE_PACE * gf * z.factor,
    hill: BASE_PACE * (gf - 1),
    surface: BASE_PACE * gf * (z.factor - 1),
  };
}
