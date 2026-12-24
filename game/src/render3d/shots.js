// Panah, lembing, peluru, dan bola meriam. Letaknya ditulis Rust (crates/mandala-sim/src/theatre/missiles.rs); di sini hanya bentuknya.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Semua bentuk berujung di titik nol dan memanjang ke -z. `paint` = warna rata per potongan.
const paint = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };
const rod = (r, from, to, hex, sides = 4) => paint(new THREE.CylinderGeometry(r, r, to - from, sides, 1).rotateX(Math.PI / 2).translate(0, 0, -(from + to) / 2), hex);
const tip = (r, len, hex) => paint(new THREE.ConeGeometry(r, len, 4).rotateX(Math.PI / 2).translate(0, 0, -len / 2), hex);
const vane = (w, from, to, hex) => [0, 1].map(k => paint(new THREE.PlaneGeometry(w, to - from).rotateX(Math.PI / 2).rotateZ(k * Math.PI / 2).translate(0, 0, -(from + to) / 2), hex));
const shaft = (len, r, head, feather) => mergeGeometries([tip(r * 2.6, head, '#8d8d88'), rod(r, head * 0.7, len, '#a5814f'), ...(feather ? vane(r * 9, len - 0.17, len - 0.02, feather) : [])]);
const SHAPES = [
  () => shaft(0.86, 0.0055, 0.07, '#e9e2cf'), () => shaft(0.34, 0.003, 0.03, '#d9c58c'), () => shaft(1.7, 0.012, 0.2, null), () => shaft(0.46, 0.006, 0.06, '#7a3b22'),
  () => rod(0.006, 0, 1.3, '#ffe9a8'), () => paint(new THREE.IcosahedronGeometry(0.085, 1), '#24211e'),
  () => mergeGeometries([tip(0.03, 0.12, '#6d6a62'), rod(0.012, 0.1, 1.5, '#a5814f'), rod(0.034, 0.16, 0.6, '#8c2a1c', 6), rod(0.05, 0.6, 1.0, '#ffb03a', 5)]), () => paint(new THREE.IcosahedronGeometry(0.24, 1), '#7d776a'),
];

// Dari jauh batangnya ditebalkan supaya tetap terbaca, seperti panah pada lukisan perang.
function wide(mat, k) {
  mat.onBeforeCompile = s => { s.uniforms.tebalJauh = { value: k }; s.vertexShader = 'uniform float tebalJauh;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\n transformed.xy *= 1.0 + distance(cameraPosition, instanceMatrix[3].xyz) * tebalJauh;\n#endif'); };
  mat.customProgramCacheKey = () => 'peluru'; return mat;
}

export class Shots extends THREE.Group {
  constructor(bridge) {
    super(); this.bridge = bridge;
    this.sets = SHAPES.map((make, k) => {
      const g = make(), glow = k === 4, mat = wide(glow ? new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }) : new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), k === 5 || k === 7 ? 0.006 : 0.07);
      const m = new THREE.InstancedMesh(g, mat, 0); m.instanceMatrix = new THREE.InstancedBufferAttribute(bridge.shotMatrix[k], 16); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = k > 4; this.add(m); return m;
    });
    // Panah menara kota terbang menurut aturan langsung, tanpa melewati panggung.
    this.extra = new THREE.InstancedMesh(this.sets[0].geometry, this.sets[0].material, 240); this.extra.frustumCulled = false; this.extra.count = 0; this.add(this.extra);
  }
  update(moved) {
    const B = this.bridge; this.sets.forEach((m, k) => { const n = m.count = B.shotCount[k], a = m.instanceMatrix; m.visible = n > 0; if (moved) a.array = B.shotMatrix[k]; a.clearUpdateRanges(); if (n) { a.addUpdateRange(0, n * 16); a.needsUpdate = true; } });
  }
  // list: [{ from, to, k, arc }] dalam meter, k 0..1.
  tower(list) {
    const at = (s, k) => [0, 1, 2].map(i => s.from[i] + (s.to[i] - s.from[i]) * k + (i === 1 ? 4 * s.arc * k * (1 - k) : 0)); let n = 0;
    for (const s of list) { if (n >= 240) break; const p = at(s, s.k), q = at(s, Math.max(0, s.k - 0.02)); O.position.set(...p); O.up.set(0, 1, 0); O.lookAt(p[0] * 2 - q[0], p[1] * 2 - q[1], p[2] * 2 - q[2]); O.updateMatrix(); this.extra.setMatrixAt(n++, O.matrix); }
    this.extra.count = n; this.extra.visible = n > 0; if (n) this.extra.instanceMatrix.needsUpdate = true;
  }
}
const O = new THREE.Object3D();
