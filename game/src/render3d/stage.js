// Panggung 3D: renderer, langit, matahari dengan bayangan, dan tanah.
import * as THREE from 'three';

export const SKY = 0xb9c4c4;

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

  // Pantulan langit untuk logam dan kulit di LOD0: langit terang, cakrawala hangat, tanah gelap.
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 16, 12), new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true })), D = dome.geometry.attributes.position, tint = [];
  for (let i = 0; i < D.count; i++) { const h = D.getY(i) / 10; new THREE.Color(h > 0 ? '#ffe9c8' : '#4a4030').lerp(new THREE.Color(h > 0 ? '#8fb2d8' : '#2a241a'), Math.abs(h) ** 0.6).toArray(tint, i * 3); }
  dome.geometry.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
  const pmrem = new THREE.PMREMGenerator(renderer), sky = new THREE.Scene(); sky.add(dome);
  scene.environment = pmrem.fromScene(sky).texture; scene.environmentIntensity = 0.55; pmrem.dispose(); dome.geometry.dispose(); dome.material.dispose();

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1200, 900, 60, 45).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ vertexColors: true }));
  const c = new THREE.Color(), P = ground.geometry.attributes.position, col = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); c.set('#6f7443').offsetHSL(0, 0, 0.05 * Math.sin(x * 0.09 + Math.sin(z * 0.07) * 2) * Math.cos(z * 0.11)); c.toArray(col, i * 3); }
  ground.geometry.setAttribute('color', new THREE.BufferAttribute(col, 3)); ground.receiveShadow = true;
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
  return { renderer, scene, camera, follow };
}
