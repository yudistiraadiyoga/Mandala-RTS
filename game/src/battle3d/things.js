// Benda yang berdiri di medan laga: pohon, batu, rumah, istana, tembok yang bisa runtuh, dan alat kepung. Bentuknya dari peta.glb,
// diperbesar ke ukuran sebenarnya; tembok, menara, gerbang, dan alat kepung punya bentuk sendiri di fort.js. Daftar bendanya sama dengan versi 2.5D (Scene.statics), jadi letaknya cocok dengan aturan.
import * as THREE from 'three';
import { Stock, tint } from '../campaign3d/pieces.js';
import { makeRng } from '../core/util.js';
import { grain } from '../render3d/surface.js';
import { Fort } from './fort.js';
import { Woods } from './woods.js';
import { UNIT, mx, mz } from '../render3d/field.js';

const CHAR = 128, SEE = 256; // bendera `face` di Stock.put
const LEAF = { leaf: ['#5d7a32', '#6f8a3a', '#4f6b2c'], palm: ['#6f9238', '#7fa044', '#86a24c'], pine: ['#38512f', '#446036', '#30472c'], bush: ['#6b7d3c', '#7b8646', '#59702f'] };
const TREE = { leaf: ['pohon_rimbun', 8.2], palm: ['pohon_1', 8.6], pine: ['pohon_cemara', 9.6], bush: ['semak', 1.7] }, FAR = 70, BUSH = 32, SHEER = new Set(['pohon_rimbun', 'pohon_cemara']); // SHEER punya bentuk jarang untuk pohon yang sedang tembus pandang. Lebih jauh dari FAR, pohon digambar Woods; lebih jauh dari BUSH, semak memakai lembar yang lebih sedikit dan lebih lebar
export const LUSH = 0.6; // bagian lembar daun yang dipakai tajuk di dekat kamera; scene3d.js menurunkannya saat kartu grafis kewalahan
const SHADE = { leaf: 'bayang_rimbun', pine: 'bayang_cemara', palm: 'pohon_1_jauh' };

