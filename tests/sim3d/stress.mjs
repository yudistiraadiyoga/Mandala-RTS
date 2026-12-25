// Uji beban: AI melawan AI ratusan giliran di peta kontinu, dengan keadaan kampanye diperiksa setiap giliran dan
// sebagian pertempurannya benar-benar dimainkan di atas panggung 3D. Butuh npm run build:wasm.
//   node tests/sim3d/stress.mjs [kerajaan] [giliran] [benih] [mainkan tiap N pertempuran; 0 = tidak ada] [--json=berkas]
// Dengan --json, catatan wilayah dan kas tiap kerajaan per 10 giliran ditulis untuk scripts/sweep.mjs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { deserialize, newGame, serialize } from '../../game/src/core/state.js';
import { endTurn } from '../../game/src/core/turn.js';
import { aiTurn } from '../../game/src/core/ai.js';
import { runEvents } from '../../game/src/core/events.js';
import * as M from '../../game/src/core/military.js';
import * as R from '../../game/src/core/rules.js';
import { FACTIONS } from '../../game/src/data/factions.js';
import { FIGURES } from '../../game/src/data/figures.js';
import { AGENTS } from '../../game/src/data/agents.js';
import { UNITS, GENERAL_UNIT } from '../../game/src/data/units.js';
import { faceOf } from '../../game/src/data/portraits.js';
import { BattleSim } from '../../game/src/battle/sim.js';
import { generateTerrain } from '../../game/src/battle/terrain.js';
import { TheatreBridge } from '../../game/src/render3d/theatre.js';
import { loadSim } from '../../game/src/render3d/bridge.js';
import { loadMap } from '../../game/src/campaign3d/engine.js';

const [player = 'majapahit', turns = 150, seed = 12345, show = 25] = (([who, ...nums]) => [who, ...nums.map(Number)])(process.argv.slice(2).filter(a => !a.startsWith('--'))), json = process.argv.find(a => a.startsWith('--json='))?.slice(7);
const wasm = fs.readFileSync(new URL('../../game/wasm/mandala_sim_bg.wasm', import.meta.url));
await loadMap(wasm); const memory = await loadSim(wasm);

// Setiap angka di keadaan kampanye harus berhingga: satu NaN menular ke seluruh simpanan.
function finite(v, path) {
  if (typeof v === 'number') { if (!Number.isFinite(v)) throw new Error(`${path} = ${v}`); } else if (v && typeof v === 'object') for (const k in v) finite(v[k], `${path}.${k}`);
}
const generals = new Set([...Object.values(GENERAL_UNIT)].map(g => g.id)), kinds = new Set(), faces = new Set();
function check(s) {
  finite(s, 's');
  for (const [pid, p] of Object.entries(s.provinces)) assert.ok(s.factions[p.owner] || p.owner === 'rebels', `${pid} milik ${p.owner}`);
  for (const [id, a] of Object.entries(s.armies)) {
    assert.ok(a.units.length <= 20, `${id}: ${a.units.length} unit`); assert.ok(a.general?.name, `${id} tanpa panglima`);
    for (const u of a.units) { assert.ok(UNITS[u.t], u.t); assert.ok(u.men > 0 && u.men <= UNITS[u.t].men, `${id} ${u.t}: ${u.men} orang`); kinds.add(u.t); }
    faces.add(faceOf({ name: a.general.name, faction: a.faction, fig: a.general.fig, culture: R.armyCulture(a) }).key);
  }
  for (const f in s.factions) if (!s.factions[f].alive) assert.equal(R.ownedProvinces(s, f).length, 0, `${f} sudah runtuh tetapi punya wilayah`);
}
const digest = s => { const t = serialize(s); let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); return h >>> 0; };

// Satu pertempuran kampanye dimainkan sungguhan: aturan resmi, digambar di panggung, lalu hasilnya kembali ke kampanye.
const played = { n: 0, steps: 0, sim: 0, stage: 0, most: 0, worst: 0, late: 0 };
function play(s, b, sides) {
  const one = (d, units) => ({ name: FACTIONS[d.faction].name, faction: d.faction, color: FACTIONS[d.faction].color, units, isPlayer: false, techs: s.factions[d.faction]?.techs || [], traits: [] });
  const sim = new BattleSim({ T: generateTerrain({ terrain: b.terrain, walls: b.walls, seed: s.seed ^ s.turn, season: b.season, culture: b.culture, religion: b.religion, coastal: b.coastal }), seed: s.seed ^ s.turn, sides: [one(b.attacker, sides.att), one(b.defender, sides.def)], siege: b.siege });
  const stage = new TheatreBridge(memory, sim, { seed: 1 }); sim.begin(); stage.step(true);
  played.n++; played.most = Math.max(played.most, stage.men); let n = 0;
  while (!sim.over && n < 40000) {
    const t0 = performance.now(); sim.step(); const t1 = performance.now(); stage.step(); const t2 = performance.now(); sim.events.length = 0; stage.drained(); n++;
    played.sim += t1 - t0; played.stage += t2 - t1; if (t2 - t0 > 40) played.late++; played.worst = Math.max(played.worst, t2 - t0);
    if (n % 50 === 0) assert.equal(stage.sim.standing(), sim.units.reduce((t, u) => t + (u.state === 'gone' ? 0 : u.men), 0), 'panggung dan aturan berbeda');
  }
  assert.ok(sim.over, 'pertempuran tidak pernah selesai'); played.steps += n; stage.dispose();
}

