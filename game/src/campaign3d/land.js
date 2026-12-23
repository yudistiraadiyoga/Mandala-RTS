// Daratan dan laut peta kampanye: satu bahan untuk semuanya. Tinggi dibaca dari tekstur di vertex shader, jadi JavaScript hanya
// memilih kotak mana yang digambar dan sehalus apa. Tekstur dibuat Rust; lihat campaign_sim/textures.rs.
import * as THREE from 'three';
import { MAP } from '../data/map.js';
import { grain, clouds } from './ink.js';
import { Ground, LAYERS, TEXEL, TILE, SIDE, sunDir } from './ground.js';

export const TALL = 1.5; // pembesaran tinggi di layar
const GRID = 32, MAX = 420, LEVELS = 6, CELL = 2.5;

const HEAD_V = `
attribute vec4 petak;
uniform sampler2D tinggi; uniform vec2 ukuran;
varying vec2 vPeta; varying float vJauh;
`;
// Rok di tepi petak menutup celah antara petak yang berbeda kehalusan.
const BODY_V = `
vec2 peta = petak.xy + position.xz * petak.z;
vec2 dalamPeta = step(vec2(0.0), peta) * step(peta, ukuran);
float h = max(textureLod(tinggi, peta / ukuran, petak.w).r, 0.0) * dalamPeta.x * dalamPeta.y * ${TALL.toFixed(2)} - position.y * petak.z * 0.05;
vec3 transformed = vec3(peta.x, h, peta.y);
vPeta = peta;
`;
const HEAD_F = `
uniform sampler2D tinggi, relief, tutupan, wilayah, kabut, jangkau, butir, awan; uniform highp sampler2DArray lukisan; uniform vec4 bidang[${LAYERS}];
uniform vec2 ukuran; uniform float waktu, musim, basah, panen, warnaPeta, dekat, hidupJangkau; uniform vec2 angin; uniform vec3 mata, suryaMata, atasMata;
varying vec2 vPeta;
float gKabut = 0.0; float gKilau = 0.0; float gTerang = 0.7; vec3 gNormal = vec3(0.0, 1.0, 0.0);
vec3 pangkat(vec3 c) { return c * c; }
// Cabang shader hanya hemat bila semua tekstur di dalamnya dibaca dengan tingkat kehalusan yang sudah pasti.
#define T(t, uv, l) textureLod(t, uv, max(0.0, l))
float muat(int l) { vec2 a = step(bidang[l].xy, vPeta) * step(vPeta, bidang[l].zw); return a.x * a.y; }
vec4 lapisan(int l) { return texture(lukisan, vec3(vPeta / ${(TEXEL * TILE * SIDE).toFixed(4)} / exp2(float(l)), float(l))); }
`;
const COLOR_F = `
vec2 uv = vPeta / ukuran, tepiPeta = abs(uv - 0.5); float luar = step(0.5, max(tepiPeta.x, tepiPeta.y));
float titik = sqrt(max(1e-6, length(dFdx(vPeta)) * length(dFdy(vPeta)))), tajam = log2(titik) + 3.0; // tajam: tingkat mip untuk tekstur yang berulang tiap 34 satuan
float tanah = mix(texture2D(tinggi, uv).r, -8.0, luar), lihat = texture2D(kabut, uv).r * (1.0 - smoothstep(0.485, 0.4995, max(tepiPeta.x, tepiPeta.y)));
vec4 besar = texture2D(butir, vPeta / 260.0), aw = vec4(0.0); vec3 warna = vec3(0.0);
if (lihat < 0.7) { aw = T(awan, vPeta / 420.0 + vec2(waktu * 0.0016, 0.0), tajam - 2.6); float ambang = lihat + ((besar.r - 0.5) * 0.5 + (aw.b - 0.5) * 0.22) * (1.0 - smoothstep(0.5, 0.68, lihat)); gKabut = 1.0 - smoothstep(0.36, 0.60, ambang); }
if (gKabut < 1.0) {
  if (tanah <= 0.0) {
    float dalam = -tanah, jarakMata = distance(mata, vec3(vPeta.x, 0.0, vPeta.y)), detail = 1.0 - smoothstep(180.0, 700.0, jarakMata);
    vec3 dangkal = pangkat(vec3(0.42, 0.61, 0.58)), tengah = pangkat(vec3(0.20, 0.36, 0.41)), palung = pangkat(vec3(0.115, 0.215, 0.29));
    warna = mix(dangkal, tengah, smoothstep(0.1, 1.3, dalam)); warna = mix(warna, palung, smoothstep(1.2, 6.5, dalam + (besar.r - 0.5) * 2.0));
    vec2 g1 = vPeta / 21.0 - angin * waktu * 0.035, g2 = vPeta.yx / 47.0 - angin.yx * waktu * 0.014; float l1 = tajam + 0.7, o1 = T(butir, g1, l1).a, ombak = o1 + T(butir, g2, tajam - 0.5).a;
    if (detail > 0.0) { float o2 = T(butir, g1 + vec2(0.02, 0.0), l1).a, o3 = T(butir, g1 + vec2(0.0, 0.02), l1).a; gNormal = normalize(vec3((o1 - o2) * 1.6 * detail, 1.0, (o1 - o3) * 1.6 * detail)); }
    warna *= 0.86 + 0.16 * ombak;
    // Buih bergulung ke pantai.
    float buih = smoothstep(1.56, 1.95, ombak) * 0.2 * detail * smoothstep(1.0, 3.0, dalam);
    if (dalam < 0.62 && textureLod(relief, uv, 0.0).a * 16.0 - 4.0 > 0.0) { vec4 kecil = T(butir, vPeta / 34.0, tajam); buih = max(buih, smoothstep(0.55, 0.95, sin(dalam * 13.0 + waktu * 1.1 + besar.r * 9.0) * 0.5 + 0.5) * (1.0 - smoothstep(0.0, 0.62, dalam)) * smoothstep(0.35, 0.7, kecil.a)); buih = max(buih, 1.0 - smoothstep(0.0, 0.2, dalam + 0.06 * kecil.r)); }
    warna = mix(warna, vec3(0.78, 0.84, 0.82), buih * 0.75); gKilau = 1.0 - buih; gTerang = clamp(dot(gNormal, vec3(${sunDir.x.toFixed(4)}, ${sunDir.y.toFixed(4)}, ${sunDir.z.toFixed(4)})), 0.0, 1.0);
  } else {
    // Dua lapis lukisan terdekat dicampur, seperti mipmap.
    float l = clamp(log2(titik / ${TEXEL}) + 0.2, 0.0, ${(LAYERS - 1).toFixed(1)}); int a = int(l); float f = l - float(a);
    for (int i = 0; i < ${LAYERS - 1}; i++) { if (a < ${LAYERS - 1} && muat(a) < 0.5) { a++; f = 0.0; } }
    vec4 G = lapisan(a); if (f > 0.02 && a < ${LAYERS - 1}) G = mix(G, lapisan(a + 1), f); warna = G.rgb * G.rgb; gTerang = G.a;
    if (titik < 0.09) { float b = T(butir, vPeta / 5.5, tajam + 2.6).g; warna *= 1.0 + (b - 0.5) * 0.5 * (1.0 - smoothstep(0.03, 0.09, titik)); } // butiran tanah saat sangat dekat
    // Kilau dan riak sungai.
    float sungai = texture2D(relief, uv).a * 16.0 - 4.0; if (sungai < 0.0) { float riak = T(butir, vPeta / 11.0 + vec2(waktu * 0.03, waktu * 0.02), tajam + 1.6).a; warna *= 0.85 + 0.3 * riak; gKilau = 0.45 * smoothstep(0.0, -0.3, sungai); gNormal = normalize(vec3(riak - 0.5, 3.0, riak - 0.5)); }
    // Wilayah: warna tipis di dalam, pita tegas di perbatasan.
    vec4 W = texture2D(wilayah, uv); float pita = smoothstep(0.62, 0.95, W.a) * mix(0.72, 0.42, dekat); warna = mix(warna, pangkat(W.rgb) * (0.45 + 1.5 * dot(warna, vec3(0.3, 0.59, 0.11))), max(warnaPeta * step(0.002, W.a), pita));
  }
  // Bayangan awan bergerak mengikuti angin monsun.
  warna *= 1.0 - (0.10 + 0.14 * basah) * smoothstep(0.5, 0.75, texture2D(butir, vPeta / 520.0 - angin * waktu * 0.004).r);
  // Jangkauan gerak pasukan terpilih.
  if (hidupJangkau > 0.0) { float j = textureLod(jangkau, uv, 0.0).r, dalamJ = smoothstep(0.06, 0.2, j), tepi = dalamJ * (1.0 - smoothstep(0.2, 0.36, j)); warna = mix(warna, warna * 1.18 + vec3(0.05, 0.045, 0.015), dalamJ * hidupJangkau); warna = mix(warna, vec3(1.0, 0.78, 0.32), tepi * 0.8 * hidupJangkau); }
  // Pernah dilihat tetapi tidak terpantau: redup dan pudar.
  float redup = 1.0 - smoothstep(0.72, 0.94, lihat); warna = mix(warna, vec3(dot(warna, vec3(0.3, 0.59, 0.11))) * vec3(0.62, 0.64, 0.70), redup * 0.55); gKilau *= 1.0 - redup * 0.7;
}
// ---------- kabut perang: lukisan tinta di atas kertas ----------
if (gKabut > 0.0) {
  vec4 R = textureLod(relief, uv, tajam - 2.9), C = textureLod(tutupan, uv, tajam - 2.9), kecil = T(butir, vPeta / 34.0, tajam), aw2 = T(awan, vPeta / 230.0 + vec2(waktu * 0.0034, 0.37), tajam - 1.7); vec2 nxz = (R.rg * 2.0 - 1.0) * ${TALL.toFixed(2)}; float lereng = length(nxz), sungai = R.a * 16.0 - 4.0;
  float serat = aw.b;
  vec3 kertas = pangkat(mix(vec3(0.72, 0.63, 0.47), vec3(0.84, 0.76, 0.60), serat));
  vec3 lukis = kertas; float tinta = 0.0;
  if (tanah > 0.0) {
    // Punggung gunung sebagai sapuan kuas, lembahnya memudar.
    float sisi = clamp(dot(normalize(vec3(nxz, 0.35)), normalize(vec3(0.75, 0.62, 0.0))), 0.0, 1.0);
    float kuas = smoothstep(0.10, 0.75, lereng) * (0.35 + 0.65 * sisi) * (0.55 + 0.7 * kecil.g);
    tinta = kuas * 1.25 + smoothstep(0.58, 0.8, R.b) * smoothstep(0.12, 0.4, lereng) * 0.35;
    tinta += (1.0 - smoothstep(0.0, 0.5, abs(sungai))) * 0.45;
    tinta += smoothstep(0.35, 0.8, C.g) * smoothstep(0.55, 0.75, T(butir, vPeta / 19.0, tajam + 3.7).b) * 0.3;
    lukis = mix(kertas, pangkat(vec3(0.60, 0.62, 0.50)), smoothstep(0.3, 0.9, C.r) * 0.25);
  } else {
    lukis = mix(kertas, pangkat(vec3(0.62, 0.70, 0.68)), 0.42 + 0.25 * smoothstep(0.0, 5.0, -tanah));
    // Sisik ombak seigaiha.
    vec2 w = vPeta / vec2(17.0, 8.5); float baris = floor(w.y); w.x += mod(baris, 2.0) * 0.5; vec2 s = vec2(fract(w.x) - 0.5, fract(w.y)); float r = length(vec2(s.x, s.y * 0.5)) * 2.0;
    tinta = (smoothstep(0.06, 0.0, abs(r - 0.92)) + smoothstep(0.05, 0.0, abs(r - 0.62)) * 0.7) * 0.16 * dekat;
  }
  // Garis pantai bertinta tebal.
  tinta += (1.0 - smoothstep(0.0, 0.34, abs(tanah + 0.05))) * 0.75;
  tinta *= 0.7 + 0.6 * serat;
  lukis = mix(lukis, vec3(0.045, 0.04, 0.045), clamp(tinta, 0.0, 0.9));
  // Awan bergulung paling tebal di tepi dunia yang dikenal.
  float tepian = smoothstep(0.02, 0.2, lihat); float jarang = mix(smoothstep(0.5, 0.62, besar.r) * 0.75, 1.0, dekat); // dari jauh awan hanya berkelompok di sebagian tempat, supaya polanya tidak berulang
  lukis = mix(lukis, vec3(0.80, 0.76, 0.66), smoothstep(0.25, 0.6, aw.g) * 0.9 * jarang); lukis = mix(lukis, vec3(0.07, 0.07, 0.10), smoothstep(0.3, 0.75, aw.r) * 0.85 * jarang);
  lukis = mix(lukis, vec3(0.86, 0.83, 0.75), smoothstep(0.25, 0.6, aw2.g) * tepian); lukis = mix(lukis, vec3(0.07, 0.07, 0.10), smoothstep(0.3, 0.75, aw2.r) * tepian * 0.9);
  // Bibir kertas yang basah oleh tinta.
  lukis *= 1.0 - 0.45 * smoothstep(0.25, 0.75, gKabut) * (1.0 - smoothstep(0.75, 1.0, gKabut));
  warna = mix(warna, lukis, gKabut); gKilau *= 1.0 - gKabut; gTerang = mix(gTerang, 0.75, gKabut);
}
diffuseColor.rgb = warna;
`;
// Terang matahari sudah dilukis. Normal disusun supaya hasil kali dengan arah matahari tepat sama dengan nilai itu.
const NORMAL_F = `
vec3 normal = suryaMata * gTerang + normalize(atasMata - suryaMata * dot(atasMata, suryaMata)) * sqrt(max(0.0, 1.0 - gTerang * gTerang));
vec3 nonPerturbedNormal = normal;
`;
const LIGHT_F = `
if (gKilau > 0.0) {
  vec3 arah = normalize(mata - vec3(vPeta.x, 0.0, vPeta.y)); vec3 pantul = reflect(-vec3(${sunDir.x.toFixed(4)}, ${sunDir.y.toFixed(4)}, ${sunDir.z.toFixed(4)}), gNormal);
  float fres = pow(1.0 - max(0.0, arah.y), 3.0);
  outgoingLight += vec3(1.0, 0.88, 0.66) * pow(max(0.0, dot(pantul, arah)), 40.0) * gKilau * 0.32 + vec3(0.42, 0.52, 0.60) * fres * gKilau * 0.35;
}
`;

