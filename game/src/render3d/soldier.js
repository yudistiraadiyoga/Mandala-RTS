// Memuat prajurit buatan Blender (tools/blender/build_soldiers.py) dan menyiapkannya untuk digambar ribuan sekaligus.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FRAMES, bakeFaces, bakeVat, dataTexture } from './vat.js';
import { reorder } from './mesh-order.js';
import { SIZE, arrayTexture, detailTexture, readStrip } from './surface.js';

export const CLIPS = ['idle', 'walk', 'run', 'guard', 'attack', 'parry', 'block', 'dodge', 'hurt', 'finish', 'die_back', 'die_front'], EXPRESSIONS = ['focus', 'shout', 'pain', 'panic', 'dead']; // urutan sama dengan enum di Rust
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

// Nomor bagian yang bisa terlepas, per titik, dari tulang yang paling menggerakkannya. Lihat `severed` di vat.js.
function partIds(geometry, { bones, boneInverses }) {
  const { skinIndex: I, skinWeight: W, bahan: B, position: P } = geometry.attributes, id = n => bones.findIndex(b => b.name === n), n = P.count, out = new Float32Array(n);
  const [head, fore, hand, left] = ['head', 'fore_R', 'hand_R', 'hand_L'].map(id), at = new THREE.Vector3().setFromMatrixPosition(boneInverses[left].clone().invert()), own = [];
  let far = 0;
  for (let v = 0; v < n; v++) {
    let k = 0; for (let j = 1; j < 4; j++) if (W.getComponent(v, j) > W.getComponent(v, k)) k = j;
    const b = own[v] = I.getComponent(v, k);
    if (b === head) out[v] = B.getX(v) < -0.5 ? 1 : 3; else if (b === fore || b === hand) out[v] = 2;
    if (b === left) far = Math.max(far, Math.hypot(P.getX(v) - at.x, P.getY(v) - at.y, P.getZ(v) - at.z));
  }
  if (far > 0.25) for (let v = 0; v < n; v++) if (own[v] === left && B.getX(v) > -0.5) out[v] = 4; // perisai jauh lebih lebar daripada sarung tangan
  geometry.setAttribute('bagian', new THREE.BufferAttribute(out, 1));
  return own;
}

// Potong sebagian mesh sikap diam menjadi benda lepas, dengan titik beratnya di tengah.
function cutOut(geometry, pick) {
  const index = [], map = new Map(), from = [];
  for (let t = 0; t < geometry.index.count; t += 3) {
    const tri = [0, 1, 2].map(k => geometry.index.getX(t + k)); if (!tri.every(pick)) continue;
    for (const v of tri) { if (!map.has(v)) { map.set(v, from.length); from.push(v); } index.push(map.get(v)); }
  }
  if (!from.length) return null;
  const g = new THREE.BufferGeometry(); g.setIndex(index);
  for (const name of ['position', 'normal', 'uv', 'bahan', 'color']) { const a = geometry.attributes[name]; g.setAttribute(name, new THREE.BufferAttribute(Float32Array.from({ length: from.length * a.itemSize }, (_, i) => a.array[from[Math.floor(i / a.itemSize)] * a.itemSize + i % a.itemSize]), a.itemSize)); }
  g.computeBoundingBox(); const c = g.boundingBox.getCenter(new THREE.Vector3()); g.translate(-c.x, -c.y, -c.z); g.computeBoundingSphere(); return g;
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
  const bones = head.skeleton.bones, id = n => bones.findIndex(x => x.name === n), rest = n => new THREE.Vector3().setFromMatrixPosition(head.skeleton.boneInverses[id(n)].clone().invert()).toArray();
  const joints = [{ bone: id('chest'), at: rest('head') }, { bone: id('arm_R'), at: rest('fore_R') }]; // titik yang menutup leher dan siku
  const near = plainGeometry(head.geometry, get('LOD0_badan').geometry), own = partIds(near, head.skeleton), part = near.attributes.bagian, is = (...k) => v => k.includes(part.getX(v));
  const pieces = { 1: cutOut(near, is(1, 3)), 2: cutOut(near, is(2)), 4: cutOut(near, is(3)), 8: cutOut(near, is(4)), 16: cutOut(near, v => own[v] === id('weapon')) };
  const lods = [{ geometry: near, vat: bakeVat(near, frames, face.count, joints), face }];
  for (const k of [1, 2]) { const geometry = plainGeometry(get('LOD' + k).geometry); partIds(geometry, head.skeleton); lods.push({ geometry, vat: bakeVat(geometry, frames, 0, joints) }); }
  for (const l of lods) { l.geometry.deleteAttribute('skinIndex'); l.geometry.deleteAttribute('skinWeight'); }
  return { lods, pieces, faces: names.length };
}

// kinds: [{ model, color }] satu per jenis model, urut menurut pihak di simulasi.
export async function loadArmies(kinds) {
  const [models, faces, color, detail] = await Promise.all([Promise.all(kinds.map(k => loadSoldier(k.model))), Promise.all(kinds.map(k => readStrip(stripUrl(k.model + '-wajah'), SIZE))), readStrip(stripUrl('bahan-warna'), SIZE), readStrip(stripUrl('bahan-detail'), SIZE)]);
  const layers = arrayTexture([...faces, color], SIZE, true), rough = detailTexture(detail), matFrom = models.reduce((n, m) => n + m.faces, 0);
  let from = 0;
  return models.map((m, k) => { const skin = { color: layers, detail: rough, team: new THREE.Color(kinds[k].color), faceFrom: from, faces: m.faces, matFrom }; from += m.faces; return { lods: m.lods, pieces: m.pieces, skin }; });
}