let every = show, s = newGame(player, { seed, geo: true }), battles = 0, heap = 0, slow = 0, size = 0; runEvents(s);
const hooks = { battle: async b => {
  battles++; const sides = M.battleSides(s, b);
  for (const u of [...sides.att, ...sides.def]) { assert.ok(UNITS[u.t] || generals.has(u.t), u.t); kinds.add(u.t); }
  if (every && battles % every === 0 && sides.att.length && sides.def.length) play(s, b, sides);
  return M.autoResolve(s, b);
} };
async function turn(state) { state.popups = []; state.offers = []; await aiTurn(state, player, hooks); await endTurn(state, hooks); state.defeated = false; } // kerajaan pemain juga dijalankan AI; bila runtuh, dunia berjalan terus
const diary = [], note = s => { const own = {}; for (const p of Object.values(s.provinces)) own[p.owner] = (own[p.owner] || 0) + 1; diary.push({ giliran: s.turn, kerajaan: Object.fromEntries(Object.entries(s.factions).filter(([, f]) => f.alive).map(([id, f]) => [id, [own[id] || 0, Math.round(f.gold)]])) }); }; note(s);
const t0 = performance.now(), early = [], late = []; let half = null;
while (s.turn < turns) {
  const t = performance.now(), before = played.sim + played.stage; await turn(s); const ms = performance.now() - t - (played.sim + played.stage - before);
  (s.turn <= 30 ? early : late).push(ms); slow = Math.max(slow, ms); check(s); size = Math.max(size, serialize(s).length); heap = Math.max(heap, process.memoryUsage().heapUsed);
  if (s.turn === (turns >> 1)) half = serialize(s); if (s.turn % 10 === 0 || s.turn >= turns) note(s);
  if (s.turn % 50 === 0) console.log(`  giliran ${s.turn}: ${Object.keys(s.factions).filter(f => s.factions[f].alive).length} kerajaan, ${Object.keys(s.armies).length} pasukan, ${battles} pertempuran, ${ms.toFixed(0)} ms, simpanan ${(serialize(s).length / 1024).toFixed(0)} KB`);
}
// Simpanan di tengah jalan yang dibuka lagi harus sampai ke dunia yang sama persis.
const end = digest(s), alive = s, count = battles; s = deserialize(half); every = 0; while (s.turn < turns) await turn(s);
assert.equal(digest(s), end, 'memuat simpanan mengubah jalannya sejarah');

const mean = l => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length), left = Object.keys(alive.factions).filter(f => alive.factions[f].alive);
console.log(`stress ${player} benih ${seed}: ${alive.turn} giliran, ${count} pertempuran, ${left.length} kerajaan tersisa, ${kinds.size}/${Object.keys(UNITS).length + generals.size} jenis pasukan, ${faces.size} wajah panglima`);
console.log(`  per giliran ${mean(early).toFixed(0)} ms (30 pertama), ${mean(late).toFixed(0)} ms (sesudahnya), terlama ${slow.toFixed(0)} ms; simpanan ${(size / 1024).toFixed(0)} KB, memori ${(heap / 1e6).toFixed(0)} MB; ${((performance.now() - t0) / 1000).toFixed(0)} s`);
if (played.n) console.log(`  ${played.n} pertempuran dimainkan di panggung 3D: terbesar ${played.most} prajurit, aturan ${(played.sim / played.steps).toFixed(2)} + panggung ${(played.stage / played.steps).toFixed(2)} ms per langkah, terlama ${played.worst.toFixed(0)} ms`);
if (json) fs.writeFileSync(json, JSON.stringify({ pemain: player, benih: seed, giliran: alive.turn, pertempuran: count, provinsi: Object.keys(alive.provinces).length, msPerGiliran: Math.round(mean([...early, ...late])), catatan: diary }));
console.log('stress ok');
