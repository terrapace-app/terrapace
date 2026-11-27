// Features: a 3D phone showing the real app screens. It turns and tilts between feature steps,
// swapping the screen while it faces away. Scroll-driven and reversible; renders only when something changed.
import * as THREE from 'three';
import { buildPhone, PHONE } from './phone-model.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export async function startPhone({ section, stage, canvas, steps, screens }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(0, 0, 4.4);

  // Premium generic flagship phone, built in code (no logos or brand marks): phone-model.js
  const loader = new THREE.TextureLoader();
  const tex = await Promise.all(screens.map((src) => loader.loadAsync(src)));
  const model = buildPhone(renderer, tex);
  const phone = model.group, body = model.body;
  const W = PHONE.W, Hh = PHONE.H;
  scene.add(phone);

  // Soft accent glow behind the phone
  const glowTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,85,0,0.4)');
    r.addColorStop(0.5, 'rgba(255,85,0,0.12)');
    r.addColorStop(1, 'rgba(255,85,0,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.position.z = -0.8;
  scene.add(glow);
  scene.add(new THREE.DirectionalLight('#ffffff', 1.4).translateX(2).translateY(3).translateZ(4));
  scene.add(new THREE.DirectionalLight('#ffd8c0', 0.8).translateX(-3).translateY(1).translateZ(-2)); // warm rim for the titanium edges

  // Size: laptop → phone about 65 % of the screen height; phone screens → about 86 % of the width.
  let small = false, vw = 1, vhPx = 1, navPx = 64;
  const resize = () => {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    vw = w; vhPx = h;
    camera.aspect = w / h;
    small = window.innerWidth < 768; // single-column layout (matches the CSS breakpoint)
    camera.fov = 30;
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    let d;
    if (small) {
      const byWidth = W / (0.86 * 2 * tan * camera.aspect);
      const byHeight = Hh / (0.84 * ((h - navPx) / h) * 2 * tan);
      d = Math.max(byWidth, byHeight);
    } else {
      d = Math.max(Hh / (0.65 * 2 * tan), W / (0.8 * 2 * tan * camera.aspect));
    }
    camera.position.set(0, 0, d);
    camera.updateProjectionMatrix();
    dirty = true;
  };

  // Step geometry
  let tops = [], vh = window.innerHeight;
  const docTop = (el) => { let y = 0; for (let n = el; n; n = n.offsetParent) y += n.offsetTop; return y; };
  const measure = () => { vh = window.innerHeight; tops = steps.map((s) => docTop(s) + s.offsetHeight / 2); dirty = true; };
  const smoother = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * t * (t * (t * 6 - 15) + 10); };

  const check = /[?&]selfcheck\b/.test(location.search) ? {} : null;
  if (check) window.__tp = Object.assign(window.__tp || {}, { phone: check });
  const box = new THREE.Box3(), corner = new THREE.Vector3();
  const measurePhone = () => {
    phone.updateMatrixWorld(true);
    box.setFromObject(body);
    let x0 = 1, x1 = -1, y0 = 1, y1 = -1;
    for (let c = 0; c < 8; c++) {
      corner.set(c & 1 ? box.max.x : box.min.x, c & 2 ? box.max.y : box.min.y, c & 4 ? box.max.z : box.min.z).project(camera);
      x0 = Math.min(x0, corner.x); x1 = Math.max(x1, corner.x); y0 = Math.min(y0, corner.y); y1 = Math.max(y1, corner.y);
    }
    Object.assign(check, { screenW: +(((x1 - x0) / 2) * vw / window.innerWidth).toFixed(3), screenH: +(((y1 - y0) / 2) * vhPx / window.innerHeight).toFixed(3), w: +((x1 - x0) / 2).toFixed(3), h: +((y1 - y0) / 2).toFixed(3), top: +((1 - y1) / 2 * vhPx).toFixed(0), bottom: +((1 - y0) / 2 * vhPx).toFixed(0), stageW: vw, stageH: vhPx });
  };

  let dirty = true, shownS = null, idx = 0, last = performance.now();
  const render = (now) => {
    requestAnimationFrame(render);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const c = window.scrollY + vh / 2;
    // s: continuous step index; 0 at the centre of step 0, 1 at the centre of step 1 …
    let target = 0;
    if (c <= tops[0]) target = (c - tops[0]) / vh;
    else if (c >= tops[tops.length - 1]) target = tops.length - 1 + (c - tops[tops.length - 1]) / vh;
    else for (let i = 0; i < tops.length - 1; i++) if (c < tops[i + 1]) { target = i + (c - tops[i]) / (tops[i + 1] - tops[i]); break; }
    if (shownS === null) shownS = target;
    const moving = Math.abs(target - shownS) > 1e-4;
    if (!dirty && !moving) return;
    dirty = false;
    // Critically damped follow: eased, no jitter from uneven wheel/touch steps
    shownS = moving ? shownS + (target - shownS) * Math.min(1, dt * 3.2) : target; // slow, eased follow
    const s = shownS;
    const n = tops.length - 1;
    const i = Math.max(0, Math.min(n - 1, Math.floor(s)));
    const f = Math.max(0, Math.min(1, s - i));
    const turn = s < 0 || s > n ? (s > n ? 1 : 0) : smoother(0.2, 0.8, f);
    const k = s < 0 ? 0 : s > n ? n : turn > 0.5 ? i + 1 : i;
    if (k !== idx) { idx = k; model.setScreen(k); }
    const side = (j) => (j % 2 === 0 ? 1 : -1);
    const restY = (j) => side(j) * -0.3; // turned slightly towards the text
    const spin = Math.sin(turn * Math.PI);
    phone.rotation.y = restY(i) + (restY(i + 1) - restY(i)) * turn + turn * Math.PI * 2 * side(i);
    phone.rotation.x = -0.06 + spin * 0.16;
    phone.rotation.z = (side(i) + (side(i + 1) - side(i)) * turn) * 0.03 * (1 - spin); // continuous across sections
    // Enter/leave the section: rise in from below, sink out at the end (reversible)
    const enter = smoother(-1.0, -0.15, s), leave = smoother(n + 0.15, n + 1.0, s);
    const visH = 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const yRest = small ? -(navPx / 2 / vhPx) * visH : 0; // centre below the nav on phones
    phone.position.y = yRest - (1 - enter) * visH + leave * visH;
    glow.position.y = phone.position.y;
    glow.scale.setScalar((Math.min(visH * camera.aspect, visH) / 3) * 0.95 * ((camera.position.z + 0.8) / camera.position.z)); // fades out inside the canvas edges
    glow.material.opacity = 0.7 * enter * (1 - leave);
    renderer.render(scene, camera);
    if (check) measurePhone();
  };

  model.textures.forEach((t) => renderer.initTexture(t)); // upload all screens now, not mid-scroll
  if (renderer.compileAsync) await renderer.compileAsync(scene, camera);
  resize();
  measure();
  window.addEventListener('resize', () => { resize(); measure(); }, { passive: true });
  window.addEventListener('load', measure);
  if ('ResizeObserver' in window) new ResizeObserver(() => measure()).observe(section);
  requestAnimationFrame(render);
}
