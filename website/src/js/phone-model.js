// A premium, generic flagship phone built in code: thin flat titanium frame, flat edges, very thin even bezels,
// large rounded corners, a pill-shaped front camera cutout, a square camera bump with three large lenses, side buttons.
// No logos, no brand names, no text other than the app's own screens and a status-bar clock.
import * as THREE from 'three';

// Proportions of a large 6.9" class phone (mm / 100)
export const PHONE = { W: 0.776, H: 1.63, D: 0.0825, R: 0.118, BEZEL: 0.0135 };

function roundedRect(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

/** Flat shape geometry with UVs 0..1 across its bounding box (for the display texture). */
function shapePlane(w, h, r, seg = 24) {
  const g = new THREE.ShapeGeometry(roundedRect(w, h, r), seg);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + w / 2) / w, (p.getY(i) + h / 2) / h);
  return g;
}

function statusBarTexture() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = '#090a0f'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#f2f3f7';
  g.font = '600 44px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  g.textBaseline = 'middle';
  g.fillText('7:42', 92, 54);
  // signal bars
  for (let i = 0; i < 4; i++) g.fillRect(744 + i * 14, 66 - (i + 1) * 8, 9, (i + 1) * 8);
  // wifi
  g.lineWidth = 6; g.strokeStyle = '#f2f3f7';
  for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(832, 70, 10 + i * 10, Math.PI * 1.25, Math.PI * 1.75); g.stroke(); }
  // battery
  g.strokeRect(872, 38, 60, 30); g.fillRect(877, 43, 44, 20); g.fillRect(934, 47, 5, 12);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function buildPhone(renderer, screenTextures) {
  const { W, H, D, R, BEZEL } = PHONE;
  const group = new THREE.Group();
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  // Brushed titanium frame (natural finish)
  const titanium = new THREE.MeshPhysicalMaterial({
    color: '#b7b3ab', metalness: 1, roughness: 0.3, anisotropy: 0.7, anisotropyRotation: Math.PI / 2,
    clearcoat: 0.15, clearcoatRoughness: 0.4,
  });
  const bevel = 0.0055;
  const frameGeo = new THREE.ExtrudeGeometry(roundedRect(W - 2 * bevel, H - 2 * bevel, R - bevel), {
    depth: D - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 40,
  });
  frameGeo.translate(0, 0, -(D - 2 * bevel) / 2);
  frameGeo.computeVertexNormals();
  const body = new THREE.Mesh(frameGeo, titanium);
  group.add(body);

  // Antenna bands: thin dark lines across the frame near the corners
  const bandMat = new THREE.MeshStandardMaterial({ color: '#4a4844', roughness: 0.6 });
  for (const y of [H / 2 - 0.16, -H / 2 + 0.16]) for (const x of [-W / 2 - 0.0002, W / 2 + 0.0002]) {
    const band = new THREE.Mesh(new THREE.PlaneGeometry(0.004, D * 0.82), bandMat);
    band.position.set(x, y, 0);
    band.rotation.y = x < 0 ? -Math.PI / 2 : Math.PI / 2;
    band.rotation.x = Math.PI / 2;
    group.add(band);
  }

  // Front: black glass, then the display inset by a thin even bezel
  const zF = D / 2 + 0.0004;
  const glass = new THREE.Mesh(shapePlane(W - 0.006, H - 0.006, R - 0.003), new THREE.MeshPhysicalMaterial({ color: '#030304', roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.03, reflectivity: 0.6 }));
  glass.position.z = zF;
  group.add(glass);
  const SW = W - 2 * BEZEL, SH = H - 2 * BEZEL, SR = R - BEZEL;
  const statusH = 0.062;
  // Display = status bar (top) + app screenshot; one rounded mask so the corners follow the glass
  const displayTex = new THREE.CanvasTexture(document.createElement('canvas'));
  const display = new THREE.Mesh(shapePlane(SW, SH, SR, 32), new THREE.MeshBasicMaterial({ toneMapped: false }));
  display.position.z = zF + 0.0004;
  group.add(display);
  // Composite each screen once into a canvas at the display's exact aspect (sharp, no runtime cropping)
  const sb = statusBarTexture();
  const composed = screenTextures.map((t) => {
    const img = t.image;
    const cw = Math.min(1290, Math.max(900, img.width * 2));
    const ch = Math.round(cw * (SH / SW));
    const c = document.createElement('canvas');
    c.width = cw; c.height = ch;
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.fillStyle = '#090a0f'; g.fillRect(0, 0, cw, ch);
    const barPx = Math.round(ch * (statusH / SH));
    g.drawImage(sb.image, 0, 0, cw, barPx);
    const scale = cw / img.width;
    g.drawImage(img, 0, barPx, cw, img.height * scale); // top-anchored, full width
    const out = new THREE.CanvasTexture(c);
    out.colorSpace = THREE.SRGBColorSpace;
    out.anisotropy = maxAniso;
    out.generateMipmaps = true;
    out.minFilter = THREE.LinearMipmapLinearFilter;
    return out;
  });
  displayTex.dispose();
  display.material.map = composed[0];
  // Pill-shaped front camera cutout
  const pillW = W * 0.27, pillH = 0.058;
  const pill = new THREE.Mesh(shapePlane(pillW, pillH, pillH / 2, 16), new THREE.MeshPhysicalMaterial({ color: '#000', roughness: 0.15, clearcoat: 1 }));
  pill.position.set(0, H / 2 - BEZEL - 0.042, zF + 0.0008);
  group.add(pill);

  // Back: frosted glass panel
  const zB = -D / 2 - 0.0004;
  const backGlass = new THREE.Mesh(shapePlane(W - 0.006, H - 0.006, R - 0.003), new THREE.MeshPhysicalMaterial({ color: '#c9c5bd', roughness: 0.5, metalness: 0.1, clearcoat: 0.5, clearcoatRoughness: 0.35 }));
  backGlass.position.z = zB;
  backGlass.rotation.y = Math.PI;
  group.add(backGlass);

  // Square camera bump with three large lenses (top-left when seen from the back = +x in model space)
  const bumpS = 0.36, bumpR = 0.085, bumpD = 0.014;
  const bumpGeo = new THREE.ExtrudeGeometry(roundedRect(bumpS, bumpS, bumpR), { depth: bumpD, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 3, curveSegments: 24 });
  const bump = new THREE.Mesh(bumpGeo, new THREE.MeshPhysicalMaterial({ color: '#cfcbc3', roughness: 0.12, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 }));
  const bx = W / 2 - 0.035 - bumpS / 2, by = H / 2 - 0.035 - bumpS / 2;
  bump.position.set(bx, by, zB);
  bump.rotation.y = Math.PI;
  group.add(bump);
  const lensRing = new THREE.MeshPhysicalMaterial({ color: '#9d9a94', metalness: 1, roughness: 0.22 });
  const lensGlass = new THREE.MeshPhysicalMaterial({ color: '#06070b', roughness: 0.02, metalness: 0.2, clearcoat: 1, iridescence: 0.6, iridescenceIOR: 1.6 });
  const lensInner = new THREE.MeshPhysicalMaterial({ color: '#141a2a', roughness: 0.05, metalness: 0.6 });
  const zL = zB - bumpD - 0.008;
  const lensR = 0.063;
  const off = bumpS / 2 - 0.022 - lensR;
  for (const [lx, ly] of [[off, off], [off, -off], [-off, 0]]) {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(lensR, lensR, 0.016, 48), lensRing);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(bx + lx, by + ly, zL);
    group.add(ring);
    const g1 = new THREE.Mesh(new THREE.CircleGeometry(lensR * 0.84, 48), lensGlass);
    g1.position.set(bx + lx, by + ly, zL - 0.0082);
    g1.rotation.y = Math.PI;
    group.add(g1);
    const g2 = new THREE.Mesh(new THREE.RingGeometry(lensR * 0.28, lensR * 0.42, 40), lensInner);
    g2.position.set(bx + lx, by + ly, zL - 0.0084);
    g2.rotation.y = Math.PI;
    group.add(g2);
  }
  // Flash + depth sensor
  const flash = new THREE.Mesh(new THREE.CircleGeometry(0.019, 24), new THREE.MeshPhysicalMaterial({ color: '#f3efe2', roughness: 0.3, clearcoat: 1 }));
  flash.position.set(bx - off, by + off, zB - bumpD - 0.0045); flash.rotation.y = Math.PI; group.add(flash);
  const sensor = new THREE.Mesh(new THREE.CircleGeometry(0.016, 24), new THREE.MeshPhysicalMaterial({ color: '#0b0b0d', roughness: 0.1, clearcoat: 1 }));
  sensor.position.set(bx - off, by - off, zB - bumpD - 0.0045); sensor.rotation.y = Math.PI; group.add(sensor);

  // Side buttons (titanium)
  const button = (x, y, h) => {
    const g = new THREE.CapsuleGeometry(0.0085, h, 4, 12);
    const m = new THREE.Mesh(g, titanium);
    m.scale.set(0.55, 1, 1);
    m.position.set(x, y, 0);
    group.add(m);
  };
  button(-W / 2 - 0.002, H / 2 - 0.27, 0.05); // action button
  button(-W / 2 - 0.002, H / 2 - 0.40, 0.11); // volume up
  button(-W / 2 - 0.002, H / 2 - 0.55, 0.11); // volume down
  button(W / 2 + 0.002, H / 2 - 0.46, 0.17);  // side button
  button(W / 2 + 0.0015, -H / 2 + 0.52, 0.12); // camera control (flush)

  return {
    group, body,
    setScreen: (i) => { display.material.map = composed[i]; },
    textures: composed,
  };
}
