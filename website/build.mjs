// Builds the static site: node website/build.mjs [outDir]
// - Inlines partials, config values, real split data and the app's privacy policy text.
// - Fails on any leftover {{token}}; warns about placeholders still waiting for real values.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(here, 'src');
const out = path.resolve(process.argv[2] || path.join(here, 'dist'));
const cfg = JSON.parse(fs.readFileSync(path.join(here, 'site.config.json'), 'utf8'));
const require = createRequire(import.meta.url);
const { readPrivacy, esc } = require('../mobile/scripts/privacy-sections.cjs');
const privacy = readPrivacy(path.join(here, '../mobile'));

const warnings = [];
// Real test count for the case study: run the app's test suite (fails the build if any test fails).
const mobileDir = path.join(here, '../mobile');
const jestOut = execFileSync(process.execPath, [path.join(mobileDir, 'node_modules/jest/bin/jest.js'), '--json', '--silent'], { cwd: mobileDir, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
const jest = JSON.parse(jestOut.slice(jestOut.indexOf('{')));
if (!jest.success) throw new Error(`App tests failing (${jest.numFailedTests}) — not building the site.`);
const testCount = jest.numPassedTests;
// Hero pace panel must never contradict itself (grade vs hill vs surface).
execFileSync(process.execPath, [path.join(here, 'tools/check-hud.mjs')], { stdio: 'inherit' });
if (cfg.supportEmail !== privacy.SUPPORT_EMAIL) throw new Error(`site.config.json supportEmail (${cfg.supportEmail}) differs from the app (${privacy.SUPPORT_EMAIL})`);
const groupReady = /^https:\/\/groups\.google\.com\//.test(cfg.testerGroupUrl);
if (!groupReady) warnings.push(`testerGroupUrl is still "${cfg.testerGroupUrl}" — the tester button shows "coming soon".`);

const splits = JSON.parse(fs.readFileSync(path.join(here, 'data/splits.json'), 'utf8')).rows;
const secs = (t) => { const n = parseInt(t.replace('−', '-'), 10); return Number.isFinite(n) ? n : 0; };
const maxAbs = Math.max(...splits.map((r) => Math.abs(secs(r[2]))));
const splitRows = splits.map(([km, pace, delta, why], i) => {
  const d = secs(delta);
  const cls = d > 0 ? 'up' : d < 0 ? 'down' : '';
  const w = ((Math.abs(d) / maxAbs) * 50).toFixed(1);
  return `<div class="split-row" role="row" data-m="row"><span class="km" role="cell">${km}</span><span class="pace" role="cell">${pace}</span><span class="delta ${cls}" role="cell">${delta}</span><span class="why" role="cell"><span class="bar" aria-hidden="true"><i class="${cls}" style="width:${w}%"></i></span><span>${esc(why)}</span></span></div>`;
}).join('\n      ');

const testerButton = groupReady
  ? `<a class="btn btn-primary" href="${esc(cfg.testerGroupUrl)}" target="_blank" rel="noopener">Join the tester group</a>`
  : `<span class="btn btn-primary" aria-disabled="true">Tester group link coming soon</span>`;

const privacySections = privacy.sections.map((s) => `<section class="card" data-m="up"><h2>${esc(s.title)}</h2><p>${esc(s.body).replace(esc(privacy.SUPPORT_EMAIL), `<a href="mailto:${esc(privacy.SUPPORT_EMAIL)}">${esc(privacy.SUPPORT_EMAIL)}</a>`)}</p></section>`).join('\n    ');

const partials = Object.fromEntries(fs.readdirSync(path.join(src, 'partials')).map((f) => [path.basename(f, '.html'), fs.readFileSync(path.join(src, 'partials', f), 'utf8').trim()]));
const tokens = {
  SUPPORT_EMAIL: esc(cfg.supportEmail),
  YEAR: String(new Date().getFullYear()),
  SPLIT_ROWS: splitRows,
  TESTER_BUTTON: testerButton,
  PRIVACY_SECTIONS: privacySections,
  PRIVACY_UPDATED: esc(privacy.updated),
  REPO_URL: esc(cfg.repoUrl),
  TEST_COUNT: String(testCount),
  ASSET_CREDITS: fs.existsSync(path.join(here, 'data/asset-credits.html')) ? fs.readFileSync(path.join(here, 'data/asset-credits.html'), 'utf8') : '',
};

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const pages = fs.readdirSync(src).filter((f) => f.endsWith('.html'));
for (const page of pages) {
  let html = fs.readFileSync(path.join(src, page), 'utf8');
  html = html.replace(/\{\{> (\w+)\}\}/g, (_, n) => { if (!(n in partials)) throw new Error(`${page}: unknown partial ${n}`); return partials[n]; });
  html = html.replace(/\{\{(\w+)\}\}/g, (m, n) => { if (!(n in tokens)) throw new Error(`${page}: unknown token ${m}`); return tokens[n]; });
  if (/\{\{|\}\}/.test(html)) throw new Error(`${page}: leftover template braces`);
  // Light minification: collapse indentation between tags.
  html = html.replace(/>\s*\n\s*</g, '>\n<');
  fs.writeFileSync(path.join(out, page), html);
}

// Copy assets (skip licence-only files from the font folder copy, keep OFL alongside the font).
const copy = (from, to) => {
  fs.mkdirSync(to, { recursive: true });
  for (const f of fs.readdirSync(from)) {
    const a = path.join(from, f), b = path.join(to, f);
    if (fs.statSync(a).isDirectory()) copy(a, b);
    else fs.copyFileSync(a, b);
  }
};
copy(path.join(src, 'assets'), path.join(out, 'assets'));

// JavaScript: bundle src/js/main.js with esbuild; three.js and the 3D scenes become lazy chunks.
const esbuild = await import('esbuild');
const bundle = await esbuild.build({
  entryPoints: [path.join(src, 'js/main.js')],
  bundle: true, splitting: true, format: 'esm', minify: true, target: 'es2020',
  outdir: path.join(out, 'assets/js'), chunkNames: 'c-[hash]', entryNames: '[name]',
  legalComments: 'linked', metafile: true, logLevel: 'warning',
});
const jsSizes = Object.entries(bundle.metafile.outputs).filter(([f]) => f.endsWith('.js')).map(([f, o]) => `${path.basename(f)} ${(o.bytes / 1024).toFixed(0)} KB`);
console.log('JS:', jsSizes.join(', '));
fs.writeFileSync(path.join(out, '.nojekyll'), '');

// Browser demo: the Expo web export of the app (mobile: npx expo export -p web --output-dir ../website/demo-build).
const demo = path.join(here, 'demo-build');
if (fs.existsSync(path.join(demo, 'index.html'))) { copy(demo, path.join(out, 'demo')); fs.copyFileSync(path.join(demo, 'favicon.ico'), path.join(out, 'favicon.ico')); }
else warnings.push('demo-build/ missing — the "Try it" page will not work. Run the Expo web export first (see README).');

// Report
let total = 0;
const walk = (d) => fs.readdirSync(d).forEach((f) => { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else total += fs.statSync(p).size; });
walk(out);
console.log(`Built ${pages.length} pages → ${out} (${(total / 1024).toFixed(0)} KB total, ${testCount} app tests passing)`);
warnings.forEach((w) => console.warn('WARNING:', w));