function patchGeometry() {
  const P = [], I = [], n = GRID, at = (x, y) => y * (n + 1) + x;
  for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) P.push(x / n, 0, y / n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) I.push(at(x, y), at(x, y + 1), at(x + 1, y), at(x + 1, y), at(x, y + 1), at(x + 1, y + 1));
  const edge = (a, b) => { const k = P.length / 3; for (const v of [a, b]) P.push(P[v * 3], 1, P[v * 3 + 2]); I.push(a, k, b, b, k, k + 1, a, b, k, b, k + 1, k); };
  for (let i = 0; i < n; i++) { edge(at(i, 0), at(i + 1, 0)); edge(at(i, n), at(i + 1, n)); edge(at(0, i), at(0, i + 1)); edge(at(n, i), at(n, i + 1)); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.length).fill(0).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(I);
  const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('petak', a); return g;
}

const data = (array, w, h, format, type, { mip = false, color = false } = {}) => { const t = new THREE.DataTexture(array, w, h, format, type); t.magFilter = THREE.LinearFilter; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.generateMipmaps = mip; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true; return t; };

export class Land extends THREE.Mesh {
  constructor({ map, memory }, renderer) {
    map.prepare_view();
    const [w, h, mw, mh] = map.size(), n = w * h, mem = (T, p, len) => new T(memory.buffer.slice(p, p + len * T.BYTES_PER_ELEMENT));
    const U = {
      ukuran: { value: new THREE.Vector2(MAP.w, MAP.h) }, tinggi: { value: data(mem(Uint16Array, map.height_ptr(), n), w, h, THREE.RedFormat, THREE.HalfFloatType, { mip: true }) },
      relief: { value: data(mem(Uint8Array, map.relief_ptr(), n * 4), w, h, THREE.RGBAFormat, THREE.UnsignedByteType, { mip: true }) }, tutupan: { value: data(mem(Uint8Array, map.cover_ptr(), n * 4), w, h, THREE.RGBAFormat, THREE.UnsignedByteType, { mip: true }) },
      wilayah: { value: data(new Uint8Array(n * 4), w, h, THREE.RGBAFormat, THREE.UnsignedByteType) }, kabut: { value: data(new Uint8Array(mw * mh), mw, mh, THREE.RedFormat, THREE.UnsignedByteType) }, jangkau: { value: data(new Uint8Array(mw * mh), mw, mh, THREE.RedFormat, THREE.UnsignedByteType) },
      butir: { value: grain() }, awan: { value: clouds() }, waktu: { value: 0 }, musim: { value: 0 }, basah: { value: 0 }, panen: { value: 0 }, warnaPeta: { value: 0 }, dekat: { value: 1 }, hidupJangkau: { value: 0 }, angin: { value: new THREE.Vector2(-1, 0.2) }, mata: { value: new THREE.Vector3() }, suryaMata: { value: new THREE.Vector3() }, atasMata: { value: new THREE.Vector3() },
    };
    // Tekstur berukuran bukan kelipatan 4 dibaca per byte.
    for (const k of ['kabut', 'jangkau']) U[k].value.unpackAlignment = 1; U.tinggi.value.unpackAlignment = 2;
    const ground = new Ground(renderer, U, TALL); Object.assign(U, ground.uniforms);
    const mat = new THREE.MeshLambertMaterial();
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      s.vertexShader = HEAD_V + s.vertexShader.replace('#include <begin_vertex>', BODY_V);
      s.fragmentShader = HEAD_F + s.fragmentShader.replace('#include <color_fragment>', COLOR_F).replace('#include <normal_fragment_begin>', NORMAL_F).replace('#include <opaque_fragment>', LIGHT_F + '#include <opaque_fragment>');
    };
    super(patchGeometry(), mat); this.U = U; this.ground = ground; this.api = { map, memory }; this.size = { w, h, mw, mh }; this.frustumCulled = false; this.receiveShadow = true; this.matrixAutoUpdate = false;
    this.box = new THREE.Box3(); this.frustum = new THREE.Frustum(); this.pv = new THREE.Matrix4(); this.renderOrder = 10;
    // Tinggi terbesar per kotak kasar, untuk membuang kotak yang tidak terlihat.
    const heights = U.tinggi.value.image.data; this.top = new Float32Array(Math.ceil(w / 32) * Math.ceil(h / 32)); this.tw = Math.ceil(w / 32);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = heights[y * w + x]; if (v & 0x8000) continue; const e = v >> 10, H = e ? 2 ** (e - 15) * (1 + (v & 1023) / 1024) : 0, k = (y >> 5) * this.tw + (x >> 5); if (H > this.top[k]) this.top[k] = H; }
  }
  update(camera, dt) {
    const U = this.U; U.waktu.value += dt; U.mata.value.copy(camera.position); U.suryaMata.value.copy(sunDir).transformDirection(camera.matrixWorldInverse); U.atasMata.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const a = this.geometry.attributes.petak, eye = camera.position; let n = 0;
    const visit = (x, z, level) => {
      const size = CELL * GRID * 2 ** level; if (n >= MAX) return;
      let top = 0; const s = 1 << level; for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) { const c = Math.round(x / 80) + i, r = Math.round(z / 80) + j; if (c >= 0 && r >= 0 && c < this.tw) top = Math.max(top, this.top[r * this.tw + c] || 0); }
      this.box.min.set(x, -3, z); this.box.max.set(x + size, top * TALL + 0.5, z + size); if (!this.frustum.intersectsBox(this.box)) return;
      const near = this.box.distanceToPoint(eye);
      if (level > 0 && near < size * (1.15 + (top > 5 ? 0.5 : 0))) { const q = size / 2; visit(x, z, level - 1); visit(x + q, z, level - 1); visit(x, z + q, level - 1); visit(x + q, z + q, level - 1); return; }
      a.array.set([x, z, size, level], n++ * 4);
    };
    const S = CELL * GRID * 2 ** (LEVELS - 1); for (let z = -S; z < MAP.h + S; z += S) for (let x = -S; x < MAP.w + S; x += S) visit(x, z, LEVELS - 1);
    a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; this.geometry.instanceCount = this.patches = n;
  }
  // Unggah ulang satu lapisan dari memori Rust.
  pull(name, ptr, bytes) { const t = this.U[name].value; t.image.data.set(new Uint8Array(this.api.memory.buffer, ptr, bytes)); t.needsUpdate = true; }
}
