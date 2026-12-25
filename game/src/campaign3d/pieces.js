// Miniatur peta: semua bentuk dari peta.glb digambar dengan instancing. Pemakai menaruh benda lewat put() di antara begin() dan end().
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { unpack } from '../render3d/glb.js';

const FACES = 36, base = new URL('../../assets/models/', import.meta.url).href;
export const FACE_ROW = { nusantara: 0, tenggara: 4, tiongkok: 8, korea: 12, jepang: 16, india: 20, persia: 24, stepa: 28, portugal: 32 };

export async function loadPieces() {
  const [gltf, face] = await Promise.all([fetch(base + 'peta.glb').then(async r => { if (!r.ok) throw new Error(`peta.glb: ${r.status}`); return new GLTFLoader().parseAsync(await unpack(await r.arrayBuffer()), ''); }), new THREE.TextureLoader().loadAsync(base + 'peta-wajah.webp')]);
  face.colorSpace = THREE.SRGBColorSpace; face.flipY = false; face.anisotropy = 4;
  const shapes = {};
  gltf.scene.traverse(o => {
    if (!o.isMesh) return;
    const a = o.geometry.attributes, n = a.position.count, col = new Uint8ClampedArray(n * 4), bahan = a._bahan, uv = new Float32Array(n * 2), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), s = o.scale.x; // berkas yang dimampatkan menyimpan letak sebagai int16 dan skalanya di node
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { pos[i * 3 + k] = a.position.getComponent(i, k) * s; nor[i * 3 + k] = a.normal.getComponent(i, k); }
    // Warna disimpan sebagai sRGB; shader mengubahnya ke linear.
    for (let i = 0; i < n; i++) { const b = bahan.getX(i), layer = Math.floor(b + 0.01), team = layer < 0 ? 0 : (b - layer) / 0.9; col[i * 4] = a.color.getX(i) * 255; col[i * 4 + 1] = a.color.getY(i) * 255; col[i * 4 + 2] = a.color.getZ(i) * 255; col[i * 4 + 3] = (layer + 1) * 40 + Math.round(Math.min(1, team) * 32); uv[i * 2] = a.uv.getX(i); uv[i * 2 + 1] = a.uv.getY(i); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('rupa', new THREE.BufferAttribute(col, 4, true)); g.setIndex(o.geometry.index); g.computeBoundingBox();
    shapes[o.name] = g;
  });
  return { shapes, face };
}

