// Potret 3D hidup untuk antarmuka: kepala menoleh pelan, bernapas, dan berkedip. Semua potret memakai satu renderer kecil,
// lalu hasilnya disalin ke <canvas> biasa, karena browser membatasi jumlah konteks WebGL.
// Bentuk 252 kepala disimpan sebagai satu kepala rata-rata, puluhan arah perubahan, dan beberapa angka per orang (tools/blender/build_faces.py).
// Dimuat lewat import() dari game/src/ui/portrait-ui.js, jadi game 2.5D tetap jalan tanpa bagian 3D.
import * as THREE from 'three';
import { LAYERS, SIZE, arrayTexture, detailTexture, dress, readStrip } from './surface.js';
import { modelUrl, parseGlb, readFile, smoothNormals } from './kit.js';

const PX = 512, SLOTS = 28, FPS = 24, BUSY = 8, NECK = new THREE.Vector3(0, 1.5, 0), EXPR = ['blink', 'shout', 'pain', 'panic', 'dead'];
const live = new Set(), built = new Map(), strips = new Map(), reduced = matchMedia('(prefers-reduced-motion: reduce)');
let renderer, scene, camera, timer = 0, turn = 0, kit = null;

function stage() {
  if (renderer) return;
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.3;
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(20.5, 1, 0.1, 10);
  // Lampu utama hangat dari samping depan, sisi lain dibiarkan gelap, dan cahaya dingin dari belakang memisahkan bahu dari latar.
  const key = new THREE.DirectionalLight(0xffdfb4, 4.1), rim = new THREE.DirectionalLight(0xb4ccff, 3.0);
  key.position.set(1.7, 2.6, 2.1); rim.position.set(-1.7, 2.3, -1.3);
  scene.add(new THREE.HemisphereLight(0xd6def0, 0x5a4632, 1.15), key, rim);
  const sky = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer);
  sky.background = new THREE.Color(0x3c3c40); const lamp = new THREE.Mesh(new THREE.SphereGeometry(3, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffe3b8 })); lamp.position.set(5, 7, 4); sky.add(lamp);
  scene.environment = pm.fromScene(sky, 0.04).texture; scene.environmentIntensity = 0.7; pm.dispose();
}

const loadKit = () => kit ??= Promise.all([readFile('potret.glb'), readStrip(modelUrl('bahan-warna.webp'), SIZE, PX), readStrip(modelUrl('bahan-detail.webp'), SIZE)]).then(([glb, mats, detail]) => {
  const { info, meshes } = parseGlb(glb), h = meshes.get('kepala'), n = PX * PX * 4;
  const color = arrayTexture([new Uint8Array(SLOTS * n), mats.data], PX, true); // lapis 0..27 = wajah yang sedang dipakai, sisanya bahan
  renderer.initTexture(color); // bahan harus terkirim utuh dulu, karena setelah ini hanya lapis wajah yang berubah yang dikirim
  const delta = name => { const p = h.morph(name), b = h.pos; for (let i = 0; i < p.length; i++) p[i] -= b[i]; return p; };
  const ways = h.morphs.filter(m => m.startsWith('arah')).map(delta), mid = smoothNormals(h.pos, h.index);
  // Ekspresi disimpan sebagai selisih dari wajah rata-rata, lalu dipakai bersama oleh semua orang.
  const moods = EXPR.map(e => { const pos = delta('ekspresi_' + e), nor = smoothNormals(h.pos.map((v, i) => v + pos[i]), h.index); return { pos: new THREE.BufferAttribute(pos, 3), nor: new THREE.BufferAttribute(nor.map((v, i) => v - mid[i]), 3) }; });
  return { who: info.orang, meshes, ways, moods, color, detail: detailTexture(detail), parts: new Map(), slots: Array(SLOTS).fill(null) };
}).catch(e => { kit = null; throw e; });

