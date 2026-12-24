// Permukaan prajurit: tekstur wajah dan bahan dalam satu susunan lapis, warna faksi, dan detail PBR untuk jarak dekat.
// Lapis 0.. = wajah tiap jenis model berurutan, lalu bahan. Angka `bahan` per titik dari Blender: bagian bulat = lapis bahan
// (-1 = kulit), pecahan = bobot warna faksi × 0,9. Urutan bahan sama dengan tools/blender/textures.py.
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

export const LAYERS = 9, SIZE = 256;
const METAL = [0, 0, 0, 0.25, 0.85, 0, 0, 0.95, 0];

// Baca berkas WebP berisi gambar persegi bertumpuk, kembalikan RGBA semua lapis.
// `to` = ukuran lapis hasil, bila berbeda dari ukuran di berkas.
export async function readStrip(url, size, to = size) {
  const res = await fetch(url); if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const bmp = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  if (bmp.width !== size || bmp.height % size) throw new Error(`${url}: ukuran ${bmp.width}x${bmp.height}, seharusnya kelipatan ${size}`);
  const g = new OffscreenCanvas(to, bmp.height * to / size).getContext('2d', { willReadFrequently: true });
  g.drawImage(bmp, 0, 0, to, g.canvas.height); bmp.close();
  return new Uint8Array(g.getImageData(0, 0, to, g.canvas.height).data.buffer);
}

// Nilai logam tiap bahan ditaruh di kanal alfa tekstur detail. Tabel konstanta yang diindeks per piksel mahal di Direct3D.
export function detailTexture(strip) {
  const n = SIZE * SIZE * 4; for (let k = 0; k < LAYERS; k++) for (let i = k * n + 3; i < (k + 1) * n; i += 4) strip[i] = Math.round(METAL[k] * 255);
  return arrayTexture([strip], SIZE, false);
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
// Tiap segitiga hanya memakai satu lapis, jadi nilainya tetap sama.
// `perSoldier` = wajah dipilih dari atribut instance `look`; kalau tidak, dari uniform faceLayer (potret).
export function dress(skin, { rich = false, perSoldier = true } = {}) {
  const f = shader => {
    Object.assign(shader.uniforms, { kulit: { value: skin.color }, detail: { value: skin.detail }, teamColor: { value: skin.team }, faceLayer: { value: skin.faceFrom } });
    shader.vertexShader = `attribute float bahan; ${perSoldier ? 'attribute vec2 look;' : ''} uniform vec3 teamColor; uniform float faceLayer; varying vec2 vKulitUv; varying float vLapis;\n` + shader.vertexShader
      .replace('#include <color_vertex>', `#include <color_vertex>
        float lapis = floor(bahan + 0.01), bobot = clamp((bahan - lapis) / 0.9, 0.0, 1.0), acak = ${perSoldier ? 'look.y' : '0.5'};
        vKulitUv = uv; vLapis = lapis < 0.0 ? ${perSoldier ? `faceLayer + float(int(look.y * ${skin.faces}.0) % ${skin.faces})` : 'faceLayer'} : lapis + ${skin.matFrom}.0;
        vColor.rgb *= mix(vec3(lapis < 0.0 ? 1.0 : 0.86 + 0.28 * fract(acak * 7.3)), teamColor * (0.78 + 0.44 * fract(acak * 5.7)), bobot);`);
    shader.fragmentShader = 'precision highp sampler2DArray; uniform sampler2DArray kulit; uniform sampler2DArray detail; varying vec2 vKulitUv; varying float vLapis;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', 'diffuseColor.rgb *= texture(kulit, vec3(vKulitUv, floor(vLapis + 0.5))).rgb;');
    if (!rich) return;
    const sample = `int bahanKe = int(vLapis + 0.5) - ${skin.matFrom};
        vec4 rinci = bahanKe < 0 ? vec4(0.5, 0.5, 0.52, 0.0) : texture(detail, vec3(vKulitUv, float(bahanKe)));`;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <specularmap_fragment>', '#include <specularmap_fragment>\n' + sample).replace('#include <lights_phong_fragment>', CHEAP) // hanya ada di MeshPhongMaterial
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
  f.key = `prajurit${rich ? '+kaya' : ''}${perSoldier ? '' : '+potret'}${skin.faces}/${skin.matFrom}`;
  return f;
}
