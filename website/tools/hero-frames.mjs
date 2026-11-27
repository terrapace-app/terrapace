// Converts the Blender renders (build/hero/{wide,phone}/f###.png + frames.json) into web frames that fit the loading budget:
//   src/assets/hero/{w,p}/###.{avif,webp}   laptop 1280×720, phone 720×1280
//   src/assets/hero/frames.json             { u: [...], formats, initial: { w, p } }
//   src/assets/img/hero-still(.|-m).webp    frame 0 (first paint + static fallback)
//   build/hero/sizes.json                   before/after sizes for the report
// Budget (user, 2026-11-27, revised): phone set < 10 MB, laptop set < 18 MB (each format), quality floors AVIF 45 / WebP 60;
// initial load before scrolling < 1.5 MB phone / < 2.5 MB laptop.
// Usage: node tools/hero-frames.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const src = path.join(root, 'build/hero');
const out = path.join(root, 'src/assets/hero');
const MB = 1024 * 1024;
const SETS = [
  { from: 'wide', to: 'w', width: 1280, height: 720, cap: 18 * MB * 0.95, initialBudget: 2.5 * MB },
  { from: 'phone', to: 'p', width: 720, height: 1280, cap: 10 * MB * 0.95, initialBudget: 1.5 * MB },
];
const PAGE_BASE = 400 * 1024; // HTML, CSS, JS, font, still image, phone screens (measured ≈ 300 KB; margin kept)
const meta = JSON.parse(fs.readFileSync(path.join(src, 'wide/frames.json'), 'utf8'));
const N = meta.total;
const pad = (i) => String(i).padStart(3, '0');

async function encodeSet(s, fmt, quality, dir) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  let bytes = 0;
  for (let i = 0; i < N; i++) {
    const img = sharp(path.join(src, s.from, `f${pad(i)}.png`)).resize(s.width, s.height, { fit: 'cover' });
    const file = path.join(dir, `${pad(i)}.${fmt}`);
    if (fmt === 'avif') await img.avif({ quality, effort: 4, chromaSubsampling: '4:2:0' }).toFile(file);
    else await img.webp({ quality, effort: 5, smartSubsample: true }).toFile(file);
    bytes += fs.statSync(file).size;
  }
  return bytes;
}

const report = { before: {}, after: {}, quality: {}, initial: {} };
fs.rmSync(out, { recursive: true, force: true });
for (const s of SETS) {
  const dir = path.join(out, s.to);
  // "before": the first conversion's settings (WebP q70 laptop / q66 phone)
  const tmp = path.join(src, `_before_${s.to}`);
  report.before[s.to] = await encodeSet(s, 'webp', s.to === 'w' ? 70 : 66, tmp); // first conversion's settings, for the before/after report
  fs.rmSync(tmp, { recursive: true, force: true });
  for (const fmt of ['avif', 'webp']) {
    // highest quality that fits the cap (step down until it fits)
    const ladder = fmt === 'avif' ? [54, 50, 47, 45] : [68, 64, 62, 60]; // quality floors (user): AVIF ≥ 45, WebP ≥ 60 — never blurrier/banded to fit a cap
    let bytes = 0, q = 0;
    const tmpDir = path.join(src, `_${s.to}_${fmt}`);
    for (q of ladder) {
      bytes = await encodeSet(s, fmt, q, tmpDir);
      if (bytes <= s.cap) break;
    }
    fs.mkdirSync(dir, { recursive: true });
    for (const f of fs.readdirSync(tmpDir)) fs.renameSync(path.join(tmpDir, f), path.join(dir, f));
    fs.rmSync(tmpDir, { recursive: true, force: true });
    report.after[`${s.to}.${fmt}`] = bytes;
    report.quality[`${s.to}.${fmt}`] = q;
    console.log(`${s.to}.${fmt}: q${q} → ${(bytes / MB).toFixed(2)} MB (avg ${(bytes / N / 1024).toFixed(0)} KB), cap ${(s.cap / 0.95 / MB).toFixed(0)} MB${bytes > s.cap / 0.95 ? '  OVER CAP at the quality floor' : ''}`);
  }
  // initial frames before scrolling: frame 0 + every 4th, as many as fit the initial budget in the LARGER format (WebP)
  const sizes = [];
  for (let i = 4; i < N; i += 4) sizes.push(fs.statSync(path.join(dir, `${pad(i)}.webp`)).size);
  let used = PAGE_BASE + fs.statSync(path.join(dir, '000.webp')).size, n = 0;
  while (n < sizes.length && n < 10 && used + sizes[n] <= s.initialBudget * 0.85) used += sizes[n++];
  report.initial[s.to] = n;
  console.log(`${s.to}: initial frames before scrolling = 1 + ${n} (≈ ${(used / MB).toFixed(2)} MB incl. page, budget ${(s.initialBudget / MB).toFixed(1)} MB)`);
}
fs.writeFileSync(path.join(out, 'frames.json'), JSON.stringify({ u: meta.frames.map((f) => f.u), formats: ['avif', 'webp'], initial: report.initial }));
fs.writeFileSync(path.join(src, 'sizes.json'), JSON.stringify(report, null, 1));
await sharp(path.join(src, 'wide/f000.png')).resize(1280, 720).webp({ quality: 74 }).toFile(path.join(root, 'src/assets/img/hero-still.webp'));
await sharp(path.join(src, 'phone/f000.png')).resize(720, 1280).webp({ quality: 68 }).toFile(path.join(root, 'src/assets/img/hero-still-m.webp'));
console.log('before (WebP):', Object.fromEntries(Object.entries(report.before).map(([k, v]) => [k, (v / MB).toFixed(2) + ' MB'])));
console.log('stills written');
