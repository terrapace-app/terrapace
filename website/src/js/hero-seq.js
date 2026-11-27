// Hero: a pre-rendered Blender flythrough (150 WebP frames) scrubbed by scroll, Apple-style.
// - First frame is the <img> already on the page (instant, it is the LCP image).
// - Frames load progressively coarse → fine (every 16th, 8th, 4th, 2nd, then all), so scrubbing works early
//   and fills in; the nearest loaded frame is always shown.
// - Smooth in both directions: the shown position eases towards the scroll position, and neighbouring
//   frames are cross-faded.
// - The pace panel reads the course position of the exact frame on screen (frames.json → model.js).
import { paceAt, fmtPace, fmtDelta, fmtGrade } from './model.js';

const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

async function supportsAvif() {
  const img = new Image();
  img.src = 'data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADybWV0YQAAAAAAAAAoaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAGxpYmF2aWYAAAAADnBpdG0AAAAAAAEAAAAeaWxvYwAAAABEAAABAAEAAAABAAABGgAAAB0AAAAoaWluZgAAAAAAAQAAABppbmZlAgAAAAABAABhdjAxQ29sb3IAAAAAamlwcnAAAABLaXBjbwAAABRpc3BlAAAAAAAAAAIAAAACAAAAEHBpeGkAAAAAAwgICAAAAAxhdjFDgQ0MAAAAABNjb2xybmNseAACAAIAAYAAAAAXaXBtYQAAAAAAAAABAAEEAQKDBAAAACVtZGF0EgAKCBgANogQEAwgMg8f8D///8WfhwB8+ErK42A=';
  try { await img.decode(); return img.naturalWidth > 0; } catch { return false; }
}

