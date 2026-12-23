// Panggung 3D: renderer, langit, matahari dengan bayangan, dan tanah.
import * as THREE from 'three';

import { FIELD } from './gore.js';
import { blotch } from './surface.js';

export const SKY = 0xb9c4c4;

// Three.js mengambil lima contoh bayangan per piksel dengan sepuluh sin/cos. Dua contoh tetap, masing-masing sudah dihaluskan
// perangkat keras, tampak hampir sama dan jauh lebih murah.
const chunk = THREE.ShaderChunk.shadowmap_pars_fragment, five = /shadow = \(\s*texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample\( 0, 5, phi \)[\s\S]*?\) \* 0\.2;/;
if (five.test(chunk)) THREE.ShaderChunk.shadowmap_pars_fragment = chunk.replace(five, 'shadow = 0.5 * ( texture( shadowMap, vec3( shadowCoord.xy + 0.35 * texelSize, shadowCoord.z ) ) + texture( shadowMap, vec3( shadowCoord.xy - 0.35 * texelSize, shadowCoord.z ) ) );');
else console.warn('Potongan bayangan Three.js berubah; memakai bawaan.');

export function createStage(canvas, { pixelRatio = 1, shadowSize = 1024 } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(pixelRatio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = shadowSize > 0; renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY); scene.fog = new THREE.Fog(SKY, 90, 420);
  scene.add(new THREE.HemisphereLight(0xdfe9f5, 0x6d5b3c, 1.6));
  const sun = new THREE.DirectionalLight(0xfff0d2, 3.2);
  sun.castShadow = shadowSize > 0; if (shadowSize) sun.shadow.mapSize.set(shadowSize, shadowSize);
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 160 });
  sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1200, 900, 60, 45).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ vertexColors: true }));
  const c = new THREE.Color(), P = ground.geometry.attributes.position, col = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); c.set('#6f7443').offsetHSL(0, 0, 0.05 * Math.sin(x * 0.09 + Math.sin(z * 0.07) * 2) * Math.cos(z * 0.11)); c.toArray(col, i * 3); }
  ground.geometry.setAttribute('color', new THREE.BufferAttribute(col, 3)); ground.receiveShadow = true;
  // Noda darah dari gore.js. Peta nodanya kasar, jadi tepinya dipertajam dengan pola acak; piksel tanpa noda tidak membayar apa-apa.
  const blood = { map: { value: null }, power: { value: 0 } };
  ground.material.onBeforeCompile = s => {
    s.uniforms.noda = blood.map; s.uniforms.kuat = blood.power; s.uniforms.bercakDarah = { value: blotch };
    s.vertexShader = 'varying vec2 vTanah;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvTanah = position.xz;');
    s.fragmentShader = 'uniform sampler2D noda, bercakDarah; uniform float kuat; varying vec2 vTanah;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float genang = texture2D(noda, vec2(vTanah.x / ${FIELD.w.toFixed(1)} + 0.5, 0.5 - vTanah.y / ${FIELD.d.toFixed(1)})).r * kuat;
      if (genang > 0.02) {
        float pola = textureLod(bercakDarah, vTanah * 0.8, 0.0).r;
        float basah = smoothstep(0.06, 0.16, genang - 0.26 * pola);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.115, 0.012, 0.007), vec3(0.045, 0.003, 0.002), smoothstep(0.35, 1.0, genang)), basah * 0.92);
      }`);
  };
  ground.renderOrder = 10; // setelah prajurit, supaya tanah yang tertutup tidak ikut diwarnai
  scene.add(ground);

  const camera = new THREE.PerspectiveCamera(45, 1, 0.3, 900);
  const resize = () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
  addEventListener('resize', resize); resize();

  // Bayangan hanya di sekitar titik yang dilihat kamera, digeser per texel supaya tidak bergetar.
  const follow = target => {
    const step = 90 / (shadowSize || 1024);
    sun.target.position.set(Math.round(target.x / step) * step, 0, Math.round(target.z / step) * step);
    sun.position.copy(sun.target.position).add({ x: 38, y: 62, z: 26 });
  };
  return { renderer, scene, camera, follow, blood };
}
