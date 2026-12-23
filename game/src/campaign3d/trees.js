// Hutan: ratusan ribu pohon dari Rust, dikelompokkan per kotak. Tiap frame hanya kotak yang terlihat dan cukup dekat yang disalin.
import * as THREE from 'three';
import { MAP } from '../data/map.js';
import { TALL } from './land.js';

const NEAR = 150, SIZE = 80;
const HEAD_V = `
attribute vec4 rupa; attribute vec4 letak; attribute float arah;
uniform float waktu, musim, basah; uniform sampler2D kabut; uniform vec2 ukuran; uniform vec2 rentang; uniform vec3 mata; uniform float jenis;
varying vec3 vDaun;
`;
const BODY_V = `
float acak = fract(letak.x * 7.31 + letak.z * 3.17); vec2 petaUv = letak.xz / ukuran; float lihat = textureLod(kabut, petaUv, 0.0).r;
float dekat = distance(mata, letak.xyz), tumbuh = letak.w * step(0.6, lihat) * (1.0 - smoothstep(rentang.y * (0.55 + 0.4 * acak), rentang.y * (0.65 + 0.4 * acak), dekat));
float cs = cos(arah), sn = sin(arah); vec3 transformed = vec3(position.x * cs + position.z * sn, position.y, position.z * cs - position.x * sn) * tumbuh;
transformed.x += sin(waktu * (1.3 + basah) + letak.x * 0.12 + letak.z * 0.07) * position.y * position.y * 0.05 * tumbuh * (1.0 + basah * 1.6);
transformed += letak.xyz;
float kode = floor(rupa.a * 255.0 + 0.5) - 40.0, daun = clamp(kode / 32.0, 0.0, 1.0), utara = 1.0 - petaUv.y;
vec3 warnaDaun = jenis < 0.5 ? mix(vec3(0.115, 0.165, 0.045), vec3(0.16, 0.20, 0.06), acak) : jenis < 1.5 ? mix(vec3(0.13, 0.20, 0.05), vec3(0.18, 0.23, 0.07), acak) : jenis < 2.5 ? mix(vec3(0.045, 0.085, 0.045), vec3(0.07, 0.11, 0.055), acak) : mix(vec3(0.19, 0.25, 0.07), vec3(0.25, 0.29, 0.09), acak);
float gugur = jenis < 0.5 ? musim * smoothstep(0.42, 0.56, utara) : 0.0;
warnaDaun = mix(warnaDaun, mix(vec3(0.30, 0.13, 0.035), vec3(0.24, 0.19, 0.10), acak), gugur * 0.85);
float dingin = musim * smoothstep(0.66, 0.74, utara + (acak - 0.5) * 0.05) + smoothstep(mix(19.0, 13.5, musim), mix(21.5, 16.5, musim), letak.y / ${TALL.toFixed(2)});
vec3 asli = pow(rupa.rgb, vec3(2.2)); vDaun = mix(asli, asli * warnaDaun * 1.55, daun); vDaun = mix(vDaun, vec3(0.78, 0.82, 0.88), clamp(dingin, 0.0, 1.0) * daun * smoothstep(0.1, 0.7, normal.y + 0.25));
float pudar = 1.0 - smoothstep(0.72, 0.94, lihat); vDaun = mix(vDaun, vec3(dot(vDaun, vec3(0.3, 0.59, 0.11))) * vec3(0.62, 0.64, 0.70), pudar * 0.55);
`;

