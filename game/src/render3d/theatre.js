// Menghubungkan aturan resmi (game/src/battle/sim.js) ke panggung 3D Rust (crates/mandala-sim/src/theatre). Aturan tidak pernah
// membaca panggung, jadi hasil laga sama dengan atau tanpa gambar 3D. Bentuk luarnya sama dengan SimBridge, supaya Crowd dan Gore
// tidak perlu tahu dari mana prajuritnya berasal.
import { TheatreHandle, layout, theatre_layout } from '../../wasm/mandala_sim.js';
import { MORALE } from '../data/combat.js';
import { SETS, bladeOf, look3d, shotOf } from '../data/look3d.js';
import { DT } from '../battle/sim.js';
import { readEvents, splitGroups } from './bridge.js';
import { WALL_HIGH, fieldGrid, mx, mz, yawOf } from './field.js';

const MELEE = 0, MISSILE = 1, CHARGE = 2, TRAMPLE = 3, BLAST = 4, OTHER = 5; // `theatre::cause`
const LAG = 1 / 3; // bagian dari satu langkah aturan (0,05 detik)
const AMOK = 1, RUSH = 2, WAVER = 4; // `theatre::flag`

export class TheatreBridge {
  // `colors`: warna tiap pihak. `grid`: hasil fieldGrid(T).
  constructor(memory, sim, { colors = ['#a8321f', '#23508c'], grid = fieldGrid(sim.T), seed = 1 } = {}) {
    this.memory = memory; this.rules = sim; this.grid = grid; this.dt = DT; this.events = []; this.kinds = [];
    const [unitSetup, man, unitIn, cue, cues, shots, shown] = theatre_layout(), ids = new Map(), rows = new Float32Array(sim.units.length * unitSetup);
    Object.assign(this, { MAN: man, UNIT: unitIn, CUE: cue, CUES: cues, SHOTS: shots, SHOWN: shown });
    const kindOf = (key, look, side) => { if (!ids.has(key)) { ids.set(key, this.kinds.length); this.kinds.push({ look, color: colors[side] }); } return ids.get(key); };
    this.first = []; let men = 0;
    sim.units.forEach((u, k) => {
      const { man: look, machine } = look3d(u.def), key = `${u.def.id}/${u.side}`, guns = machine ? u.guns : 0;
      this.first.push(men); men += u.soldiers.length;
      rows.set([u.soldiers.length, u.side, kindOf(key, look, u.side), SETS.indexOf(look.set), u.def.shield ? 1 : 0, bladeOf(look), shotOf(u.def), guns, guns ? kindOf(key + '/mesin', machine, u.side) : 0, guns ? SETS.indexOf(machine.set) : 0], k * unitSetup);
    });
    this.men = men; this.gunFirst = []; let g = men; for (const u of sim.units) { this.gunFirst.push(g); g += look3d(u.def).machine ? u.guns : 0; } this.guns = sim.units.map((u, k) => (this.gunFirst[k + 1] ?? g) - this.gunFirst[k]);
    this.sim = new TheatreHandle(seed, rows, new Float32Array([grid.cols, grid.rows, grid.cell, grid.x0, grid.z0]), grid.h);
    this.soldiers = this.sim.soldiers(); this.corpse = sim.corpses.length; this.heard = 0;
    this.refresh(); this.step(true);
  }

  // Memori WebAssembly yang membesar membuat semua view lama kosong. Mengembalikan true bila view dibuat ulang.
  refresh() {
    if (this.buffer === this.memory.buffer) return false;
    const buf = this.buffer = this.memory.buffer, s = this.sim, [, matrix, anim, look, event] = layout();
    const view = (ptr, n) => new Float32Array(buf, ptr, n);
    this.manIn = view(s.man_in_ptr(), this.soldiers * this.MAN); this.unitIn = view(s.unit_in_ptr(), this.rules.units.length * this.UNIT); this.cueIn = view(s.cue_in_ptr(), this.CUES * this.CUE);
    this.camera = view(s.camera_ptr(), 19); splitGroups(this, buf, s);
    this.shotCount = new Uint32Array(buf, s.shot_count_ptr(), this.SHOTS);
    this.shotMatrix = Array.from({ length: this.SHOTS }, (_, k) => view(s.shot_matrix_ptr() + k * this.SHOWN * matrix * 4, this.SHOWN * matrix));
    this.eventSize = event; return true;
  }

