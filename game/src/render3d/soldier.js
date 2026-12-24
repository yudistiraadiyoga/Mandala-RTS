// Memuat prajurit buatan Blender (tools/blender/build_soldiers.py) dan menyiapkannya untuk digambar ribuan sekaligus.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FRAMES, bakeFaces, bakeVat, dataTexture } from './vat.js';
import { reorder } from './mesh-order.js';
import { SIZE, arrayTexture, detailTexture, readStrip } from './surface.js';

export const CLIPS = ['idle', 'walk', 'fight'], EXPRESSIONS = ['focus', 'shout', 'pain', 'panic', 'dead']; // urutan sama dengan enum di Rust
const MODELS = new URL('../../assets/models/', import.meta.url).href;

export async function loadGlb(name) { return new GLTFLoader().loadAsync(`${MODELS}${name}.glb`); }
export const stripUrl = name => `${MODELS}${name}.webp`;

// Normal halus untuk posisi mana pun dari mesh yang sama. Titik di tempat yang sama dianggap satu, jadi sambungan uv tidak terlihat.
export function smoothNormals(pos, index) {
  const n = pos.length / 3, first = new Map(), key = new Uint32Array(n), acc = new Float32Array(n * 3), out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos[i * 3] * 1e5)},${Math.round(pos[i * 3 + 1] * 1e5)},${Math.round(pos[i * 3 + 2] * 1e5)}`;
    if (!first.has(k)) first.set(k, i); key[i] = first.get(k);
  }
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3];
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const f = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (let e = 0; e < 3; e++) for (let k = 0; k < 3; k++) acc[key[index[t + e]] * 3 + k] += f[k];
  }
  for (let i = 0; i < n; i++) { const k = key[i] * 3, l = Math.hypot(acc[k], acc[k + 1], acc[k + 2]) || 1; for (let r = 0; r < 3; r++) out[i * 3 + r] = acc[k + r] / l; }
  return out;
}

// Posisi utuh satu blendshape (di .glb tersimpan sebagai selisih dari bentuk dasar).
export function shapeOf(mesh, name) {
  const base = mesh.geometry.attributes.position.array, k = mesh.morphTargetDictionary[name];
  if (k === undefined) throw new Error(`blendshape "${name}" tidak ada`);
  const d = mesh.geometry.morphAttributes.position[k], pos = new Float32Array(base.length);
  for (let i = 0; i < pos.length; i++) pos[i] = base[i] + d.getComponent(Math.floor(i / 3), i % 3);
  return { pos, nor: smoothNormals(pos, mesh.geometry.index.array) };
}

// Atribut yang dipakai shader. Warna dari Blender ditulis sebagai sRGB, jadi diubah ke linear di sini.
export function plainGeometry(...parts) {
  const g = new THREE.BufferGeometry(), total = parts.reduce((n, p) => n + p.attributes.position.count, 0), index = [];
  const make = (name, size, read) => {
    const out = new Float32Array(total * size); let at = 0;
    for (const p of parts) { const a = read(p); for (let i = 0; i < a.count; i++) for (let k = 0; k < size; k++) out[at++] = a.getComponent(i, k); }
    g.setAttribute(name, new THREE.BufferAttribute(out, size)); return out;
  };
  make('position', 3, p => p.attributes.position); make('normal', 3, p => p.attributes.normal); make('uv', 2, p => p.attributes.uv); make('bahan', 1, p => p.attributes._bahan);
  const c = make('color', 3, p => p.attributes.color); for (let i = 0; i < c.length; i++) c[i] = c[i] ** 2.2;
  if (parts[0].attributes.skinIndex) { make('skinIndex', 4, p => p.attributes.skinIndex); make('skinWeight', 4, p => p.attributes.skinWeight); }
  let base = 0; for (const p of parts) { for (const i of p.index.array) index.push(base + i); base += p.attributes.position.count; }
  g.setIndex(reorder(index)); return g;
}

// Matriks tulang untuk setiap frame setiap klip, menurut CLIPS.
function boneFrames(gltf, skinned) {
  const mixer = new THREE.AnimationMixer(gltf.scene), out = [];
  for (const name of CLIPS) {
    const clip = THREE.AnimationClip.findByName(gltf.animations, name); if (!clip) throw new Error(`klip "${name}" tidak ada`);
    const action = mixer.clipAction(clip).play();
    for (let f = 0; f < FRAMES; f++) { mixer.setTime(f / FRAMES); gltf.scene.updateMatrixWorld(true); skinned.skeleton.update(); out.push(skinned.skeleton.boneMatrices.slice()); }
    action.stop();
  }
  return out;
}

async function loadSoldier(name) {
  const gltf = await loadGlb(name), get = n => { const m = gltf.scene.getObjectByName(n); if (!m?.isSkinnedMesh) throw new Error(`${name}.glb: mesh ${n} tidak ada`); return m; };
  const head = get('LOD0_kepala'), frames = boneFrames(gltf, head);
  const names = Object.keys(head.morphTargetDictionary).filter(k => k.startsWith('wajah_')).sort();
  const base = { pos: head.geometry.attributes.position.array, nor: smoothNormals(head.geometry.attributes.position.array, head.geometry.index.array) };
  const face = bakeFaces(base, names.map(k => shapeOf(head, k)), EXPRESSIONS.slice(1).map(e => shapeOf(head, 'ekspresi_' + e)));
  const b = head.skeleton.bones.findIndex(x => x.name === 'head'), bone = new Float32Array(frames.length * 16);
  frames.forEach((m, row) => bone.set(m.subarray(b * 16, b * 16 + 16), row * 16));
  face.bone = dataTexture(bone, 4, frames.length, THREE.FloatType, 'RGBA32F');
  const near = plainGeometry(head.geometry, get('LOD0_badan').geometry);
  const lods = [{ geometry: near, vat: bakeVat(near, frames, face.count), face }];
  for (const k of [1, 2]) { const geometry = plainGeometry(get('LOD' + k).geometry); lods.push({ geometry, vat: bakeVat(geometry, frames) }); }
  for (const l of lods) { l.geometry.deleteAttribute('skinIndex'); l.geometry.deleteAttribute('skinWeight'); }
  return { lods, faces: names.length };
}

// kinds: [{ model, color }] satu per jenis model, urut menurut pihak di simulasi.
export async function loadArmies(kinds) {
  const [models, faces, color, detail] = await Promise.all([Promise.all(kinds.map(k => loadSoldier(k.model))), Promise.all(kinds.map(k => readStrip(stripUrl(k.model + '-wajah'), SIZE))), readStrip(stripUrl('bahan-warna'), SIZE), readStrip(stripUrl('bahan-detail'), SIZE)]);
  const layers = arrayTexture([...faces, color], SIZE, true), rough = detailTexture(detail), matFrom = models.reduce((n, m) => n + m.faces, 0);
  let from = 0;
  return models.map((m, k) => { const skin = { color: layers, detail: rough, team: new THREE.Color(kinds[k].color), faceFrom: from, faces: m.faces, matFrom }; from += m.faces; return { lods: m.lods, skin }; });
}
