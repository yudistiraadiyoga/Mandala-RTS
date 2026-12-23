// Tolok ukur 3D. Tiga angka per sudut kamera:
//  - layar: jarak antar-frame sungguhan (requestAnimationFrame). Inilah FPS yang dirasakan pemain; mentok di laju layar.
//  - kerja: lama satu frame penuh sampai kartu grafis selesai, tanpa menunggu layar. Ikut naik bila program lain memakai CPU.
//  - gpu: waktu kartu grafis saja, dari EXT_disjoint_timer_query_webgl2. Paling tahan gangguan, dan inilah sisa napasnya.
const SCENES = {
  jauh: { x: 0, z: 0, yaw: 0.5, pitch: 0.6, dist: 150 },      // seluruh 4.000 prajurit terlihat
  tengah: { x: 0, z: 0, yaw: 0.7, pitch: 0.4, dist: 45 },
  dekat: { x: 0, z: 0, yaw: 1.2, pitch: 0.12, dist: 7 },      // di tengah barisan, wajah terlihat
};
const stats = a => { a.sort((x, y) => x - y); const at = p => +a[Math.min(a.length - 1, Math.floor(a.length * p))].toFixed(2); return { median: at(0.5), p95: at(0.95), maks: at(1) }; };
const nextFrame = () => new Promise(requestAnimationFrame);

export async function runBench({ bridge, stage, view, frame, cost }, say) {
  const { renderer } = stage, gl = renderer.getContext(), px = new Uint8Array(4), out = {};
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2'), dbg = gl.getExtension('WEBGL_debug_renderer_info');
  bridge.sim.step(400); // kedua pasukan sudah bertemu
  for (const [name, cam] of Object.entries(SCENES)) {
    say(name); Object.assign(view, cam);
    for (let i = 0; i < 30; i++) { await nextFrame(); frame(1 / 60); }
    const screen = []; let last = await nextFrame();
    for (let i = 0; i < 300; i++) { const now = await nextFrame(); frame((now - last) / 1000); screen.push(now - last); last = now; }
    const info = { lod: [...bridge.count], panggilan: renderer.info.render.calls, segitiga: renderer.info.render.triangles };
    const work = [], sim = [], queries = [];
    for (let i = 0; i < 90; i++) {
      const ask = timer && queries[queries.push(gl.createQuery()) - 1];
      const t = performance.now();
      if (ask) gl.beginQuery(timer.TIME_ELAPSED_EXT, ask);
      frame(1 / 60);
      if (ask) gl.endQuery(timer.TIME_ELAPSED_EXT);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      work.push(performance.now() - t); sim.push(cost.sim); if (i % 15 === 0) await nextFrame();
    }
    for (let i = 0; i < 20; i++) await nextFrame(); // hasil pengukur waktu baru tersedia beberapa frame kemudian
    const gpu = timer && !gl.getParameter(timer.GPU_DISJOINT_EXT) ? queries.filter(x => gl.getQueryParameter(x, gl.QUERY_RESULT_AVAILABLE)).map(x => gl.getQueryParameter(x, gl.QUERY_RESULT) / 1e6) : [];
    const s = stats(screen);
    out[name] = { telat: screen.filter(x => x > 25).length, fps: +(1000 / (screen.reduce((t, x) => t + x, 0) / screen.length)).toFixed(1), layarMs: s, kerjaMs: stats(work), gpuMs: gpu.length ? stats(gpu) : null, wasmMs: stats(sim), ...info };
  }
  return { gpu: gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER), ukuran: [renderer.domElement.width, renderer.domElement.height], prajurit: bridge.soldiers, bertempur: bridge.sim.engaged(), galatGL: gl.getError(), adegan: out };
}
