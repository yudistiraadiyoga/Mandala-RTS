// Udara: hujan monsun, salju, asap, burung, serta garis di tanah (cincin penjagaan, jalur gerak, lingkar pilihan).
import * as THREE from 'three';
import { makeRng } from '../core/util.js';
import { TALL } from './land.js';

const quad = (n, attrs) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const out = {}; for (const k in attrs) { const a = out[k] = new THREE.InstancedBufferAttribute(new Float32Array(n * attrs[k]), attrs[k]); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } return [g, out]; };
const mesh = (g, vertexShader, fragmentShader, uniforms, extra = {}) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false, ...extra })); m.frustumCulled = false; m.matrixAutoUpdate = false; return m; };
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

// Hujan dan salju memakai butiran yang sama di dalam kotak di sekitar titik pandang.
export class Weather {
  constructor(U) {
    const N = 2600, [g, a] = quad(N, { benih: 4 }), rng = makeRng(9); for (let i = 0; i < N * 4; i++) a.benih.array[i] = rng(); g.instanceCount = 0; this.max = N;
    this.U = { waktu: U.waktu, pusat: { value: new THREE.Vector3() }, luas: { value: 100 }, salju: { value: 0 }, kuat: { value: 0 }, angin: U.angin };
    this.mesh = mesh(g, `attribute vec4 benih; uniform float waktu, luas, salju; uniform vec3 pusat; uniform vec2 angin; varying float vA; varying vec2 vP;
      void main() { vP = vec2(position.x, position.y - 0.5) * 2.0; float laju = mix(1.9, 0.22, salju) * (0.8 + 0.4 * benih.w), t = fract(benih.y - waktu * laju), T = 1.0 - t;
        vec3 p = vec3(benih.x, t, benih.z); p.xz = fract(p.xz - pusat.xz / luas + angin * T * 0.12 + salju * vec2(sin(waktu * 0.9 + benih.w * 40.0), cos(waktu * 0.7 + benih.w * 30.0)) * 0.02) - 0.5; p.y -= 0.12; p *= vec3(luas, luas * 0.75, luas); p += pusat;
        vec4 v = viewMatrix * vec4(p, 1.0); vec3 jatuh = normalize(mat3(viewMatrix) * vec3(-angin.x * 0.12, 1.0, -angin.y * 0.12)); float s = -v.z * 0.0011;
        v.xyz += mix(vec3(position.x * s, 0.0, 0.0) + jatuh * position.y * luas * 0.035, vec3(position.x, position.y - 0.5, 0.0) * s * (2.2 + 2.2 * benih.w), salju); vA = smoothstep(0.0, 0.1, t) * (1.0 - smoothstep(0.85, 1.0, t)); gl_Position = projectionMatrix * v; }`,
      `uniform float salju, kuat; varying float vA; varying vec2 vP; void main() { gl_FragColor = vec4(mix(vec3(0.62, 0.70, 0.76), vec3(1.0), salju), vA * kuat * mix(0.42, 0.85 * (1.0 - smoothstep(0.25, 1.0, dot(vP, vP))), salju)); ${OUT} }`, this.U);
    this.mesh.renderOrder = 60;
  }
  update(focus, dist, wet, cold) { const k = Math.max(wet, cold), near = 1 - Math.min(1, Math.max(0, (dist - 260) / 420)); this.U.pusat.value.copy(focus); this.U.luas.value = Math.min(420, dist * 0.95); this.U.salju.value = cold > wet ? 1 : 0; this.U.kuat.value = k * near; this.mesh.geometry.instanceCount = Math.floor(this.max * Math.min(1, k * 1.2)); this.mesh.visible = k * near > 0.02; }
}

