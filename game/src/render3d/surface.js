// Permukaan prajurit: tekstur wajah dan bahan dalam satu susunan lapis, warna faksi, dan detail PBR untuk jarak dekat.
// Lapis 0.. = wajah tiap jenis model berurutan, lalu bahan. Angka `bahan` per titik dari Blender: bagian bulat = lapis bahan
// (-1 = kulit), pecahan = bobot warna faksi × 0,9. Urutan bahan sama dengan tools/blender/textures.py.
import * as THREE from 'three';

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

export function arrayTexture(strips, size, srgb) {
  const data = new Uint8Array(strips.reduce((n, s) => n + s.length, 0)); let at = 0;
  for (const s of strips) { data.set(s, at); at += s.length; }
  const t = new THREE.DataArrayTexture(data, size, size, data.length / (size * size * 4));
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

// `skin`: { color, detail, team, faceFrom, faces, matFrom }. `rich` = LOD0: normal, kekasaran, dan logam dari tekstur detail.
// `perSoldier` = wajah dipilih dari atribut instance `look`; kalau tidak, dari uniform faceLayer (potret).
export function dress(skin, { rich = false, perSoldier = true } = {}) {
  const f = shader => {
    Object.assign(shader.uniforms, { kulit: { value: skin.color }, detail: { value: skin.detail }, teamColor: { value: skin.team }, faceLayer: { value: skin.faceFrom } });
    shader.vertexShader = `attribute float bahan; ${perSoldier ? 'attribute vec2 look;' : ''} uniform vec3 teamColor; uniform float faceLayer; varying vec2 vKulitUv; flat varying float vLapis;\n` + shader.vertexShader
      .replace('#include <color_vertex>', `#include <color_vertex>
        float lapis = floor(bahan + 0.01), bobot = clamp((bahan - lapis) / 0.9, 0.0, 1.0), acak = ${perSoldier ? 'look.y' : '0.5'};
        vKulitUv = uv; vLapis = lapis < 0.0 ? ${perSoldier ? `faceLayer + float(int(look.y * ${skin.faces}.0) % ${skin.faces})` : 'faceLayer'} : lapis + ${skin.matFrom}.0;
        vColor.rgb *= mix(vec3(lapis < 0.0 ? 1.0 : 0.86 + 0.28 * fract(acak * 7.3)), teamColor * (0.78 + 0.44 * fract(acak * 5.7)), bobot);`);
    shader.fragmentShader = 'precision highp sampler2DArray; uniform sampler2DArray kulit; uniform sampler2DArray detail; varying vec2 vKulitUv; flat varying float vLapis;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', 'diffuseColor.rgb *= texture(kulit, vec3(vKulitUv, vLapis)).rgb;');
    if (!rich) return;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', `
        int bahanKe = int(vLapis + 0.5) - ${skin.matFrom};
        vec3 rinci = bahanKe < 0 ? vec3(0.5, 0.5, 0.52) : texture(detail, vec3(vKulitUv, float(bahanKe))).xyz;
        float roughnessFactor = max(rinci.z, 0.08);`)
      .replace('#include <metalnessmap_fragment>', `const float LOGAM[${LAYERS}] = float[${LAYERS}](${METAL.map(v => v.toFixed(2)).join(', ')}); float metalnessFactor = bahanKe < 0 ? 0.0 : LOGAM[bahanKe];`)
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
