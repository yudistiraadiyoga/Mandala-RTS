// Potret 3D hidup untuk antarmuka: kepala menoleh pelan, bernapas, dan berkedip. Semua potret memakai satu renderer kecil,
// lalu hasilnya disalin ke <canvas> biasa, karena browser membatasi jumlah konteks WebGL.
// Dimuat lewat import() dari game/src/ui/portrait-ui.js, jadi game 2.5D tetap jalan tanpa bagian 3D.
import * as THREE from 'three';
import { arrayTexture, detailTexture, dress, readStrip } from './surface.js';
import { loadGlb, plainGeometry, shapeOf, smoothNormals, stripUrl } from './soldier.js';

const FACE_PX = 512, FPS = 24, NECK = new THREE.Vector3(0, 1.5, 0), EXPR = ['blink', 'shout', 'pain', 'panic', 'dead'];
let renderer, scene, camera, timer = 0;
const live = new Set(), factions = new Map(), reduced = matchMedia('(prefers-reduced-motion: reduce)');

function stage() {
  if (renderer) return;
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.35;
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(19.5, 1, 0.1, 10);
  camera.position.set(0.12, 1.62, 1.28); camera.lookAt(0, 1.612, 0);
  const key = new THREE.DirectionalLight(0xffe6c4, 3.4), rim = new THREE.DirectionalLight(0xbcd2ff, 2.2);
  key.position.set(1.1, 2.3, 2.6); rim.position.set(-1.6, 2.2, -1.4);
  scene.add(new THREE.HemisphereLight(0xdfe6f2, 0x6a5640, 1.7), key, rim);
  const sky = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer);
  sky.background = new THREE.Color(0x4a4a4c); const lamp = new THREE.Mesh(new THREE.SphereGeometry(3, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffe3b8 })); lamp.position.set(5, 7, 4); sky.add(lamp);
  scene.environment = pm.fromScene(sky, 0.04).texture; scene.environmentIntensity = 0.8; pm.dispose();
}

async function loadFaction(name) {
  const [gltf, info, faces, mats, detail] = await Promise.all([loadGlb(name + '-potret'), fetch(stripUrl(name + '-potret').replace(/webp$/, 'json')).then(r => r.json()), readStrip(stripUrl(name + '-potret'), FACE_PX), readStrip(stripUrl('bahan-warna'), 256, FACE_PX), readStrip(stripUrl('bahan-detail'), 256)]);
  const mesh = n => gltf.scene.getObjectByName(n), keys = Object.keys(info);
  return { info, keys, mesh, color: arrayTexture([faces, mats], FACE_PX, true), detail: detailTexture(detail), parts: new Map(), built: new Map() };
}

// Panel digambar ulang setiap kali ada perubahan, jadi model tiap tokoh disimpan dan dipakai bersama oleh semua kanvasnya.
function build(f, key, team) {
  const id = key + team; if (!f.built.has(id)) f.built.set(id, make(f, key, team)); return f.built.get(id);
}

function make(f, key, team) {
  const look = f.info[key], skin = { color: f.color, detail: f.detail, team: new THREE.Color(team), faceFrom: f.keys.indexOf(key), faces: f.keys.length, matFrom: f.keys.length };
  const more = dress(skin, { rich: true, perSoldier: false }), mat = new THREE.MeshStandardMaterial({ vertexColors: true }); mat.onBeforeCompile = more; mat.customProgramCacheKey = () => more.key;
  const part = name => { if (!f.parts.has(name)) f.parts.set(name, plainGeometry(f.mesh(name).geometry)); return new THREE.Mesh(f.parts.get(name), mat); };
  const src = f.mesh('kepala'), g = plainGeometry(src.geometry), index = src.geometry.index.array, own = shapeOf(src, key), base = src.geometry.attributes.position.array;
  g.setAttribute('position', new THREE.BufferAttribute(own.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(own.nor, 3));
  // Ekspresi disimpan sebagai selisih dari wajah rata-rata, lalu ditambahkan ke wajah tokoh ini.
  const morph = EXPR.map(e => { const s = shapeOf(src, 'ekspresi_' + e).pos, pos = own.pos.map((v, i) => v + s[i] - base[i]), nor = smoothNormals(pos, index); return { pos: pos.map((v, i) => v - own.pos[i]), nor: nor.map((v, i) => v - own.nor[i]) }; });
  g.morphAttributes.position = morph.map(m => new THREE.BufferAttribute(m.pos, 3)); g.morphAttributes.normal = morph.map(m => new THREE.BufferAttribute(m.nor, 3)); g.morphTargetsRelative = true;
  const head = new THREE.Group(), face = new THREE.Mesh(g, mat), root = new THREE.Group();
  head.position.copy(NECK); head.add(face); if (look.topi) head.add(part('topi_' + look.topi));
  for (const c of head.children) c.position.copy(NECK).negate();
  root.add(part('badan_' + look.badan), head);
  return { root, head, face };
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
  const { canvas } = p; pose(p, t);
  if (renderer.domElement.width !== canvas.width) renderer.setSize(canvas.width, canvas.width, false);
  scene.add(p.model.root); renderer.render(scene, camera); scene.remove(p.model.root);
  const g = canvas.getContext('2d'); g.clearRect(0, 0, canvas.width, canvas.height); g.drawImage(renderer.domElement, 0, 0);
}

function tick() {
  const t = performance.now() / 1000;
  for (const p of live) {
    if (!p.canvas.isConnected && (p.seen || t - p.born > 5)) { live.delete(p); continue; } // panelnya sudah ditutup
    p.seen ||= p.canvas.isConnected;
    if (!document.hidden && p.canvas.isConnected && p.canvas.offsetParent) draw(p, t);
  }
  if (!live.size) { clearInterval(timer); timer = 0; }
}

// Isi `canvas` dengan potret `key` dari faksi `model`. Mengembalikan false bila tokoh itu belum punya wajah.
export async function show(canvas, { model, key, color, seed = 0, mood = null, strength }) {
  stage();
  if (!factions.has(model)) factions.set(model, loadFaction(model));
  const f = await factions.get(model); if (!f.info[key]) return false;
  const p = { canvas, born: performance.now() / 1000, seed, mood, strength, model: build(f, key, color) };
  draw(p, seed * 10); // gambar pertama langsung ada, juga saat gerak dikurangi
  if (reduced.matches) return true;
  live.add(p); if (!timer) timer = setInterval(tick, 1000 / FPS);
  return true;
}
