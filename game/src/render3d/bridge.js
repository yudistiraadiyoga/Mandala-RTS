// Jembatan ke simulasi Rust. JavaScript membaca memori WebAssembly lewat view, tanpa menyalin angkanya.
// Kontrak bentuk array: crates/mandala-sim/src/render_buf.rs dan docs/architecture/engine-3d.md.
import init, { BattleHandle, layout, ticks_per_second } from '../../wasm/mandala_sim.js';

const MAX_STEPS = 4; // setelah macet panjang, permainan melambat sebentar daripada mengejar tanpa henti

// `source` hanya dipakai tes Node: isi berkas .wasm. Di browser, berkasnya dimuat sendiri dari sebelah mandala_sim.js.
export async function loadSim(source) {
  const { memory } = await init(source && { module_or_path: source });
  return memory;
}

export class SimBridge {
  constructor(memory, { seed = 1, units = 20, men = 100 } = {}) {
    this.memory = memory;
    this.sim = new BattleHandle(seed, units, men);
    this.soldiers = this.sim.soldiers();
    this.dt = 1 / ticks_per_second(); // bilangan bulat dari Rust: DT f32 sedikit lebih besar dari 0,05
    this.time = 0; // waktu nyata yang belum dijalankan simulasi
    this.refresh();
  }

  // Memori WebAssembly yang membesar membuat semua view lama kosong. Mengembalikan true bila view dibuat ulang.
  refresh() {
    if (this.buffer === this.memory.buffer) return false;
    const buf = this.buffer = this.memory.buffer, s = this.sim, n = this.soldiers;
    const [lods, matrix, anim, look, kinds] = layout(), groups = lods * kinds; // kelompok = jenis × lods + LOD
    const split = (ptr, size) => Array.from({ length: groups }, (_, k) => new Float32Array(buf, ptr + k * n * size * 4, n * size));
    this.camera = new Float32Array(buf, s.camera_ptr(), 19);
    this.count = new Uint32Array(buf, s.count_ptr(), groups);
    this.matrix = split(s.matrix_ptr(), matrix);
    this.anim = split(s.anim_ptr(), anim);
    this.look = split(s.look_ptr(), look);
    return true;
  }

  // Majukan simulasi menurut waktu nyata dengan langkah tetap, lalu tulis satu frame. `viewProj` 16 angka, `eye` {x, y, z}.
  frame(seconds, viewProj, eye) {
    this.time = Math.min(this.time + seconds, this.dt * MAX_STEPS);
    const steps = Math.floor(this.time / this.dt);
    if (steps) { this.sim.step(steps); this.time -= steps * this.dt; }
    this.refresh();
    this.camera.set(viewProj); this.camera[16] = eye.x; this.camera[17] = eye.y; this.camera[18] = eye.z;
    this.sim.write_frame(this.time / this.dt);
    return this.refresh();
  }

  dispose() { this.sim.free(); }
}
