// Pemampatan .glb tidak boleh mengubah bentuk: semua titik dan segitiga sama, dan berkas yang sudah dimampatkan tetap bisa dibuka.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pack } from '../../scripts/pack-models.mjs';
import { unpack } from '../../game/src/render3d/glb.js';

const T = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5126: Float32Array }, N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
function read(buffer) {
  const v = new DataView(buffer), n = v.getUint32(12, true), doc = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, n)));
  const get = k => { const a = doc.accessors[k], w = doc.bufferViews[a.bufferView], raw = new T[a.componentType](buffer.slice(28 + n + (w.byteOffset || 0), 28 + n + (w.byteOffset || 0) + w.byteLength)), wide = (w.byteStride || N[a.type] * raw.BYTES_PER_ELEMENT) / raw.BYTES_PER_ELEMENT, size = N[a.type]; return { count: a.count, at: (i, c) => raw[i * wide + c], size }; };
  return new Map(doc.nodes.map(q => [q.name, { scale: q.scale?.[0] ?? 1, ...doc.meshes[q.mesh].primitives[0], get }]));
}
// Kode segitiga Meshopt boleh memutar titik awal sebuah segitiga, jadi yang dibandingkan putaran terkecilnya.
const faces = a => Array.from({ length: a.count / 3 }, (_, t) => { const f = [0, 1, 2].map(k => a.at(t * 3 + k, 0)), i = f.indexOf(Math.min(...f)); return `${f[i]},${f[(i + 1) % 3]},${f[(i + 2) % 3]}`; }).join(' ');
let before = 0, after = 0;
for (const name of ['prajurit.glb', 'kepala.glb', 'potret.glb', 'peta.glb', 'benteng.glb', 'kapal.glb']) {
  const file = fs.readFileSync(new URL(`../../game/assets/models/${name}`, import.meta.url)), raw = await unpack(file.buffer.slice(file.byteOffset, file.byteOffset + file.length)), small = pack(raw), A = read(raw), B = read(await unpack(small)); before += raw.byteLength; after += small.byteLength;
  assert.deepEqual([...B.keys()], [...A.keys()]); let worst = 0;
  for (const [n, a] of A) {
    const b = B.get(n); assert.equal(faces(b.get(b.indices)), faces(a.get(a.indices)), `${name} ${n}: segitiga berubah`);
    const same = (x, y, what, near) => { assert.equal(y.count, x.count); for (let i = 0; i < x.count; i++) for (let c = 0; c < x.size; c++) { const d = Math.abs(x.at(i, c) * (near ? a.scale : 1) - y.at(i, c) * (near ? b.scale : 1)); if (near) worst = Math.max(worst, d); else assert.equal(d, 0, `${name} ${n}: ${what} berubah`); } };
    same(a.get(a.attributes.POSITION), b.get(b.attributes.POSITION), 'letak', true); same(a.get(a.attributes.TEXCOORD_0), b.get(b.attributes.TEXCOORD_0), 'uv');
    for (const k of ['_RUPA', '_TULANG', '_BAHAN']) if (a.attributes[k] !== undefined) same(a.get(a.attributes[k]), b.get(b.attributes[k]), k);
    (a.targets || []).forEach((t, i) => same(a.get(t.POSITION), b.get(b.targets[i].POSITION), 'bentuk wajah'));
  }
  assert.ok(worst < 0.0002, `${name}: letak bergeser ${worst} m`);
}
assert.ok(after < before * 0.6, 'pemampatan tidak lagi berguna');
console.log(`pemampatan ok: 5 berkas, ${(before / 1e6).toFixed(1)} -> ${(after / 1e6).toFixed(1)} MB, bentuk sama`);
