// Benteng dan alat kepung skala medan laga, buatan tools/blender/siege_gen.py: benteng.glb dan dua tekstur berlapisnya. Dimuat hanya bila
// medannya punya kota. Bentuk dan kerusakannya mengikuti T.parts milik aturan; berkas ini hanya menggambar.
import * as THREE from 'three';
import { CELAH_F, Stock, tint } from '../campaign3d/pieces.js';
import { parseGlb, readFile, modelUrl } from '../render3d/kit.js';
import { arrayTexture, grain, readStrip } from '../render3d/surface.js';
import { UNIT, mx, mz, yawOf } from '../render3d/field.js';

const THICK = 2.7, WALL = 4, GATE = 16, TOWER = 6; // ukuran asli bentuknya, sama dengan siege_gen.py
const FAR = 75, STEP = 8; // meter: mulai memakai bentuk ringan, dan jarak kamera berpindah sebelum pilihannya dihitung ulang
// Seberapa rusak satu bagian benteng: 0 utuh, 1 retak (pada gerbang: daun pintunya pecah), 2 rusak berat.
export const wear = p => p.hp < p.max * 0.35 ? 2 : p.hp < p.max * 0.7 ? 1 : 0;

let ready = null, skin = null;
export const loadFort = () => ready ||= Promise.all([loadShapes('benteng.glb'), loadStone()]).then(([k, s]) => ({ shapes: k.shapes, ...s })).catch(e => { ready = null; throw e; });
// Bentuk dari satu berkas .glb, dan tekstur bahannya. Kapal (ships.js) memakai bahan yang sama.
export async function loadShapes(file) {
  const { info, meshes } = parseGlb(await readFile(file)), shapes = {};
  for (const [name, m] of meshes) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.nor, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(m.uv, 2));
    g.setAttribute('warna', new THREE.BufferAttribute(m.warna, 4, true)); g.setAttribute('rupa', new THREE.BufferAttribute(m.rupa, 4)); g.setIndex(new THREE.BufferAttribute(m.index, 1)); shapes[name] = g;
  }
  return { info, shapes };
}
export const loadStone = () => skin ||= stone().catch(e => { skin = null; throw e; });
async function stone() {
  const [color, detail] = await Promise.all([readStrip(modelUrl('benteng-warna.webp'), 256), readStrip(modelUrl('benteng-detail.webp'), 256)]);
  const warna = arrayTexture([color.data], color.size, true); warna.anisotropy = 2; // tembok memenuhi layar dari dekat
  return { color: warna, detail: arrayTexture([detail.data], detail.size, false) };
}

// Satu bacaan warna dan satu bacaan noda untuk tiap piksel; relief batu, bata, dan genting hanya dihitung dalam 24 meter dari kamera,
// dengan tingkat mipmap dari jaraknya (tanpa anisotropi, yang mahal di bidang sebesar tembok).
const VERT = `
vec3 tim = pow(corak.rgb, vec3(2.2)); vWarna = pow(warna.rgb, vec3(2.2)); vWarna *= mix(vec3(1.0), tim, warna.a); if (mod(floor(corak.a / 128.0 + 0.001), 2.0) > 0.5) vWarna = vWarna * 0.10 + 0.004;
vUv2 = uv / 1024.0; vLapis = rupa.x - 1.0; vDunia = (instanceMatrix * vec4(position, 1.0)).xyz;
#include <begin_vertex>`;
const SHARE = 'varying vec3 vWarna; varying vec3 vDunia; varying vec2 vUv2; varying float vLapis;\n';
const COLOR = `
${CELAH_F}
float lapisan = floor(vLapis + 0.5); vec3 noda = texture2D(pola, vDunia.xz * 0.045 + vDunia.y * vec2(0.031, 0.052)).rrr;
diffuseColor.rgb = vWarna * texture(bahan, vec3(vUv2, lapisan)).rgb * (0.80 + 0.56 * noda); diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 0.82);`;
const NORMAL = `
{ float jauh = length(vViewPosition); vec2 ux = dFdx(vUv2), uy = dFdy(vUv2); vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
  if (jauh < 24.0) {
    vec3 a = cross(q1, normal), b = cross(normal, q0), tx = a * ux.x + b * uy.x, ty = a * ux.y + b * uy.y; float besar = max(dot(tx, tx), dot(ty, ty));
    vec2 miring = (textureLod(relief, vec3(vUv2, lapisan), log2(max(jauh * 0.14, 1.0))).xy * 2.0 - 1.0) * (1.0 - smoothstep(15.0, 24.0, jauh));
    if (besar > 0.0) normal = normalize(normal * sqrt(max(1.0 - dot(miring, miring), 0.05)) + (tx * miring.x + ty * miring.y) * inversesqrt(besar));
  } }`;

