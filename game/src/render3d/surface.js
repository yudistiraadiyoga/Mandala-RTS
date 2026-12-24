// Permukaan prajurit: tekstur wajah dan bahan dalam satu susunan lapis, warna faksi, dan detail PBR untuk jarak dekat.
// Lapis 0.. = wajah tiap kawasan berurutan, lalu bahan. Atribut per titik dari Blender (tools/blender/glb.py): rupa.x = lapis bahan + 1
// (0 = kulit), warna.a = bobot warna faksi, uv × 1024. Urutan bahan sama dengan tools/blender/textures.py.
import * as THREE from 'three';

// Pencahayaan LOD0 di medan perang: kilap Blinn-Phong yang mengikuti kekasaran dan logam tiap bahan, ditambah pantulan langit dari
// rumus. PBR penuh Three.js menghabiskan 7 ms GPU untuk 48 prajurit di FirePro; potret tetap memakainya.
const CHEAP = `#include <lights_phong_fragment>
  float kasar = max(rinci.z, 0.08), licin = kasar * kasar;
  material.diffuseColor = diffuseColor.rgb * (1.0 - rinci.w); material.specularColor = mix(vec3(0.04), diffuseColor.rgb, rinci.w);
  material.specularShininess = min(2.0 / (licin * licin) - 2.0, 400.0); material.specularStrength = 1.0;
  float arah = dot(reflect(-normalize(vViewPosition), normal), viewMatrix[1].xyz);
  vec3 langit = mix(mix(vec3(0.07, 0.05, 0.03), vec3(0.025, 0.018, 0.01), max(-arah, 0.0)), mix(vec3(1.0, 0.81, 0.58), vec3(0.28, 0.45, 0.69), max(arah, 0.0)), smoothstep(-kasar, kasar, arah));
  totalEmissiveRadiance += langit * material.specularColor * (1.1 - 0.5 * kasar);`;

// Pola bercak bersama untuk noda di badan dan di tanah: derau empat ukuran yang bisa diulang tanpa sambungan.
export const blotch = (() => {
  const n = 128, v = new Float32Array(n * n); let seed = 7;
  const next = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (const [cells, w] of [[4, 0.42], [8, 0.28], [16, 0.18], [32, 0.12]]) {
    const g = Float32Array.from({ length: cells * cells }, next), at = (x, y) => g[(y % cells) * cells + x % cells], e = t => t * t * (3 - 2 * t);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const X = x * cells / n, Y = y * cells / n, a = Math.floor(X), b = Math.floor(Y), i = e(X - a), j = e(Y - b); v[y * n + x] += w * ((at(a, b) * (1 - i) + at(a + 1, b) * i) * (1 - j) + (at(a, b + 1) * (1 - i) + at(a + 1, b + 1) * i) * j); }
  }
  // Urutkan menjadi peringkat, supaya ambang 0,3 benar-benar menutup 30% permukaan.
  const order = [...v.keys()].sort((a, b) => v[a] - v[b]), px = new Uint8Array(n * n); order.forEach((k, r) => { px[k] = r * 255 / (n * n - 1); });
  const t = new THREE.DataTexture(px, n, n, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
})();
// Pola yang sama dengan mipmap, untuk tanah dan bangunan yang juga dilihat dari jauh.
export const grain = (() => { const t = blotch.clone(); t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; })();

// Noda darah: paling tebal di dada, lengan, dan muka, dan tidak pernah menutup seluruh badan.
const BLOOD = `
  float basah = 0.0;
  if (vDarah > 0.02) {
    float bercak = textureLod(bercakDarah, vec2(vDiam.x + vDiam.z * 0.6, vDiam.y + vDiam.z * 0.35) * 2.1 + vDiam.w, 0.0).r;
    float luas = min(vDarah, 1.0) * mix(0.16, 0.52, smoothstep(0.35, 1.25, vDiam.y)) + step(1.5, vDarah);
    basah = smoothstep(1.0 - luas, 1.05 - luas, bercak);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10, 0.005, 0.004) * (0.6 + 0.5 * bercak), basah * 0.9);
  }`;
