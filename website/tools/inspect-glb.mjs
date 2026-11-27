// node tools/inspect-glb.mjs file.glb|gltf — lists meshes, skins, animations
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(process.argv[2]);
const r = doc.getRoot();
console.log('meshes:', r.listMeshes().map((m) => `${m.getName()}(${m.listPrimitives().reduce((a, p) => a + p.getAttribute('POSITION').getCount(), 0)}v)`).join(', '));
console.log('skins:', r.listSkins().map((s) => `${s.getName()}:${s.listJoints().length}j`).join(', '));
console.log('textures:', r.listTextures().map((t) => `${t.getName() || t.getURI()} ${t.getSize()}`).join(', '));
console.log('animations:', r.listAnimations().length);
console.log(r.listAnimations().map((a) => a.getName()).join(' | '));
