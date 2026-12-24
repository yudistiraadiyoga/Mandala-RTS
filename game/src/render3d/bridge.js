// Jembatan ke simulasi Rust. JavaScript membaca memori WebAssembly lewat view, tanpa menyalin angkanya.
// Kontrak bentuk array: crates/mandala-sim/src/render_buf.rs dan docs/architecture/engine-3d.md.
import init, { BattleHandle, layout, ticks_per_second } from '../../wasm/mandala_sim.js';
import { battleSetup } from '../battle/setup3d.js';

const MAX_STEPS = 4; // setelah macet panjang, permainan melambat sebentar daripada mengejar tanpa henti

// `source` hanya dipakai tes Node: isi berkas .wasm. Di browser, berkasnya dimuat sendiri dari sebelah mandala_sim.js.
export async function loadSim(source) {
  const { memory } = await init(source && { module_or_path: source });
  return memory;
}

// Satu view per kelompok gambar: kelompok = jenis pasukan × LOD, masing-masing sepanjang jumlah terbanyak jenisnya.
export function splitGroups(bridge, buf, sim) {
  const [lods, matrix, anim, look] = layout(), sizes = [...sim.capacities()].flatMap(n => Array(lods).fill(n));
  const split = (ptr, size) => { let at = ptr; return sizes.map(n => { const v = new Float32Array(buf, at, n * size); at += n * size * 4; return v; }); };
  bridge.count = new Uint32Array(buf, sim.count_ptr(), sizes.length);
  bridge.matrix = split(sim.matrix_ptr(), matrix); bridge.anim = split(sim.anim_ptr(), anim); bridge.look = split(sim.look_ptr(), look);
}

// Salin kejadian lalu kosongkan antreannya. Isi per kejadian: crates/mandala-sim/src/combat/events.rs
export function readEvents(bridge) {
  const { sim, events, eventSize: size } = bridge, n = sim.event_count(); events.length = 0; if (!n) return;
  const v = new Float32Array(bridge.memory.buffer, sim.events_ptr(), n * size);
  for (let o = 0; o < n * size; o += size) events.push({ kind: v[o], x: v[o + 1], y: v[o + 2], z: v[o + 3], dir: v[o + 4], strength: v[o + 5], side: v[o + 6], variant: v[o + 7], parts: v[o + 8], yaw: v[o + 9], ofKind: v[o + 10], byKind: v[o + 11] });
  sim.clear_events();
}

export class SimBridge {
  // sides: dua { model, men, doctrine }, lihat game/src/battle/setup3d.js
  constructor(memory, { seed = 1, units = 20, sides = [{ model: 'majapahit', men: 100 }, { model: 'ashikaga', men: 100 }] } = {}) {
    this.memory = memory;
    this.sim = new BattleHandle(seed, units, battleSetup(sides));
    this.soldiers = this.sim.soldiers();
    this.dt = 1 / ticks_per_second(); // bilangan bulat dari Rust: DT f32 sedikit lebih besar dari 0,05
    this.events = []; // kejadian sejak frame terakhir; lihat gore.js
    this.time = 0; // waktu nyata yang belum dijalankan simulasi
    this.refresh();
  }

  // Memori WebAssembly yang membesar membuat semua view lama kosong. Mengembalikan true bila view dibuat ulang.
  refresh() {
    if (this.buffer === this.memory.buffer) return false;
    this.buffer = this.memory.buffer; this.eventSize = layout()[4];
    this.camera = new Float32Array(this.buffer, this.sim.camera_ptr(), 19); splitGroups(this, this.buffer, this.sim);
    return true;
  }

  // Majukan simulasi menurut waktu nyata dengan langkah tetap, lalu tulis satu frame. `viewProj` 16 angka, `eye` {x, y, z}.
  frame(seconds, viewProj, eye) {
    this.time = Math.min(this.time + seconds, this.dt * MAX_STEPS);
    const steps = Math.floor(this.time / this.dt);
    if (steps) { this.sim.step(steps); this.time -= steps * this.dt; }
    this.refresh(); readEvents(this);
    this.camera.set(viewProj); this.camera[16] = eye.x; this.camera[17] = eye.y; this.camera[18] = eye.z;
    this.sim.write_frame(this.time / this.dt);
    return this.refresh();
  }

  get winner() { return this.sim.winner(); }

  dispose() { this.sim.free(); }
}
