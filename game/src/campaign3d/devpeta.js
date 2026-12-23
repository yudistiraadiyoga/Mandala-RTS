// Halaman periksa peta tanpa antarmuka permainan: 3d.html?peta=1&x=…&y=…&d=…&pitch=…
import * as THREE from 'three';
import { loadMap } from './engine.js';
import { Land } from './land.js';
const q = new URLSearchParams(location.search), num = (k, d) => q.has(k) ? +q.get(k) : d;
if (q.has('model')) {
  const { loadPieces, Stock, FACE_ROW, tint } = await import('./pieces.js');
  const canvas = document.body.appendChild(document.createElement('canvas')), r = new THREE.WebGLRenderer({ canvas, antialias: true }); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.15; r.setSize(innerWidth, innerHeight);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 500); scene.background = new THREE.Color(0x8a9a78); scene.add(new THREE.HemisphereLight(0xdfe9f5, 0x8a7a58, 1.7)); const sun = new THREE.DirectionalLight(0xfff0d2, 3); sun.position.set(-4, 6, 5); scene.add(sun);
  const stock = new Stock(await loadPieces(), {}); scene.add(stock); const names = q.get('model').split(','), gap = num('gap', 4), per = num('per', 8); stock.begin();
  names.forEach((n, i) => stock.put(n, (i % per - (Math.min(per, names.length) - 1) / 2) * gap, 0, -Math.floor(i / per) * gap, num('putar', 0.5), 1, tint(['#b33a2b', '#d07a1c', '#d9b11e', '#4a9fd8', '#d9786b', '#b8287a', '#1f5d8c', '#7c5326'][i % 8]), FACE_ROW[n.split('_').find(k => k in FACE_ROW)] || 0)); stock.end();
  const d = num('d', 30), p = num('pitch', 25) * Math.PI / 180; cam.position.set(0, num('y', 1) + Math.sin(p) * d, Math.cos(p) * d); cam.lookAt(0, num('y', 1), -num('jauh', 0)); r.setAnimationLoop(() => { stock.U.waktu.value += 1 / 60; r.render(scene, cam); window.siap = true; });
} else {
  const canvas = document.body.appendChild(document.createElement('canvas')), hud = document.getElementById('hud');
  const api = await loadMap(), r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.15; r.setSize(innerWidth, innerHeight);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 2, 6000); scene.background = new THREE.Color(0xb9c4c4);
  scene.add(new THREE.HemisphereLight(0xdfe9f5, 0x8a7a58, 1.7)); const sun = new THREE.DirectionalLight(0xfff0d2, 3); sun.position.set(-420, 620, -300); scene.add(sun);
  const land = new Land(api); scene.add(land); const [, , mw, mh] = api.map.size();
  land.U.kabut.value.image.data.fill(q.has('kabut') ? 0 : 255); if (q.has('kabut')) { api.map.fog_begin(new Uint8Array(1000).subarray(0, api.map.sites().length / 10)); api.map.fog_circle(num('x', 1600), num('y', 1200), num('kabut', 100)); api.map.fog_end(); land.pull('kabut', api.map.fog_ptr(), mw * mh); }
  land.U.kabut.value.needsUpdate = true; for (const k of ['musim', 'basah', 'panen', 'warnaPeta']) land.U[k].value = num(k, 0);
  const d = num('d', 600), p = num('pitch', 50) * Math.PI / 180, x = num('x', 1600), y = num('y', 1200); land.U.dekat.value = d < 700 ? 1 : 0;
  cam.position.set(x, Math.sin(p) * d, y + Math.cos(p) * d); cam.lookAt(x, 0, y); cam.updateMatrixWorld();
  let n = 0, t0 = performance.now(); r.setAnimationLoop(() => { land.update(cam, 1 / 60); r.render(scene, cam); if (++n % 60 === 0) { hud.textContent = `${(60000 / (performance.now() - t0)).toFixed(1)} FPS · ${land.patches} petak · ${(r.info.render.triangles / 1e6).toFixed(2)} juta segitiga · GL ${r.getContext().getError()}`; t0 = performance.now(); window.siap = true; } });
}