// Baca satu wajah saja dari tumpukan wajah satu kerajaan.
async function paint(k, look, slot) {
  if (!strips.has(look.strip)) strips.set(look.strip, fetch(modelUrl(look.strip + '.webp')).then(r => { if (!r.ok) throw new Error(`${look.strip}: ${r.status}`); return r.blob(); }));
  const bmp = await createImageBitmap(await strips.get(look.strip), 0, look.index * PX, PX, PX, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const g = new OffscreenCanvas(PX, PX).getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0); bmp.close();
  k.color.image.data.set(g.getImageData(0, 0, PX, PX).data, slot * PX * PX * 4); k.color.addLayerUpdate(slot); k.color.needsUpdate = true;
}
// Lapis kosong, atau lapis milik potret yang paling lama tidak dilihat.
function slotFor(k) {
  const free = k.slots.indexOf(null); if (free >= 0) return free;
  const shown = new Set([...live].map(p => p.model)), idle = [...built.values()].filter(m => !shown.has(m)).sort((a, b) => a.used - b.used)[0] || [...built.values()].sort((a, b) => a.used - b.used)[0];
  built.delete(idle.id); idle.face.geometry.dispose(); for (const m of idle.mats) m.dispose(); return idle.slot;
}

const plainPart = (k, name) => {
  if (!k.parts.has(name)) {
    const m = k.meshes.get(name); if (!m) throw new Error(`potongan potret tidak ada: ${name}`);
    const g = geometry(m, m.pos, m.nor, 4); g.computeBoundingBox(); k.parts.set(name, g);
  }
  return k.parts.get(name);
};
function geometry(m, pos, nor, size) {
  const g = new THREE.BufferGeometry(); g.setIndex(new THREE.BufferAttribute(m.index, 1)); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, size, size === 4));
  g.setAttribute('uv', new THREE.BufferAttribute(m.uv, 2)); g.setAttribute('warna', new THREE.BufferAttribute(m.warna, 4, true)); g.setAttribute('rupa', new THREE.BufferAttribute(m.rupa, 4)); return g;
}
// Janggut dibuat untuk wajah rata-rata, jadi tiap titiknya digeser sejauh kulit terdekat di wajah orang ini.
function fitBeard(k, name, own) {
  const m = k.meshes.get(name), base = k.meshes.get('kepala').pos, pos = m.pos.slice();
  if (!m.near) { m.near = new Uint32Array(pos.length / 3); for (let i = 0; i < m.near.length; i++) { let best = 1e9; const y = Math.max(pos[i * 3 + 1], 1.515); for (let j = 0; j < base.length; j += 3) { const d = (base[j] - pos[i * 3]) ** 2 + (base[j + 1] - y) ** 2 + (base[j + 2] - pos[i * 3 + 2]) ** 2; if (d < best) { best = d; m.near[i] = j; } } } }
  for (let i = 0; i < m.near.length; i++) for (let a = 0; a < 3; a++) pos[i * 3 + a] += own[m.near[i] + a] - base[m.near[i] + a];
  return geometry(m, pos, m.nor, 4);
}

async function make(k, id, look, team) {
  const slot = slotFor(k), src = k.meshes.get('kepala'), own = src.pos.slice(), coef = k.who[look.key], model = { id, slot, used: 0 }; k.slots[slot] = id; built.set(id, model);
  coef.forEach((c, i) => { const w = k.ways[i]; for (let v = 0; v < own.length; v++) own[v] += c * w[v]; });
  const mat = tint => { const skin = { color: k.color, detail: k.detail, team: new THREE.Color(tint), faceFrom: slot, faces: 1, matFrom: SLOTS }, more = dress(skin, { rich: true, perSoldier: false }), m = new THREE.MeshStandardMaterial({ vertexColors: true }); m.onBeforeCompile = more; m.customProgramCacheKey = () => more.key; return m; };
  const old = Math.min(Math.max((look.face.age - 0.5) / 0.4, 0), 1), hair = new THREE.Color(0.075 + 0.5 * old, 0.055 + 0.48 * old, 0.045 + 0.45 * old), cloth = mat(team), fur = look.beard ? mat(hair) : null, g = geometry(src, own, smoothNormals(own, src.index), 3);
  g.morphAttributes.position = k.moods.map(m => m.pos); g.morphAttributes.normal = k.moods.map(m => m.nor); g.morphTargetsRelative = true;
  const head = new THREE.Group(), face = new THREE.Mesh(g, cloth), root = new THREE.Group();
  head.position.copy(NECK); head.add(face, new THREE.Mesh(plainPart(k, 'topi_' + look.hat), cloth)); if (look.beard) head.add(new THREE.Mesh(fitBeard(k, 'janggut_' + look.beard, own), fur));
  for (const c of head.children) c.position.copy(NECK).negate();
  root.add(new THREE.Mesh(plainPart(k, 'badan_' + look.body), cloth), head);
  Object.assign(model, { root, head, face, mats: fur ? [cloth, fur] : [cloth], top: Math.max(1.80, plainPart(k, 'topi_' + look.hat).boundingBox.max.y + 0.012) }); await paint(k, look, slot); return model;
}

