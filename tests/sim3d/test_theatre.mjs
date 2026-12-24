// Aturan resmi di atas panggung 3D: semua budaya bertarung, yang gugur di gambar sama dengan aturan di setiap langkah,
// dan hasil laga tidak berubah karena digambar.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { BattleSim } from '../../game/src/battle/sim.js';
import { generateTerrain } from '../../game/src/battle/terrain.js';
import { GENERAL_UNIT, UNITS } from '../../game/src/data/units.js';
import { loadSim } from '../../game/src/render3d/bridge.js';
import { TheatreBridge } from '../../game/src/render3d/theatre.js';
import { heightAt } from '../../game/src/render3d/field.js';

const memory = await loadSim(fs.readFileSync(new URL('../../game/wasm/mandala_sim_bg.wasm', import.meta.url)));
const side = (culture, ids) => { const g = GENERAL_UNIT[culture]; return { name: culture, color: '#a00', faction: { nusantara: 'majapahit', jepang: 'ashikaga', stepa: 'mongol', tiongkok: 'ming', tenggara: 'ayutthaya' }[culture], isPlayer: false, techs: [], units: [{ t: g.id, men: g.men, general: true, army: 'x', idx: -1 }, ...ids.map((t, i) => ({ t, men: UNITS[t].men, army: 'x', idx: i }))] }; };
const battle = (a, b, field, seed) => new BattleSim({ T: generateTerrain({ walls: 0, ...field, seed }), seed, sides: [side(...a), side(...b)] });
const print = s => JSON.stringify([s.winner, s.time.toFixed(2), s.units.map(u => [u.men, u.x.toFixed(3), u.y.toFixed(3)])]);

const LIST = [
  [['nusantara', ['nus_tombak', 'nus_keris', 'nus_pemanah', 'nus_cetbang', 'nus_kav']], ['jepang', ['jpn_ashigaru', 'jpn_samuraipedang', 'jpn_ashigarupanah', 'jpn_samuraiberkuda']], { terrain: 'dataran' }],
  [['stepa', ['stp_kavberat', 'stp_pemanahkuda', 'stp_kavtombak']], ['tiongkok', ['chn_tombak', 'chn_busursilang', 'chn_senapan', 'chn_roket']], { terrain: 'bukit' }],
  [['tiongkok', ['chn_tombak', 'chn_perisai', 'chn_perisai', 'chn_senapan']], ['tenggara', ['ten_gajah', 'ten_tombak', 'ten_pemanah']], { terrain: 'dataran', walls: 2 }],
];
const slowest = { ms: 0 };
for (const [n, [a, b, field]] of LIST.entries()) {
  for (const id of [...a[1], ...b[1]]) assert.ok(UNITS[id], `unit ${id} tidak ada`);
  const plain = battle(a, b, field, 7 + n), shown = battle(a, b, field, 7 + n), stage = new TheatreBridge(memory, shown);
  plain.begin(); shown.begin(); stage.step(true); let steps = 0, duels = 0, shots = 0, told = 0; const kinds = new Set(), t0 = performance.now(); let ms = 0;
  while (!shown.over && steps < 4500) {
    plain.step(); shown.step(); const t = performance.now(); stage.step(); ms += performance.now() - t; shown.events.length = 0; stage.drained(); plain.events.length = 0; steps++;
    const alive = shown.units.reduce((s, u) => s + u.men, 0); assert.equal(stage.sim.standing(), alive - shown.units.filter(u => u.state === 'gone').reduce((s, u) => s + u.men, 0), `laga ${n} langkah ${steps}`);
    duels = Math.max(duels, stage.sim.engaged());
    if (steps % 5 === 0) { stage.frame(0.5, new Array(16).fill(0), { x: 0, y: 10, z: 0 }); for (const e of stage.events) kinds.add(e.kind); told += stage.events.filter(e => e.kind === 3).length; shots = Math.max(shots, stage.shotCount.reduce((s, v) => s + v, 0)); }
  }
  assert.equal(print(shown), print(plain), 'panggung mengubah hasil laga');
  slowest.ms = Math.max(slowest.ms, ms / steps);
  console.log(`laga ${n}: ${steps} langkah, ${stage.men} prajurit, ${stage.kinds.length} jenis, duel ${duels}, peluru ${shots}, gugur tergambar ${told}, kejadian ${[...kinds].sort()}, ${(ms / steps).toFixed(2)} ms/langkah, ${((performance.now() - t0) / 1000).toFixed(1)} dtk`);
  assert.ok(duels > 20 && told > 20);
  const g = stage.grid; for (const [x, z] of [[0, 0], [30.3, -50.7], [-160, 110]]) assert.ok(Math.abs(stage.sim.height(x, z) - heightAt(g, x, z)) < 1e-3);
  stage.dispose();
}
assert.ok(slowest.ms < 8, `panggung ${slowest.ms.toFixed(2)} ms per langkah`);
console.log('test_theatre: OK');