// Batu dan pohon tidak ada di peta.glb. Lapis 0 (`rupa.a` = 40) = warna biasa.
function boulder() {
  const g = new THREE.IcosahedronGeometry(1, 2), P = g.attributes.position, n = P.count, col = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 0.78 + 0.16 * Math.sin(x * 4 + y * 3) * Math.cos(z * 3.4 + x) + 0.1 * Math.sin(y * 7 + z * 5); P.setXYZ(i, x * k, Math.max(-0.2, y * k * 0.8), z * k); col.set([150, 142, 128, 40], i * 4); }
  g.setAttribute('rupa', new THREE.BufferAttribute(col, 4, true)); g.computeVertexNormals(); const idx = new Uint16Array(n); for (let i = 0; i < n; i++) idx[i] = i; g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingBox(); return g;
}
// Pohon laga: batang, inti tajuk yang padat dan gelap, lalu lembar-lembar daun kecil yang tepinya dibentuk shader (uv 1..2). Arah cahayanya
// mengikuti tajuk, bukan lembarnya. Inti digambar lebih dulu: ia menutup lembar di sisi belakang, sehingga hutan lebat tetap ringan.
function tree(seed, { cards, size, trunk, place, core = [], rough }) {
  const rng = makeRng(seed), pos = [], nor = [], uv = [], col = [], idx = [], card = [], bark = tint('#6b4f35');
  const ring = (y, r, x) => Array.from({ length: 6 }, (_, i) => [x + Math.cos(i * 1.0472) * r, y, Math.sin(i * 1.0472) * r]);
  if (trunk) { const rows = [ring(0, trunk.r * 1.5, 0), ring(trunk.h * 0.3, trunk.r, 0), ring(trunk.h, trunk.r * 0.45, trunk.lean || 0)]; for (const row of rows) row.forEach(([x, y, z], i) => { pos.push(x, y, z); nor.push(Math.cos(i * 1.0472), 0.1, Math.sin(i * 1.0472)); uv.push(0, 0); col.push(bark.r * 255, bark.g * 255, bark.b * 255, 40); }); for (let j = 0; j < 2; j++) for (let i = 0; i < 6; i++) { const a = j * 6 + i, b = j * 6 + (i + 1) % 6; idx.push(a, a + 6, b, b, a + 6, b + 6); } }
  for (const [x, y, z, r, tall = 0] of core) { // bola, atau kerucut bila `tall` diisi
    const shape = tall ? new THREE.ConeGeometry(r, tall, 7, 3) : new THREE.IcosahedronGeometry(r, rough ? 0 : 1), P = shape.attributes.position, k = pos.length / 3;
    for (let i = 0; i < P.count; i++) { const n = new THREE.Vector3(P.getX(i), P.getY(i) * (tall ? 0.3 : 1), P.getZ(i)).normalize(), g = 128 + 52 * n.y; pos.push(P.getX(i) + x, P.getY(i) + y, P.getZ(i) + z); nor.push(n.x, n.y, n.z); uv.push(-1, 0); col.push(g, g, g, 72); if (!shape.index) idx.push(k + i); }
    if (shape.index) for (const i of shape.index.array) idx.push(k + i);
  }
  for (let i = pos.length / 3; i--;) card.push(0, 0, 0, 0); // batang dan inti bukan lembar daun
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), N = new THREE.Vector3();
  for (let i = 0; i < cards; i++) {
    const { at, out, s = 1 } = place(i / cards, rng), k = pos.length / 3, w = size * s * (0.8 + rng() * 0.5); N.set(rng() - 0.5, rng() * 0.9, rng() - 0.5).addScaledVector(out, 0.7).normalize(); X.set(rng() - 0.5, rng() - 0.5, rng() - 0.5).cross(N).normalize(); Y.crossVectors(N, X);
    const dark = 0.62 + 0.38 * Math.min(1, Math.max(0, out.y * 0.5 + 0.5)) + rng() * 0.12, g = Math.min(255, 215 * dark);
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(at.x + (X.x * u + Y.x * v) * w, at.y + (X.y * u + Y.y * v) * w, at.z + (X.z * u + Y.z * v) * w); nor.push(out.x, out.y, out.z); uv.push(1.5 + u * 0.5, 1.5 + v * 0.5); col.push(g, g, g, 72); card.push(at.x, at.y, at.z, 2 + (i * 0.618034) % 1); } // giliran memakai rasio emas: yang tersisa selalu tersebar rata
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('rupa', new THREE.Uint8BufferAttribute(col, 4, true)); g.setAttribute('helai', new THREE.Float32BufferAttribute(card, 4)); g.setIndex(idx); g.computeBoundingBox(); return g;
}
const crown = (blobs, V = THREE.Vector3) => (k, rng) => { const [x, y, z, r] = blobs[Math.floor(rng() * blobs.length)], a = rng() * 6.283, h = rng() * 1.7 - 0.7, q = Math.sqrt(Math.max(0, 1 - h * h)), out = new V(Math.cos(a) * q, h, Math.sin(a) * q); return { at: new V(x, y, z).addScaledVector(out, r * (0.72 + rng() * 0.3)), out: out.add(new V(x, (y - 0.6) * 0.8, z)).normalize() }; };
const cone = (k, rng) => { const y = 0.14 + 0.86 * k, r = 0.25 * (1 - k) * (0.72 + 0.28 * ((k * 7) % 1 < 0.5 ? 1 : 0)) + 0.012, a = rng() * 6.283, out = new THREE.Vector3(Math.cos(a), 0.45, Math.sin(a)).normalize(); return { at: new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), out, s: 1.15 - 0.6 * k }; };
const CROWN = [[0, 0.72, 0, 0.27], [0.2, 0.62, 0.06, 0.2], [-0.19, 0.6, 0.1, 0.21], [0.02, 0.58, -0.21, 0.2]];
const BROAD = { size: 0.13, trunk: { r: 0.032, h: 0.66, lean: 0.03 }, place: crown(CROWN) }, PINE = { size: 0.1, trunk: { r: 0.022, h: 0.8 }, place: cone };
const SHRUB = [[0, 0.3, 0, 0.42], [0.35, 0.22, 0.1, 0.3], [-0.3, 0.2, -0.14, 0.32]];
const extra = () => ({
  batu: boulder(),
  pohon_rimbun: tree(3, { ...BROAD, cards: 72, core: CROWN.map(([x, y, z, r]) => [x, y, z, r * 0.8]) }), pohon_rimbun_tipis: tree(3, { ...BROAD, cards: 26 }),
  bayang_rimbun: tree(3, { ...BROAD, cards: 0, core: CROWN.map(([x, y, z, r]) => [x, y, z, r * 1.04]), rough: true }), bayang_cemara: tree(4, { ...PINE, cards: 0, core: [[0, 0.56, 0, 0.23, 0.9]] }), // hanya untuk bayangan
  pohon_cemara: tree(4, { ...PINE, cards: 84, core: [[0, 0.56, 0, 0.19, 0.84]] }), pohon_cemara_tipis: tree(4, { ...PINE, cards: 34 }),
  semak: tree(5, { cards: 34, size: 0.3, place: crown(SHRUB) }), semak_jauh: tree(5, { cards: 12, size: 0.48, place: crown(SHRUB) }),
});

