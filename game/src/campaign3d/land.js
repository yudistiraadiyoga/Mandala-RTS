// Daratan dan laut peta kampanye: satu bahan untuk semuanya. Tinggi dibaca dari tekstur di vertex shader, jadi JavaScript hanya
// memilih kotak mana yang digambar dan sehalus apa. Tekstur dibuat Rust; lihat campaign_sim/textures.rs.
import * as THREE from 'three';
import { MAP } from '../data/map.js';
import { grain, clouds } from './ink.js';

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
float h = max(textureLod(tinggi, peta / ukuran, petak.w).r, 0.0) * ${TALL.toFixed(2)} - position.y * petak.z * 0.05;
vec3 transformed = vec3(peta.x, h, peta.y);
vPeta = peta;
`;
const HEAD_F = `
uniform sampler2D tinggi, relief, tutupan, wilayah, kabut, jangkau, butir, awan;
uniform vec2 ukuran; uniform float waktu, musim, basah, panen, warnaPeta, dekat, hidupJangkau; uniform vec2 angin; uniform vec3 mata;
varying vec2 vPeta;
float gKabut = 0.0; float gLaut = 0.0; float gKilau = 0.0; vec3 gNormal = vec3(0.0, 1.0, 0.0);
vec3 pangkat(vec3 c) { return c * c; }
`;
const COLOR_F = `
vec2 uv = vPeta / ukuran;
float tanah = texture2D(tinggi, uv).r;
vec4 R = texture2D(relief, uv);
vec4 C = texture2D(tutupan, uv);
vec4 besar = texture2D(butir, vPeta / 260.0);
vec4 kecil = texture2D(butir, vPeta / 34.0);
float jarakMata = distance(mata, vec3(vPeta.x, 0.0, vPeta.y));
float detail = 1.0 - smoothstep(180.0, 700.0, jarakMata);
vec2 nxz = (R.rg * 2.0 - 1.0) * ${TALL.toFixed(2)};
float lereng = length(nxz);
float utara = 1.0 - uv.y;
vec3 warna;
float sungai = R.a * 16.0 - 4.0;
if (tanah <= 0.0) {
  gLaut = 1.0;
  float dalam = -tanah;
  vec3 dangkal = pangkat(vec3(0.42, 0.61, 0.58)), tengah = pangkat(vec3(0.20, 0.36, 0.41)), palung = pangkat(vec3(0.115, 0.215, 0.29));
  warna = mix(dangkal, tengah, smoothstep(0.1, 1.3, dalam));
  warna = mix(warna, palung, smoothstep(1.2, 6.5, dalam + (besar.r - 0.5) * 2.0));
  vec2 g1 = vPeta / 21.0 - angin * waktu * 0.035, g2 = vPeta.yx / 47.0 - angin.yx * waktu * 0.014;
  float ombak = texture2D(butir, g1).a + texture2D(butir, g2).a;
  float o2 = texture2D(butir, g1 + vec2(0.02, 0.0)).a, o3 = texture2D(butir, g1 + vec2(0.0, 0.02)).a, o1 = texture2D(butir, g1).a;
  float tenang = 1.6 * (1.0 - 0.8 * smoothstep(250.0, 1200.0, jarakMata)); gNormal = normalize(vec3((o1 - o2) * tenang, 1.0, (o1 - o3) * tenang));
  warna *= 0.86 + 0.16 * ombak;
  // Buih bergulung ke pantai.
  float pantai = 1.0 - smoothstep(0.0, 0.62, dalam);
  float buih = smoothstep(0.55, 0.95, sin(dalam * 13.0 + waktu * 1.1 + besar.r * 9.0) * 0.5 + 0.5) * pantai * smoothstep(0.35, 0.7, kecil.a);
  buih = max(buih, 1.0 - smoothstep(0.0, 0.2, dalam + 0.06 * kecil.r));
  buih = max(buih, smoothstep(1.5, 1.8, ombak) * 0.28 * detail * smoothstep(1.0, 3.0, dalam));
  warna = mix(warna, vec3(0.78, 0.84, 0.82), buih * 0.75);
  gKilau = 1.0 - buih;
} else {
  float lembap = C.r, hutan = C.g, ladang = C.b;
  float bercak = besar.r * 0.6 + kecil.r * 0.4;
  // Rumput dari gurun ke sawah.
  vec3 gurun = pangkat(vec3(0.77, 0.65, 0.48)), stepa = pangkat(vec3(0.60, 0.55, 0.38)), rumput = pangkat(vec3(0.46, 0.48, 0.29)), tropis = pangkat(vec3(0.37, 0.43, 0.25));
  warna = mix(gurun, stepa, smoothstep(0.08, 0.34, lembap + (bercak - 0.5) * 0.24));
  warna = mix(warna, rumput, smoothstep(0.34, 0.6, lembap + (bercak - 0.5) * 0.3));
  warna = mix(warna, tropis, smoothstep(0.62, 0.95, lembap) * smoothstep(0.3, 0.56, uv.y));
  // Bukit pasir.
  float pasir = 1.0 - smoothstep(0.05, 0.16, lembap);
  warna *= 1.0 + pasir * 0.16 * (sin(vPeta.y * 0.9 + vPeta.x * 0.35 + besar.r * 26.0) * 0.5 - 0.2) * detail;
  // Petak ladang: hijau saat tanam, emas saat panen.
  if (ladang > 0.04) {
    vec2 q = vPeta / 4.2 + (besar.rb - 0.5) * 2.0; q = vec2(q.x * 0.82 + q.y * 0.57, q.y * 0.82 - q.x * 0.57);
    vec2 sel = floor(vec2(q.x, q.y * 1.7)), dl = abs(fract(vec2(q.x, q.y * 1.7)) - 0.5);
    float acak = fract(sin(dot(sel, vec2(12.9, 78.2))) * 437.5);
    vec3 hijau = mix(pangkat(vec3(0.41, 0.49, 0.25)), pangkat(vec3(0.55, 0.56, 0.34)), acak), emas = mix(pangkat(vec3(0.80, 0.66, 0.34)), pangkat(vec3(0.69, 0.55, 0.28)), acak);
    vec3 air = mix(pangkat(vec3(0.42, 0.55, 0.52)), hijau, 0.35);
    vec3 petakan = mix(hijau, emas, clamp(panen + (acak - 0.5) * 0.5, 0.0, 1.0));
    petakan = mix(petakan, air, step(0.72, acak) * smoothstep(0.62, 0.8, lembap) * (1.0 - panen) * 0.8);
    petakan *= 1.0 - 0.34 * smoothstep(0.41, 0.48, max(dl.x, dl.y)) * detail;
    warna = mix(warna, petakan, smoothstep(0.1, 0.55, ladang + (kecil.b - 0.5) * 0.35) * 0.9);
  }
  // Lantai hutan; dari jauh juga mewakili tajuk pohonnya.
  vec3 tajuk = mix(pangkat(vec3(0.27, 0.34, 0.20)), pangkat(vec3(0.21, 0.28, 0.21)), smoothstep(0.5, 0.75, utara));
  tajuk *= 0.72 + 0.6 * mix(besar.b, texture2D(butir, vPeta / 14.0).g, 0.65);
  warna = mix(warna, tajuk, smoothstep(0.08, 0.6, hutan) * mix(0.9, 0.62, dekat));
  // Batu di lereng curam dan di ketinggian.
  float batu = smoothstep(0.34, 0.75, lereng + (kecil.b - 0.5) * 0.4 + smoothstep(9.0, 17.0, tanah) * 0.22);
  vec3 cadas = mix(pangkat(vec3(0.53, 0.47, 0.40)), pangkat(vec3(0.40, 0.38, 0.37)), kecil.r); cadas *= 0.75 + 0.5 * kecil.g;
  warna = mix(warna, cadas, batu * 0.92);
  // Pantai berpasir.
  warna = mix(warna, pangkat(vec3(0.87, 0.78, 0.60)), (1.0 - smoothstep(0.1, 0.42, tanah + 0.14 * kecil.b)) * (1.0 - batu));
  // Jalan tanah, dan sungai dengan tepi basah.
  float jalan = C.a * 12.0;
  float setapak = 1.0 - smoothstep(0.95, mix(2.4, 1.75, dekat), jalan + (kecil.g - 0.5) * 0.4);
  warna = mix(warna, pangkat(vec3(0.72, 0.61, 0.44)) * (0.85 + 0.3 * kecil.g), setapak * 0.85);
  warna = mix(warna, warna * vec3(0.62, 0.68, 0.5), (1.0 - smoothstep(0.0, 1.6, sungai)) * 0.6);
  float air = 1.0 - smoothstep(-0.35, 0.05, sungai + (kecil.g - 0.5) * 0.25);
  if (air > 0.0) {
    vec3 arus = mix(pangkat(vec3(0.33, 0.50, 0.50)), pangkat(vec3(0.52, 0.52, 0.38)), basah * 0.55);
    float riak = texture2D(butir, vPeta / 11.0 + vec2(waktu * 0.03, waktu * 0.02)).a;
    warna = mix(warna, arus * (0.8 + 0.4 * riak), air); gKilau = max(gKilau, air * 0.9); lereng *= 1.0 - air;
  }
  // Hujan monsun: tanah gelap dan genangan di tempat datar.
  float hujan = basah * smoothstep(0.3, 0.7, lembap);
  warna *= 1.0 - 0.24 * hujan;
  float genang = hujan * (1.0 - smoothstep(0.02, 0.1, lereng)) * smoothstep(0.6, 0.72, besar.a * 0.5 + kecil.a * 0.5) * (1.0 - batu);
  warna = mix(warna, pangkat(vec3(0.38, 0.46, 0.48)), genang * 0.75); gKilau = max(gKilau, genang * 0.8);
  // Salju: garis salju turun jauh ke selatan pada musim Barat.
  float garis = mix(19.5, 14.0, musim) - smoothstep(0.52, 0.8, utara) * mix(4.0, 15.0, musim) + (besar.b - 0.5) * 3.4 + (kecil.b - 0.5) * 1.6;
  float salju = smoothstep(garis - 0.5, garis + 0.9, tanah) * (1.0 - smoothstep(0.75, 1.25, lereng)) * (1.0 - air);
  salju *= mix(1.0, 0.72 + 0.5 * kecil.g, smoothstep(6.0, 0.0, tanah));
  warna = mix(warna, vec3(0.86, 0.89, 0.94), clamp(salju, 0.0, 1.0) * 0.94);
  // Lekukan lembah lebih gelap, punggung lebih terang.
  float lekuk = R.b * 2.0 - 1.0; warna *= clamp(1.0 + lekuk * 0.9, 0.5, 1.4);
  vec4 tajam = texture2D(butir, vec2(vPeta.x + vPeta.y * 0.6, tanah * 2.6 + vPeta.y * 0.8 - vPeta.x * 0.5) / 13.0); warna *= 1.0 + batu * (tajam.b - 0.5) * 0.95 * detail;
  vec2 kasar = ((vec2(kecil.g, kecil.r) - 0.5) * (0.12 + batu * 0.45) + (vec2(tajam.g, tajam.b) - 0.5) * batu * 0.7) * detail;
  gNormal = normalize(vec3(nxz.x + kasar.x, max(0.25, R.r > 0.0 ? sqrt(max(0.0, 1.0 - dot(R.rg * 2.0 - 1.0, R.rg * 2.0 - 1.0))) : 1.0), nxz.y + kasar.y));
  // Wilayah: warna tipis di dalam, pita tegas di perbatasan.
  vec4 W = texture2D(wilayah, uv);
  if (W.a > 0.0 || warnaPeta > 0.0) {
    vec3 tinta = pangkat(W.rgb); float pita = smoothstep(0.62, 0.95, W.a);
    float isi = max(warnaPeta, pita * mix(0.72, 0.5, dekat));
    float cahaya = dot(warna, vec3(0.3, 0.59, 0.11));
    warna = mix(warna, tinta * (0.45 + 1.5 * cahaya), isi);
  }
}
// Jangkauan gerak pasukan terpilih.
if (hidupJangkau > 0.0) {
  float j = texture2D(jangkau, uv).r; float dalamJ = smoothstep(0.06, 0.2, j), tepi = dalamJ * (1.0 - smoothstep(0.2, 0.36, j));
  warna = mix(warna, warna * 1.18 + vec3(0.05, 0.045, 0.015), dalamJ * hidupJangkau); warna = mix(warna, vec3(1.0, 0.78, 0.32), tepi * 0.8 * hidupJangkau);
}
// ---------- kabut perang: lukisan tinta di atas kertas ----------
float lihat = texture2D(kabut, uv).r;
vec4 aw = texture2D(awan, vPeta / 420.0 + vec2(waktu * 0.0016, 0.0)), aw2 = texture2D(awan, vPeta / 230.0 + vec2(waktu * 0.0034, 0.37));
float ambang = lihat + (besar.r - 0.5) * 0.5 + (aw.b - 0.5) * 0.22;
gKabut = 1.0 - smoothstep(0.36, 0.60, ambang);
if (gKabut > 0.0) {
  float serat = aw.b;
  vec3 kertas = pangkat(mix(vec3(0.72, 0.63, 0.47), vec3(0.84, 0.76, 0.60), serat));
  vec3 lukis = kertas; float tinta = 0.0;
  if (tanah > 0.0) {
    // Punggung gunung sebagai sapuan kuas, lembahnya memudar.
    float sisi = clamp(dot(normalize(vec3(nxz, 0.35)), normalize(vec3(0.75, 0.62, 0.0))), 0.0, 1.0);
    float kuas = smoothstep(0.10, 0.75, lereng) * (0.35 + 0.65 * sisi) * (0.55 + 0.7 * kecil.g);
    tinta = kuas * 1.25 + smoothstep(0.58, 0.8, R.b) * smoothstep(0.12, 0.4, lereng) * 0.35;
    tinta += (1.0 - smoothstep(0.0, 0.5, abs(sungai))) * 0.45;
    tinta += smoothstep(0.35, 0.8, C.g) * smoothstep(0.55, 0.75, texture2D(butir, vPeta / 19.0).b) * 0.3;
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
  float tepian = smoothstep(0.02, 0.2, lihat);
  lukis = mix(lukis, vec3(0.80, 0.76, 0.66), smoothstep(0.25, 0.6, aw.g) * 0.9); lukis = mix(lukis, vec3(0.07, 0.07, 0.10), smoothstep(0.3, 0.75, aw.r) * 0.85);
  lukis = mix(lukis, vec3(0.86, 0.83, 0.75), smoothstep(0.25, 0.6, aw2.g) * tepian); lukis = mix(lukis, vec3(0.07, 0.07, 0.10), smoothstep(0.3, 0.75, aw2.r) * tepian * 0.9);
  // Bibir kertas yang basah oleh tinta.
  lukis *= 1.0 - 0.45 * smoothstep(0.25, 0.75, gKabut) * (1.0 - smoothstep(0.75, 1.0, gKabut));
  warna = mix(warna, lukis, gKabut); gKilau *= 1.0 - gKabut;
}
diffuseColor.rgb = warna;
`;
// Normal dari tekstur, bukan dari segitiga.
const NORMAL_F = `
vec3 normal = normalize((viewMatrix * vec4(mix(gNormal, vec3(0.0, 1.0, 0.0), gKabut * 0.8), 0.0)).xyz);
vec3 nonPerturbedNormal = normal;
`;
const LIGHT_F = `
if (gKilau > 0.0) {
  vec3 arah = normalize(mata - vec3(vPeta.x, 0.0, vPeta.y)); vec3 pantul = reflect(-normalize(vec3(0.42, 0.62, 0.30)), gNormal);
  float fres = pow(1.0 - max(0.0, arah.y), 3.0);
  outgoingLight += vec3(1.0, 0.88, 0.66) * pow(max(0.0, dot(pantul, arah)), 60.0) * gKilau * 0.9 + vec3(0.42, 0.52, 0.60) * fres * gKilau * 0.35;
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
  constructor({ map, memory }) {
    map.prepare_view();
    const [w, h, mw, mh] = map.size(), n = w * h, mem = (T, p, len) => new T(memory.buffer.slice(p, p + len * T.BYTES_PER_ELEMENT));
    const U = {
      ukuran: { value: new THREE.Vector2(MAP.w, MAP.h) }, tinggi: { value: data(mem(Uint16Array, map.height_ptr(), n), w, h, THREE.RedFormat, THREE.HalfFloatType, { mip: true }) },
      relief: { value: data(mem(Uint8Array, map.relief_ptr(), n * 4), w, h, THREE.RGBAFormat, THREE.UnsignedByteType, { mip: true }) }, tutupan: { value: data(mem(Uint8Array, map.cover_ptr(), n * 4), w, h, THREE.RGBAFormat, THREE.UnsignedByteType, { mip: true }) },
      wilayah: { value: data(new Uint8Array(n * 4), w, h, THREE.RGBAFormat, THREE.UnsignedByteType) }, kabut: { value: data(new Uint8Array(mw * mh), mw, mh, THREE.RedFormat, THREE.UnsignedByteType) }, jangkau: { value: data(new Uint8Array(mw * mh), mw, mh, THREE.RedFormat, THREE.UnsignedByteType) },
      butir: { value: grain() }, awan: { value: clouds() }, waktu: { value: 0 }, musim: { value: 0 }, basah: { value: 0 }, panen: { value: 0 }, warnaPeta: { value: 0 }, dekat: { value: 1 }, hidupJangkau: { value: 0 }, angin: { value: new THREE.Vector2(-1, 0.2) }, mata: { value: new THREE.Vector3() },
    };
    // Tekstur berukuran bukan kelipatan 4 dibaca per byte.
    for (const k of ['kabut', 'jangkau']) U[k].value.unpackAlignment = 1; U.tinggi.value.unpackAlignment = 2;
    const mat = new THREE.MeshLambertMaterial();
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      s.vertexShader = HEAD_V + s.vertexShader.replace('#include <begin_vertex>', BODY_V);
      s.fragmentShader = HEAD_F + s.fragmentShader.replace('#include <color_fragment>', COLOR_F).replace('#include <normal_fragment_begin>', NORMAL_F).replace('#include <opaque_fragment>', LIGHT_F + '#include <opaque_fragment>');
    };
    super(patchGeometry(), mat); this.U = U; this.api = { map, memory }; this.size = { w, h, mw, mh }; this.frustumCulled = false; this.receiveShadow = true; this.matrixAutoUpdate = false;
    this.box = new THREE.Box3(); this.frustum = new THREE.Frustum(); this.pv = new THREE.Matrix4(); this.renderOrder = 10;
    // Tinggi terbesar per kotak kasar, untuk membuang kotak yang tidak terlihat.
    const heights = U.tinggi.value.image.data; this.top = new Float32Array(Math.ceil(w / 32) * Math.ceil(h / 32)); this.tw = Math.ceil(w / 32);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = heights[y * w + x]; if (v & 0x8000) continue; const e = v >> 10, H = e ? 2 ** (e - 15) * (1 + (v & 1023) / 1024) : 0, k = (y >> 5) * this.tw + (x >> 5); if (H > this.top[k]) this.top[k] = H; }
  }
  update(camera, dt) {
    const U = this.U; U.waktu.value += dt; U.mata.value.copy(camera.position);
    this.frustum.setFromProjectionMatrix(this.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const a = this.geometry.attributes.petak, eye = camera.position; let n = 0;
    const visit = (x, z, level) => {
      const size = CELL * GRID * 2 ** level; if (x >= MAP.w + 60 || z >= MAP.h + 60 || n >= MAX) return;
      let top = 0; const s = 1 << level; for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) { const c = Math.round(x / 80) + i, r = Math.round(z / 80) + j; if (c < this.tw) top = Math.max(top, this.top[r * this.tw + c] || 0); }
      this.box.min.set(x, -3, z); this.box.max.set(x + size, top * TALL + 0.5, z + size); if (!this.frustum.intersectsBox(this.box)) return;
      const near = this.box.distanceToPoint(eye);
      if (level > 0 && near < size * (1.15 + (top > 5 ? 0.5 : 0))) { const q = size / 2; visit(x, z, level - 1); visit(x + q, z, level - 1); visit(x, z + q, level - 1); visit(x + q, z + q, level - 1); return; }
      a.array.set([x, z, size, level], n++ * 4);
    };
    const S = CELL * GRID * 2 ** (LEVELS - 1); for (let z = 0; z < MAP.h; z += S) for (let x = 0; x < MAP.w; x += S) visit(x, z, LEVELS - 1);
    a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; this.geometry.instanceCount = this.patches = n;
  }
  // Unggah ulang satu lapisan dari memori Rust.
  pull(name, ptr, bytes) { const t = this.U[name].value; t.image.data.set(new Uint8Array(this.api.memory.buffer, ptr, bytes)); t.needsUpdate = true; }
}