const FLAT_BLOOD = '\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.004, 0.003), min(vDarah, 1.0) * 0.3);';

export const LAYERS = 15, SIZE = 256;
const METAL = [0, 0, 0, 0.25, 0.85, 0, 0, 0.95, 0, 0.7, 0.15, 0, 0, 0.1, 0.05];

// Baca berkas WebP berisi gambar persegi bertumpuk, kembalikan { data: RGBA semua lapis, size: ukuran satu lapis }.
// `size` = ukuran baku; berkas dari Blender bermutu tinggi (MANDALA_MUTU=2) dua kali lebih besar. `to` = ukuran lapis hasil, bila harus sama dengan tekstur lain.
export async function readStrip(url, size, to = 0) {
  const res = await fetch(url); if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const bmp = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const w = bmp.width; if ((w !== size && w !== size * 2) || bmp.height % w) throw new Error(`${url}: ukuran ${w}x${bmp.height}, seharusnya lebar ${size} atau ${size * 2}`);
  to ||= w; const g = new OffscreenCanvas(to, bmp.height * to / w).getContext('2d', { willReadFrequently: true });
  g.drawImage(bmp, 0, 0, to, g.canvas.height); bmp.close();
  return { data: new Uint8Array(g.getImageData(0, 0, to, g.canvas.height).data.buffer), size: to };
}

// Nilai logam tiap bahan ditaruh di kanal alfa tekstur detail. Tabel konstanta yang diindeks per piksel mahal di Direct3D.
export function detailTexture({ data: strip, size }) {
  const n = size * size * 4; for (let k = 0; k < LAYERS; k++) for (let i = k * n + 3; i < (k + 1) * n; i += 4) strip[i] = Math.round(METAL[k] * 255);
  return arrayTexture([strip], size, false);
}

