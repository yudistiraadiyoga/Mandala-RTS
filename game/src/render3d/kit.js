// Memuat potongan pasukan buatan Blender (tools/blender/build_kit.py) dan merakitnya menjadi satu mesh per LOD untuk tiap jenis pasukan
// yang ada di laga. Resepnya di game/src/data/look3d.js.
import * as THREE from 'three';
import { SETS, REGIONS, kindKey } from '../data/look3d.js';
import { EXPRESSIONS, FRAMES, faceTextures, motionTexture } from './skin.js';
import { unpack } from './glb.js';
import { reorder } from './mesh-order.js';
import { SIZE, arrayTexture, detailTexture, readStrip } from './surface.js';

const MODELS = new URL('../../assets/models/', import.meta.url).href, TYPES = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array };
export const modelUrl = file => MODELS + file;
export async function readFile(file) { const r = await fetch(modelUrl(file)); if (!r.ok) throw new Error(`${file}: ${r.status}`); const b = await r.arrayBuffer(); return file.endsWith('.glb') ? unpack(b) : b; }

// Pembaca .glb buatan tools/blender/glb.py: { info, meshes: Map(nama → { pos, nor, uv, warna, rupa, tulang, index, morphs }) }.
export function parseGlb(buffer) {
  const v = new DataView(buffer), n = v.getUint32(12, true), doc = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, n))), bin = 28 + n, meshes = new Map();
  const read = k => { const a = doc.accessors[k], w = doc.bufferViews[a.bufferView], T = TYPES[a.componentType]; return new T(buffer, bin + w.byteOffset, w.byteLength / T.BYTES_PER_ELEMENT); };
  const meters = (raw, s) => { const c = raw.length / 4, out = new Float32Array(c * 3); for (let i = 0; i < c; i++) for (let k = 0; k < 3; k++) out[i * 3 + k] = raw[i * 4 + k] * s; return out; };
  for (const node of doc.nodes) {
    const m = doc.meshes[node.mesh], p = m.primitives[0], a = p.attributes, s = node.scale[0];
    meshes.set(node.name, { get pos() { return this.p ??= meters(read(a.POSITION), s); }, nor: read(a.NORMAL), uv: read(a.TEXCOORD_0), warna: read(a.COLOR_0), rupa: read(a._RUPA), tulang: read(a._TULANG), index: read(p.indices),
      morph(name) { const d = meters(read(p.targets[m.extras.targetNames.indexOf(name)].POSITION), s), b = this.pos; for (let i = 0; i < d.length; i++) d[i] += b[i]; return d; }, morphs: m.extras?.targetNames || [] });
  }
  return { info: doc.scenes[0].extras, meshes };
}

