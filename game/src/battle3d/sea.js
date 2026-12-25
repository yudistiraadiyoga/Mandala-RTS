// Permukaan laut: ombak dari empat gelombang sinus (rumusnya sama di JavaScript dan di shader, supaya kapal duduk di atasnya),
// buih di sekeliling lambung dan jejak kapal. Tanpa cermin sungguhan: langit dipantulkan dari rumus, jadi satu lintasan gambar cukup.
import * as THREE from 'three';
import { grain } from '../render3d/surface.js';

// arah x, arah z, panjang gelombang, tinggi, laju
const WAVES = [[0.86, 0.5, 74, 0.42, 5.2], [-0.35, 0.94, 47, 0.26, 4.4], [0.97, -0.24, 29, 0.15, 3.6], [0.2, 0.98, 17, 0.07, 2.9]];
let rough = 1; export const setRough = v => { rough = v; };
export function wave(x, z, t) { let h = 0; for (const [a, b, l, k, v] of WAVES) h += Math.sin((a * x + b * z) * 6.28318 / l + t * v * 6.28318 / l) * k; return h * rough; }
const n = v => v.toFixed(4), SUM = `float ombak(vec2 p, float t, out vec2 lereng) { float h = 0.0, f; lereng = vec2(0.0); ${WAVES.map(([a, b, l, k, v]) => { const w = 6.28318 / l; return `f = (${n(a)} * p.x + ${n(b)} * p.y) * ${n(w)} + t * ${n(v * w)}; h += sin(f) * ${n(k)}; lereng += vec2(${n(a)}, ${n(b)}) * cos(f) * ${n(k * w)};`; }).join(' ')} lereng *= kasar; return h * kasar; }`;
const COMMON = { waktu: { value: 0 }, kasar: { value: 1 }, butir: { value: grain }, langit: { value: new THREE.Color() }, surya: { value: new THREE.Vector3() }, terang: { value: 1 }, jauh: { value: new THREE.Vector2(300, 1500) } };