const HEAD_V = `
attribute vec4 rupa; attribute vec4 corak; uniform float waktu;
varying float vNasib; varying vec3 vDunia; varying vec3 vArah; varying vec4 vRupa; varying vec4 vCorak; varying vec2 vUv2; varying float vLapis; varying float vTim;
`;
const BODY_V = `
float kode = floor(rupa.a * 255.0 + 0.5); vLapis = floor(kode / 40.0) - 1.0; vTim = (kode - (vLapis + 1.0) * 40.0) / 32.0;
float nasib = floor(corak.a / 128.0 + 0.001), baris = corak.a - nasib * 128.0, jalan = step(63.5, baris); vNasib = nasib; vRupa = rupa; vCorak = vec4(corak.rgb, baris - jalan * 64.0);
vDunia = (instanceMatrix * vec4(position, 1.0)).xyz; vArah = mat3(instanceMatrix) * normal; vUv2 = uv;
vec3 transformed = position;
if (jalan > 0.0) { // langkah kaki dan ayunan badan
  float kaki = max(0.0, 0.85 - position.y), l = waktu * 11.0 + sign(position.x) * 1.5708 + step(0.0, position.z) * 3.14159; transformed.z += sin(l) * kaki * 0.42; transformed.y += abs(sin(waktu * 11.0)) * 0.05 + max(0.0, cos(l)) * kaki * 0.10;
}
if (vLapis == 1.0) { // kain panji
  float fase = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.4;
  float g = sin(waktu * 5.0 - uv.x * 6.0 + fase) * uv.x * 0.13; transformed += normal * g; transformed.y -= uv.x * uv.x * 0.06;
}
`;
const HEAD_F = `
uniform sampler2D wajah, pola; uniform float waktu, salju, basah, rinci; uniform vec4 lihat;
varying float vNasib; varying vec3 vDunia; varying vec3 vArah; varying vec4 vRupa; varying vec4 vCorak; varying vec2 vUv2; varying float vLapis; varying float vTim;
`;
// Atap dan tembok di antara kamera dan titik yang dilihat menjadi kasa tipis. lihat = titik itu dan lebar celahnya; 0 = tidak dipakai.
export const CELAH_F = `if (lihat.w > 0.0) {
  vec3 garis = lihat.xyz - cameraPosition, q = vDunia - cameraPosition; float maju = dot(q, garis) / dot(garis, garis);
  if (maju < 0.93) { float tepi = length(q - garis * maju) / (length(garis) * lihat.w * max(maju, 0.02)); vec2 k = mod(floor(gl_FragCoord.xy), 4.0); if (fract((k.x * 5.0 + k.y * 11.0) / 16.0 + 0.03) > max(0.10, smoothstep(0.75, 1.1, tepi) + smoothstep(0.86, 0.93, maju))) discard; }
}
`;
const COLOR_F = `
float lapis = floor(vLapis + 0.5); vec3 w;
if (lapis < 0.0) { float baris = floor(vCorak.a + 0.01); w = texture2D(wajah, vec2(vUv2.x, (baris + clamp(vUv2.y, 0.01, 0.99)) / ${FACES.toFixed(1)})).rgb * pow(vRupa.rgb, vec3(1.4)); }
else {
  vec3 tim = pow(vCorak.rgb, vec3(2.2)); w = pow(vRupa.rgb, vec3(2.2)); w = mix(w, w * tim, clamp(vTim, 0.0, 1.0));
}
${CELAH_F}// Dari dekat (medan laga): serat dan retak dari pola yang diproyeksikan dari tiga arah, daun berlubang, benda hangus, dan pohon tembus pandang.
if (vUv2.x > 0.75 && rinci > 1.5) { vec2 u = vUv2 - 1.5; float r = dot(u, u) * 4.0, pucuk = texture2D(pola, vUv2 * 0.85 + vCorak.rg).r; if (pucuk < 0.30 + 0.62 * r * r) discard; w *= 0.52 + 0.52 * pucuk; } // lembar daun: satu bacaan tekstur saja, karena berlapis-lapis
else if (rinci > 0.0) {
  vec3 a = abs(vArah); vec2 p = a.y > a.x && a.y > a.z ? vDunia.xz : a.x > a.z ? vDunia.zy : vDunia.xy; float daun = lapis == 0.0 && rinci > 1.5 && vUv2.x > -0.5 ? vTim : 0.0;
  float halus = daun > 0.5 ? 0.5 * (texture2D(pola, p * 1.3).r + texture2D(pola, p.yx * 2.9 + 0.2).r) : texture2D(pola, p * 0.55).r, kasar = texture2D(pola, p * 0.11 + 0.37).r; w *= 0.62 + 0.52 * halus + 0.34 * kasar;
  if (daun > 0.5) { w *= 0.55 + 0.45 * smoothstep(0.3, 0.6, halus); if (halus < 0.36) discard; }
  if (rinci < 1.5) {
    float abu = dot(w, vec3(0.3, 0.59, 0.11)); w = mix(vec3(abu), w, 0.72) * 0.86; // warna peta dibuat cerah untuk dilihat dari langit; di tanah lebih kusam
    bool atap = a.y > 0.25 && a.y < 0.97; float lajur = abs(fract(vDunia.y * (atap ? 4.2 : 1.6)) - 0.5); if (a.y < 0.97) w *= 1.0 - (atap ? 0.34 : 0.22) * smoothstep(atap ? 0.30 : 0.42, 0.49, lajur);
    if (atap) { float genting = abs(fract((a.x > a.z ? vDunia.z : vDunia.x) * 3.1) - 0.5); w *= 0.88 + 0.2 * genting; }
  }
}
if (rinci > 1.5) { float dekat = distance(vDunia, cameraPosition); if (vUv2.x < -0.5) dekat = dekat * 0.36 - 2.0; if (dekat < 9.0) { vec2 k = mod(floor(gl_FragCoord.xy), 4.0); if (fract((k.x * 5.0 + k.y * 11.0) / 16.0 + 0.03) > (dekat - 5.0) / 4.0) discard; } } // ranting di depan kamera tidak menutupi layar; inti tajuk sudah hilang pada jarak 20-30 meter
if (mod(vNasib, 2.0) > 0.5) w = mix(vec3(0.018, 0.015, 0.013), w, 0.08);
if (vNasib > 1.5) { vec2 k = mod(floor(gl_FragCoord.xy), 2.0); if (k.x + k.y != 1.0 || mod(floor(gl_FragCoord.y / 2.0), 2.0) > 0.5 && k.x > 0.5) discard; }
diffuseColor.rgb = w;
`;
const LIGHT_F = `
if (lapis == 2.0) outgoingLight = vRupa.rgb * (1.1 + 0.5 * sin(waktu * 9.0 + vCorak.a * 7.0));
float tinta = step(0.25, fract(vCorak.a + 0.01));
if (tinta > 0.0) { float k = dot(outgoingLight, vec3(0.3, 0.59, 0.11)); outgoingLight = mix(vec3(0.05, 0.045, 0.045), vec3(0.62, 0.52, 0.36), smoothstep(0.02, 0.5, k)); }
`;

