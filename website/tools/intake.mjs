// Asset intake: for each ZIP in assets/incoming/, unzip into its own folder, report licence files,
// find glTF/GLB models, optimise them (meshopt + webp textures, max 1024px) into src/assets/models/.
// Usage: npm run intake            (processes every new ZIP)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync, readFileSync } from 'node:fs';
import { join, basename, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const incoming = join(root, 'assets/incoming');
const outDir = join(root, 'src/assets/models');
mkdirSync(outDir, { recursive: true });
const gt = join(root, 'node_modules/.bin/gltf-transform');

const walk = (d) => readdirSync(d).flatMap((f) => {
  const p = join(d, f);
  return statSync(p).isDirectory() ? walk(p) : [p];
});

for (const zip of readdirSync(incoming).filter((f) => f.toLowerCase().endsWith('.zip'))) {
  const name = basename(zip, '.zip').replace(/[^\w.-]+/g, '_');
  const dest = join(incoming, name);
  if (existsSync(join(dest, '.done'))) continue;
  console.log(`\n== ${zip}`);
  mkdirSync(dest, { recursive: true });
  execFileSync('unzip', ['-q', '-o', join(incoming, zip), '-d', dest]);
  const files = walk(dest);
  const lic = files.filter((f) => /licen[cs]e|readme|credits|cc0/i.test(basename(f)) && /\.(txt|md|html?)$|^[^.]+$/i.test(basename(f)));
  for (const l of lic) console.log(`LICENCE ${l.slice(dest.length + 1)}: ${readFileSync(l, 'utf8').replace(/\s+/g, ' ').slice(0, 300)}`);
  if (!lic.length) console.log('LICENCE none found in ZIP — check the source page');
  const models = files.filter((f) => ['.glb', '.gltf'].includes(extname(f).toLowerCase()));
  const other = files.filter((f) => ['.fbx', '.blend', '.obj'].includes(extname(f).toLowerCase()));
  console.log(`MODELS ${models.length} glTF/GLB, ${other.length} FBX/Blend/OBJ`);
  for (const m of models) {
    const out = join(outDir, `${name}__${basename(m, extname(m))}.glb`.replace(/[^\w.-]+/g, '_'));
    try {
      execFileSync(gt, ['optimize', m, out, '--compress', 'meshopt', '--texture-compress', 'webp', '--texture-size', '1024'], { stdio: 'pipe' });
      console.log(`OPTIMISED ${basename(m)} ${(statSync(m).size / 1024).toFixed(0)} KB → ${(statSync(out).size / 1024).toFixed(0)} KB`);
    } catch (e) {
      console.log(`FAILED ${basename(m)}: ${String(e.stderr || e).slice(0, 200)}`);
    }
  }
  execFileSync('touch', [join(dest, '.done')]);
}
