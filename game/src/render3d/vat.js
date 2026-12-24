// Vertex Animation Texture (VAT): posisi dan arah permukaan setiap titik di setiap frame animasi disimpan di tekstur,
// lalu dibaca vertex shader. Ribuan prajurit beranimasi tanpa tulang dan tanpa kerja CPU.
// Susunan: x = nomor titik, y = klip × FRAMES + frame. Blender (Slice 2) wajib mengekspor susunan yang sama.
import * as THREE from 'three';

export const FRAMES = 16; // per klip; frame terakhir menyambung ke frame pertama

// pose(klip, fase, titik, posisi, normal) mengubah posisi dan normal satu titik di tempat.
export function bakeVat(geometry, clips, pose) {
  const P = geometry.attributes.position, N = geometry.attributes.normal, w = P.count, h = clips * FRAMES;
  const pos = new Uint16Array(w * h * 4), nor = new Int8Array(w * h * 4), p = new THREE.Vector3(), n = new THREE.Vector3();
  const half = THREE.DataUtils.toHalfFloat;
  for (let c = 0, o = 0; c < clips; c++) for (let f = 0; f < FRAMES; f++) for (let v = 0; v < w; v++, o += 4) {
    p.fromBufferAttribute(P, v); n.fromBufferAttribute(N, v); pose(c, f / FRAMES, v, p, n);
    pos[o] = half(p.x); pos[o + 1] = half(p.y); pos[o + 2] = half(p.z);
    nor[o] = Math.round(n.x * 127); nor[o + 1] = Math.round(n.y * 127); nor[o + 2] = Math.round(n.z * 127);
  }
  const tex = (data, type, format) => {
    const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, type);
    t.internalFormat = format; t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
    return t;
  };
  return { pos: tex(pos, THREE.HalfFloatType, 'RGBA16F'), nor: tex(nor, THREE.ByteType, 'RGBA8_SNORM') };
}

const head = smooth => /* glsl */`
  attribute vec4 anim; // klip, fase, ekspresi, darah
  uniform sampler2D vatPos; uniform sampler2D vatNor;
  vec3 vatRead(sampler2D t) {
    float f = anim.y * ${FRAMES}.0; int a = int(f) % ${FRAMES}, b = (a + 1) % ${FRAMES}, row = int(anim.x) * ${FRAMES};
    vec3 p = texelFetch(t, ivec2(gl_VertexID, row + a), 0).xyz;
    return ${smooth ? 'mix(p, texelFetch(t, ivec2(gl_VertexID, row + b), 0).xyz, fract(f))' : 'p'};
  }
`;

// Pasang pembacaan VAT ke material bawaan Three.js, termasuk material bayangan. `more(shader)` untuk tambahan lain.
// `smooth` menghaluskan gerak di antara dua frame; dari jauh dan pada bayangan bedanya tidak terlihat, jadi dimatikan.
export function useVat(material, vat, { smooth = true, more } = {}) {
  material.onBeforeCompile = shader => {
    shader.uniforms.vatPos = { value: vat.pos }; shader.uniforms.vatNor = { value: vat.nor };
    shader.vertexShader = head(smooth) + shader.vertexShader
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vatRead(vatNor);')
      .replace('#include <begin_vertex>', 'vec3 transformed = vatRead(vatPos);');
    more?.(shader);
  };
  material.customProgramCacheKey = () => `vat${smooth ? '+halus' : ''}${more ? '+' + more.name : ''}`;
  return material;
}
