// Halaman periksa peta tanpa antarmuka permainan: 3d.html?peta=1&x=…&y=…&d=…&pitch=…
import * as THREE from 'three';
const q = new URLSearchParams(location.search), num = (k, d) => q.has(k) ? +q.get(k) : d;
if (q.has('model')) {
  const { loadPieces, Stock, FACE_ROW, tint } = await import('./pieces.js');
  const canvas = document.body.appendChild(document.createElement('canvas')), r = new THREE.WebGLRenderer({ canvas, antialias: true }); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.15; r.setSize(innerWidth, innerHeight);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 500); scene.background = new THREE.Color(0x8a9a78); scene.add(new THREE.HemisphereLight(0xdfe9f5, 0x8a7a58, 1.7)); const sun = new THREE.DirectionalLight(0xfff0d2, 3); sun.position.set(-4, 6, 5); scene.add(sun);
  const stock = new Stock(await loadPieces(), {}); scene.add(stock); const names = q.get('model').split(','), gap = num('gap', 4), per = num('per', 8); stock.begin();
  names.forEach((n, i) => stock.put(n, (i % per - (Math.min(per, names.length) - 1) / 2) * gap, 0, -Math.floor(i / per) * gap, num('putar', 0.5), 1, tint(['#b33a2b', '#d07a1c', '#d9b11e', '#4a9fd8', '#d9786b', '#b8287a', '#1f5d8c', '#7c5326'][i % 8]), FACE_ROW[n.split('_').find(k => k in FACE_ROW)] || 0)); stock.end();
  const d = num('d', 30), p = num('pitch', 25) * Math.PI / 180; cam.position.set(0, num('y', 1) + Math.sin(p) * d, Math.cos(p) * d); cam.lookAt(0, num('y', 1), -num('jauh', 0)); r.setAnimationLoop(() => { stock.U.waktu.value += 1 / 60; r.render(scene, cam); window.siap = true; });
} else {
  // Peta sesungguhnya tanpa menu: &x=…&y=…&d=…&yaw=… dan &f=majapahit, &giliran=1 (musim Barat), &buka=1 (tanpa kabut).
  const { loadMap3D } = await import('../ui/map3d-ui.js'), { newGame } = await import('../core/state.js'), { PROV_IDS } = await import('../core/world.js');
  const canvas = document.body.appendChild(document.createElement('canvas')), hud = document.getElementById('hud'); canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%';
  const t0 = performance.now(), engine = await loadMap3D(), state = newGame(q.get('f') || 'majapahit', { geo: true, seed: 5 }), no = () => {}, game = { state, selArmy: null, selAgent: null, stamp: 0, selectArmy(id) { this.selArmy = id; }, selectAgent(id) { this.selAgent = id; }, selectProvince: no, clearSelection() { this.selArmy = this.selAgent = null; }, rightClickPoint: no, onHover: no };
  state.turn = num('giliran', 0); if (q.has('buka')) { state.known = { prov: Object.fromEntries(PROV_IDS.map(p => [p, 1])), at: {} }; }
  const map = new engine.MapView3D(canvas, game, engine); map.season(1); window.peta = { map, game, state }; const start = performance.now() - t0;
  if (q.has('buka')) { map.fixed = true; map.paint(); map.fogNow.fill(255); map.fogWant = null; map.U.kabut.value.needsUpdate = true; map.fogAt = () => 255; }
  const go = (x, y, d, yaw = 0) => { map.lookAt(x, y, 260 / d, true); map.yaw = map.yawT = yaw; map.focusY = undefined; }; go(num('x', 2080), num('y', 2410), num('d', 325), num('yaw', 0));
  if (q.has('bench')) { const { benchMap } = await import('./benchmap.js'), result = await benchMap(map, go, start, t => { hud.textContent = t; }); hud.textContent = JSON.stringify(result, null, 1); await fetch('/bench-result', { method: 'POST', body: JSON.stringify({ ...result, galatSkrip: window.galatSkrip }) }).catch(no); }
  else { let last = performance.now(), n = 0, since = last; const loop = t => { map.render(Math.min(0.1, (t - last) / 1000)); last = t; n++; if (t - since > 700) { const i = map.renderer.info.render; hud.textContent = `${Math.round(n * 1000 / (t - since))} FPS · mutu ${map.quality} · ${(i.triangles / 1e6).toFixed(2)} juta segitiga · ${i.calls} panggilan · ${map.forest.shown} pohon`; n = 0; since = t; window.siap = true; } requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
}
