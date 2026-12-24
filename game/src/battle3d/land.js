// Tanah medan laga: petak berbukit dari field.js, lukisan yang sama dengan versi 2.5D, air sungai dan parit, serta dataran di luar medan.
import * as THREE from 'three';
import { BW, BH, riverY } from '../battle/terrain.js';
import { paintFlat } from '../battle/terrainart.js';
import { bloody } from '../render3d/stage.js';
import { grain } from '../render3d/surface.js';
import { Grass } from './grass.js';
import { FIELD_D, FIELD_W, RIVER, UNIT, heightAt, mx, mz } from '../render3d/field.js';

const GS = 1.5; // piksel lukisan per satuan dunia: 9 piksel per meter
export const STAIN = { w: FIELD_W + 14, d: FIELD_D + 14, px: 4096 };

// Tanah menutup sebagian besar layar, jadi hitungan per pikselnya dibuat sesedikit mungkin: cahaya langit dan matahari dihitung per titik
// petak (jaraknya kurang dari 1 meter, hasilnya sama di mata), dan butirnya tiga ambilan tekstur. Bayangan, kabut, dan warna akhir tetap milik Three.js.
const SOIL_V = `varying vec3 vLangit, vSurya; varying float vCuram;
struct DirectionalLight { vec3 direction; vec3 color; }; struct HemisphereLight { vec3 direction; vec3 skyColor; vec3 groundColor; };
uniform DirectionalLight directionalLights[NUM_DIR_LIGHTS]; uniform HemisphereLight hemisphereLights[NUM_HEMI_LIGHTS];
`;
const LIT_V = `vec3 arah = normalize(transformedNormal); vCuram = 1.0 - normalize(normal).y;
  vLangit = RECIPROCAL_PI * mix(hemisphereLights[0].groundColor, hemisphereLights[0].skyColor, 0.5 + 0.5 * dot(arah, hemisphereLights[0].direction));
  vSurya = RECIPROCAL_PI * max(0.0, dot(arah, directionalLights[0].direction)) * directionalLights[0].color;`;