const wave = (t, a, b) => Math.sin(t * a) * 0.6 + Math.sin(t * b + 1.7) * 0.4;
function pose(p, t) {
  const m = p.model, s = p.seed * 40, b = (t + s) % (3.2 + p.seed * 2);
  m.head.rotation.set(0.02 + 0.03 * wave(t + s, 0.5, 0.83), 0.10 + 0.20 * wave(t + s, 0.31, 0.57), 0.03 * wave(t + s, 0.41, 0.23));
  m.root.position.y = 0.0025 * Math.sin((t + s) * 1.5); m.root.rotation.y = 0.18;
  const w = m.face.morphTargetInfluences; w.fill(0); w[0] = b < 0.16 ? Math.sin(b / 0.16 * Math.PI) : 0;
  if (p.mood && EXPR.includes(p.mood)) w[EXPR.indexOf(p.mood)] = p.strength ?? 0.6;
}

function draw(p, t) {
  const { canvas } = p; pose(p, t); p.model.used = t;
  if (renderer.domElement.width !== canvas.width) renderer.setSize(canvas.width, canvas.width, false);
  const low = 1.405, { top } = p.model, far = (top - low) / 2 / Math.tan(camera.fov * Math.PI / 360), y = (top + low) / 2; // topi tinggi tetap masuk bingkai
  camera.position.set(0.09 * far, y + 0.01, far); camera.lookAt(0, y, 0);
  scene.add(p.model.root); renderer.render(scene, camera); scene.remove(p.model.root);
  const g = canvas.getContext('2d'); g.clearRect(0, 0, canvas.width, canvas.height); g.drawImage(renderer.domElement, 0, 0);
}

const visible = c => { if (!c.isConnected || !c.offsetParent) return false; const r = c.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; };
function tick() {
  const t = performance.now() / 1000;
  for (const p of live) if (!p.canvas.isConnected && (p.seen || t - p.born > 5)) live.delete(p); else p.seen ||= p.canvas.isConnected; // panelnya sudah ditutup
  if (!live.size) { clearInterval(timer); timer = 0; return; }
  if (document.hidden) return;
  // Paling banyak delapan potret per langkah; daftar panjang bergiliran supaya peta di belakangnya tetap lancar.
  const list = [...live].filter(p => built.get(p.model.id) === p.model && visible(p.canvas)), n = Math.min(BUSY, list.length);
  for (let i = 0; i < n; i++) draw(list[(turn + i) % list.length], t);
  turn = list.length ? (turn + n) % list.length : 0;
}

// Isi `canvas` dengan potret `look` (hasil faceOf di data/portraits.js, ditambah `index` di berkas wajahnya).
let queue = Promise.resolve(); // satu per satu, supaya potret yang belum sempat digambar tidak kehilangan lapisnya
export const show = (...a) => { const r = queue.then(() => put(...a)); queue = r.catch(() => {}); return r; };
async function put(canvas, look, { color, seed = 0, mood = null, strength }) {
  stage(); const k = await loadKit(); if (!k.who[look.key]) return false;
  const id = [look.key, look.hat, look.body, color].join('|'), model = built.get(id) || await make(k, id, look, color);
  const p = { canvas, born: performance.now() / 1000, seed, mood, strength, model };
  draw(p, seed * 10); // gambar pertama langsung ada, juga saat gerak dikurangi
  if (reduced.matches) return true;
  live.add(p); if (!timer) timer = setInterval(tick, 1000 / FPS);
  return true;
}
export const stats = () => ({ live: live.size, built: built.size, ...renderer?.info.memory });
