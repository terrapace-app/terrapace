// Site-wide: nav state, current-page link, sunrise → sunset backdrop, motion engine, demo video.
import { initMotion } from './motion.js';

const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const page = '/' + (location.pathname.split('/').pop() || 'index.html');
document.querySelectorAll('.nav nav a, .footer-links a').forEach((a) => {
  if (a.getAttribute('href') === page) a.setAttribute('aria-current', 'page');
});

const nav = document.querySelector('[data-nav]');
const dawn = document.querySelector('.bd-dawn');
const dusk = document.querySelector('.bd-dusk');
let ticking = false;
const update = () => {
  ticking = false;
  const y = window.scrollY;
  nav?.classList.toggle('scrolled', y > 12);
  if (reduce || !dusk) return;
  const max = document.documentElement.scrollHeight - window.innerHeight;
  const f = max > 0 ? y / max : 0;
  const ease = (a, b) => Math.min(1, Math.max(0, (f - a) / (b - a)));
  dawn.style.opacity = (0.35 * (1 - ease(0, 0.25))).toFixed(3);
  dusk.style.opacity = ease(0.45, 0.92).toFixed(3);
};
window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
update();

initMotion();

const video = document.querySelector('[data-demo]');
if (video && !reduce && 'IntersectionObserver' in window) {
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting) { video.preload = 'auto'; video.play().catch(() => {}); } else video.pause();
  }, { threshold: 0.5 }).observe(video);
}
