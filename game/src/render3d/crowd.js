// Ribuan prajurit dalam satu panggilan gambar per LOD, ditambah satu untuk bayangannya. Array instance adalah view langsung ke memori simulasi.
import * as THREE from 'three';
import { useVat } from './vat.js';

const SIDES = [new THREE.Color('#a8321f'), new THREE.Color('#23508c')];

function factionCloth(shader) {
  shader.uniforms.sideA = { value: SIDES[0] }; shader.uniforms.sideB = { value: SIDES[1] };
  shader.vertexShader = 'attribute float cloth; attribute vec2 look; uniform vec3 sideA; uniform vec3 sideB;\n' + shader.vertexShader
    .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= mix(vec3(0.88 + look.y * 0.24), mix(sideA, sideB, look.x) * (0.8 + look.y * 0.4), cloth);');
}

// Bayangan digambar dengan model satu tingkat lebih sederhana dan memakai array instance yang sama.
// Mesh ini hanya untuk peta bayangan: pada gambar utama jumlahnya dinolkan sesaat.
function shadowOf(mesh, { geometry, vat }) {
  const g = new THREE.BufferGeometry(); g.setIndex(geometry.index); g.setAttribute('position', geometry.attributes.position);
  g.setAttribute('anim', mesh.geometry.attributes.anim);
  const s = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), 0);
  s.instanceMatrix = mesh.instanceMatrix; s.castShadow = true; s.frustumCulled = false;
  s.customDepthMaterial = useVat(new THREE.MeshDepthMaterial(), vat, { smooth: false });
  let n = 0; s.onBeforeRender = () => { n = s.count; s.count = 0; }; s.onAfterRender = () => { s.count = n; };
  return s;
}

export class Crowd extends THREE.Group {
  // models: [{ geometry, vat }] per LOD. shadows: LOD paling jauh yang ikut membuat bayangan (-1 = tanpa bayangan).
  constructor(bridge, models, { shadows = 1 } = {}) {
    super();
    this.bridge = bridge;
    this.lods = models.map(({ geometry, vat }, k) => {
      const attr = (view, size) => { const a = new THREE.InstancedBufferAttribute(view[k], size); a.setUsage(THREE.DynamicDrawUsage); return a; };
      // Pantulan PBR hanya terlihat dari dekat; LOD jauh memakai pencahayaan difus yang jauh lebih murah per piksel.
      const surface = k === 0 ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05 }) : new THREE.MeshLambertMaterial({ vertexColors: true });
      const mesh = new THREE.InstancedMesh(geometry, useVat(surface, vat, { smooth: k < 2, more: factionCloth }), 0);
      mesh.instanceMatrix = attr(bridge.matrix, 16);
      geometry.setAttribute('anim', attr(bridge.anim, 4)); geometry.setAttribute('look', attr(bridge.look, 2));
      mesh.receiveShadow = true; mesh.renderOrder = k;
      mesh.frustumCulled = false; // simulasi sudah membuang yang di luar pandangan
      this.add(mesh);
      if (k <= shadows) this.add(mesh.shadow = shadowOf(mesh, models[Math.min(k + 1, models.length - 1)]));
      return mesh;
    });
  }

  // Panggil setelah bridge.frame(). `moved` = memori simulasi membesar, jadi view lama harus diganti.
  update(moved) {
    const { count, matrix, anim, look } = this.bridge;
    this.lods.forEach((mesh, k) => {
      const n = mesh.count = count[k]; mesh.visible = n > 0;
      if (mesh.shadow) { mesh.shadow.count = n; mesh.shadow.visible = n > 0; }
      for (const [a, view] of [[mesh.instanceMatrix, matrix], [mesh.geometry.attributes.anim, anim], [mesh.geometry.attributes.look, look]]) {
        if (moved) a.array = view[k];
        a.clearUpdateRanges(); if (n) { a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
      }
    });
  }
}