// Pohon medan laga punya shader sendiri. Lembar daun bertumpuk-tumpuk, jadi pekerjaan per piksel di sini paling mahal di seluruh hutan:
// warna dan kadar tembus pandang cukup dihitung per titik, lalu tiap piksel daun hanya membaca satu tekstur dan membandingkan satu angka.
// Lembar daun tidak ditipiskan per piksel: `helai` memuat titik tengah lembar dan 2 + gilirannya, dan lembar yang belum kebagian giliran
// menciut ke titik itu, sehingga kartu grafis tidak mengisi satu piksel pun untuknya. Bentuk tanpa `helai` membaca nilai bawaan (0, 0, 0, 1).
const TREE_V = `
vWarna = pow(vRupa.rgb, vec3(2.2)); vWarna = mix(vWarna, vWarna * pow(corak.rgb, vec3(2.2)), clamp(vTim, 0.0, 1.0)); if (mod(nasib, 2.0) > 0.5) vWarna = vWarna * 0.08 + 0.014;
bool lembar = helai.w > 1.5; vec3 pusat = lembar ? (instanceMatrix * vec4(helai.xyz, 1.0)).xyz : vDunia;
float dekat = distance(pusat, cameraPosition), celah = 1.0; if (uv.x < -0.5) dekat = dekat * 0.36 - 2.0; // inti tajuk sudah hilang pada jarak 20-30 meter
if (lihat.w > 0.0) { // pohon di antara kamera dan titik yang dilihat
  vec3 garis = lihat.xyz - cameraPosition, q = pusat - cameraPosition; float maju = dot(q, garis) / dot(garis, garis);
  if (maju < 0.93) celah = max(0.10, smoothstep(0.75, 1.1, length(q - garis * maju) / (length(garis) * lihat.w * max(maju, 0.02))) + smoothstep(0.86, 0.93, maju));
}
if (lembar) { // ranting di depan kamera menghilang; tanpa inti yang menutupi sisi belakangnya, tajuk dekat cukup memakai sebagian lembar
  float ada = min(clamp((dekat - 6.0) / 8.0, 0.0, 1.0) * mix(lebat, 1.0, smoothstep(18.0, 36.0, dekat)), celah > 0.99 ? 1.0 : celah * 0.8); if (nasib > 1.5) ada = min(ada, 0.6);
  transformed = mix(helai.xyz, transformed, clamp((ada * 1.15 - (helai.w - 2.0)) / 0.15, 0.0, 1.0)); vAda = nasib > 1.5 ? 0.625 : 1.0;
} else { if (uv.x < -0.5) celah *= celah; vAda = min((dekat - 5.0) / 4.0, celah); // inti lebih cepat tembus daripada lembarnya
  if (nasib > 1.5) vAda = min(vAda, 0.375); }
`;
const TREE_F = `
if (vAda < 1.0) { vec2 k = mod(floor(gl_FragCoord.xy), 4.0); if (fract((k.x * 5.0 + k.y * 11.0) / 16.0 + 0.03) > vAda) discard; }
vec3 w = vWarna;
if (vUv2.x > 0.75) { vec2 u = vUv2 - 1.5; float pucuk = texture2D(pola, vUv2 * 0.85 + vCorak.rg).r; if (pucuk < 0.30 + 9.92 * dot(u, u) * dot(u, u)) discard; w *= 0.52 + 0.52 * pucuk; }
else {
  vec3 a = abs(vArah); vec2 p = a.y > a.x && a.y > a.z ? vDunia.xz : a.x > a.z ? vDunia.zy : vDunia.xy; bool daun = vUv2.x > -0.5 && vTim > 0.5 && vLapis < 0.5;
  float halus = daun ? 0.5 * (texture2D(pola, p * 1.3).r + texture2D(pola, p.yx * 2.9 + 0.2).r) : texture2D(pola, p * 0.55).r; w *= 0.62 + 0.52 * halus + 0.34 * texture2D(pola, p * 0.11 + 0.37).r;
  if (daun) { w *= 0.55 + 0.45 * smoothstep(0.3, 0.6, halus); if (halus < 0.36) discard; }
}
diffuseColor.rgb = w;
`;

