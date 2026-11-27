// Builds the hero runner from the CC0 Quaternius packs in assets/incoming/ (see CREDITS.md):
//   src/assets/models/runner.glb      Universal Base Characters "Superhero_Female_FullBody", textures 1024px webp, meshopt
//   src/assets/models/runner-jog.glb  Universal Animation Library "Jog_Fwd_Loop" only (same 65-bone skeleton), meshopt
// Usage: node tools/make-runner.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, resample, meshopt, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const inc = path.join(root, 'assets/incoming');
const out = path.join(root, 'src/assets/models');
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

// 1. Character: patch references to images missing from the ZIP, then optimise.
const charDir = path.join(inc, 'Universal_Base_Characters_Standard_/Universal Base Characters[Standard]/Base Characters/Godot - UE');
const json = JSON.parse(fs.readFileSync(path.join(charDir, 'Superhero_Female_FullBody.gltf'), 'utf8'));
const missing = new Set(json.images.map((im, i) => (fs.existsSync(path.join(charDir, im.uri)) ? -1 : i)).filter((i) => i >= 0));
const badTex = new Set(json.textures.map((t, i) => (missing.has(t.source) ? i : -1)).filter((i) => i >= 0));
for (const m of json.materials) for (const k of ['normalTexture', 'baseColorTexture', 'occlusionTexture', 'emissiveTexture']) {
  const holder = k === 'baseColorTexture' ? m.pbrMetallicRoughness : m;
  if (holder?.[k] && badTex.has(holder[k].index)) delete holder[k];
}
const resources = {};
for (const b of json.buffers) resources[b.uri] = fs.readFileSync(path.join(charDir, b.uri));
for (const im of json.images) if (fs.existsSync(path.join(charDir, im.uri))) resources[im.uri] = fs.readFileSync(path.join(charDir, im.uri));
const charDoc = await io.readJSON({ json, resources });
await charDoc.transform(prune(), dedup(), weld(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 80 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(path.join(out, 'runner.glb'), charDoc);

// 2. Animation: keep only the jog loop, drop the mannequin mesh.
const ual = await io.read(path.join(inc, 'Universal_Animation_Library_Standard_/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb'));
for (const a of ual.getRoot().listAnimations()) if (a.getName() !== 'Jog_Fwd_Loop') a.dispose();
for (const n of ual.getRoot().listNodes()) if (n.getMesh()) { n.getMesh().dispose(); n.setSkin(null); }
const used = new Set();
for (const a of ual.getRoot().listAnimations()) for (const sm of a.listSamplers()) { used.add(sm.getInput()); used.add(sm.getOutput()); }
for (const acc of ual.getRoot().listAccessors()) if (!used.has(acc)) acc.dispose(); // samplers of deleted clips; the mesh is gone too
await ual.transform(prune({ keepLeaves: true }), resample(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(path.join(out, 'runner-jog.glb'), ual);

for (const f of ['runner.glb', 'runner-jog.glb']) console.log(f, (fs.statSync(path.join(out, f)).size / 1024).toFixed(0), 'KB');
