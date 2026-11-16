/** In-app summary of docs/pacing-model.md. Keep the two in sync. */
export const METHODS: { title: string; body: string; source: string }[] = [
  {
    title: 'Even pace',
    body: 'Your goal time divided by the race distance. Every split starts here.',
    source: '',
  },
  {
    title: 'Hills',
    body:
      'Gentle grades (up to ±10%): each 1% uphill slows you about 3.75%, each 1% downhill speeds you about 2.2%. Downhills give back less than uphills cost. ' +
      'Steeper climbs follow the measured energy cost of running on slopes. The downhill benefit stops growing beyond −10%, because steep descents are limited by footing and braking, not fitness. ' +
      'Each split is checked every 100 m, so rolling terrain counts properly.',
    source:
      "Daniels' Running Formula rule of thumb (12–15 s/mile per 1% up, ~8 s/mile per 1% down, derived from Boston Marathon splits). Minetti et al. 2002, J Appl Physiol 93:1039–1046 (energy cost of running at −45% to +45% grades).",
  },
  {
    title: 'Heat',
    body: 'Temperature plus dew point (in °F) predicts the slowdown: no change at 100 or below, rising to 10% at 180. Above 180, hard running is not recommended.',
    source: 'Coach Mark Hadley’s temperature + dew point chart (coaching guideline, not a lab study). Dew point from the Magnus formula (Alduchov & Eskridge 1996).',
  },
  {
    title: 'Altitude',
    body: 'Above 300 m, aerobic capacity (VO2max) drops about 6.3% per 1,000 m, and race pace slows in proportion. Measured up to 2,800 m; above that it is an estimate. Acclimatised runners lose less.',
    source: 'Wehrlin & Hallén 2006, Eur J Appl Physiol 96:404–412.',
  },
  {
    title: 'Surface',
    body: 'Road ×1.00, packed dirt or gravel ×1.03, rocky or rooty singletrack ×1.10, sand, mud or scree ×1.25. Only sand has been measured in the lab (1.3–1.8× energy cost); the other values are TerraPace estimates.',
    source: 'Lejeune et al. 1998, J Exp Biol 201:2071–2080 (sand 1.6×); Davies & Mackinnon 2006 (up to 1.34×); Zamparo et al. 1992 (up to 1.8×).',
  },
  {
    title: '“For this race” vs “a flat-road time”',
    body:
      'For this race: all the factors are worked out for every split, then the plan is scaled so the splits add up exactly to your goal. Harder splits get more time, easier splits less. Hill and altitude effects are shown compared with this course\'s average, so they add up to each split\'s difference from even pace. Heat and surface affect every split equally, so they change your flat-road equivalent rather than the split shape. ' +
      'A flat-road time: your goal is treated as what you could run on a flat road on a cool day, and the factors are added on top to predict this race.',
    source: '',
  },
];
