// Prajurit bertulang yang digambar ribuan sekaligus. Semua gerak ada di satu tekstur (gerak.bin): matriks 3×4 tiap tulang di setiap
// frame setiap klip, dipakai bersama oleh semua jenis pasukan. Vertex shader mencampur paling banyak dua tulang per titik, jadi
// CPU tidak bekerja sama sekali dan memori GPU hanya 1,5 MB untuk 17 himpunan gerak.
//
// Kepala LOD0 berbeda untuk tiap prajurit: titiknya dibaca dari tekstur wajah (baris = wajah, lalu selisih ekspresi).
import * as THREE from 'three';

export const FRAMES = 16; // per klip; frame terakhir menyambung ke frame pertama
export const CLIPS = ['idle', 'walk', 'run', 'guard', 'attack', 'parry', 'block', 'dodge', 'hurt', 'finish', 'die_back', 'die_front'], EXPRESSIONS = ['focus', 'shout', 'pain', 'panic', 'dead']; // urutan sama dengan enum di Rust
const WIDE = 1024; // lebar tekstur gerak

export function dataTexture(data, w, h, type, internalFormat) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, type);
  t.internalFormat = internalFormat; t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
}
const half = THREE.DataUtils.toHalfFloat, snorm = v => Math.round(Math.max(-1, Math.min(1, v)) * 127);

export function motionTexture(buffer) {
  const src = new Uint16Array(buffer), h = Math.ceil(src.length / 4 / WIDE), data = new Uint16Array(WIDE * h * 4); data.set(src);
  return dataTexture(data, WIDE, h, THREE.HalfFloatType, 'RGBA16F');
}

// Bentuk wajah dan ekspresi. faces: [{ pos, nor }] utuh; expressions: selisihnya dihitung dari `base`.
export function faceTextures(base, faces, expressions) {
  const w = base.pos.length / 3, h = faces.length + expressions.length + 1, pos = new Uint16Array(w * h * 4), nor = new Int8Array(w * h * 4);
  const put = (row, s, from) => {
    for (let i = 0, o = row * w * 4; i < w * 3; i += 3, o += 4) for (let k = 0; k < 3; k++) {
      pos[o + k] = half(s.pos[i + k] - (from ? from.pos[i + k] : 0)); nor[o + k] = snorm((s.nor[i + k] - (from ? from.nor[i + k] : 0)) * (from ? 0.5 : 1));
    }
  };
  faces.forEach((s, k) => put(k, s)); // ekspresi 0 (fokus) selisihnya nol, jadi barisnya dibiarkan kosong
  expressions.forEach((s, k) => put(faces.length + 1 + k, s, base));
  return { pos: dataTexture(pos, w, h, THREE.HalfFloatType, 'RGBA16F'), nor: dataTexture(nor, w, h, THREE.ByteType, 'RGBA8_SNORM'), count: w, faces: faces.length };
}

// rupa.y = bagian yang bisa lepas: 1 kepala, 2 lengan bawah kanan, 3 penutup kepala, 4 perisai; 8.. = anak panah tertancap, yang justru
// hanya tampak bila bit-nya menyala. Bit look.z sama dengan `events::part` di Rust: 1 kepala, 2 lengan, 4 helm, 8 perisai, 16.. panah.
// Bagian yang lepas diringkas ke titik sendinya, jadi leher atau siku tertutup sendiri.
const PARTS = /* glsl */`
  uniform int goreParts;
  int sendiPutus() {
    int b = int(rupa.y + 0.5); if (b == 0) return -1;
    int bit = int(look.z + 0.5);
    if (b >= 8) return (bit & (16 << (b - 8))) != 0 && goreParts != 0 ? -1 : 2;
    bit &= goreParts;
    if (b == 1) return (bit & 1) != 0 ? 0 : -1;
    if (b == 2) return (bit & 2) != 0 ? 1 : -1;
    if (b == 3) return (bit & 5) != 0 ? 0 : -1;
    return (bit & 8) != 0 ? 1 : -1;
  }`;

