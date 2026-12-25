// Laga 3D: 3d.html?units=20&men=100,100&taktik=supit,samurai&gore=penuh&seed=1&shadow=1024&bench=1
// Memeriksa model: 3d.html?jajar=8, atau 3d.html?unit=jpn,nus&lebar=8 untuk satu orang per unit (lihat lineup.js).
// Geser untuk memutar, klik kanan untuk menggeser, roda untuk mendekat.
import * as THREE from 'three';
import { loadSim, SimBridge } from './bridge.js';
import { createStage } from './stage.js';
import { Crowd } from './crowd.js';
import { loadKinds } from './kit.js';
import { look3d } from '../data/look3d.js';
import { UNITS } from '../data/units.js';
import { lineup } from './lineup.js';
import { runBench } from './bench.js';
import { Gore } from './gore.js';
import { Pacer } from './pacer.js';
import { battlePanel } from './panel.js';
import { ARMIES3D } from '../battle/setup3d.js';
import { audio } from '../audio.js';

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
  if (e.target !== canvas) return;
  if (e.buttons === 1) { view.yaw -= e.movementX * 0.005; view.pitch = THREE.MathUtils.clamp(view.pitch + e.movementY * 0.004, 0.04, 1.5); }
  if (e.buttons === 2) {
    const k = view.dist * 0.0012, s = Math.sin(view.yaw), c = Math.cos(view.yaw);
    view.x -= (e.movementX * c + e.movementY * s) * k; view.z -= (-e.movementX * s + e.movementY * c) * k;
  }
});
canvas.addEventListener('wheel', e => { view.dist = THREE.MathUtils.clamp(view.dist * Math.exp(e.deltaY * 0.001), 1.2, 260); }, { passive: true });

hud.textContent = '…';
const shadowSize = num('shadow', 1024), wanted = q.has('unit') ? q.get('unit').split(',') : null, show = q.has('jajar') || !!wanted;
const models = ['majapahit', 'ashikaga'], menOf = (q.get('men') || '100').split(',').map(Number), tactics = (q.get('taktik') || '').split(',');
const sides = models.map((model, k) => ({ model, men: menOf[k] ?? menOf[0], doctrine: tactics[k] || ARMIES3D[model].doctrines[0] }));
const kinds = wanted ? Object.values(UNITS).filter(d => wanted.some(w => w === '*' || d.id.startsWith(w))).flatMap((d, i) => Object.values(look3d(d)).map(look => ({ look, color: ['#a8321f', '#23508c', '#2c6b46', '#8a5a14'][i % 4] })))
  : models.map((m, k) => ({ look: look3d(UNITS[ARMIES3D[m].unit]).man, color: ['#a8321f', '#23508c'][k] }));
const [memory, armies] = await Promise.all([show ? null : loadSim(), loadKinds(kinds)]);
const bridge = show ? lineup({ perRow: num('jajar', 8), lod: num('lod', 0), clip: num('klip', 0), phase: num('fase', 0), turn: num('putar', 0), blood: num('darah', 0), lost: num('lepas', 0), kinds: kinds.length, wide: wanted ? num('lebar', 8) : 0, gap: num('jarak', 1.6) })
  : new SimBridge(memory, { seed: num('seed', 1), units: num('units', 20), sides });
if (show) Object.assign(view, { yaw: 0, pitch: 0.03, dist: 9 });
const stage = createStage(canvas, { pixelRatio: num('px', 1), shadowSize });
const gore = new Gore(stage.renderer, armies, stage.blood, { lag: bridge.dt });
const setGore = level => { const L = gore.setLevel(level); if (!show) bridge.sim.set_corpse_secs(L.corpse); };
setGore(q.get('gore') || audio.settings.gore);
const crowd = new Crowd(bridge, armies, { shadows: num('shadowlod', 1), gore: gore.uniforms });
stage.scene.add(crowd, gore);

// Suara hanya dari kejadian yang dekat kamera. Browser mengizinkan suara setelah pemain mengklik.
addEventListener('pointerdown', () => audio.unlock?.(), { once: true });
function listen(events, eye) {
  for (const e of events) {
    const d = Math.hypot(e.x - eye.x, e.z - eye.z); if (d > 60 || e.kind >= 4) continue;
    audio.play(e.kind < 2 ? audio.pick('clash', 4) : audio.pick('hit', 3), { vol: 0.9 / (1 + d / 9), rate: e.kind === 1 ? 0.72 : undefined });
  }
}

const viewProj = new THREE.Matrix4(), cost = { sim: 0, draw: 0 };
const pacer = show ? null : new Pacer(n => bridge.sim.set_lod(14, 55, 48, n), num('rinci', 500));
function frame(seconds) {
  const { renderer, scene, camera, follow } = stage, t0 = performance.now();
  if (!q.has('rinci')) pacer?.tick(t0);
  placeCamera(camera); follow(view);
  viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  crowd.update(show ? false : bridge.frame(seconds, viewProj.elements, camera.position));
  if (!show) { gore.update(bridge.events, seconds, camera.position); listen(gore.heard, camera.position); }
  const t1 = performance.now();
  renderer.render(scene, camera);
  cost.sim = t1 - t0; cost.draw = performance.now() - t1;
}

let pace = num('laju', 1);
const app = { bridge, stage, view, frame, cost, gore, setGore, setPace: v => { pace = v; } };
if (q.has('bench')) {
  const result = await runBench(app, text => { hud.textContent = text; });
  hud.textContent = JSON.stringify(result, null, 1);
  await fetch('/bench-result', { method: 'POST', body: JSON.stringify({ ...result, galatSkrip: window.galatSkrip }) }).catch(() => {});
} else {
  const panel = show ? null : battlePanel({ gore: gore.level, speed: String(pace), sides, onGore: setGore, onSpeed: app.setPace, onRestart: next => {
    q.set('taktik', next.map(s => s.doctrine).join()); q.set('seed', 1 + Math.floor(Math.random() * 1e6)); q.delete('gore'); location.search = q;
  } });
  let last = performance.now(), n = 0, since = last;
  stage.renderer.setAnimationLoop(now => {
    frame(Math.min(0.2, Math.max(0, now - last) / 1000) * pace); last = now; n++;
    if (now - since > 500) {
      panel?.update(bridge.sim.alive(), bridge.winner);
      const { calls, triangles } = stage.renderer.info.render;
      if (show && num('main', 0)) bridge.play((now / 1000) % 1);
      hud.textContent = `${Math.round(n * 1000 / (now - since))} FPS\n${bridge.soldiers} · LOD ${[...bridge.count].join(' / ')}\nWASM ${cost.sim.toFixed(1)} ms · draw ${cost.draw.toFixed(1)} ms\n${calls} calls · ${(triangles / 1e6).toFixed(2)} M tris`;
      n = 0; since = now;
    }
  });
}
window.mandala3d = app;