// Asap dan api: kepulan bulat yang naik dari titik asalnya. puff() dipanggil tiap frame di antara begin() dan end().
export class Smoke {
  constructor(U) {
    this.max = 900; const [g, a] = quad(this.max, { asal: 4, sifat: 4 }); this.a = a; this.n = 0;
    this.mesh = mesh(g, `attribute vec4 asal; attribute vec4 sifat; uniform float waktu; uniform vec2 angin; varying vec2 vP; varying vec3 vW; varying float vA;
      void main() { float t = fract(waktu * sifat.w + sifat.x), s = asal.w * (sifat.y > 1.5 ? 1.0 - t * 0.8 : 0.35 + t * 1.3); vec3 p = asal.xyz + vec3(angin.x * t * t, t * (sifat.y > 1.5 ? 0.9 : 2.6), angin.y * t * t) * asal.w * 1.5;
        vec4 v = viewMatrix * vec4(p, 1.0); v.xy += (position.xy - vec2(0.0, 0.5)) * s * 1.7; vP = position.xy * 2.0 - vec2(0.0, 1.0); vA = (1.0 - t) * smoothstep(0.0, 0.12, t) * sifat.z;
        vW = sifat.y > 1.5 ? mix(vec3(3.2, 1.5, 0.35), vec3(1.6, 0.25, 0.04), t) : sifat.y > 0.5 ? mix(vec3(0.045, 0.04, 0.04), vec3(0.20, 0.19, 0.18), t) : vec3(0.52, 0.52, 0.52); gl_Position = projectionMatrix * v; }`,
      `varying vec2 vP; varying vec3 vW; varying float vA; void main() { float r = dot(vP, vP); if (r > 1.0) discard; gl_FragColor = vec4(vW, vA * (1.0 - r) * (1.0 - r * 0.4)); ${OUT} }`, { waktu: U.waktu, angin: U.angin });
    this.mesh.renderOrder = 50;
  }
  begin() { this.n = 0; }
  // jenis: 0 asap dapur, 1 asap hitam, 2 api
  puff(x, y, z, size, kind, count = 5, alpha = 0.6, speed = 0.16) { for (let i = 0; i < count && this.n < this.max; i++) { const o = this.n++ * 4, j = (i * 0.618 + x * 0.13) % 1, q = size * 0.22; this.a.asal.array.set([x + Math.sin(i * 2.4) * q, y, z + Math.cos(i * 2.4) * q, size], o); this.a.sifat.array.set([Math.abs(j), kind, alpha, speed * (0.85 + 0.3 * j)], o); } }
  end() { this.mesh.visible = this.n > 0; this.mesh.geometry.instanceCount = this.n; for (const k in this.a) { const a = this.a[k]; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; } }
}

