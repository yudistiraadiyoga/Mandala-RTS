// Memampatkan .glb di game/assets/models/ dengan Meshopt. Bentuk, urutan titik, dan himpunan segitiganya sama persis; hanya peta.glb yang juga
// dibulatkan (letak ke 16 bit, arah dan warna ke 8 bit), karena berkas itu ditulis Blender dengan angka 32 bit.
// Pakai: npm run pack:models [-- folder] [--periksa]     --periksa: hanya menghitung hasilnya, tidak menulis.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MeshoptEncoder as E } from 'meshoptimizer';
import { joinGlb, unpack } from '../game/src/render3d/glb.js';

const EXT = 'EXT_meshopt_compression', QUANT = 'KHR_mesh_quantization', TYPES = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const LIMIT = 24e6; // batas isi folder menurut docs/architecture/engine-3d.md
await E.ready;

function open(buffer) {
  const v = new DataView(buffer), n = v.getUint32(12, true), doc = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, n)));
  const views = doc.bufferViews.map(w => new Uint8Array(buffer.slice(28 + n + (w.byteOffset || 0), 28 + n + (w.byteOffset || 0) + w.byteLength))); return { doc, views };
}
// Letak float32 menjadi int16 dengan skala di node; arah menjadi int8; warna 16 bit menjadi 8 bit. Tiap atribut di sini punya bufferView sendiri.
function quantize({ doc, views }) {
  if (doc.extensionsUsed?.includes(QUANT)) return;
  const swap = (k, comp, type, norm, stride, fill) => { const a = doc.accessors[k], raw = new TYPES[a.componentType](views[a.bufferView].buffer), T = TYPES[comp], parts = SIZES[type], wide = stride / T.BYTES_PER_ELEMENT, out = new T(a.count * wide); for (let i = 0; i < a.count; i++) for (let c = 0; c < parts; c++) out[i * wide + c] = fill(raw[i * parts + c]); views[a.bufferView] = new Uint8Array(out.buffer); doc.bufferViews[a.bufferView] = { ...doc.bufferViews[a.bufferView], byteLength: out.byteLength, byteStride: stride }; Object.assign(a, { componentType: comp, type }); if (norm) a.normalized = true; else delete a.normalized; return { out, raw }; };
  for (const node of doc.nodes) for (const p of doc.meshes[node.mesh].primitives) {
    const { POSITION, NORMAL, COLOR_0 } = p.attributes, pos = doc.accessors[POSITION], s = Math.max(...pos.min.map(Math.abs), ...pos.max.map(Math.abs)) / 32767;
    swap(POSITION, 5122, 'VEC3', false, 8, v => Math.round(v / s)); node.scale = [s, s, s]; pos.min = pos.min.map(v => Math.round(v / s)); pos.max = pos.max.map(v => Math.round(v / s));
    swap(NORMAL, 5120, 'VEC3', true, 4, v => Math.round(Math.max(-1, Math.min(1, v)) * 127));
    if (COLOR_0 !== undefined && doc.accessors[COLOR_0].componentType === 5123) swap(COLOR_0, 5121, doc.accessors[COLOR_0].type, true, 4, v => Math.round(v / 257));
  }
  for (const k of ['extensionsUsed', 'extensionsRequired']) doc[k] = [...(doc[k] || []), QUANT];
}
export function pack(buffer) {
  const file = open(buffer), { doc, views } = file; quantize(file); const index = new Set(doc.meshes.flatMap(m => m.primitives.map(p => p.indices))), chunks = []; let at = 0, plain = 0;
  doc.bufferViews = doc.bufferViews.map((v, i) => {
    const k = doc.accessors.findIndex(a => a.bufferView === i), a = doc.accessors[k], tri = index.has(k), stride = tri ? TYPES[a.componentType].BYTES_PER_ELEMENT : v.byteStride || TYPES[a.componentType].BYTES_PER_ELEMENT * SIZES[a.type];
    const raw = views[i], small = E.encodeGltfBuffer(raw, a.count, stride, tri ? 'TRIANGLES' : 'ATTRIBUTES'), view = { ...v, buffer: 1, byteOffset: plain, byteLength: raw.length, extensions: { [EXT]: { buffer: 0, byteOffset: at, byteLength: small.length, byteStride: stride, count: a.count, mode: tri ? 'TRIANGLES' : 'ATTRIBUTES' } } };
    chunks.push([at, small]); at = at + small.length + 3 & ~3; plain = plain + raw.length + 3 & ~3; return view;
  });
  for (const k of ['extensionsUsed', 'extensionsRequired']) doc[k] = [...(doc[k] || []), EXT];
  doc.buffers = [{ byteLength: at }, { byteLength: plain, extensions: { [EXT]: { fallback: true } } }]; const bin = new Uint8Array(at); for (const [o, c] of chunks) bin.set(c, o); return joinGlb(doc, bin);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), dry = args.includes('--periksa'), dir = path.resolve(args.find(a => !a.startsWith('--')) || fileURLToPath(new URL('../game/assets/models', import.meta.url))), kb = n => `${(n / 1024).toFixed(0)} KB`; let total = 0;
  for (const f of fs.readdirSync(dir).sort()) {
    const file = path.join(dir, f), b = fs.readFileSync(file); if (!f.endsWith('.glb')) { total += b.length; continue; }
    const raw = b.buffer.slice(b.byteOffset, b.byteOffset + b.length), small = Buffer.from(pack(await unpack(raw))), keep = small.length < b.length; total += keep ? small.length : b.length;
    if (keep && !dry) { fs.writeFileSync(file + '.baru', small); fs.renameSync(file + '.baru', file); } console.log(`${f.padEnd(14)} ${kb(b.length)} -> ${kb(keep ? small.length : b.length)}`);
  }
  console.log(`Isi folder: ${(total / 1e6).toFixed(1)} MB dari batas ${LIMIT / 1e6} MB`); if (total > LIMIT) { console.error('Melewati batas ukuran.'); process.exit(1); }
}
