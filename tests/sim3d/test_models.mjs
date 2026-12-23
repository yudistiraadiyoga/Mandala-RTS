// Memeriksa isi berkas dari Blender tanpa layar: anggaran segitiga, klip, blendshape, dan potret untuk setiap tokoh.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
import { reorder, vertexCost } from '../../game/src/render3d/mesh-order.js';
import { FIGURES } from '../../game/src/data/figures.js';

const dir = new URL('../../game/assets/models/', import.meta.url), BUDGET = { 0: 7000, 1: 1000, 2: 140 }, CLIPS = ['idle', 'walk', 'run', 'guard', 'attack', 'parry', 'block', 'dodge', 'hurt', 'finish', 'die_back', 'die_front'].sort(), EXPR = ['shout', 'pain', 'panic', 'dead'];
function glb(name) {
  const b = fs.readFileSync(new URL(name, dir)); assert.equal(b.toString('latin1', 0, 4), 'glTF', name);
  const n = b.readUInt32LE(12), g = JSON.parse(b.toString('utf8', 20, 20 + n));
  g.indices = p => { const a = g.accessors[p.indices], o = 28 + n + (g.bufferViews[a.bufferView].byteOffset || 0) + (a.byteOffset || 0), wide = a.componentType === 5125; return Array.from({ length: a.count }, (_, i) => wide ? b.readUInt32LE(o + i * 4) : b.readUInt16LE(o + i * 2)); };
  return g;
}
const strip = name => { // ukuran gambar WebP (VP8 atau VP8L)
  const b = fs.readFileSync(new URL(name, dir)), kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (kind === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  const v = b.readUInt32LE(21); return [(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1];
};
let bytes = 0; for (const f of fs.readdirSync(dir)) bytes += fs.statSync(new URL(f, dir)).size;

for (const faction of ['majapahit', 'ashikaga']) {
  const g = glb(faction + '.glb'), mesh = Object.fromEntries(g.nodes.filter(n => n.mesh !== undefined).map(n => [n.name, g.meshes[n.mesh]]));
  const tris = n => { assert.ok(mesh[n], `${faction}: ${n} tidak ada`); assert.equal(mesh[n].primitives.length, 1); const p = mesh[n].primitives[0]; for (const a of ['POSITION', 'NORMAL', 'TEXCOORD_0', 'COLOR_0', '_BAHAN', 'JOINTS_0', 'WEIGHTS_0']) assert.ok(a in p.attributes, `${faction} ${n}: atribut ${a}`); return g.accessors[p.indices].count / 3; };
  const lod = [tris('LOD0_kepala') + tris('LOD0_badan'), tris('LOD1'), tris('LOD2')];
  lod.forEach((n, k) => assert.ok(n <= BUDGET[k], `${faction} LOD${k}: ${n} segitiga`));
  const key = ix => { const t = []; for (let i = 0; i < ix.length; i += 3) { const k = ix.slice(i, i + 3), m = k.indexOf(Math.min(...k)); t.push([...k.slice(m), ...k.slice(0, m)].join()); } return t.sort(); };
  const cost = ['LOD0_kepala', 'LOD0_badan', 'LOD1', 'LOD2'].map(n => { // urutan baru: segitiga dan arah yang sama persis, titik lebih hemat
    const ix = g.indices(mesh[n].primitives[0]), r = reorder(ix); assert.deepEqual(key(r), key(ix), n);
    assert.ok(vertexCost(r) <= vertexCost(ix), `${faction} ${n}: urutan lebih boros`); return `${vertexCost(ix).toFixed(2)}→${vertexCost(r).toFixed(2)}`;
  });
  console.log(`${faction}: titik per segitiga ${cost.join(', ')}`);
  assert.deepEqual(g.animations.map(a => a.name).sort(), CLIPS);
  const shapes = mesh.LOD0_kepala.extras.targetNames, faces = shapes.filter(s => s.startsWith('wajah_')).length;
  for (const e of EXPR) assert.ok(shapes.includes('ekspresi_' + e), e);
  assert.ok(faces >= 16); assert.deepEqual(strip(faction + '-wajah.webp'), [256, 256 * faces]);

  const p = glb(faction + '-potret.glb'), info = JSON.parse(fs.readFileSync(new URL(faction + '-potret.json', dir), 'utf8')), names = p.nodes.map(n => n.name);
  const targets = p.meshes[p.nodes.find(n => n.name === 'kepala').mesh].extras.targetNames, keys = Object.keys(info);
  for (const x of FIGURES[faction]) assert.ok(info[x.id], `${x.id} belum punya potret`);
  for (const k of keys) { assert.ok(targets.includes(k), k); assert.ok(names.includes('badan_' + info[k].badan), k); if (info[k].topi) assert.ok(names.includes('topi_' + info[k].topi), k); }
  assert.ok(targets.includes('ekspresi_blink')); assert.deepEqual(strip(faction + '-potret.webp'), [512, 512 * keys.length]);
  console.log(`${faction}: segitiga ${lod.join(' / ')}, ${faces} wajah prajurit, ${keys.length} potret`);
}
// Shader kepala memuat jumlah titik kepala, jadi dua faksi tidak boleh memakai program yang sama (dulu satu titik badan samurai jatuh ke tanah).
// `three` diganti tiruan kecil, karena CI tidak memasang Three.js dan kunci program tidak memakainya.
const stub = 'data:text/javascript,export const DataUtils = { toHalfFloat: Number };';
register('data:text/javascript,' + encodeURIComponent(`export const resolve = (s, c, next) => s === 'three' ? { url: ${JSON.stringify(stub)}, shortCircuit: true } : next(s, c);`));
const { useVat } = await import('../../game/src/render3d/vat.js');
const key = (count, faces) => useVat({}, { vat: {}, face: { count, faces } }).customProgramCacheKey();
assert.notEqual(key(783, 16), key(782, 16)); assert.notEqual(key(783, 16), key(783, 17)); assert.equal(key(783, 16), key(783, 16));

assert.ok(bytes < 12e6, 'aset 3D terlalu besar');
console.log(`model ok: ${(bytes / 1e6).toFixed(1)} MB`);
