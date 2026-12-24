// Waktu kartu grafis per frame, diukur kartu itu sendiri. Hasilnya datang beberapa frame kemudian dan tidak menahan permainan.
// Dipakai untuk menyetel ketajaman (battle3d/scene3d.js) dan oleh benchmark. Peramban tanpa EXT_disjoint_timer_query: `works` = false.
export class GpuClock {
  constructor(gl, every = 6) { this.gl = gl; this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.works = !!this.ext; this.every = every; this.k = 0; this.wait = []; this.free = []; this.got = null; this.on = false; }
  // `got(ms)` dipanggil untuk setiap hasil.
  begin() {
    if (!this.ext || this.on) return; const { gl, ext, wait } = this;
    while (wait.length && gl.getQueryParameter(wait[0], gl.QUERY_RESULT_AVAILABLE)) { const q = wait.shift(), ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; this.free.push(q); if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) this.got?.(ms); }
    if (++this.k % this.every || wait.length > 40) return; const q = this.free.pop() || gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); wait.push(q); this.on = true;
  }
  end() { if (this.on) { this.gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.on = false; } }
}