export async function startHeroSequence({ section, canvas, still, hud, copy, hint, base }) {
  let shown = 0, dirty = true;
  const portrait = window.matchMedia('(max-aspect-ratio: 4/5)').matches;
  const set = portrait ? 'p' : 'w';
  const meta = await (await fetch(`${base}/frames.json`)).json();
  const N = meta.u.length;
  // AVIF where supported (smaller), WebP otherwise; one set per device (phones never download the laptop set)
  const fmt = meta.formats && meta.formats.includes('avif') && (await supportsAvif()) ? 'avif' : 'webp';
  const url = (i) => `${base}/${set}/${String(i).padStart(3, '0')}.${fmt}`;
  const frames = new Array(N).fill(null);
  const ctx = canvas.getContext('2d', { alpha: false });

  // Loading budget: before any scrolling only frame 0 + a few every-4th frames (the opening of the run) load.
  // On the first scroll/touch/key the rest follows: every 4th frame first, then the in-betweens,
  // always picking the frame nearest ahead of where the viewer is. The nearest loaded frame is always shown.
  const initial = (meta.initial && meta.initial[set]) ?? 6; // sized by tools/hero-frames.mjs to fit the initial-load budget
  const coarse = [], fine = [];
  for (let i = 4; i < N; i += 4) coarse.push(i);
  if ((N - 1) % 4) coarse.push(N - 1);
  for (let i = 1; i < N; i++) if (i % 4 && i !== N - 1) fine.push(i);
  const pending = new Set([...coarse, ...fine]);
  let loaded = 0, started = false, inflight = 0;
  const load = async (i) => {
    pending.delete(i);
    inflight++;
    const img = new Image();
    img.decoding = 'async';
    img.src = url(i);
    try {
      await img.decode();
      // pre-decoded bitmap: drawing it never stalls the scroll on image decoding
      frames[i] = 'createImageBitmap' in window ? await createImageBitmap(img) : img;
      loaded++; dirty = true;
    } catch { /* a missing frame is covered by its neighbours */ }
    inflight--;
  };
  const pickNext = () => {
    const at = Math.round(shown * (N - 1));
    const pool = coarse.some((i) => pending.has(i)) ? coarse : fine;
    let best = -1, bestD = Infinity;
    for (const i of pool) {
      if (!pending.has(i)) continue;
      const d = i >= at ? i - at : (at - i) * 3; // prefer frames ahead of the viewer
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  };
  const worker = async () => { for (let i = pickNext(); i >= 0; i = pickNext()) await load(i); };
  const startAll = () => {
    if (started) return;
    started = true;
    ['scroll', 'wheel', 'touchstart', 'keydown'].forEach((ev) => window.removeEventListener(ev, startAll));
    for (let w = 0; w < 4; w++) worker().then(() => { if (!pending.size && !inflight) section.dataset.framesLoaded = String(loaded); });
  };
  await load(0);
  for (const i of coarse.slice(0, initial)) await load(i); // the opening of the run, within the initial budget
  if (window.scrollY > 0) startAll();
  else ['scroll', 'wheel', 'touchstart', 'keydown'].forEach((ev) => window.addEventListener(ev, startAll, { passive: true, once: true }));

  const nearest = (i) => {
    if (frames[i]) return i;
    for (let d = 1; d < N; d++) {
      if (i - d >= 0 && frames[i - d]) return i - d;
      if (i + d < N && frames[i + d]) return i + d;
    }
    return -1;
  };

  // Scroll length matches the frame count: each frame gets 4 vh of scrolling
  section.style.height = `${Math.round(N * 3.2)}vh`; // 3.2 vh per frame
  // Canvas sizing (cover-fit, device pixels capped for memory)
  let cw = 0, ch = 0;
  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cw = Math.round(canvas.clientWidth * dpr); ch = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; dirty = true; }
  };
  const drawCover = (img, alpha) => {
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    const s = Math.max(cw / iw, ch / ih);
    const w = iw * s, h = ih * s;
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, (cw - w) / 2, (ch - h) / 2, w, h);
  };

  // Scroll → progress
  let secTop = 0, secRange = 1;
  const measure = () => {
    let y = 0;
    for (let n = section; n; n = n.offsetParent) y += n.offsetTop;
    secTop = y;
    secRange = Math.max(1, section.offsetHeight - window.innerHeight);
    resize();
  };
  measure();
  window.addEventListener('resize', measure, { passive: true });
  window.addEventListener('load', measure);

  const hudEls = {
    zone: hud.querySelector('[data-hud-zone]'), km: hud.querySelector('[data-hud-km]'), grade: hud.querySelector('[data-hud-grade]'),
    pace: hud.querySelector('[data-hud-pace]'), hill: hud.querySelector('[data-hud-hill]'), surf: hud.querySelector('[data-hud-surf]'),
  };
  let lastHud = '';
  const setHud = (u) => {
    const r = paceAt(u);
    const key = `${r.zone.name}|${r.km.toFixed(1)}|${Math.round(r.target)}|${fmtGrade(r.grade)}`;
    if (key === lastHud) return;
    lastHud = key;
    hudEls.zone.textContent = r.zone.name;
    hudEls.km.textContent = `KM ${r.km.toFixed(1)}`;
    hudEls.grade.textContent = fmtGrade(r.grade);
    hudEls.pace.textContent = fmtPace(r.target);
    hudEls.hill.textContent = `hill ${fmtDelta(r.hill)}`;
    hudEls.hill.className = `chip ${Math.round(r.hill) > 0 ? 'up' : Math.round(r.hill) < 0 ? 'down' : ''}`;
    hudEls.surf.textContent = `${r.zone.surface} ${fmtDelta(r.surface)}`;
    hudEls.surf.className = `chip ${Math.round(r.surface) > 0 ? 'up' : ''}`;
  };

  let visible = true, last = performance.now(), drawnKey = '', onScreen = -1, hudFrame = -2;
  const check = /[?&]selfcheck\b/.test(location.search) ? { frames: N } : null;
  if (check) window.__tp = Object.assign(window.__tp || {}, { hero: check });

  const frame = (now) => {
    if (!visible) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = Math.min(1, Math.max(0, (window.scrollY - secTop) / secRange));
    const prev = shown;
    shown += (t - shown) * (1 - Math.pow(1 - 0.12, dt * 60));  // eased follow (lerp 0.12 per 60 Hz frame), same feel both directions
    if (Math.abs(t - shown) < 2e-5) shown = t;
    const pos = shown * (N - 1);
    const i0 = Math.floor(pos), i1 = Math.min(N - 1, i0 + 1), f = pos - i0;
    const a = nearest(i0), b = nearest(i1);
    const key = `${a}|${b}|${f.toFixed(3)}|${cw}x${ch}`;
    if (a >= 0) onScreen = (b >= 0 && f > 0.5) ? b : a; // the frame actually visible (may be a loaded neighbour)
    if (key !== drawnKey || dirty) {
      if (a >= 0) {
        drawCover(frames[a], 1);
        const xf = Math.min(1, Math.max(0, (f - 0.25) / 0.5)); // short crossfade mid-way between frames (less ghosting)
        if (b >= 0 && b !== a && xf > 0) drawCover(frames[b], xf * xf * (3 - 2 * xf));
        ctx.globalAlpha = 1;
        if (still && still.style.visibility !== 'hidden') { still.style.visibility = 'hidden'; section.dataset.ready = 'seq'; }
      }
      drawnKey = key; dirty = false;
    }
    // Overlay: copy, panel, hint (reversible, scroll-linked)
    if (prev !== shown || !lastHud || onScreen !== hudFrame) {
      const copyOut = sstep(0.015, 0.07, shown);
      copy.style.opacity = String(1 - copyOut);
      copy.style.transform = `translate3d(0, ${(-40 * copyOut).toFixed(1)}px, 0)`;
      copy.style.visibility = copyOut > 0.99 ? 'hidden' : 'visible';
      const hudIn = sstep(0.06, 0.11, shown) * (1 - sstep(0.93, 0.98, shown));
      hud.style.opacity = String(hudIn);
      hud.style.transform = `translate3d(0, ${(16 * (1 - hudIn)).toFixed(1)}px, 0)`;
      if (hint) hint.style.opacity = String(1 - sstep(0, 0.03, shown));
      const fi = onScreen >= 0 ? onScreen : Math.round(pos); // the panel always describes the frame on screen
      hudFrame = onScreen;
      setHud(meta.u[fi]);
      if (check) Object.assign(check, { frame: fi, u: meta.u[fi], loaded, fmt, started, panel: hudEls.zone.textContent + ' ' + hudEls.grade.textContent });
    }
  };

  new IntersectionObserver(([e]) => {
    const was = visible;
    visible = e.isIntersecting;
    if (visible && !was) { last = performance.now(); dirty = true; requestAnimationFrame(frame); }
  }).observe(section);
  requestAnimationFrame(frame);
  return { frames: N, set };
}