const size = b => ({ w: b.max.x - b.min.x, h: b.max.y, d: b.max.z - b.min.z });
export class Things extends THREE.Group {
  constructor(T, statics, pieces, height, colors, fort) {
    super(); this.T = T; this.statics = statics; this.height = height; this.color = tint(colors[1]); this.style = T.culture;
    pieces.shapes.batu ||= Object.assign(pieces.shapes, extra()).batu;
    this.box = n => size(pieces.shapes[n].boundingBox); this.seen = { value: new THREE.Vector4(0, 0, 0, 0) }; const U = v => ({ rinci: { value: v }, pola: { value: grain }, lihat: this.seen });
    this.lush = { value: LUSH }; this.trees = new Stock(pieces, { ...U(2), lebat: this.lush }, { trees: true }); this.town = new Stock(pieces, U(1)); this.add(this.trees, this.town); if (T.town) this.add(this.fort = new Fort(T, fort, this.seen, height, colors)); this.matrixAutoUpdate = false;
    for (const s of [this.trees, this.town]) s.mat.shadowSide = THREE.FrontSide;
    this.land = statics.filter(s => /^(tree|rock)\|/.test(s.key)).map(s => this.root(s));
    const kinds = [...new Set(this.land.filter(o => o.shade).map(o => o.kind))].flatMap(a => LEAF[a].map((hex, hue) => ({ shape: TREE[a][0], hue, color: tint(hex) })));
    if (kinds.length) { this.woods = new Woods(pieces, kinds, U(2), this.seen, this.land.length); this.shade = new Stock(pieces, U(2), { trees: true }); this.shade.mat.shadowSide = THREE.FrontSide; this.add(this.woods, this.shade); }
  }
  // Letak dan rupa satu pohon atau batu, dihitung sekali. `s` tetap dibaca untuk `to`: di bawah 0,9 benda itu harus tembus pandang.
  root(s) {
    const x = mx(s.x), z = mz(s.y), [type, kind, v] = s.key.split('|'), seed = Math.abs(Math.sin(s.x * 12.9 + s.y * 78.2) * 43758.5) % 1, turn = seed * 6.283, o = { s, x, z, turn, kind, see: null, far: 0 };
    if (type === 'rock') { const r = +kind / UNIT; return Object.assign(o, { shape: 'batu', y: this.height(x, z) - r * 0.12, k: r, wide: r, sy: r * (0.7 + seed * 0.4), leaf: tint('#8a8377') }); }
    const [shape, tall] = TREE[kind], k = tall * (0.78 + 0.44 * seed), hue = +v % 3; return Object.assign(o, { shape, shade: SHADE[kind], sheer: SHEER.has(shape), y: this.height(x, z) - 0.1, k, wide: k, sy: k * (kind === 'bush' ? 0.8 : 1), hue, leaf: tint(LEAF[kind][hue]) });
  }
  // Pohon dan batu; dipasang ulang saat ada yang berganti tembus pandang atau kamera berpindah. Urut dari yang terdekat, supaya yang di belakang tertutup lebih dulu.
  plant(eye) {
    const L = this.land, ex = Math.round(eye.x / 6), ey = Math.round(eye.y / 6), ez = Math.round(eye.z / 6); let same = ex === this.ex && ey === this.ey && ez === this.ez;
    for (const o of L) { const see = o.s.to < 0.9; if (see !== o.see) { o.see = see; same = false; } } if (same) return; this.ex = ex; this.ey = ey; this.ez = ez;
    for (const o of L) o.far = (o.x - eye.x) ** 2 + (o.z - eye.z) ** 2; L.sort((a, b) => a.far - b.far);
    const S = this.trees, W = this.woods, B = this.shade, up = eye.y * eye.y; S.begin(); W?.begin(); B?.begin();
    for (const { shape, shade, sheer, x, y, z, turn, k, wide, sy, hue, leaf, see, far } of L) {
      if (shade) B.put(shade, x, y, z, turn, k, leaf);
      if (shade && far + up > FAR * FAR) { W.put(shape, hue, x, y, z, turn, k, see ? 0.375 : 1); continue; }
      S.put(sheer && see ? shape + '_tipis' : shape === 'semak' && far + up > BUSH * BUSH ? 'semak_jauh' : shape, x, y, z, turn, wide, leaf, see ? SEE : 0, sy);
    }
    if (W) { W.end(); B.end(); for (const n in B.sets) { const m = B.sets[n], all = m.count; m.onBeforeShadow = () => { m.count = all; }; m.onBeforeRender = () => { m.count = 0; }; } } // B hanya tampak di peta bayangan
    for (const n in S.sets) S.sets[n].castShadow = n === 'batu' || n.startsWith('semak'); // bayangan pohon selalu dari B: lembar daun yang bertumpuk di peta bayangan lebih mahal daripada pohonnya sendiri
    S.end();
  }
  // Istana dan rumah. Dipanggil saat ada rumah yang terbakar atau harus tembus pandang.
  build(houses) {
    const T = this.T; if (!T.town) return; const S = this.town, st = this.style, t = T.town, cx = mx(t.x + t.w / 2), put = (n, x, z, turn, s, sy, sz, face = 0) => S.put(n, x, this.height(x, z) - 0.15, z, turn, s, this.color, face, sy, sz); S.begin();
    { const n = 'istana_' + st, b = this.box(n), k = Math.min(25 / b.w, 15.5 / b.d); put(n, cx, mz(t.y + 54), 0, k, k * 0.92, k); }
    for (const q of T.houses) {
      const w = q.w / UNIT, d = q.h / UNIT, turn = w < d ? Math.PI / 2 : 0, long = Math.max(w, d), deep = Math.min(w, d), n = (long / deep > 1.45 ? 'rumah2_' : 'rumah_') + st, b = this.box(n), s = houses.get(q.id), high = (3.9 + (q.id % 4) * 0.35) / b.h;
      put(n, mx(q.x), mz(q.y), turn + (q.id % 2) * Math.PI, long / b.w * 1.06, high * (q.burnt ? 0.55 : 1), deep / b.d * 1.06, (q.burnt ? CHAR : 0) + (s && s.to < 0.9 ? SEE : 0));
    }
    S.end();
  }
}
