// Halaman uji 3D: 3d.html?units=20&men=100&seed=1&shadow=1024&bench=1
// Memeriksa model: 3d.html?jajar=8 (lihat lineup.js).
// Geser untuk memutar, klik kanan untuk menggeser, roda untuk mendekat.
import * as THREE from 'three';
import { loadSim, SimBridge } from './bridge.js';
import { createStage } from './stage.js';
import { Crowd } from './crowd.js';
import { loadArmies } from './soldier.js';
import { lineup } from './lineup.js';
import { runBench } from './bench.js';

const q = new URLSearchParams(location.search), num = (k, d) => q.has(k) ? +q.get(k) : d;
const canvas = document.body.appendChild(document.createElement('canvas')), hud = document.getElementById('hud');

const view = { x: num('x', 0), y: num('y', 1), z: num('z', 0), yaw: 0.5, pitch: 0.45, dist: 70 };
function placeCamera(camera) {
  const flat = Math.cos(view.pitch) * view.dist;
  camera.position.set(view.x + Math.sin(view.yaw) * flat, Math.sin(view.pitch) * view.dist + view.y, view.z + Math.cos(view.yaw) * flat);
  camera.lookAt(view.x, view.y, view.z); camera.updateMatrixWorld();
}
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('pointermove', e => {
  if (e.buttons === 1) { view.yaw -= e.movementX * 0.005; view.pitch = THREE.MathUtils.clamp(view.pitch + e.movementY * 0.004, 0.04, 1.5); }
  if (e.buttons === 2) {
    const k = view.dist * 0.0012, s = Math.sin(view.yaw), c = Math.cos(view.yaw);
    view.x -= (e.movementX * c + e.movementY * s) * k; view.z -= (-e.movementX * s + e.movementY * c) * k;
  }
});
addEventListener('wheel', e => { view.dist = THREE.MathUtils.clamp(view.dist * Math.exp(e.deltaY * 0.001), 1.2, 260); }, { passive: true });

hud.textContent = '…';
const shadowSize = num('shadow', 1024), show = q.has('jajar');
const [memory, armies] = await Promise.all([show ? null : loadSim(), loadArmies([{ model: 'majapahit', color: '#a8321f' }, { model: 'ashikaga', color: '#23508c' }])]);
const bridge = show ? lineup({ perRow: num('jajar', 8), lod: num('lod', 0), clip: num('klip', 0), phase: num('fase', 0), turn: num('putar', 0) })
  : new SimBridge(memory, { seed: num('seed', 1), units: num('units', 20), men: num('men', 100) });
if (show) Object.assign(view, { yaw: 0, pitch: 0.03, dist: 9 });
const stage = createStage(canvas, { pixelRatio: num('px', 1), shadowSize });
const crowd = new Crowd(bridge, armies, { shadows: num('shadowlod', 1) });
stage.scene.add(crowd);

const viewProj = new THREE.Matrix4(), cost = { sim: 0, draw: 0 };
function frame(seconds) {
  const { renderer, scene, camera, follow } = stage, t0 = performance.now();
  placeCamera(camera); follow(view);
  viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  crowd.update(show ? false : bridge.frame(seconds, viewProj.elements, camera.position));
  const t1 = performance.now();
  renderer.render(scene, camera);
  cost.sim = t1 - t0; cost.draw = performance.now() - t1;
}

const app = { bridge, stage, view, frame, cost };
if (q.has('bench')) {
  const result = await runBench(app, text => { hud.textContent = text; });
  hud.textContent = JSON.stringify(result, null, 1);
  await fetch('/bench-result', { method: 'POST', body: JSON.stringify(result) }).catch(() => {});
} else {
  let last = performance.now(), n = 0, since = last;
  stage.renderer.setAnimationLoop(now => {
    frame(Math.max(0, now - last) / 1000); last = now; n++;
    if (now - since > 500) {
      const { calls, triangles } = stage.renderer.info.render;
      if (show && num('main', 0)) bridge.play((now / 1000) % 1);
      hud.textContent = `${Math.round(n * 1000 / (now - since))} FPS\n${bridge.soldiers} · LOD ${[...bridge.count].join(' / ')}\nWASM ${cost.sim.toFixed(1)} ms · draw ${cost.draw.toFixed(1)} ms\n${calls} calls · ${(triangles / 1e6).toFixed(2)} M tris`;
      n = 0; since = now;
    }
  });
}
window.mandala3d = app;
