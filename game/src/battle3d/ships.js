// Kapal, layar, dayung, panji, dan awaknya di pertempuran laut 3D. Bentuknya dari kapal.glb (tools/blender/ship_gen.py), awaknya dari
// miniatur peta.glb. Hanya membaca NavalSim: letak dan oleng tiap kapal mengikuti ombak yang sama dengan permukaan air (sea.js).
import * as THREE from 'three';
import { Stock, FACE_ROW, tint } from '../campaign3d/pieces.js';
import { hashStr } from '../core/util.js';
import { Walls } from './fort.js';
import { wave } from './sea.js';

const A = new THREE.Matrix4(), B = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(1, 1, 1), ONE = new THREE.Vector3(1, 1, 1);
const FAR = 190, MEN_NEAR = 75, MEN_FAR = 330, CROWD = 150; // meter: kapal ringan, awak rinci, awak sederhana; awak rinci paling banyak per frame
const frac = v => v - Math.floor(v), mix = (a, b, k) => a + (b - a) * k;
export const PLANT = { x: 750, z: 550 }; // titik (0, 0) tampilan ada di tengah perairan

export class Ships extends THREE.Group {
  constructor(sim, kit, colors, pieces, uniforms) {
    super(); this.sim = sim; this.info = kit.info.kapal; this.hulls = new Walls(kit, { value: new THREE.Vector4(0, 0, 0, 0) }, true); this.men = new Stock(pieces, uniforms); this.cloth = new Walls(kit, { value: new THREE.Vector4(0, 0, 0, 0) }, true); this.tints = colors.map(tint); this.white = { r: 1, g: 1, b: 1 };
    this.add(this.hulls, this.cloth, this.men); this.matrixAutoUpdate = false; this.pose = new Map(); for (const s of sim.ships) this.pose.set(s, { roll: 0, pitch: 0, fill: 1, yaw: 0, row: Math.random() * 6, spots: this.spots(s), m: new THREE.Matrix4(), y: 0 });
  }
  // Tempat berdiri tiap awak di geladak: [melintang, letak memanjang, tinggi, setengah lebar, arah, irama].
  spots(s) {
    const D = this.info[s.key].geladak, up = this.info[s.key].rumah || [], n = Math.min(s.rig === 'dayung' ? 26 : s.ship.len > 40 ? 40 : 30, Math.max(16, Math.round(s.startMen / 3))), out = [], seed = hashStr(s.key + s.id) % 997;
    for (let i = 0; i < n; i++) { const r1 = frac(seed * 0.137 + i * 0.618034), r2 = frac(seed * 0.71 + i * 0.7548777), f = 0.06 + r1 * 0.88, k = f * (D.length - 1), j = Math.min(D.length - 2, Math.floor(k)), u = k - j, z = mix(D[j][0], D[j + 1][0], u), y = mix(D[j][1], D[j + 1][1], u), w = mix(D[j][2], D[j + 1][2], u), edge = i % 3 ? (r2 < 0.5 ? -1 : 1) * (0.62 + 0.24 * frac(r2 * 7.3)) : (r2 - 0.5) * 0.9; const on = up.filter(h => Math.abs(z - h[0]) < h[1] - 0.3 && (h[3] >= 0 ? Math.abs(edge) * w < h[2] + 0.5 : Math.abs(edge) * w < h[2] + 0.3)).sort((a, b) => b[3] - a[3])[0];
      // Di atas geladak tempur, atau di samping rumah beratap.
      const side = edge < 0 ? -1 : 1, x = !on ? edge * w : on[3] >= 0 ? edge * Math.max(0.3, on[2] - 0.3) : side * Math.min(w * 0.92, on[2] + 0.45); out.push([x, z, on?.[3] >= 0 ? on[3] : y, w, side * Math.PI / 2 + (r1 - 0.5), r2 * 6.28]); } return out;
  }
  update(dt, sdt, t, eye) {
    const S0 = this.sim, H = this.hulls, C = this.cloth, N = this.men, W = S0.wind; let near = 0; H.begin(); C.begin(); N.begin();
    for (const s of S0.ships) {
      const p = this.pose.get(s), I = this.info[s.key]; if (s.state === 'gone' || s.state === 'sunk' && s.sinkT > 55) { p.gone = true; continue; }
      const x = s.rx - PLANT.x, z = s.ry - PLANT.z, yaw = Math.PI / 2 - s.ra, c = Math.sin(yaw), q = Math.cos(yaw), L = s.half, R = s.rad, k = 1 - Math.exp(-dt * 3), y0 = wave(x, z, t), yf = wave(x + c * L, z + q * L, t), yb = wave(x - c * L, z - q * L, t), yl = wave(x + q * R, z - c * R, t), yr = wave(x - q * R, z + c * R, t), heavy = Math.min(1, 24 / s.ship.len);
      const push = s.rig === 'layar' ? Math.sin(W.a - s.ra) * W.v * 0.07 * s.sail : 0, sink = s.state === 'sunk' ? s.sinkT : 0; p.pitch += (Math.atan2(yb - yf, L * 2) * 0.8 * heavy - p.pitch) * k; p.roll += (Math.atan2(yl - yr, R * 2) * 0.45 * heavy + push - p.roll) * k; p.y = mix(y0, (yf + yb) / 2, 0.6) * 0.8;
      E.set(p.pitch + sink * 0.011 * (s.id % 2 ? 1 : -1), yaw, p.roll + Math.min(1.1, sink * 0.028) * (s.id % 3 ? 1 : -1), 'YXZ'); Q.setFromEuler(E); P.set(x, p.y - sink * 0.02 * s.ship.high - (sink * 0.052) ** 2 * 4, z); p.m.compose(P, Q, ONE);
      const d = Math.hypot(x - eye.x, eye.y, z - eye.z), far = d > FAR ? '_jauh' : '', col = this.tints[s.state === 'taken' ? s.by : s.side], burnt = s.fire > 0.75 ? 128 : 0; H.set('kapal_' + s.key + far, p.m, col, burnt);
      // Layar diputar supaya menangkap angin, dan mengempis bila angin datang dari depan.
      const rel = Math.atan2(Math.sin(W.a - s.ra), Math.cos(W.a - s.ra)), head = Math.cos(rel), trim = -Math.max(-1.05, Math.min(1.05, rel * 0.5)), want = s.state === 'sunk' ? 0.25 : Math.max(0.12, 0.45 + 0.55 * head + 0.35 * Math.abs(Math.sin(rel))) * (0.4 + 0.6 * s.trim); p.fill += (want - p.fill) * k; p.yaw += (trim - p.yaw) * k;
      I.tiang.forEach((T, i) => { const sq = -Math.PI / 2 + p.yaw, up = 0.45 + 0.55 * Math.max(s.sail, 0.2); if (s.sail > 0.12 || i) { A.makeRotationY(sq); A.scale(P.set(Math.max(0.1, p.fill) * (1 + 0.05 * Math.sin(t * 3 + s.id + i)), up, 1)); A.setPosition(T[0], T[1], T[2]); B.multiplyMatrices(p.m, A); C.set(`layar${i}_${s.key}${far}`, B, col, burnt || (s.sail < 0.3 ? 128 : 0)); }
        if (d < 420) { A.makeRotationY(Math.PI / 2 - W.a - yaw + Math.sin(t * 2.4 + s.id + i) * 0.16); A.setPosition(T[0], T[1] + T[3] - 0.3, T[2]); B.multiplyMatrices(p.m, A); C.set('panji', B, col); } });
      // Dayung: maju di air, balik di udara; berhenti saat kapal terkait.
      if (I.dayung.length && d < 300 && s.state !== 'taken') { const live = S0.alive(s) && !s.holds, v = live ? Math.min(1, Math.abs(s.v) / 3) : 0; p.row += sdt * (s.run ? 4.4 : 2.7) * (s.v < 0 ? -1 : 1) * v; const sw = Math.cos(p.row) * 0.42 * v, lift = Math.max(0, Math.sin(p.row)) * 0.22 * v; for (const o of I.dayung) for (const side of [1, -1]) { E.set(0, side > 0 ? sw : Math.PI - sw, lift, 'YXZ'); Q.setFromEuler(E); A.compose(P.set(o[0] * side, o[1], o[2]), Q, ONE); B.multiplyMatrices(p.m, A); H.set('dayung', B, this.white); } }
      if (d < MEN_FAR && sink < 14) near = this.crew(s, p, d, t, near, col);
    }
    H.end(); C.end(); N.end();
  }
  crew(s, p, d, t, near, col) {
    const rich = d < MEN_NEAR && near < CROWD, kind = 'pasukan_' + (this.men.shapes['pasukan_' + s.def.culture] ? s.def.culture : 'nusantara'), row = (FACE_ROW[s.def.culture] || 0) + s.id % 4, n = Math.ceil(p.spots.length * s.men / s.startMen), link = s.holds ? this.sim.links.find(l => l.a === s || l.b === s) : null; let to = 0;
    if (link) { const o = link.a === s ? link.b : link.a; to = Math.sign(-(o.rx - s.rx) * Math.sin(s.ra) + (o.ry - s.ry) * Math.cos(s.ra)) || 1; to = -to; } // sisi kapal lawan
    for (let i = 0; i < n; i++) {
      const q = p.spots[i]; let x = q[0], z = q[1], y = q[2], turn = q[4], hop = 0; if (link && i % 4) { const beat = Math.sin(t * (3 + (i % 5) * 0.4) + q[5]); x = to * q[3] * (0.72 + 0.34 * frac(q[5]) + 0.10 * beat); z = q[1] * 0.75; turn = to * Math.PI / 2; hop = Math.max(0, beat) * 0.18; }
      E.set(0, turn, 0); Q.setFromEuler(E); A.compose(P.set(x, y + hop, z), Q, S.setScalar(0.98)); B.multiplyMatrices(p.m, A); if (rich) { this.men.set(kind, B, col, row); near++; } else this.hulls.set('awak', B, col);
    }
    return near;
  }
  // Titik di kapal s dalam dunia: x ke kiri, y ke atas, z ke haluan.
  point(s, x, y, z, out = new THREE.Vector3()) { return out.set(x, y, z).applyMatrix4(this.pose.get(s).m); }
}