// Normal halus untuk posisi mana pun dari mesh yang sama. Titik di tempat yang sama dianggap satu, jadi sambungan uv tidak terlihat.
export function smoothNormals(pos, index) {
  const n = pos.length / 3, first = new Map(), key = new Uint32Array(n), acc = new Float32Array(n * 3), out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos[i * 3] * 1e5)},${Math.round(pos[i * 3 + 1] * 1e5)},${Math.round(pos[i * 3 + 2] * 1e5)}`;
    if (!first.has(k)) first.set(k, i); key[i] = first.get(k);
  }
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const f = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (let e = 0; e < 3; e++) for (let k = 0; k < 3; k++) acc[key[index[t + e]] * 3 + k] += f[k];
  }
  for (let i = 0; i < n; i++) { const k = key[i] * 3, l = Math.hypot(acc[k], acc[k + 1], acc[k + 2]) || 1; for (let r = 0; r < 3; r++) out[i * 3 + r] = acc[k + r] / l; }
  return out;
}

// Satukan beberapa potongan menjadi satu geometri. Kepala harus yang pertama, karena shader mengenalinya dari nomor titik.
export function assemble(parts) {
  const total = parts.reduce((n, p) => n + p.pos.length / 3, 0), g = new THREE.BufferGeometry(), index = [], join = (key, T, size) => { const out = new T(total * size); let at = 0; for (const p of parts) { out.set(p[key], at); at += p[key].length; } return out; };
  g.setAttribute('position', new THREE.BufferAttribute(join('pos', Float32Array, 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(join('nor', Int8Array, 4), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(join('uv', Int16Array, 2), 2));
  g.setAttribute('warna', new THREE.BufferAttribute(join('warna', Uint8Array, 4), 4, true)); g.setAttribute('rupa', new THREE.BufferAttribute(join('rupa', Uint8Array, 4), 4)); g.setAttribute('tulang', new THREE.BufferAttribute(join('tulang', Uint8Array, 4), 4));
  let base = 0; for (const p of parts) { for (const i of p.index) index.push(base + i); base += p.pos.length / 3; }
  g.setIndex(reorder(index)); return g;
}

// Potong sebagian mesh sikap diam menjadi benda lepas, dengan titik beratnya di tengah.
export function cutOut(geometry, pick) {
  const index = [], map = new Map(), from = [];
  for (let t = 0; t < geometry.index.count; t += 3) {
    const tri = [0, 1, 2].map(k => geometry.index.getX(t + k)); if (!tri.every(pick)) continue;
    for (const v of tri) { if (!map.has(v)) { map.set(v, from.length); from.push(v); } index.push(map.get(v)); }
  }
  if (!from.length) return null;
  const g = new THREE.BufferGeometry(); g.setIndex(index);
  for (const [name, { array, itemSize: s, normalized }] of Object.entries(geometry.attributes)) { if (geometry.attributes[name].isInstancedBufferAttribute) continue; const out = new array.constructor(from.length * s); from.forEach((v, i) => { for (let k = 0; k < s; k++) out[i * s + k] = array[v * s + k]; }); g.setAttribute(name, new THREE.BufferAttribute(out, s, normalized)); }
  g.computeBoundingBox(); const c = g.boundingBox.getCenter(new THREE.Vector3()); g.translate(-c.x, -c.y, -c.z); g.computeBoundingSphere(); return g;
}

let shared = null; // potongan, kepala, dan gerak cukup dimuat sekali per halaman
export const loadParts = () => shared ??= Promise.all([readFile('prajurit.glb'), readFile('kepala.glb'), readFile('gerak.bin')]).then(([a, b, c]) => {
  const kit = parseGlb(a), head = parseGlb(b);
  return { info: kit.info, meshes: new Map([...kit.meshes, ...head.meshes]), motion: motionTexture(c), heads: head.info.wajah, faces: new Map() };
}).catch(e => { shared = null; throw e; });

function facesOf(kit, region) {
  if (kit.faces.has(region)) return kit.faces.get(region);
  const head = kit.meshes.get('kepala_0'), shape = pos => ({ pos, nor: smoothNormals(pos, head.index) });
  kit.base ??= shape(head.pos); kit.moods ??= EXPRESSIONS.slice(1).map(e => shape(head.morph('ekspresi_' + e)));
  const f = faceTextures(kit.base, Array.from({ length: kit.heads }, (_, i) => shape(head.morph(`${region}_${String(i).padStart(2, '0')}`))), kit.moods);
  kit.faces.set(region, f); return f;
}

// kinds: [{ look: hasil look3d().man atau .machine, color }]. Mengembalikan jenis siap gambar dalam urutan yang sama.
export async function loadKinds(kinds) {
  const kit = await loadParts(), regions = REGIONS.filter(r => kinds.some(k => k.look.region === r));
  const [strips, detail] = await Promise.all([Promise.all(regions.map(r => readStrip(modelUrl(`wajah-${r}.webp`), SIZE))), readStrip(modelUrl('bahan-detail.webp'), SIZE)]);
  const px = strips[0]?.size || SIZE, color = await readStrip(modelUrl('bahan-warna.webp'), SIZE, px); // satu tekstur untuk wajah dan bahan, jadi ukurannya harus sama
  const layers = arrayTexture([...strips, color].map(s => s.data), px, true), rough = detailTexture(detail), n = kit.heads, matFrom = regions.length * n, shapes = new Map();
  return kinds.map(({ look, color: team }) => {
    const key = kindKey(look, ''), { gerak } = kit.info, s = gerak[look.set]; if (!s) throw new Error(`himpunan gerak "${look.set}" tidak ada`);
    if (!shapes.has(key)) shapes.set(key, [0, 1, 2].map(lod => {
      const extra = [0, 1, 2, 3].map(i => `panah_badan${i}`).concat(look.arrows ? ['panah_perisai4', 'panah_perisai5'] : []);
      const names = [...(look.head ? [lod ? `kepala_${look.region}` : 'kepala'] : []), ...look.parts, ...(look.head ? extra : [])].map(p => `${p}_${lod}`), parts = names.map(p => kit.meshes.get(p)).filter(Boolean);
      if (!parts.length || (lod === 0 && parts.length !== names.length)) throw new Error(`potongan tidak ada: ${names.filter(p => !kit.meshes.has(p))}`);
      return assemble(parts);
    }));
    const lods = shapes.get(key).map(g => { const c = new THREE.BufferGeometry(); c.setIndex(g.index); for (const [k, a] of Object.entries(g.attributes)) c.setAttribute(k, a); return c; }); // atribut instance berbeda per jenis
    const skin = { color: layers, detail: rough, team: new THREE.Color(team), faceFrom: regions.indexOf(look.region) * n, faces: n, matFrom };
    return { look, lods, skin, motion: kit.motion, set: new Int32Array([s.mulai, s.tulang, s.jumlah]), setId: SETS.indexOf(look.set), reach: s.jangkauan, hasFace: !!look.head, face: facesOf(kit, look.region), pieces: new Map() };
  });
}

// Benda lepas dibuat saat pertama kali dibutuhkan. Bit sama dengan `events::part`: 1 kepala (berikut helm), 2 lengan, 4 helm, 8 perisai, 1024 senjata.
export function pieceOf(kind, bit) {
  if (!kind.pieces.has(bit)) {
    const g = kind.lods[0], R = g.attributes.rupa, T = g.attributes.tulang, part = v => Math.round(R.getX ? R.getY(v) : 0);
    kind.pieces.set(bit, !kind.look.head ? null : cutOut(g, { 1: v => part(v) === 1 || part(v) === 3, 2: v => part(v) === 2, 4: v => part(v) === 3, 8: v => part(v) === 4, 1024: v => T.getX(v) === WEAPON }[bit]));
  }
  return kind.pieces.get(bit);
}
const WEAPON = 17;
export { FRAMES };