// `moving`: pola nodanya menempel pada benda, bukan pada tempatnya di dunia.
export class Walls extends Stock {
  constructor(kit, seen, moving = false) {
    super({ shapes: kit.shapes, face: null }, {});
    this.mat = new THREE.MeshLambertMaterial(); this.mat.shadowSide = THREE.FrontSide;
    this.mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, { bahan: { value: kit.color }, relief: { value: kit.detail }, pola: { value: grain }, lihat: seen });
      const own = moving ? 'varying vec3 vBenda;\n' : ''; s.vertexShader = `attribute vec4 warna; attribute vec4 rupa; attribute vec4 corak; ${SHARE}${own}` + s.vertexShader.replace('#include <begin_vertex>', moving ? VERT + '\nvBenda = position;' : VERT);
      s.fragmentShader = `precision highp sampler2DArray; uniform sampler2DArray bahan; uniform sampler2DArray relief; uniform sampler2D pola; uniform vec4 lihat; ${SHARE}${own}` + s.fragmentShader.replace('#include <color_fragment>', moving ? COLOR.replace(CELAH_F, '').replace('vDunia.xz * 0.045 + vDunia.y', 'vBenda.xz * 0.045 + vBenda.y') : COLOR).replace('#include <normal_fragment_maps>', NORMAL);
    };
    this.mat.customProgramCacheKey = () => moving ? 'kapal' : 'benteng';
  }
  grow(name, old) { const m = super.grow(name, old); m.receiveShadow = true; return m; }
}

export class Fort extends THREE.Group {
  constructor(T, kit, seen, height, colors) {
    super(); this.T = T; this.height = height; this.tints = colors.map(tint); this.still = new Walls(kit, seen); this.moving = new Walls(kit, seen); this.add(this.still, this.moving); this.matrixAutoUpdate = false;
    this.key = ''; this.eye = new THREE.Vector3(1e9, 0, 0); this.thick = (8 + T.town.level * 4) / UNIT;
  }
  // Letak kamera menentukan bentuk dekat atau ringan. Mengembalikan true bila benteng dipasang ulang.
  sync(eye, key) {
    if (key === this.key && eye.distanceToSquared(this.eye) < STEP * STEP) return false;
    this.key = key; this.eye.copy(eye); this.place(); return true;
  }
  far(x, z) { const e = this.eye; return (x - e.x) ** 2 + (z - e.z) ** 2 + e.y * e.y > FAR * FAR ? '_jauh' : ''; }
  place() {
    const T = this.T, S = this.still, st = T.culture, t = T.town, color = this.tints[1], deep = this.thick / THICK; S.begin();
    const put = (name, x, z, turn, sx = 1, sy = 1, sz = 1) => S.put(name + this.far(x, z), x, this.height(x, z) - 0.05, z, turn, sx, color, 0, sy, sz);
    const wide = (24 + t.level * 5) / UNIT / TOWER, tall = 0.88 + t.level * 0.06;
    for (const p of T.parts) {
      const x0 = mx(p.x0), z0 = mz(p.y0), x1 = mx(p.x1), z1 = mz(p.y1), x = mx(p.x), z = mz(p.y), len = Math.hypot(x1 - x0, z1 - z0), face = Math.atan2(p.nx, p.ny), worn = wear(p);
      if (p.kind === 'tower') { put(`menara${p.down ? 3 : ''}_${st}`, x, z, 0, wide, tall, wide); continue; }
      if (p.kind === 'gate') {
        const s = len / GATE, k = Math.max(deep, 0.85); if (p.down) put('gerbang3_' + st, x, z, face, s, 1, k);
        else { put('gerbang_' + st, x, z, face, s, 1, k); put(`daun${p.open ? 2 : Math.min(worn, 1)}_${st}`, x, z, face, s, 1, k); }
        const out = 0.5 + wide * TOWER * 0.2; for (const e of [-1, 1]) put('menara_' + st, x + (x1 - x0) * e * (0.5 + out / len), z + (z1 - z0) * e * (0.5 + out / len), face, wide * 0.8, tall, wide * 0.8); // menara pengapit
        continue;
      }
      if (p.down) { put('dinding3_' + st, x, z, face, len / GATE, 1, deep); continue; }
      const n = Math.max(1, Math.round(len / WALL));
      for (let i = 0; i < n; i++) { const f = (i + 0.5) / n; put(`dinding${worn && (i + p.id) % 2 ? worn : Math.max(0, worn - 1)}_${st}`, x0 + (x1 - x0) * f, z0 + (z1 - z0) * f, face, len / n / WALL, 1, deep); }
      if (p.stair) this.engine(S, p.stair, x, z, Math.atan2(-p.nx, -p.ny), this.tints[0], this.thick / 2 + (st === 'jepang' ? 0.55 : 0) + (p.stair === 'tower' ? 2.35 : 1.75));
    }
    S.end();
  }
  // Alat kepung di (x, z). `back` = mundurnya dari garis tembok bila sudah terpasang; 0 = sedang didorong pasukannya.
  engine(S, kind, x, z, yaw, color, back = 0) {
    const s = Math.sin(yaw), c = Math.cos(yaw), X = x - s * back, Z = z - c * back, y = this.height(X, Z), at = (name, o = 0) => S.put(name + this.far(X, Z), X + c * o, y, Z - s * o, yaw, 1, color);
    if (kind === 'ladder') for (const o of [-1.9, 0, 1.9]) at(back ? 'tangga' : 'tangga_usung', o);
    else at(kind === 'ram' ? 'pendobrak' : back ? 'menara_kepung_sandar' : 'menara_kepung');
  }
  carry(units) {
    const S = this.moving; S.begin();
    for (const u of units) if (u.gear && u.state === 'ready') { const f = u.d / 2 + 12; this.engine(S, u.gear, mx(u.rx + Math.cos(u.ra) * f), mz(u.ry + Math.sin(u.ra) * f), yawOf(u.ra), this.tints[u.side]); }
    S.end();
  }
}