// Kawanan burung berputar di sekitar titik pandang.
export class Birds {
  constructor(U) {
    const N = 27, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.35, 0, 0, -0.35, -1, 0, -0.1, 0, 0, 0.35, 1, 0, -0.1, 0, 0, -0.35], 3)); const b = new Float32Array(N * 4), rng = makeRng(31);
    for (let i = 0; i < N; i++) b.set([Math.floor(i / 9), (i % 9), rng(), rng()], i * 4); g.setAttribute('benih', new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = N;
    this.U = { waktu: U.waktu, pusat: { value: new THREE.Vector3() }, luas: { value: 100 }, kuat: { value: 1 } };
    this.mesh = mesh(g, `attribute vec4 benih; uniform float waktu, luas; uniform vec3 pusat;
      void main() { float a = waktu * (0.10 + benih.x * 0.012) + benih.x * 2.1, r = luas * (0.22 + 0.07 * benih.x); vec2 arah = vec2(-sin(a), cos(a)); float baris = floor((benih.y + 1.0) / 2.0), sisi = mod(benih.y, 2.0) * 2.0 - 1.0;
        vec3 c = pusat + vec3(cos(a) * r, luas * (0.16 + 0.02 * benih.x), sin(a) * r); vec2 kanan = vec2(arah.y, -arah.x); float s = luas * 0.0052; c.xz += (kanan * sisi * baris * 1.7 - arah * baris * 1.5 + (benih.zw - 0.5)) * s * 1.5; c.y += sin(waktu * 1.3 + benih.z * 20.0) * s * 0.6;
        float kepak = abs(position.x) * sin(waktu * 8.0 + benih.z * 6.0) * 0.55; vec3 p = c + (vec3(kanan.x, 0.0, kanan.y) * position.x + vec3(arah.x, 0.0, arah.y) * position.z + vec3(0.0, kepak, 0.0)) * s; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      `uniform float kuat; void main() { gl_FragColor = vec4(0.10, 0.09, 0.09, 0.7 * kuat); }`, this.U, { side: THREE.DoubleSide }); this.mesh.renderOrder = 55;
  }
  update(focus, dist) { this.U.pusat.value.copy(focus); this.U.luas.value = Math.min(400, dist); this.U.kuat.value = 1 - Math.min(1, Math.max(0, (dist - 330) / 200)); this.mesh.visible = this.U.kuat.value > 0.02; }
}

// Pita di tanah: cincin dan jalur. Tingginya dibaca shader dari tekstur medan, jadi pita selalu menempel di lereng.
export class Marks {
  constructor(U) {
    const seg = 72, P = [], I = []; for (let i = 0; i <= seg; i++) for (const e of [0, 1]) P.push(i / seg * 6.28319, 0, e); for (let i = 0; i < seg; i++) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); this.max = 220; this.n = 0; this.a = {}; for (const k of ['pusat', 'cat']) { this.a[k] = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4); this.a[k].setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, this.a[k]); }
    const H = `uniform sampler2D tinggi; uniform vec2 ukuran; float tanah(vec2 p) { return max(textureLod(tinggi, p / ukuran, 0.0).r, 0.0) * ${TALL.toFixed(2)}; }`, uni = { tinggi: U.tinggi, ukuran: U.ukuran, waktu: U.waktu }, opt = { depthTest: true, side: THREE.DoubleSide };
    // pusat: x, y, jari-jari, tebal; cat: warna, jenis (0 utuh, 1 putus-putus berputar, 2 penjagaan dengan isi tipis)
    this.rings = mesh(g, `${H} attribute vec4 pusat; attribute vec4 cat; varying vec4 vC; varying vec2 vU; void main() { float r = cat.a > 1.5 ? pusat.z * mix(0.55, 1.0, position.z) : pusat.z + (position.z - 0.5) * pusat.w; vec2 p = pusat.xy + vec2(cos(position.x), sin(position.x)) * r; vC = cat; vU = vec2(position.x, position.z); vec4 v = viewMatrix * vec4(p.x, tanah(p) + 0.35, p.y, 1.0); v.xyz *= 0.985; gl_Position = projectionMatrix * v; }`,
      `uniform float waktu; varying vec4 vC; varying vec2 vU; void main() { float a = 0.9; if (vC.a > 1.5) a = 0.06 + 0.30 * pow(vU.y, 3.0) + 0.55 * step(0.93, vU.y); else if (vC.a > 0.5) a = 0.95 * step(0.42, fract(vU.x * 3.8197 + waktu * 0.35)); gl_FragColor = vec4(vC.rgb, a); ${OUT} }`, uni, opt); this.rings.renderOrder = 40;
    const max = 1200, pg = new THREE.BufferGeometry(); this.pa = new THREE.BufferAttribute(new Float32Array(max * 2 * 3), 3); this.pb = new THREE.BufferAttribute(new Float32Array(max * 2 * 4), 4); pg.setAttribute('position', this.pa); pg.setAttribute('cat', this.pb); const pi = []; for (let i = 0; i + 1 < max; i++) pi.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); pg.setIndex(pi); this.pmax = max;
    this.path = mesh(pg, `${H} attribute vec4 cat; varying vec4 vC; varying float vS; void main() { vC = cat; vS = position.z; vec2 p = position.xy; vec4 v = viewMatrix * vec4(p.x, tanah(p) + 0.4, p.y, 1.0); v.xyz *= 0.98; gl_Position = projectionMatrix * v; }`,
      `uniform float waktu; varying vec4 vC; varying float vS; void main() { float f = fract(vC.a * 0.16 - waktu * 0.9), panah = step(abs(vS) * 0.45, f) * step(f, 0.55 + abs(vS) * 0.45 * 0.0 + 0.0); gl_FragColor = vec4(vC.rgb, (0.55 + 0.4 * panah) * (1.0 - smoothstep(0.75, 1.0, abs(vS)))); ${OUT} }`, uni, opt); this.path.renderOrder = 41; this.path.visible = false;
  }
  begin() { this.n = 0; }
  ring(x, y, r, width, [cr, cg, cb], kind) { if (this.n >= this.max) return; const o = this.n++ * 4; this.a.pusat.array.set([x, y, r, width], o); this.a.cat.array.set([cr, cg, cb, kind], o); }
  end() { this.rings.visible = this.n > 0; this.rings.geometry.instanceCount = this.n; for (const k in this.a) { const a = this.a[k]; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; } }
  // points: [x, y, warna]; warna berganti saat AP giliran ini habis.
  trace(points, width) {
    const n = Math.min(points.length, this.pmax); this.path.visible = n > 1; if (n < 2) return; let s = 0;
    for (let i = 0; i < n; i++) { const [x, y, c] = points[i], a = points[Math.max(0, i - 1)], b = points[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1; if (i) s += Math.hypot(x - a[0], y - a[1]); for (const e of [0, 1]) { const o = i * 2 + e, q = (e ? 1 : -1) * width / 2; this.pa.setXYZ(o, x - dy / L * q, y + dx / L * q, e ? 1 : -1); this.pb.setXYZW(o, ...c, s / width * 1.4); } }
    this.path.geometry.setDrawRange(0, (n - 1) * 6); this.pa.needsUpdate = this.pb.needsUpdate = true;
  }
}