  // Panggil setelah setiap langkah aturan. `placed` = pasukan masih diatur sebelum laga.
  step(placed = false) { this.take(placed); this.run(); }
  // Langkah aturan dan langkah panggung sama-sama berat. take() hanya mencatat keadaan aturan; run() yang menggerakkan prajurit
  // boleh menyusul satu frame kemudian (lihat frame()), supaya keduanya tidak menumpuk di frame yang sama.
  run() { if (!this.due) return; const [n, placed] = this.due; this.due = null; this.sim.step(n, placed); }
  take(placed = false) {
    this.run(); this.refresh();
    const S = this.rules, M = this.manIn, U = this.unitIn, index = u => u && u.state !== 'gone' ? u.id - 1 : -1;
    S.units.forEach((u, k) => {
      let o = this.first[k] * this.MAN; for (const s of u.soldiers) { if (s.alive) { M[o] = mx(s.x); M[o + 1] = mz(s.y); M[o + 2] = yawOf(s.h); } o += this.MAN; }
      for (let g = 0; g < Math.min(this.guns[k], u.guns || 0); g++) { const [x, y] = S.slot(u, g), i = (this.gunFirst[k] + g) * this.MAN; M[i] = mx(x); M[i + 1] = mz(y); M[i + 2] = yawOf(u.a); }
      const state = { ready: 0, routing: 1, shattered: 2 }[u.state] ?? 3, foe = state === 0 && u.engaged.length ? index(u.engaged.includes(u.meleeTarget) ? u.meleeTarget : u.engaged[0]) : -1;
      const rush = u.run && u.order?.type === 'attack' && S.d2(u, u.order.target) < 260 * 260, c = u.climb?.part;
      U.set([state, foe, index(u.rangedTarget), u.reload, (u.panicT > 0 ? AMOK : 0) | (rush ? RUSH : 0) | (u.morale < MORALE.waver ? WAVER : 0), c ? mx(c.x) : 0, c ? mz(c.y) : 0, c?.nx || 0, c?.ny || 0, c ? WALL_HIGH : 0], k * this.UNIT);
    });
    let n = 0; const cue = (...v) => { if (n < this.CUES) this.cueIn.set(v, n++ * this.CUE); };
    for (; this.heard < S.events.length; this.heard++) { const e = S.events[this.heard]; if (e.t !== 'volley' || !e.by) continue; if (e.wall) cue(2 + e.by - 1, mx(e.wall[0]), mz(e.wall[1]), e.flight); else cue(1, e.by - 1, e.on - 1, e.flight); }
    for (; this.corpse < S.corpses.length; this.corpse++) { const c = S.corpses[this.corpse]; cue(0, this.first[c.unit - 1] + c.k, this.cause(c), c.by - 1); }
    this.due = [n, placed];
  }

  // Sebab kematian untuk gambarnya, dibaca dari unit yang membunuh. Aturan sendiri hanya mencatat siapa dan siapa.
  cause(c) {
    const u = this.rules.units[c.by - 1]; if (!u) return c.shot ? MISSILE : OTHER;
    if (c.shot) return u.cls === 'art' || u.cls === 'rocket' ? BLAST : MISSILE;
    if (u.mount === 'ele') return TRAMPLE;
    return u.mount === 'horse' && u.chargeT < 0.15 ? CHARGE : MELEE;
  }

  // Aturan mengosongkan antrean kejadiannya sekali per frame; panggil tepat setelah itu.
  drained() { this.heard = 0; }

  // Tulis satu frame. `alpha` 0..1 adalah letak frame di antara dua langkah aturan. Panggung berjalan LAG langkah di belakangnya
  // (1/60 detik pada kecepatan biasa), jadi gerak tetap mulus walaupun langkahnya baru dijalankan di frame berikutnya.
  frame(alpha, viewProj, eye) {
    let at = alpha >= 1 ? 1 : alpha - LAG; if (at < 0) at = this.due ? at + 1 : 0; else this.run();
    this.refresh(); readEvents(this);
    this.camera.set(viewProj); this.camera[16] = eye.x; this.camera[17] = eye.y; this.camera[18] = eye.z;
    this.sim.write_frame(at);
    return this.refresh();
  }
  dispose() { this.sim.free(); }
}
