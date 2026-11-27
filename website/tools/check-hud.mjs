// Checks that the hero pace panel can never contradict itself, at 2,000 points along the course:
// the grade label's sign matches the hill adjustment's sign, the surface adjustment matches the terrain type,
// and "0%" only appears at real tops/bottoms (never in the middle of a climb or descent).
import { paceAt, fmtGrade, fmtDelta, ZONES } from '../src/js/model.js';
let fails = 0;
const fail = (u, msg) => { if (fails++ < 15) console.log(`FAIL u=${u.toFixed(4)}: ${msg}`); };
let prev = null;
for (let k = 0; k <= 2000; k++) {
  const u = k / 2000, r = paceAt(u);
  const g = Math.abs(r.grade) < 0.02 ? Math.round(r.grade * 1000) / 10 : Math.round(r.grade * 100), hill = Math.round(r.hill);
  const label = fmtGrade(r.grade);
  if (/flat/i.test(label)) fail(u, 'label says flat');
  if (g === 0 && hill !== 0) fail(u, `${label} but hill ${fmtDelta(r.hill)}`);
  if (g > 0 && hill < 0) fail(u, `${label} but hill ${fmtDelta(r.hill)}`);
  if (g < 0 && hill > 0) fail(u, `${label} but hill ${fmtDelta(r.hill)}`);
  if (r.zone.factor === 1 && Math.round(r.surface) !== 0) fail(u, `road with surface ${fmtDelta(r.surface)}`);
  if (r.zone.factor > 1 && Math.round(r.surface) <= 0) fail(u, `${r.zone.name} with no surface adjustment`);
  if (!ZONES.includes(r.zone)) fail(u, 'unknown zone');
  if (prev && r.zone.name === 'Mountain trail' && g === 0) {
    // must be a real extremum: grade changes sign within ±0.5 km
    const a = paceAt(Math.max(0, u - 0.024)).grade, b = paceAt(Math.min(1, u + 0.024)).grade;
    if (Math.sign(Math.round(a * 100)) === Math.sign(Math.round(b * 100)) && u < 0.99) fail(u, '0% mid-slope on the mountain trail');
  }
  prev = r;
}
console.log(fails ? `${fails} HUD consistency failures` : 'HUD consistency: 2001 points OK');
process.exit(fails ? 1 : 0);
