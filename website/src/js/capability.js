// Decides whether this device gets the 3D experience or the polished static version.
export function canRun3D() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return { ok: false, why: 'reduced-motion' };
  if (new URLSearchParams(location.search).has('static')) return { ok: false, why: 'forced' };
  const c = document.createElement('canvas');
  const gl = c.getContext('webgl2');
  if (!gl) return { ok: false, why: 'no-webgl2' };
  // Software rendering (no GPU) cannot hold 30 fps: use the static page.
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
  document.documentElement.dataset.gpu = gpu.slice(0, 80);
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  if (/swiftshader|llvmpipe|softpipe|software|microsoft basic render/i.test(gpu)) return { ok: false, why: 'software-gl' };
  const cores = navigator.hardwareConcurrency || 8;
  const mem = navigator.deviceMemory || 8;
  if (cores <= 4 && mem <= 4) return { ok: false, why: 'low-power' };
  if (navigator.connection && navigator.connection.saveData) return { ok: false, why: 'save-data' };
  return { ok: true, why: 'ok' };
}

/** Calls onSlow if the median frame time of the first `n` frames is above `limitMs`. */
export function frameGuard(n, limitMs, onSlow) {
  const times = [];
  let last = 0;
  return (now) => {
    if (times.length >= n) return;
    if (last) times.push(now - last);
    last = now;
    if (times.length === n) {
      const sorted = times.slice().sort((a, b) => a - b);
      if (sorted[Math.floor(n / 2)] > limitMs) onSlow(sorted[Math.floor(n / 2)]);
    }
  };
}

export const idle = (fn) => ('requestIdleCallback' in window ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 300));
