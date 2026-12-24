// Ribuan prajurit dalam satu panggilan gambar per LOD per jenis model, ditambah satu untuk bayangannya.
// Array instance adalah view langsung ke memori simulasi.
import * as THREE from 'three';
import { useSkin } from './skin.js';
import { dress } from './surface.js';

// Bayangan digambar dengan model satu tingkat lebih sederhana dan memakai array instance yang sama.
// Mesh ini hanya untuk peta bayangan: pada gambar utama jumlahnya dinolkan sesaat.
function shadowOf(mesh, kind, geometry) {
  const g = new THREE.BufferGeometry(); g.setIndex(geometry.index); for (const k of ['position', 'tulang', 'rupa']) g.setAttribute(k, geometry.attributes[k]);
  g.setAttribute('anim', mesh.geometry.attributes.anim);
  const s = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), 0);
  s.instanceMatrix = mesh.instanceMatrix; s.castShadow = true; s.frustumCulled = false;
  s.customDepthMaterial = useSkin(new THREE.MeshDepthMaterial(), kind, { smooth: false });
  let n = 0; s.onBeforeRender = () => { n = s.count; s.count = 0; }; s.onAfterRender = () => { s.count = n; };
  return s;
}

// Isi kedalaman dulu untuk LOD0. Zirah, kain, badan, dan senjata bertumpuk, jadi tanpa ini piksel PBR yang mahal diwarnai berkali-kali.
function depthOf(mesh, kind, gore) {
  const m = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const s = new THREE.InstancedMesh(mesh.geometry, useSkin(m, kind, { smooth: true, face: true, more: lookOnly, parts: gore.parts }), 0);
  s.instanceMatrix = mesh.instanceMatrix; s.frustumCulled = false; s.renderOrder = -1;
  return s;
}
const lookOnly = shader => { shader.vertexShader = 'attribute vec3 look;\n' + shader.vertexShader; }; lookOnly.key = 'kedalaman';

export class Crowd extends THREE.Group {
  // kinds: hasil loadKinds() dari kit.js. shadows: LOD paling jauh yang ikut membuat bayangan (-1 = tanpa bayangan).
  // gore: uniform { parts, stain } dari gore.js.
  constructor(bridge, kinds, { shadows = 1, gore = { parts: { value: 0 }, stain: { value: 0 } } } = {}) {
    super();
    this.bridge = bridge;
    this.groups = kinds.flatMap((kind, n) => kind.lods.map((geometry, lod) => {
      const k = n * kind.lods.length + lod;
      const attr = (view, size) => { const a = new THREE.InstancedBufferAttribute(view[k], size); a.setUsage(THREE.DynamicDrawUsage); return a; };
      // Kilap dan pantulan hanya terlihat dari dekat; LOD jauh memakai pencahayaan difus yang jauh lebih murah per piksel.
      const surface = lod === 0 ? new THREE.MeshPhongMaterial({ vertexColors: true }) : new THREE.MeshLambertMaterial({ vertexColors: true });
      const mesh = new THREE.InstancedMesh(geometry, useSkin(surface, kind, { smooth: lod < 2, face: lod === 0, parts: gore.parts, more: dress(kind.skin, { rich: lod === 0, stain: gore.stain, far: lod === 2 }) }), 0);
      mesh.instanceMatrix = attr(bridge.matrix, 16);
      geometry.setAttribute('anim', attr(bridge.anim, 4)); geometry.setAttribute('look', attr(bridge.look, 3));
      mesh.receiveShadow = true; mesh.renderOrder = lod;
      mesh.frustumCulled = false; // simulasi sudah membuang yang di luar pandangan
      this.add(mesh);
      if (lod <= shadows) this.add(mesh.shadow = shadowOf(mesh, kind, kind.lods[Math.min(lod + 1, kind.lods.length - 1)]));
      if (lod === 0) this.add(mesh.depth = depthOf(mesh, kind, gore));
      return mesh;
    }));
  }

  // Panggil setelah bridge.frame(). `moved` = memori simulasi membesar, jadi view lama harus diganti.
  update(moved) {
    const { count, matrix, anim, look } = this.bridge;
    this.groups.forEach((mesh, k) => {
      const n = mesh.count = count[k]; mesh.visible = n > 0;
      for (const m of [mesh.shadow, mesh.depth]) if (m) { m.count = n; m.visible = n > 0; }
      for (const [a, view] of [[mesh.instanceMatrix, matrix], [mesh.geometry.attributes.anim, anim], [mesh.geometry.attributes.look, look]]) {
        if (moved) a.array = view[k];
        a.clearUpdateRanges(); if (n) { a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
      }
    });
  }
}
