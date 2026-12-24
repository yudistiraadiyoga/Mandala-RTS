// Vertex Animation Texture (VAT): posisi dan arah permukaan setiap titik di setiap frame animasi disimpan di tekstur,
// lalu dibaca vertex shader. Ribuan prajurit beranimasi tanpa tulang dan tanpa kerja CPU.
// Susunan: x = nomor titik, y = klip × FRAMES + frame. Dibuat saat memuat, dari rig dan klip di berkas .glb.
//
// Kepala LOD0 berbeda untuk tiap prajurit, jadi titiknya tidak ada di VAT. Titik itu dibaca dari tekstur wajah
// (baris = wajah, lalu ekspresi) dan digerakkan matriks tulang kepala.
import * as THREE from 'three';

export const FRAMES = 16; // per klip; frame terakhir menyambung ke frame pertama

export function dataTexture(data, w, h, type, internalFormat) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, type);
  t.internalFormat = internalFormat; t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
}
const half = THREE.DataUtils.toHalfFloat, snorm = v => Math.round(Math.max(-1, Math.min(1, v)) * 127);

// frames: matriks tulang (Float32Array, 16 angka per tulang) untuk tiap baris. Titik ke `skip` ke atas saja yang dihitung.
// joints: [{ bone, at }] sendi tempat bagian tubuh bisa terputus; letaknya per frame disimpan di kolom terakhir.
export function bakeVat(geometry, frames, skip = 0, joints = []) {
  const { position: P, normal: N, skinIndex: I, skinWeight: W } = geometry.attributes, verts = P.count, w = verts + joints.length, h = frames.length;
  const pos = new Uint16Array(w * h * 4), nor = new Int8Array(w * h * 4), m = new Float32Array(12);
  frames.forEach((bones, row) => {
    for (let v = skip, o = (row * w + skip) * 4; v < verts; v++, o += 4) {
      m.fill(0);
      for (let k = 0; k < 4; k++) {
        const g = W.getComponent(v, k); if (!g) continue;
        const b = I.getComponent(v, k) * 16;
        for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) m[c * 3 + r] += bones[b + c * 4 + r] * g;
      }
      const x = P.getX(v), y = P.getY(v), z = P.getZ(v), a = N.getX(v), b = N.getY(v), c = N.getZ(v);
      const nx = m[0] * a + m[3] * b + m[6] * c, ny = m[1] * a + m[4] * b + m[7] * c, nz = m[2] * a + m[5] * b + m[8] * c, l = Math.hypot(nx, ny, nz) || 1;
      for (let r = 0; r < 3; r++) pos[o + r] = half(m[r] * x + m[3 + r] * y + m[6 + r] * z + m[9 + r]);
      nor[o] = snorm(nx / l); nor[o + 1] = snorm(ny / l); nor[o + 2] = snorm(nz / l);
    }
    joints.forEach(({ bone, at: [x, y, z] }, k) => { const o = (row * w + verts + k) * 4, b = bone * 16; for (let r = 0; r < 3; r++) pos[o + r] = half(bones[b + r] * x + bones[b + 4 + r] * y + bones[b + 8 + r] * z + bones[b + 12 + r]); });
  });
  return { pos: dataTexture(pos, w, h, THREE.HalfFloatType, 'RGBA16F'), nor: dataTexture(nor, w, h, THREE.ByteType, 'RGBA8_SNORM') };
}

// Bentuk wajah dan ekspresi. shapes: [{ pos, nor }] posisi dan normal utuh; baris 0..faces-1 wajah, sisanya selisih ekspresi dari `base`.
export function bakeFaces(base, faces, expressions) {
  const w = base.pos.length / 3, h = faces.length + expressions.length + 1;
  const pos = new Uint16Array(w * h * 4), nor = new Int8Array(w * h * 4);
  const put = (row, s, from) => {
    for (let i = 0, o = row * w * 4; i < w * 3; i += 3, o += 4) for (let k = 0; k < 3; k++) {
      pos[o + k] = half(s.pos[i + k] - (from ? from.pos[i + k] : 0)); nor[o + k] = snorm((s.nor[i + k] - (from ? from.nor[i + k] : 0)) * (from ? 0.5 : 1));
    }
  };
  faces.forEach((s, k) => put(k, s)); // ekspresi 0 (fokus) selisihnya nol, jadi barisnya dibiarkan kosong
  expressions.forEach((s, k) => put(faces.length + 1 + k, s, base));
  return { pos: dataTexture(pos, w, h, THREE.HalfFloatType, 'RGBA16F'), nor: dataTexture(nor, w, h, THREE.ByteType, 'RGBA8_SNORM'), count: w, faces: faces.length };
}

