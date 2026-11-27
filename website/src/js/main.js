// Entry. Site-wide behaviour first; the 3D scenes are separate chunks loaded after the page is idle.
import './site.js';
import { canRun3D, idle } from './capability.js';
import { paceAt, fmtPace, fmtDelta, fmtGrade } from './model.js';

const root = document.documentElement;
const hero = document.querySelector('[data-hero]');
const features = document.querySelector('[data-features]');

const goStatic = (why) => {
  root.dataset.mode = 'static';
  root.dataset.why = why;
};

// Static HUD: a representative point on the climb, computed with the same model.
function staticHud() {
  const hud = document.querySelector('[data-hud]');
  if (!hud) return;
  const r = paceAt(0.445);
  hud.querySelector('[data-hud-zone]').textContent = r.zone.name;
  hud.querySelector('[data-hud-km]').textContent = `KM ${r.km.toFixed(1)}`;
  hud.querySelector('[data-hud-grade]').textContent = fmtGrade(r.grade);
  hud.querySelector('[data-hud-pace]').textContent = fmtPace(r.target);
  const hill = hud.querySelector('[data-hud-hill]');
  hill.textContent = `hill ${fmtDelta(r.hill)}`;
  hill.className = `chip ${r.hill > 0 ? 'up' : 'down'}`;
  const surf = hud.querySelector('[data-hud-surf]');
  surf.textContent = `${r.zone.surface} ${fmtDelta(r.surface)}`;
  surf.className = 'chip up';
}

// Modes: data-mode="static" (reduced motion, ?static, data saver) → still hero + 2D phones.
// Otherwise the hero is the pre-rendered flythrough (no WebGL needed); the features phone is 3D when the device can.
const isStatic = () => root.dataset.mode === 'static';
if (hero && !isStatic()) {
  root.dataset.mode = 'full';
  const start = async () => {
    try {
      const { startHeroSequence } = await import('./hero-seq.js');
      await startHeroSequence({
        section: hero,
        canvas: hero.querySelector('canvas'),
        still: hero.querySelector('.hero-still'),
        hud: hero.querySelector('[data-hud]'),
        copy: hero.querySelector('[data-hero-copy]'),
        hint: hero.querySelector('[data-scroll-hint]'),
        base: '/assets/hero',
      });
    } catch (e) {
      console.warn('Hero sequence unavailable, showing the still', e);
      goStatic('error');
      staticHud();
    }
  };
  if (document.readyState === 'complete') start();
  else window.addEventListener('DOMContentLoaded', start, { once: true });
} else if (hero) {
  staticHud();
}

if (features && !isStatic()) {
  const cap = canRun3D();
  if (!cap.ok) {
    root.dataset.phone = '2d';
    root.dataset.why = cap.why;
  } else {
    const startPhone3d = async () => {
      try {
        const { startPhone } = await import('./phone3d.js');
        await startPhone({
          section: features,
          stage: features.querySelector('.features-stage'),
          canvas: features.querySelector('.features-stage canvas'),
          steps: [...features.querySelectorAll('.feature-step')],
          screens: [...features.querySelectorAll('[data-screen]')].map((el) => el.dataset.screen),
        });
        features.dataset.ready = '1';
      } catch (e) {
        console.warn('3D phone unavailable, showing 2D phones', e);
        root.dataset.phone = '2d';
      }
    };
    if (document.readyState === 'complete') idle(startPhone3d);
    else window.addEventListener('load', () => idle(startPhone3d), { once: true });
  }
}