export function arrayTexture(strips, size, srgb) {
  const data = new Uint8Array(strips.reduce((n, s) => n + s.length, 0)); let at = 0;
  for (const s of strips) { data.set(s, at); at += s.length; }
  const t = new THREE.DataArrayTexture(data, size, size, data.length / (size * size * 4));
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

// `skin`: { color, detail, team, faceFrom, faces, matFrom }. `rich` = LOD0: normal, kekasaran, dan logam dari tekstur detail.
// `vLapis` sengaja tidak `flat`: di Direct3D, ANGLE meniru `flat` dengan geometry shader, dan GPU jadi 2-3 kali lebih lambat.
// Tiap segitiga hanya memakai satu lapis, jadi nilainya tetap sama. Angka per jenis pasukan lewat uniform, jadi satu program untuk semuanya.
// `perSoldier` = wajah dan warna bulu kuda dipilih dari atribut instance `look`; kalau tidak, dari uniform (potret).
// `stain` = uniform { value } 0..1 untuk noda darah (anim.w dari simulasi). `far` = LOD jauh: noda rata tanpa pola.
// `declared` = atribut `rupa` sudah dideklarasikan oleh skin.js.
export function dress(skin, { rich = false, perSoldier = true, stain = null, far = false, declared = perSoldier } = {}) {
  const f = shader => {
    Object.assign(shader.uniforms, { kulit: { value: skin.color }, detail: { value: skin.detail }, teamColor: { value: skin.team }, wajahDari: { value: [skin.faceFrom, skin.faces, skin.matFrom] } });
    if (stain) { shader.uniforms.goreStain = stain; shader.uniforms.bercakDarah = { value: blotch }; }
    shader.vertexShader = `${declared ? '' : 'attribute vec4 rupa;'} attribute vec4 warna; ${perSoldier ? 'attribute vec3 look;' : ''} ${stain ? 'uniform float goreStain; varying float vDarah; varying vec4 vDiam;' : ''} uniform vec3 teamColor; uniform vec3 wajahDari; varying vec2 vKulitUv; varying float vLapis;\n` + shader.vertexShader
      .replace('#include <color_vertex>', `
        float acak = ${perSoldier ? 'look.y' : '0.5'};
        vKulitUv = uv / 1024.0; vLapis = rupa.x < 0.5 ? wajahDari.x + ${perSoldier ? 'mod(floor(look.y * wajahDari.y) + rupa.z, wajahDari.y)' : '0.0'} : rupa.x - 1.0 + wajahDari.z;
        vColor.rgb = pow(warna.rgb, vec3(2.2)) * mix(vec3(rupa.x < 0.5 ? 1.0 : 0.86 + 0.28 * fract(acak * 7.3)), teamColor * (0.78 + 0.44 * fract(acak * 5.7)), warna.a);
        if (rupa.z > 0.5 && rupa.z < 1.5) { // bulu kuda: jagung, cokelat, hitam, kelabu, putih gading, atau merah bata
          float c = fract(acak * 3.7) * 6.0;
          vColor.rgb *= c < 1.5 ? vec3(0.30, 0.13, 0.055) : c < 3.0 ? vec3(0.15, 0.065, 0.035) : c < 3.8 ? vec3(0.045, 0.038, 0.036) : c < 4.6 ? vec3(0.40, 0.38, 0.36) : c < 5.0 ? vec3(0.74, 0.68, 0.58) : vec3(0.40, 0.18, 0.07);
        }
        ${stain ? 'vDarah = anim.w * goreStain; if (sendiPutus() >= 0) vDarah = 2.0; vDiam = vec4(position, look.y * 7.0);' : ''}`);
    shader.fragmentShader = 'precision highp sampler2DArray; uniform sampler2DArray kulit; uniform sampler2DArray detail; uniform vec3 wajahDari; varying vec2 vKulitUv; varying float vLapis;' + (stain ? 'varying float vDarah; varying vec4 vDiam; uniform sampler2D bercakDarah;\n' : '\n') + shader.fragmentShader
      .replace('#include <map_fragment>', 'diffuseColor.rgb *= texture(kulit, vec3(vKulitUv, floor(vLapis + 0.5))).rgb;' + (stain ? far ? FLAT_BLOOD : BLOOD : ''));
    if (!rich) return;
    const sample = `int bahanKe = int(vLapis + 0.5) - int(wajahDari.z + 0.5);
        vec4 rinci = bahanKe < 0 ? vec4(0.5, 0.5, 0.52, 0.0) : texture(detail, vec3(vKulitUv, float(bahanKe)));`;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <specularmap_fragment>', '#include <specularmap_fragment>\n' + sample + (stain ? ' rinci.z = mix(rinci.z, 0.22, basah);' : '')).replace('#include <lights_phong_fragment>', CHEAP) // hanya ada di MeshPhongMaterial
      .replace('#include <roughnessmap_fragment>', `
        ${sample}
        float roughnessFactor = max(rinci.z, 0.08);`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = rinci.w;')
      .replace('#include <normal_fragment_maps>', `if (bahanKe >= 0) {
        vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vKulitUv), s1 = dFdy(vKulitUv);
        vec3 a = cross(q1, normal), b = cross(normal, q0), tx = a * s0.x + b * s1.x, ty = a * s0.y + b * s1.y;
        float besar = max(dot(tx, tx), dot(ty, ty)), skala = besar == 0.0 ? 0.0 : inversesqrt(besar);
        vec2 miring = rinci.xy * 2.0 - 1.0; normal = normalize(normal * sqrt(max(1.0 - dot(miring, miring), 0.05)) + (tx * miring.x + ty * miring.y) * skala);
      }`);
  };
  f.key = `prajurit${rich ? '+kaya' : ''}${stain ? far ? '+darahjauh' : '+darah' : ''}${perSoldier ? '' : '+potret'}${declared ? '' : '+lepas'}`;
  return f;
}