// Bagian yang terlepas (look.z dari simulasi) diringkas ke titik sendinya, jadi leher atau siku tertutup sendiri.
// Nomor `bagian`: 1 kepala, 2 lengan bawah kanan, 3 penutup kepala, 4 perisai. Bit-nya sama dengan `events::part` di Rust.
const severed = /* glsl */`
  attribute float bagian; uniform int goreParts;
  int sendiPutus() {
    int lepas = int(look.z + 0.5) & goreParts, b = int(bagian + 0.5);
    if (lepas == 0 || b == 0) return -1;
    if (b == 1) return (lepas & 1) != 0 ? 0 : -1;
    if (b == 2) return (lepas & 2) != 0 ? 1 : -1;
    if (b == 3) return (lepas & 5) != 0 ? 0 : -1;
    return (lepas & 8) != 0 ? 1 : -1;
  }
  vec3 utuhAtauPutus(vec3 p) {
    int s = sendiPutus(); if (s < 0) return p;
    int a, b; float k; vatRows(a, b, k);
    return texelFetch(vatPos, ivec2(textureSize(vatPos, 0).x - 2 + s, a), 0).xyz;
  }`;

const head = (smooth, face, parts) => /* glsl */`
  attribute vec4 anim; // klip, fase, ekspresi, darah
  uniform sampler2D vatPos; uniform sampler2D vatNor;
  void vatRows(out int a, out int b, out float k) {
    float f = anim.y * ${FRAMES}.0; int row = int(anim.x) * ${FRAMES}; a = int(f) % ${FRAMES}; b = row + (a + 1) % ${FRAMES}; a += row; k = fract(f);
  }
  vec3 vatRead(sampler2D t) {
    int a, b; float k; vatRows(a, b, k);
    vec3 p = texelFetch(t, ivec2(gl_VertexID, a), 0).xyz;
    return ${smooth ? 'mix(p, texelFetch(t, ivec2(gl_VertexID, b), 0).xyz, k)' : 'p'};
  }
  ${face ? /* glsl */`
  uniform sampler2D facePos; uniform sampler2D faceNor; uniform sampler2D headBone; // headBone: 4 kolom matriks per baris
  int faceRow() { return int(look.y * ${face.faces}.0) % ${face.faces}; }
  vec4 headCol(int c, int a, int b, float k) { return mix(texelFetch(headBone, ivec2(c, a), 0), texelFetch(headBone, ivec2(c, b), 0), k); }
  vec3 vatPosition() {
    vec3 p = vatRead(vatPos);
    if (gl_VertexID < ${face.count}) {
    int a, b; float k; vatRows(a, b, k);
    p = texelFetch(facePos, ivec2(gl_VertexID, faceRow()), 0).xyz + texelFetch(facePos, ivec2(gl_VertexID, ${face.faces} + int(anim.z)), 0).xyz;
    p = headCol(0, a, b, k).xyz * p.x + headCol(1, a, b, k).xyz * p.y + headCol(2, a, b, k).xyz * p.z + headCol(3, a, b, k).xyz;
    }
    return p;
  }
  vec3 vatNormal() {
    vec3 n = vatRead(vatNor);
    if (gl_VertexID < ${face.count}) {
    int a, b; float k; vatRows(a, b, k);
    n = normalize(texelFetch(faceNor, ivec2(gl_VertexID, faceRow()), 0).xyz + 2.0 * texelFetch(faceNor, ivec2(gl_VertexID, ${face.faces} + int(anim.z)), 0).xyz);
    n = headCol(0, a, b, k).xyz * n.x + headCol(1, a, b, k).xyz * n.y + headCol(2, a, b, k).xyz * n.z;
    }
    return n;
  }` : 'vec3 vatPosition() { return vatRead(vatPos); } vec3 vatNormal() { return vatRead(vatNor); }'}
  ${parts ? severed : 'vec3 utuhAtauPutus(vec3 p) { return p; }'}
`;

// Pasang pembacaan VAT ke material bawaan Three.js, termasuk material bayangan. `more(shader)` untuk tambahan lain; dijalankan
// setelahnya, jadi `look` yang dipakai wajah boleh dideklarasikan di sana.
// `parts` = uniform { value } berisi bagian yang boleh terlepas menurut tingkat gore; butuh `look`.
// `smooth` menghaluskan gerak di antara dua frame; dari jauh dan pada bayangan bedanya tidak terlihat, jadi dimatikan.
export function useVat(material, { vat, face }, { smooth = true, more, parts } = {}) {
  material.onBeforeCompile = shader => {
    shader.uniforms.vatPos = { value: vat.pos }; shader.uniforms.vatNor = { value: vat.nor };
    if (face) { shader.uniforms.facePos = { value: face.pos }; shader.uniforms.faceNor = { value: face.nor }; shader.uniforms.headBone = { value: face.bone }; }
    if (parts) shader.uniforms.goreParts = parts;
    shader.vertexShader = head(smooth, face, parts) + shader.vertexShader
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vatNormal();')
      .replace('#include <begin_vertex>', 'vec3 transformed = utuhAtauPutus(vatPosition());');
    more?.(shader);
  };
  // Jumlah titik kepala tertulis di dalam shader dan berbeda per faksi, jadi harus ikut di kunci program.
  material.customProgramCacheKey = () => `vat${smooth ? '+halus' : ''}${parts ? '+putus' : ''}${face ? `+wajah${face.count}x${face.faces}` : ''}${more ? '+' + more.key : ''}`;
  return material;
}