export class Forest extends THREE.Group {
  // `clear`: [x, y, jari-jari] tempat yang dibersihkan dari pohon (kota dan bangunan ekonomi).
  constructor({ map, memory }, shapes, uniforms, clear) {
    super(); const n = map.tree_count(), src = new Float32Array(memory.buffer, map.trees_ptr(), n * 6), starts = map.tree_blocks(); this.cols = map.tree_columns(); this.matrixAutoUpdate = false;
    // Per jenis: data berurutan per kotak, supaya satu kotak = satu salinan.
    this.kinds = [0, 1, 2, 3].map(() => ({ at: new Uint32Array(starts.length), n: 0 })); for (let i = 0; i < n; i++) this.kinds[src[i * 6 + 5]].n++;
    for (const k of this.kinds) { k.place = new Float32Array(k.n * 4); k.turn = new Float32Array(k.n); k.n = 0; }
    const open = new Map(), cell = (x, y) => Math.floor(x / 16) * 4096 + Math.floor(y / 16); for (const c of clear) for (let y = -16; y <= 16; y += 16) for (let x = -16; x <= 16; x += 16) { const k = cell(c[0] + x, c[1] + y); open.has(k) ? open.get(k).push(c) : open.set(k, [c]); }
    const bare = (x, y) => { const l = open.get(cell(x, y)); if (l) for (const [a, b, r] of l) if ((a - x) ** 2 + (b - y) ** 2 < r * r) return true; return false; };
    this.top = new Float32Array(starts.length);
    for (let b = 0; b + 1 < starts.length; b++) {
      for (const k of this.kinds) k.at[b] = k.n;
      for (let i = starts[b]; i < starts[b + 1]; i++) { const o = i * 6, k = this.kinds[src[o + 5]]; if (bare(src[o], src[o + 2])) continue; k.place.set([src[o], src[o + 1] * TALL - 0.05, src[o + 2], src[o + 3]], k.n * 4); k.turn[k.n++] = src[o + 4]; this.top[b] = Math.max(this.top[b], src[o + 1] * TALL); }
    }
    for (const k of this.kinds) k.at[starts.length - 1] = k.n;
    this.U = { ...uniforms, rentang: { value: new THREE.Vector2(NEAR, 700) } }; this.draw = [];
    for (let k = 0; k < 4; k++) for (const far of [0, 1]) {
      const shape = shapes[`pohon_${k}` + (far ? '_jauh' : '')], g = new THREE.InstancedBufferGeometry(); for (const a in shape.attributes) if (a !== 'uv') g.setAttribute(a, shape.attributes[a]); g.setIndex(shape.index);
      const room = far ? 26000 : 5000, place = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4), turn = new THREE.InstancedBufferAttribute(new Float32Array(room), 1); place.setUsage(THREE.DynamicDrawUsage); turn.setUsage(THREE.DynamicDrawUsage); g.setAttribute('letak', place); g.setAttribute('arah', turn);
      const mat = new THREE.MeshLambertMaterial({ side: k === 1 ? THREE.DoubleSide : THREE.FrontSide }), U = { ...this.U, jenis: { value: k } };
      mat.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = HEAD_V + s.vertexShader.replace('#include <begin_vertex>', BODY_V).replace('#include <defaultnormal_vertex>', 'vec3 nn = vec3(objectNormal.x * cos(arah) + objectNormal.z * sin(arah), objectNormal.y, objectNormal.z * cos(arah) - objectNormal.x * sin(arah)); vec3 transformedNormal = normalMatrix * normalize(nn + vec3(0.0, 0.35, 0.0));'); s.fragmentShader = 'varying vec3 vDaun;\n' + s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb = vDaun;'); };
      const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.matrixAutoUpdate = false; m.castShadow = !far; this.add(m); this.draw.push({ m, place, turn, room, k, far, n: 0 });
    }
    this.box = new THREE.Box3(); this.last = new THREE.Vector4(); this.shown = 0;
  }
  // Letak semua pohon di satu kotak peta, untuk bayangan di lukisan tanah.
  collect(x0, z0, x1, z1, out) {
    let n = 0; const room = out.length / 4, c1 = Math.min(this.cols - 1, Math.floor(x1 / SIZE)), r1 = Math.min(Math.ceil(MAP.h / SIZE) - 1, Math.floor(z1 / SIZE));
    for (let z = Math.max(0, Math.floor(z0 / SIZE)); z <= r1; z++) for (let x = Math.max(0, Math.floor(x0 / SIZE)); x <= c1; x++) { const b = z * this.cols + x; if (b + 1 >= this.top.length) continue; for (const k of this.kinds) for (let i = k.at[b]; i < k.at[b + 1] && n < room; i++) { const o = i * 4, px = k.place[o], pz = k.place[o + 2]; if (px < x0 || px > x1 || pz < z0 || pz > z1) continue; out[n * 4] = px; out[n * 4 + 1] = 0; out[n * 4 + 2] = pz; out[n++ * 4 + 3] = k.place[o + 3]; } }
    return n;
  }
  // `budget` jarak terjauh pohon digambar; jarak ini ikut menyusut bila komputer kewalahan.
  update(camera, frustum, reach) {
    this.U.rentang.value.y = reach; const eye = camera.position, L = this.last, key = eye.x + eye.y * 3 + eye.z * 7 + reach + camera.rotation.y * 50; if (Math.abs(L.x - key) < 0.01) return; L.x = key;
    for (const d of this.draw) d.n = 0; this.visible = reach > 0; if (!this.visible) return;
    const x0 = Math.max(0, Math.floor((eye.x - reach) / SIZE)), x1 = Math.min(this.cols - 1, Math.floor((eye.x + reach) / SIZE)), z0 = Math.max(0, Math.floor((eye.z - reach) / SIZE)), z1 = Math.min(Math.ceil(MAP.h / SIZE) - 1, Math.floor((eye.z + reach) / SIZE));
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const b = z * this.cols + x; if (b + 1 >= this.top.length) continue; this.box.min.set(x * SIZE, 0, z * SIZE); this.box.max.set((x + 1) * SIZE, this.top[b] + 3, (z + 1) * SIZE);
      const dist = this.box.distanceToPoint(eye); if (dist > reach || !frustum.intersectsBox(this.box)) continue; const far = dist > NEAR ? 1 : 0;
      for (const d of this.draw) { if (d.far !== far) continue; const K = this.kinds[d.k], a = K.at[b], e = Math.min(K.at[b + 1], a + d.room - d.n); if (e <= a) continue; d.place.array.set(K.place.subarray(a * 4, e * 4), d.n * 4); d.turn.array.set(K.turn.subarray(a, e), d.n); d.n += e - a; }
    }
    this.shown = 0;
    for (const d of this.draw) { d.m.visible = d.n > 0; d.m.geometry.instanceCount = d.n; this.shown += d.n; for (const [a, w] of [[d.place, 4], [d.turn, 1]]) { a.clearUpdateRanges(); a.addUpdateRange(0, d.n * w); a.needsUpdate = true; } }
  }
}