export class Stock extends THREE.Group {
  constructor({ shapes, face }, uniforms, { shadow = true, trees = false } = {}) {
    super(); this.shapes = shapes; this.sets = {}; this.shadow = shadow; this.U = { wajah: { value: face }, salju: { value: 0 }, basah: { value: 0 }, waktu: { value: 0 }, rinci: { value: 0 }, pola: { value: null }, lihat: { value: new THREE.Vector4(0, 0, 0, 0) }, lebat: { value: 1 }, ...uniforms };
    this.mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    this.mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.U);
      if (trees) {
        const own = 'varying vec3 vWarna; varying float vAda;';
        s.vertexShader = own + 'attribute vec4 helai; uniform vec4 lihat; uniform float lebat;' + HEAD_V + s.vertexShader.replace('#include <begin_vertex>', BODY_V + TREE_V); s.fragmentShader = own + HEAD_F + s.fragmentShader.replace('#include <color_fragment>', TREE_F); return;
      }
      s.vertexShader = HEAD_V + s.vertexShader.replace('#include <begin_vertex>', BODY_V);
      s.fragmentShader = HEAD_F + s.fragmentShader.replace('#include <color_fragment>', COLOR_F).replace('#include <opaque_fragment>', LIGHT_F + '#include <opaque_fragment>');
    };
    this.mat.customProgramCacheKey = () => trees ? 'pohon' : 'benda';
    this.matrixAutoUpdate = false;
  }
  begin() { for (const k in this.sets) this.sets[k].count = 0; }
  // Menaruh satu benda. Untuk medan laga, `face` + 128 = hangus dan + 256 = tembus pandang. `turn` putaran radian, `s` skala, `sy` skala tinggi, `sz` skala panjang, `face` baris wajah + 0,5 bila digambar sebagai tinta.
  put(name, x, y, z, turn, s, color, face = 0, sy = s, sz = s) {
    let m = this.sets[name];
    if (!m || m.count >= m.room) m = this.grow(name, m);
    const i = m.count++, a = m.instanceMatrix.array, o = i * 16, c = Math.cos(turn), q = Math.sin(turn);
    a[o] = c * s; a[o + 1] = 0; a[o + 2] = -q * s; a[o + 3] = 0; a[o + 4] = 0; a[o + 5] = sy; a[o + 6] = 0; a[o + 7] = 0; a[o + 8] = q * sz; a[o + 9] = 0; a[o + 10] = c * sz; a[o + 11] = 0; a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1;
    const k = m.corak.array, p = i * 4; k[p] = color.r; k[p + 1] = color.g; k[p + 2] = color.b; k[p + 3] = face;
  }
  // Seperti put(), dengan matriks bebas: kapal yang oleng, layar, dan awaknya.
  set(name, matrix, color, face = 0) {
    let m = this.sets[name]; if (!m || m.count >= m.room) m = this.grow(name, m);
    const i = m.count++, k = m.corak.array, p = i * 4; m.instanceMatrix.array.set(matrix.elements, i * 16); k[p] = color.r; k[p + 1] = color.g; k[p + 2] = color.b; k[p + 3] = face;
  }
  grow(name, old) {
    const shape = this.shapes[name]; if (!shape) throw new Error(`bentuk "${name}" tidak ada di peta.glb`);
    const room = old ? old.room * 2 : 16, g = new THREE.BufferGeometry(); for (const k in shape.attributes) g.setAttribute(k, shape.attributes[k]); g.setIndex(shape.index);
    const m = new THREE.InstancedMesh(g, this.mat, room), corak = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4); g.setAttribute('corak', corak); corak.setUsage(THREE.DynamicDrawUsage); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.corak = corak; m.room = room; m.count = 0; m.frustumCulled = false; m.castShadow = this.shadow; m.matrixAutoUpdate = false;
    if (old) { m.instanceMatrix.array.set(old.instanceMatrix.array); corak.array.set(old.corak.array); m.count = old.count; this.remove(old); old.geometry.dispose(); old.dispose(); }
    this.add(m); this.sets[name] = m; return m;
  }
  end() {
    for (const k in this.sets) { const m = this.sets[k]; m.visible = m.count > 0; if (!m.count) continue; for (const [a, w] of [[m.instanceMatrix, 16], [m.corak, 4]]) { a.clearUpdateRanges(); a.addUpdateRange(0, m.count * w); a.needsUpdate = true; } }
  }
}

// Warna kerajaan sebagai tiga angka sRGB 0..1.
const cache = {};
export const tint = hex => cache[hex] ||= { r: parseInt(hex.slice(1, 3), 16) / 255, g: parseInt(hex.slice(3, 5), 16) / 255, b: parseInt(hex.slice(5, 7), 16) / 255 };