const head = (smooth, face, parts) => /* glsl */`
  attribute vec4 anim; // klip, fase, ekspresi, darah
  attribute vec4 rupa; // lapis bahan + 1, bagian, pilihan khusus
  attribute vec4 tulang; // tulang a, tulang b, bobot a × 255
  uniform highp sampler2D gerak; uniform ivec3 himpunan; // texel pertama, tulang pertama, jumlah tulang
  mat3x4 tulangDi(int b, int row) {
    int i = himpunan.x + (row * himpunan.z + b - himpunan.y) * 3;
    return mat3x4(texelFetch(gerak, ivec2(i & ${WIDE - 1}, i >> 10), 0), texelFetch(gerak, ivec2((i + 1) & ${WIDE - 1}, (i + 1) >> 10), 0), texelFetch(gerak, ivec2((i + 2) & ${WIDE - 1}, (i + 2) >> 10), 0));
  }
  mat3x4 gerakTulang(int b) {
    float f = anim.y * ${FRAMES}.0; int row = int(anim.x) * ${FRAMES}, a = int(f) % ${FRAMES};
    ${smooth ? `float k = fract(f); return tulangDi(b, row + a) * (1.0 - k) + tulangDi(b, row + (a + 1) % ${FRAMES}) * k;` : 'return tulangDi(b, row + a);'}
  }
  mat3x4 rangka() {
    mat3x4 m = gerakTulang(int(tulang.x)); float w = tulang.z / 255.0;
    if (w < 0.99) m = m * w + gerakTulang(int(tulang.y)) * (1.0 - w);
    return m;
  }
  ${face ? /* glsl */`
  uniform sampler2D facePos; uniform sampler2D faceNor; uniform ivec2 kepala; // jumlah titik kepala, jumlah wajah
  int faceRow() { return int(look.y * float(kepala.y)) % max(kepala.y, 1); }` : ''}
  ${parts ? PARTS : ''}
  void prajurit(out vec3 p, out vec3 n) {
    mat3x4 m = rangka(); p = position; n = normal.xyz;
    ${face ? /* glsl */`
    if (gl_VertexID < kepala.x) {
      int wajah = faceRow(), rasa = kepala.y + int(anim.z);
      p = texelFetch(facePos, ivec2(gl_VertexID, wajah), 0).xyz + texelFetch(facePos, ivec2(gl_VertexID, rasa), 0).xyz;
      n = texelFetch(faceNor, ivec2(gl_VertexID, wajah), 0).xyz + 2.0 * texelFetch(faceNor, ivec2(gl_VertexID, rasa), 0).xyz;
    }` : ''}
    ${parts ? /* glsl */`
    int putus = sendiPutus();
    if (putus == 0) { m = gerakTulang(1); p = vec3(0.0, 1.50, 0.0); }
    else if (putus == 1) { m = gerakTulang(4); p = vec3(-0.222, 1.145, -0.010); }
    else if (putus == 2) p = vec3(0.0, 1.3, 0.0);` : ''}
    n = normalize(vec4(n, 0.0) * m); p = vec4(p, 1.0) * m;
  }
`;

// Pasang rangka ke material bawaan Three.js, termasuk material bayangan. `more(shader)` untuk tambahan lain; dijalankan setelahnya, jadi
// `look` boleh dideklarasikan di sana. `parts` = uniform { value } berisi bagian yang boleh terlepas menurut tingkat gore; butuh `look`.
// `smooth` menghaluskan gerak di antara dua frame; dari jauh dan pada bayangan bedanya tidak terlihat, jadi dimatikan.
export function useSkin(material, kind, { smooth = true, face = false, more, parts } = {}) {
  material.onBeforeCompile = shader => {
    shader.uniforms.gerak = { value: kind.motion }; shader.uniforms.himpunan = { value: kind.set };
    if (face) { const f = kind.face; shader.uniforms.facePos = { value: f.pos }; shader.uniforms.faceNor = { value: f.nor }; shader.uniforms.kepala = { value: kind.hasFace ? [f.count, f.faces] : [0, 1] }; }
    if (parts) shader.uniforms.goreParts = parts;
    const lit = material.isMeshLambertMaterial || material.isMeshPhongMaterial || material.isMeshStandardMaterial; // material lain tidak selalu menghitung normal
    shader.vertexShader = head(smooth, face, parts) + shader.vertexShader
      .replace('#include <beginnormal_vertex>', 'vec3 titik, objectNormal; prajurit(titik, objectNormal);')
      .replace('#include <begin_vertex>', lit ? 'vec3 transformed = titik;' : 'vec3 titik, arahnya; prajurit(titik, arahnya); vec3 transformed = titik;');
    more?.(shader);
  };
  material.customProgramCacheKey = () => `rangka${smooth ? '+halus' : ''}${parts ? '+putus' : ''}${face ? '+wajah' : ''}${more ? '+' + more.key : ''}`;
  return material;
}
