// Menguji hasil WebAssembly dan jembatannya di Node, tanpa layar. Butuh game/wasm/ (npm run build:wasm).
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = p => fs.readFileSync(new URL('../../' + p, import.meta.url));
const { loadSim, readEvents, SimBridge } = await import('../../game/src/render3d/bridge.js');
const memory = await loadSim(read('game/wasm/mandala_sim_bg.wasm'));

// 1. WebAssembly dan kode asli (cargo test) memberi hasil yang sama sampai bit terakhir
for (const line of read('crates/mandala-sim/tests/golden.txt').toString().trim().split(/\r?\n/)) {
  const [seed, steps, hash] = line.split(' '), b = new SimBridge(memory, { seed: +seed });
  b.sim.step(+steps); assert.equal(b.sim.hash(), hash, `seed ${seed}`); b.dispose();
}

// 2. View membaca memori simulasi langsung, dan tetap benar setelah memori membesar
const cam = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1.0002, -1, 0, -2, 400 * 1.0002 - 0.2, 400], eye = { x: 0, y: 2, z: 400 };
const b = new SimBridge(memory);
assert.equal(b.frame(0.05, cam, eye), false);
assert.equal(b.sim.tick(), 1); assert.deepEqual([...b.count], [0, 0, 2000, 0, 0, 2000]);
assert.equal(b.matrix[0].buffer, memory.buffer, 'view harus menunjuk ke memori WebAssembly, bukan salinan');
const before = b.matrix[2].slice(0, 16); assert.ok(before[15] === 1 && before.every(Number.isFinite));
const old = memory.buffer; memory.grow(16); assert.notEqual(memory.buffer, old);
assert.equal(b.matrix[2].length, 0, 'view lama kosong setelah memori membesar');
assert.equal(b.frame(0, cam, eye), false); // refresh sebelum menulis
assert.deepEqual([...b.matrix[2].slice(0, 3)], [...before.slice(0, 3)]);

// 3. Macet panjang tidak membuat simulasi mengejar tanpa henti
const t = b.sim.tick(); b.frame(10, cam, eye); assert.equal(b.sim.tick() - t, 4);

// 4. Tingkat gore hanya tampilan: waktu mayat menghilang dan antrean kejadian yang tidak dibaca tidak mengubah laga
{
  const runs = [0, 6].map(secs => { const s = new SimBridge(memory, { seed: 9, units: 6 }); s.sim.set_corpse_secs(secs); let n = 0; for (let i = 0; i < 1600; i++) { s.sim.step(1); s.sim.write_frame(1); if (secs) { readEvents(s); n += s.events.length; } } const r = [s.sim.hash(), n, s.sim.alive()]; s.dispose(); return r; });
  assert.equal(runs[0][0], runs[1][0]); assert.ok(runs[1][1] > 100 && runs[1][2][1] < 600, 'laga harus menghasilkan kejadian dan korban');
}
assert.throws(() => new SimBridge(memory, { units: 0 }), /di luar batas/);

// 5. Biaya, sebagai informasi. Mesin CI berbeda-beda, jadi tidak ada batas yang menggagalkan tes.
b.sim.step(400); const t0 = performance.now(); for (let i = 0; i < 200; i++) b.sim.step(1);
const t1 = performance.now(); for (let i = 0; i < 200; i++) b.sim.write_frame(0.5);
console.log(`wasm ok: ${b.soldiers} prajurit, ${((t1 - t0) / 200).toFixed(2)} ms per langkah, ${((performance.now() - t1) / 200).toFixed(2)} ms per frame ditulis`);
