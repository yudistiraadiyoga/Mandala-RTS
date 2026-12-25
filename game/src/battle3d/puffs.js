// Asap mesiu, debu, jelaga, api, dan kilatan. Gerak dan pudarnya dihitung di GPU, jadi CPU hanya menulis saat kepulan lahir.
import * as THREE from 'three';
import { grain } from '../render3d/surface.js';

const ROOM = 1600;
export const DUST = 0, SMOKE = 1, SOOT = 2, FIRE = 3, FLASH = 4, MUD = 5, SPRAY = 6;

export class Puffs extends THREE.Mesh {
  constructor() {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const attrs = ['lahir', 'gerak', 'rupa'].map(n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }); attrs[0].array.fill(-999);
    super(g, new THREE.ShaderMaterial({
      uniforms: { now: { value: 0 }, wind: { value: new THREE.Vector2() }, butir: { value: grain }, fogColor: { value: new THREE.Color() }, fogNear: { value: 100 }, fogFar: { value: 500 } }, transparent: true, depthWrite: false,
      vertexShader: /* glsl */`
        attribute vec4 lahir; // tempat, waktu
        attribute vec4 gerak; // kecepatan, umur
        attribute vec4 rupa;  // jenis, ukuran awal, ukuran akhir, tebal
        uniform float now; uniform vec2 wind; varying vec2 vQ; varying float vK, vUmur, vTebal, vAcak, vJauh;
        void main() {
          float t = now - lahir.w, k = t / gerak.w; vQ = position.xy; vK = rupa.x; vUmur = k; vTebal = rupa.w; vAcak = fract(lahir.x * 3.71 + lahir.z * 1.93 + lahir.w);
          if (t < 0.0 || k > 1.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
          vec3 p = lahir.xyz + gerak.xyz * (1.0 - exp(-2.2 * t)) / 2.2; float ringan = rupa.x == 3.0 ? 0.25 : 1.0; p.xz += wind * t * 0.35 * ringan; p.y += t * (rupa.x == 0.0 || rupa.x == 5.0 ? 0.12 : rupa.x == 3.0 ? 1.9 : 0.55);
          if (rupa.x > 5.5) p.y = max(p.y - t * 0.55 - 4.4 * t * t, 0.1); float s = mix(rupa.y, rupa.z, sqrt(k)); vec4 v = viewMatrix * vec4(p, 1.0); float a = vAcak * 6.28; v.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * s; vJauh = -v.z;
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D butir; uniform vec3 fogColor; uniform float fogNear, fogFar; varying vec2 vQ; varying float vK, vUmur, vTebal, vAcak, vJauh;
        void main() {
          float d = dot(vQ, vQ); if (d > 1.0) discard; float serat = texture2D(butir, vQ * 0.23 + vec2(vAcak, vAcak * 1.7 + vUmur * 0.12)).r, a = smoothstep(0.0, 0.55, (1.0 - d) * (0.45 + 0.9 * serat) - 0.12 - 0.25 * vUmur) * vTebal * (1.0 - vUmur) * smoothstep(0.0, 0.06, vUmur + 0.02);
          float terang = 0.72 + 0.4 * (0.5 + 0.5 * vQ.y) * (0.6 + 0.6 * serat); vec3 c;
          if (vK < 0.5) c = vec3(0.50, 0.40, 0.27) * terang; else if (vK < 1.5) c = vec3(0.70, 0.69, 0.66) * terang; else if (vK < 2.5) c = mix(vec3(0.05, 0.045, 0.04), vec3(0.22, 0.21, 0.20), vUmur) * terang;
          else if (vK < 3.5) { float n = clamp((1.0 - d) * 1.2 - vUmur * 0.7 + (serat - 0.5) * 0.6, 0.0, 1.0); c = mix(vec3(0.9, 0.12, 0.01), vec3(3.4, 1.9, 0.6), n); }
          else if (vK < 4.5) c = vec3(5.0, 3.4, 1.4); else if (vK > 5.5) c = vec3(0.80, 0.88, 0.90) * terang; else c = vec3(0.20, 0.16, 0.10) * terang;
          if (vK < 2.5 || vK > 4.5) c = mix(c, fogColor, smoothstep(fogNear, fogFar, vJauh));
          gl_FragColor = vec4(c, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }));
    this.attrs = attrs; this.at = 0; this.now = 0; this.last = -9; this.frustumCulled = false; this.renderOrder = 30; this.matrixAutoUpdate = false;
  }
  // `wait` detik sebelum muncul.
  add1(kind, x, y, z, { r = 1, to = r * 2.5, life = 2, a = 0.6, v = [0, 0, 0], wait = 0 } = {}) {
    const o = this.at * 4, [L, G, R] = this.attrs; L.array.set([x, y, z, this.now + wait], o); G.array.set([v[0], v[1], v[2], life], o); R.array.set([kind, r, to, a], o);
    for (const q of this.attrs) { q.addUpdateRange(o, 4); q.needsUpdate = true; }
    this.at = (this.at + 1) % ROOM; this.last = Math.max(this.last, this.now + wait + life);
  }
  tick(dt, fog) {
    this.now += dt; const U = this.material.uniforms; U.now.value = this.now; U.fogColor.value.copy(fog.color); U.fogNear.value = fog.near; U.fogFar.value = fog.far; this.visible = this.last > this.now;
  }
}
