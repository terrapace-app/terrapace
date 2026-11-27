// Scroll-linked, reversible motion. Each [data-m] element gets --p: 0 (off-screen) → 1 (at rest) → 0 (leaving).
// Positions are cached (no layout reads while scrolling); only a CSS custom property is written per frame.

const ENTER = 0.32; // fraction of the viewport over which an element enters/leaves

export function initMotion() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const els = [...document.querySelectorAll('[data-m]')];
  if (!els.length) return;
  document.documentElement.classList.add('js-motion');
  let items = [];
  let vh = window.innerHeight;

  const docTop = (el) => {
    let y = 0;
    for (let n = el; n; n = n.offsetParent) y += n.offsetTop;
    return y;
  };
  const measure = () => {
    vh = window.innerHeight;
    items = els.map((el) => {
      const top = docTop(el);
      // Anything in the first screen is visible from the first paint (no fade-in on load); it still fades out/in when scrolled past.
      return { el, top, h: el.offsetHeight, p: -1, first: top < vh };
    });
  };

  let ticking = false;
  const frame = () => {
    ticking = false;
    const y = window.scrollY;
    const span = vh * ENTER;
    for (const it of items) {
      const top = it.top - y;
      const bottom = top + it.h;
      let p;
      if (bottom < -vh || top > vh * 2) p = 0;
      else p = Math.min(1, Math.max(0, Math.min(it.first ? 1 : (vh - top) / span, (bottom - vh * 0.08) / span)));
      if (Math.abs(p - it.p) > 0.002) {
        it.p = p;
        it.el.style.setProperty('--p', p.toFixed(3));
      }
    }
  };
  const request = () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } };

  measure();
  frame();
  window.addEventListener('scroll', request, { passive: true });
  const remeasure = () => { measure(); request(); };
  window.addEventListener('resize', remeasure, { passive: true });
  window.addEventListener('load', remeasure);
  if (document.fonts) document.fonts.ready.then(remeasure);
  if ('ResizeObserver' in window) {
    let t = 0;
    new ResizeObserver(() => { clearTimeout(t); t = setTimeout(remeasure, 100); }).observe(document.body);
  }
}
