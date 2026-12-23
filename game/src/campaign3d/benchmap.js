// Tolok ukur peta kampanye: angka layar (FPS yang dirasakan) dan waktu kartu grafis, di empat jarak kamera.
import { stats, nextFrame } from '../render3d/bench.js';
// nama: [x, y, jarak kamera, hadap]
const SCENES = { jawa_dekat: [2075, 2420, 90, 0.2], jawa: [2080, 2410, 325, 0], tiongkok: [2050, 1010, 420, 0.3], himalaya: [1250, 1050, 600, 0], jepang: [2900, 900, 260, -0.3], asia: [1900, 1500, 2200, 0] };

export async function benchMap(map, go, startMs, say) {
  const { renderer } = map, gl = renderer.getContext(), timer = gl.getExtension('EXT_disjoint_timer_query_webgl2'), dbg = gl.getExtension('WEBGL_debug_renderer_info'), out = {}; map.fixed = true;
  for (const [name, cam] of Object.entries(SCENES)) {
    say(name); go(...cam); for (let i = 0; i < 40; i++) { await nextFrame(); map.render(1 / 60); }
    const screen = [], queries = [], work = []; let last = await nextFrame();
    // Kamera bergeser pelan supaya kota dan hutan ikut disusun ulang, seperti saat pemain menjelajah.
    for (let i = 0; i < 180; i++) { const now = await nextFrame(); map.camT.x += cam[2] * 0.002; const t = performance.now(); map.render((now - last) / 1000); work.push(performance.now() - t); screen.push(now - last); last = now; }
    for (let i = 0; i < 40 && timer; i++) { const ask = gl.createQuery(); gl.beginQuery(timer.TIME_ELAPSED_EXT, ask); map.render(1 / 60); gl.endQuery(timer.TIME_ELAPSED_EXT); queries.push(ask); await nextFrame(); }
    const info = { panggilan: renderer.info.render.calls, segitiga: renderer.info.render.triangles, pohon: map.forest.shown }; for (let i = 0; i < 20; i++) await nextFrame();
    const gpu = timer && !gl.getParameter(timer.GPU_DISJOINT_EXT) ? queries.filter(x => gl.getQueryParameter(x, gl.QUERY_RESULT_AVAILABLE)).map(x => gl.getQueryParameter(x, gl.QUERY_RESULT) / 1e6) : [];
    out[name] = { fps: +(1000 / (screen.reduce((t, x) => t + x, 0) / screen.length)).toFixed(1), telat: screen.filter(x => x > 25).length, layarMs: stats(screen), cpuMs: stats(work), gpuMs: gpu.length ? stats(gpu) : null, ...info };
  }
  return { gpu: gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER), ukuran: [renderer.domElement.width, renderer.domElement.height], muatMs: Math.round(startMs), glError: gl.getError(), adegan: out };
}