const SOIL_F = `
#include <common>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
uniform sampler2D lukisan, butir; uniform float basahTanah; uniform vec3 rata; varying vec3 vLangit, vSurya; varying float vCuram;
void main() {
  vec2 petaUv = vec2(vTanah.x / ${FIELD_W.toFixed(4)} + 0.5, vTanah.y / ${FIELD_D.toFixed(4)} + 0.5), tepi = abs(petaUv - 0.5);
  vec3 warnaTanah = mix(texture2D(lukisan, petaUv).rgb, rata, smoothstep(0.485, 0.5, max(tepi.x, tepi.y)));
  // Rumput dan kerikil: tiga ukuran butir, yang terhalus hanya terbaca dari dekat.
  vec3 g = vec3(texture2D(butir, mat2(0.80, 0.60, -0.60, 0.80) * vTanah * 0.031).r, texture2D(butir, mat2(0.36, 0.93, -0.93, 0.36) * vTanah * 0.21).r, texture2D(butir, mat2(-0.71, 0.70, -0.70, -0.71) * vTanah * 1.7).r) * vec3(0.72, 0.60, 0.74) + vec3(0.14, 0.20, 0.13);
  warnaTanah *= 0.10 + dot(g, vec3(0.30, 0.36, 0.40));
  warnaTanah = mix(warnaTanah, vec3(0.20, 0.165, 0.12) * (0.6 + 0.8 * g.y), smoothstep(0.10, 0.32, vCuram + (g.y - 0.5) * 0.08) * 0.8);
  vec4 diffuseColor = vec4(warnaTanah * (1.0 - 0.30 * basahTanah * (0.6 + 0.4 * g.x)), 1.0);
  #include <color_fragment>
  float terang = 1.0;
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
  if (receiveShadow) terang = getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowIntensity, directionalLightShadows[0].shadowBias, directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0]);
  #endif
  gl_FragColor = vec4(diffuseColor.rgb * (vLangit + vSurya * terang), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export class Land extends THREE.Group {
  constructor(T, grid, blood) {
    super(); this.T = T; this.grid = grid;
    const { flat, tones } = paintFlat(T, GS, 1, true), map = this.map = new THREE.CanvasTexture(flat);
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; map.flipY = false; map.minFilter = THREE.LinearMipmapLinearFilter;
    this.mini = document.createElement('canvas'); this.mini.width = 220; this.mini.height = 154; this.mini.getContext('2d').drawImage(flat, 0, 0, 220, 154);
    const mean = this.tone = new THREE.Color(tones[0]).lerp(new THREE.Color(tones[1]), 0.4);
    this.time = { value: 0 }; this.wet = { value: T.rain ? 1 : 0 };
    this.grass = new Grass(T, grid, map, mean); this.add(this.field(map, blood, mean), this.apron(), this.grass); this.water();
  }

  field(map, blood, mean) {
    const { cols, rows, cell, x0, z0, h } = this.grid, pos = new Float32Array(cols * rows * 3), index = new Uint32Array((cols - 1) * (rows - 1) * 6); let n = 0;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) pos.set([x0 + i * cell, h[j * cols + i], z0 + j * cell], (j * cols + i) * 3);
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) { const k = j * cols + i; index.set([k, k + cols, k + 1, k + 1, k + cols, k + cols + 1], n); n += 6; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(index, 1)); g.computeVertexNormals();
    const mat = this.soil = new THREE.MeshLambertMaterial(), m = new THREE.Mesh(g, mat);
    bloody(mat, blood, STAIN, s => {
      Object.assign(s.uniforms, { lukisan: { value: map }, butir: { value: grain }, basahTanah: this.wet, rata: { value: mean } });
      s.vertexShader = SOIL_V + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + LIT_V);
      s.fragmentShader = SOIL_F;
    });
    mat.customProgramCacheKey = () => 'tanah-laga';
    m.receiveShadow = true; m.renderOrder = 10; m.matrixAutoUpdate = false; m.frustumCulled = false; return m;
  }

  // Dataran dan perbukitan di luar medan, supaya cakrawala tidak kosong.
  apron() {
    const N = 72, wide = 1500, g = new THREE.PlaneGeometry(wide, wide, N, N).rotateX(-Math.PI / 2), P = g.attributes.position, T = this.T, tall = { gunung: 70, bukit: 34, hutan: 16, stepa: 14, gurun: 12 }[T.type] ?? 9;
    const hw = FIELD_W / 2 + 5, hd = FIELD_D / 2 + 5;
    for (let i = 0; i < P.count; i++) {
      // Petak dirapatkan ke tepi medan.
      let x = P.getX(i), z = P.getZ(i); x = Math.sign(x) * (Math.abs(x) / 750) ** 1.6 * 750; z = Math.sign(z) * (Math.abs(z) / 750) ** 1.6 * 750;
      const out = Math.hypot(Math.max(0, Math.abs(x) - hw), Math.max(0, Math.abs(z) - hd)), inside = Math.abs(x) < hw - 1 && Math.abs(z) < hd - 1;
      const hill = (0.5 + 0.5 * Math.sin(x * 0.013 + T.seed) * Math.cos(z * 0.011 + T.seed * 1.7)) * 0.7 + 0.3 * Math.sin(x * 0.031 + z * 0.027 + T.seed), k = Math.min(1, out / 260);
      P.setXYZ(i, x, inside ? -6 : heightAt(this.grid, x, z) * Math.max(0, 1 - out / 60) - 0.12 + Math.max(0, hill) * tall * k * k * (3 - 2 * k), z);
    }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, this.soil); m.renderOrder = 11; m.matrixAutoUpdate = false; m.frustumCulled = false; return m;
  }

  water() {
    const T = this.T, pos = [], index = [], quad = (a, b, c, d) => { const k = pos.length / 3; for (const [x, z] of [a, b, c, d]) pos.push(mx(x), RIVER.level, mz(z)); index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); };
    if (T.river) { const w = T.river.w * 0.75; for (let x = -40; x < BW + 40; x += 20) { const y0 = riverY(T, Math.max(-50, x)), y1 = riverY(T, Math.min(BW + 50, x + 20)); quad([x, y0 - w], [x + 20, y1 - w], [x, y0 + w], [x + 20, y1 + w]); } }
    if (T.moat) { const m = T.moat, w = m.width, X = m.x + m.w, Y = m.y + m.h; quad([m.x, m.y], [X, m.y], [m.x, m.y + w], [X, m.y + w]); quad([m.x, Y - w], [X, Y - w], [m.x, Y], [X, Y]); quad([m.x, m.y + w], [m.x + w, m.y + w], [m.x, Y - w], [m.x + w, Y - w]); quad([X - w, m.y + w], [X, m.y + w], [X - w, Y - w], [X, Y - w]); }
    if (!pos.length) return;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(index);
    const mat = new THREE.MeshPhongMaterial({ color: 0x2f4f4c, specular: 0x59645f, shininess: 40, transparent: true, opacity: 0.8, depthWrite: false });
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, { butir: { value: grain }, waktuAir: this.time });
      s.vertexShader = 'varying vec2 vAir;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvAir = position.xz;');
      s.fragmentShader = 'uniform sampler2D butir; uniform float waktuAir; varying vec2 vAir;\n' + s.fragmentShader
        .replace('#include <normal_fragment_maps>', 'float r1 = texture2D(butir, vAir * 0.10 + vec2(waktuAir * 0.045, 0.0)).r, r2 = texture2D(butir, vAir * 0.23 + vec2(waktuAir * 0.03, waktuAir * 0.02)).r; normal = normalize(normal + mat3(viewMatrix) * vec3((r1 - 0.5) * 0.14, 0.0, (r2 - 0.5) * 0.14)); diffuseColor.rgb *= 0.75 + 0.5 * r1;');
    };
    mat.customProgramCacheKey = () => 'air-laga';
    const m = new THREE.Mesh(g, mat); m.renderOrder = 15; m.receiveShadow = true; m.matrixAutoUpdate = false; m.frustumCulled = false; this.add(m);
  }
  dispose() { this.map.dispose(); this.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); }
}
export const metres = v => v / UNIT;
