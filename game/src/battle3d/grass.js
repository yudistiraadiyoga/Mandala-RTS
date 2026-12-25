// Rumput di sekitar kamera: rumpun kecil yang mengulang di petak 44 m dan mengikuti titik pandang. Letak, tinggi tanah, dan warnanya
// dihitung di GPU dari peta tinggi dan lukisan tanah, jadi CPU tidak bekerja apa-apa.
import * as THREE from 'three';
import { makeRng } from '../core/util.js';
import { FIELD_D, FIELD_W } from '../render3d/field.js';

const WIDE = 44, BLADES = 6;
const RICH = { stepa: 4200, gurun: 500, dataran: 4200, sawah: 3600, bukit: 3800, hutan: 4200, rawa: 4200, gunung: 1800 };

export class Grass extends THREE.Mesh {
  constructor(T, grid, map, mean) {
    const n = RICH[T.type] ?? 3000, rng = makeRng(31), tall = T.type === 'stepa' ? 1.5 : 1, pos = [], sway = [], at = new Float32Array(n * 4);
    for (let i = 0; i < BLADES; i++) { const a = i / BLADES * 6.283 + rng(), x = Math.cos(a) * 0.05 * (0.4 + rng()), z = Math.sin(a) * 0.05 * (0.4 + rng()), w = 0.011 + rng() * 0.006, h = (0.13 + rng() * 0.15) * tall, lean = 0.05 + rng() * 0.09; pos.push(x - Math.sin(a) * w, 0, z + Math.cos(a) * w, x + Math.sin(a) * w, 0, z - Math.cos(a) * w, x + Math.cos(a) * lean, h, z + Math.sin(a) * lean); sway.push(0, 0, 1); }
    for (let i = 0; i < n; i++) at.set([rng() * WIDE, rng() * WIDE, 0.7 + rng() * 0.8, rng() * 6.283], i * 4);
    const g = new THREE.InstancedBufferGeometry(); g.instanceCount = n; g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('ujung', new THREE.Float32BufferAttribute(sway, 1)); g.setAttribute('letak', new THREE.InstancedBufferAttribute(at, 4));
    const high = new THREE.DataTexture(grid.h, grid.cols, grid.rows, THREE.RedFormat, THREE.FloatType); high.needsUpdate = true;
    super(g, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { tinggi: { value: high }, petak: { value: new THREE.Vector3(grid.x0, grid.z0, grid.cell) }, lukisan: { value: map }, rata: { value: mean }, pusat: { value: new THREE.Vector2() }, waktu: { value: 0 }, cahaya: { value: 1 }, fogColor: { value: new THREE.Color() }, fogNear: { value: 100 }, fogFar: { value: 500 } },
      vertexShader: /* glsl */`
        attribute float ujung; attribute vec4 letak; uniform highp sampler2D tinggi; uniform sampler2D lukisan; uniform vec3 petak; uniform vec2 pusat; uniform float waktu; varying vec3 vWarna; varying float vJauh;
        float h(ivec2 p) { return texelFetch(tinggi, clamp(p, ivec2(0), textureSize(tinggi, 0) - 1), 0).r; }
        void main() {
          vec2 p = pusat + mod(letak.xy - pusat, ${WIDE.toFixed(1)}) - ${(WIDE / 2).toFixed(1)}; float jauh = distance(p, pusat) / ${(WIDE / 2).toFixed(1)};
          vec2 uvs = vec2(p.x / ${FIELD_W.toFixed(3)} + 0.5, p.y / ${FIELD_D.toFixed(3)} + 0.5); vec3 c = textureLod(lukisan, uvs, 1.0).rgb;
          float subur = 1.0 - smoothstep(0.02, 0.09, c.r - c.g), ukur = letak.z * (1.0 - smoothstep(0.7, 1.0, jauh)) * subur * smoothstep(0.7, 2.2, distance(p, cameraPosition.xz)); // rumpun tepat di depan kamera menciut, tidak menutupi layar
          vec2 q = (p - petak.xy) / petak.z; ivec2 i = ivec2(floor(q)); vec2 f = fract(q); float y = f.x + f.y < 1.0 ? h(i) + (h(i + ivec2(1, 0)) - h(i)) * f.x + (h(i + ivec2(0, 1)) - h(i)) * f.y : h(i + 1) + (h(i + ivec2(0, 1)) - h(i + 1)) * (1.0 - f.x) + (h(i + ivec2(1, 0)) - h(i + 1)) * (1.0 - f.y);
          if (ukur < 0.05 || y < -0.12 || max(abs(uvs.x - 0.5), abs(uvs.y - 0.5)) > 0.5) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
          float a = letak.w, k = cos(a), s = sin(a); vec3 v = vec3(position.x * k - position.z * s, position.y, position.x * s + position.z * k) * ukur; v.x += ujung * (0.03 + 0.02 * sin(waktu * 1.9 + p.x * 0.7 + p.y * 0.4)) * ukur;
          vWarna = c * mix(0.34, 0.95, ujung) * (0.75 + 0.4 * fract(a * 3.1)) * mix(vec3(1.0), vec3(0.92, 1.06, 0.72), 0.7); vec4 w = viewMatrix * vec4(p.x + v.x, y + v.y - 0.01, p.y + v.z, 1.0); vJauh = -w.z; gl_Position = projectionMatrix * w;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 fogColor; uniform float fogNear, fogFar, cahaya; varying vec3 vWarna; varying float vJauh;
        void main() { gl_FragColor = vec4(mix(vWarna * cahaya, fogColor, smoothstep(fogNear, fogFar, vJauh)), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }));
    this.all = n; this.frustumCulled = false; this.matrixAutoUpdate = false; this.renderOrder = 9;
  }
  // `d` = jarak pandang; dari jauh rumput tidak terbaca, jadi rumpunnya berkurang mulai 18 m (letaknya acak, sehingga berkurang rata) dan habis di 60 m.
  update(focus, d, time, light, fog) { this.visible = d < 60; this.geometry.instanceCount = Math.ceil(this.all * Math.min(1, 1 - 0.65 * (d - 18) / 42)); const U = this.material.uniforms; U.pusat.value.set(focus.x, focus.z); U.waktu.value = time; U.cahaya.value = light; U.fogColor.value.copy(fog.color); U.fogNear.value = fog.near; U.fogFar.value = fog.far; }
}
