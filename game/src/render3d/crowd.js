// Ribuan prajurit dalam tiga panggilan gambar, satu per LOD. Array instance adalah view langsung ke memori simulasi.
import * as THREE from 'three';
import { useVat } from './vat.js';

const SIDES = [new THREE.Color('#a8321f'), new THREE.Color('#23508c')];

function factionCloth(shader) {
  shader.uniforms.sideA = { value: SIDES[0] }; shader.uniforms.sideB = { value: SIDES[1] };
  shader.vertexShader = 'attribute float cloth; attribute vec2 look; uniform vec3 sideA; uniform vec3 sideB;\n' + shader.vertexShader
    .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= mix(vec3(0.88 + look.y * 0.24), mix(sideA, sideB, look.x) * (0.8 + look.y * 0.4), cloth);');
}

export class Crowd extends THREE.Group {
  // models: [{ geometry, vat }] per LOD. shadows: LOD paling jauh yang ikut membuat bayangan (-1 = tanpa bayangan).
  constructor(bridge, models, { shadows = 1 } = {}) {
    super();
    this.bridge = bridge;
    this.lods = models.map(({ geometry, vat }, k) => {
      const attr = (view, size) => { const a = new THREE.InstancedBufferAttribute(view[k], size); a.setUsage(THREE.DynamicDrawUsage); return a; };
      const mesh = new THREE.InstancedMesh(geometry, useVat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05 }), vat, factionCloth), 0);
      mesh.instanceMatrix = attr(bridge.matrix, 16);
      geometry.setAttribute('anim', attr(bridge.anim, 4)); geometry.setAttribute('look', attr(bridge.look, 2));
      mesh.customDepthMaterial = useVat(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), vat);
      mesh.castShadow = k <= shadows; mesh.receiveShadow = true;
      mesh.frustumCulled = false; // simulasi sudah membuang yang di luar pandangan
      this.add(mesh);
      return mesh;
    });
  }

  // Panggil setelah bridge.frame(). `moved` = memori simulasi membesar, jadi view lama harus diganti.
  update(moved) {
    const { count, matrix, anim, look } = this.bridge;
    this.lods.forEach((mesh, k) => {
      const n = mesh.count = count[k]; mesh.visible = n > 0;
      for (const [a, view] of [[mesh.instanceMatrix, matrix], [mesh.geometry.attributes.anim, anim], [mesh.geometry.attributes.look, look]]) {
        if (moved) a.array = view[k];
        a.clearUpdateRanges(); if (n) { a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
      }
    });
  }
}