export class Sea extends THREE.Group {
  constructor(rain, sky, sun) {
    super(); this.matrixAutoUpdate = false; setRough(rain ? 1.7 : 1); this.U = { ...COMMON, waktu: { value: 0 }, kasar: { value: rain ? 1.7 : 1 }, langit: { value: new THREE.Color(sky) }, surya: { value: sun.clone().normalize() }, terang: { value: rain ? 0.55 : 1 }, jauh: { value: new THREE.Vector2(300, 1500) }, pusat: { value: new THREE.Vector3(0, 0, 1) } };
    // Jaring yang rapat di dekat titik pandang dan renggang di kejauhan.
    const N = 150, g = new THREE.BufferGeometry(), pos = new Float32Array((N + 1) ** 2 * 3), idx = []; let o = 0; const bend = u => Math.sign(u) * (Math.abs(u) * 0.22 + Math.abs(u) ** 4 * 0.78); for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { pos[o++] = bend(i / N * 2 - 1); pos[o++] = 0; pos[o++] = bend(j / N * 2 - 1); if (i < N && j < N) { const a = j * (N + 1) + i; idx.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2); } }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); const mesh = this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.U, vertexShader: /* glsl */`
      uniform float waktu, kasar; uniform vec3 pusat; varying vec3 vP; ${SUM}
      void main() { vec2 p = pusat.xy + position.xz * pusat.z, l; float pudar = 1.0 - smoothstep(260.0, 700.0, distance(p, pusat.xy)); vP = vec3(p.x, ombak(p, waktu, l) * pudar, p.y); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`, fragmentShader: /* glsl */`
      uniform float waktu, kasar, terang; uniform sampler2D butir; uniform vec3 langit, surya; uniform vec2 jauh; varying vec3 vP; ${SUM}
      void main() {
        vec2 l; float h = ombak(vP.xz, waktu, l), d = distance(vP, cameraPosition); vec3 mata = (cameraPosition - vP) / d;
        vec2 a = texture2D(butir, vP.xz * 0.031 + waktu * vec2(0.011, 0.007)).rg, b = texture2D(butir, vP.zx * 0.083 - waktu * vec2(0.013, 0.021)).rg; float riak = 1.0 / (1.0 + d * 0.006);
        float e = 0.012; vec2 r = vec2(texture2D(butir, vP.xz * 0.083 + vec2(e, 0.0) + waktu * 0.016).r - b.x, texture2D(butir, vP.xz * 0.031 + vec2(0.0, e) + waktu * 0.012).r - a.x) * 0.17 * riak;
        float halus = 1.0 / (1.0 + d * d * 0.0006); r += (vec2(texture2D(butir, vP.xz * 0.43 + waktu * vec2(0.05, 0.03)).r, texture2D(butir, vP.zx * 0.37 - waktu * vec2(0.04, 0.06)).r) - 0.5) * 0.26 * halus; vec3 n = normalize(vec3(-l.x - r.x, 1.0, -l.y - r.y)); float hadap = max(dot(n, mata), 0.0), pantul = 0.03 + 0.70 * pow(1.0 - hadap, 4.0);
        vec3 dalam = mix(vec3(0.010, 0.060, 0.082), vec3(0.030, 0.150, 0.160), clamp(0.45 + h * 0.42, 0.0, 1.0)) * (0.55 + 0.5 * terang), atas = mix(langit, langit * vec3(0.52, 0.68, 0.86), clamp(reflect(-mata, n).y * 1.4, 0.0, 1.0));
        vec3 c = mix(dalam, atas, pantul); vec3 s = reflect(-surya, n); c += vec3(1.0, 0.86, 0.62) * terang * (pow(max(dot(s, mata), 0.0), 220.0) * 0.9 + pow(max(dot(s, mata), 0.0), 24.0) * 0.07);
        float buih = smoothstep(0.62, 0.95, h / (0.9 * kasar) + (a.x - 0.5) * 0.9) * smoothstep(0.50, 0.80, b.x) * smoothstep(0.30, 0.75, texture2D(butir, vP.xz * 0.27 + waktu * 0.01).r) * (0.10 + 0.90 * step(1.2, kasar)); c = mix(c, vec3(0.74, 0.82, 0.83) * (0.4 + 0.6 * terang), buih * 0.8 * riak);
        c = mix(c, langit, smoothstep(jauh.x, jauh.y, d)); gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; this.add(mesh); this.wash();
  }
  // Satu lembar buih tiap kapal: riak di tepi lambung, gelombang haluan, dan jejak di buritan. Dihitung di ruang kapal.
  wash() {
    const g = new THREE.InstancedBufferGeometry(), p = new THREE.PlaneGeometry(2, 2, 6, 18); g.setIndex(p.index); g.setAttribute('position', p.attributes.position); const room = 64; this.at = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4); this.rupa = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4); for (const [k, a] of [['tempat', this.at], ['rupa', this.rupa]]) { a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); }
    const m = this.foam = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.U, side: THREE.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40, vertexShader: /* glsl */`
      attribute vec4 tempat, rupa; uniform float waktu, kasar; varying vec2 vQ; varying vec4 vR; varying vec3 vP; varying float vUjung; ${SUM}
      void main() { // tempat: x, z, arah, belokan; rupa: setengah panjang, setengah lebar, laju, tebal
        float jejak = 1.0 + min(rupa.z, 9.0) * 0.42; vec2 q = vec2(position.x * rupa.y * 3.4, position.y > 0.0 ? position.y * rupa.x * 1.25 : position.y * rupa.x * (1.2 + jejak)); vQ = q; vR = rupa; vUjung = rupa.x * (1.2 + jejak); float lurus = min(0.0, q.y + rupa.x * 0.4); q.x += tempat.w * lurus * lurus;
        float c = cos(tempat.z), s = sin(tempat.z); vec2 w = tempat.xy + vec2(c * q.x + s * q.y, -s * q.x + c * q.y), l; vP = vec3(w.x, ombak(w, waktu, l) + 0.10, w.y); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`, fragmentShader: /* glsl */`
      uniform float waktu, terang; uniform sampler2D butir; uniform vec3 langit; uniform vec2 jauh; varying vec2 vQ; varying vec4 vR; varying vec3 vP; varying float vUjung;
      void main() {
        float L = vR.x, B = vR.y, v = clamp(vR.z / 6.0, 0.0, 1.4), t = clamp(vQ.y / L, -1.0, 1.0), tepi = B * sqrt(max(0.0, 1.0 - abs(t) * abs(t) * abs(t))), d = abs(vQ.x) - tepi; if (abs(vQ.y) > L) d = length(vec2(max(abs(vQ.x) - B * 0.2, 0.0), abs(vQ.y) - L));
        float serat = texture2D(butir, vP.xz * 0.11 + waktu * 0.02).r * 0.6 + texture2D(butir, vP.xz * 0.31 - waktu * 0.03).r * 0.4;
        float lambung = exp(-max(d, 0.0) * 1.1) * (0.35 + 0.65 * v) * smoothstep(-1.6, 0.0, d); // tepi lambung
        float maju = L - vQ.y, sayap = abs(vQ.x) - B * 0.4 - maju * 0.30; float haluan = exp(-sayap * sayap * 0.55) * exp(-max(maju, 0.0) / (L * 1.1)) * step(0.0, maju) * v; // gelombang haluan
        float ekor = -vQ.y - L * 0.8, jejak = ekor > 0.0 ? exp(-pow(vQ.x / (B * (0.7 + ekor * 0.02)), 2.0) * 1.6) * exp(-ekor / (6.0 + vR.z * 7.0)) * v * (1.0 - smoothstep(0.55, 1.0, -vQ.y / vUjung)) : 0.0; // pudar sebelum lembarnya habis
        float a = clamp((lambung * 1.0 + haluan * 1.1 + jejak * 1.15) * smoothstep(0.24, 0.72, serat + 0.18 * (lambung + jejak)), 0.0, 0.85) * vR.w; float bayang = exp(-max(d, 0.0) * 0.42) * 0.42 * vR.w; float j = distance(vP, cameraPosition), pudar = 1.0 - smoothstep(jauh.x, jauh.y, j);
        vec3 c = mix(vec3(0.004, 0.022, 0.030), vec3(0.72, 0.81, 0.83) * (0.4 + 0.6 * terang), a / max(a + bayang * (1.0 - a), 0.001)); gl_FragColor = vec4(c, (a + bayang * (1.0 - a)) * pudar); if (gl_FragColor.a < 0.01) discard;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = 5; this.add(m);
  }
  update(t, focus, span, fog, ships, plant) {
    const U = this.U; U.waktu.value = t; const cell = Math.max(1, span / 200); U.pusat.value.set(Math.round(focus.x / cell) * cell, Math.round(focus.z / cell) * cell, span); U.jauh.value.set(fog.near, fog.far); let n = 0;
    for (const s of ships) { if (s.state === 'gone' || n >= 64) continue; const a = s.state === 'sunk' ? Math.max(0, 1 - s.sinkT / 40) : 1; if (a <= 0) continue; this.at.array.set([s.rx - plant.x, s.ry - plant.z, Math.PI / 2 - s.ra, 0], n * 4); this.rupa.array.set([s.ship.len / 2 * 0.95, s.ship.beam / 2, s.state === 'sunk' ? 4 * a : Math.max(0, s.v), a], n * 4); n++; }
    this.foam.geometry.instanceCount = n; this.at.needsUpdate = this.rupa.needsUpdate = true;
  }
  dispose() { for (const m of [this.mesh, this.foam]) { m.geometry.dispose(); m.material.dispose(); } }
}
