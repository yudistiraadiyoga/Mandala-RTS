// Headless AI-vs-AI battles to check durations, casualties and balance.
// Usage: node tests/sim/sim_battle.mjs [first seed] [last seed] [--json=file]   scripts/sweep.mjs runs many seeds in parallel.
import fs from 'node:fs';
import { BattleSim, DT } from '../../game/src/battle/sim.js';
import { generateTerrain } from '../../game/src/battle/terrain.js';
import { UNITS, GENERAL_UNIT } from '../../game/src/data/units.js';

function side(name, faction, culture, ids, isPlayer = false) {
  const g = GENERAL_UNIT[culture];
  const units = [{ t: g.id, men: g.men, general: true, army: 'x', idx: -1 }, ...ids.map((t, i) => ({ t, men: UNITS[t].men, army: 'x', idx: i }))];
  return { name, faction, color: '#f00', units, isPlayer, techs: [] };
}
const results = [], [first = 1, last = Math.max(first, 2)] = process.argv.slice(2).filter(a => !a.startsWith('--')).map(Number), json = process.argv.find(a => a.startsWith('--json='))?.slice(7);
function run(label, A, B, terrain = 'dataran', walls = 0, seed = 1) {
  const T = generateTerrain({ terrain, walls, seed });
  const sim = new BattleSim({ T, seed, sides: [A, B] });
  sim.begin();
  const t0 = Date.now(); let steps = 0;
  while (!sim.over && steps < 40000) { sim.step(); steps++; }
  const a = sim.stats(0), b = sim.stats(1);
  console.log(`${label.padEnd(34)} ${terrain}${walls ? ' walls' + walls : ''}${T.river ? ' river' : ''}${T.rain ? ' rain' : ''} -> winner ${sim.winner === 0 ? 'ATT' : 'DEF'} in ${sim.time.toFixed(0)}s | att ${a.men}/${a.start} def ${b.men}/${b.start} | cpu ${Date.now() - t0}ms`);
  results.push({ laga: label, benih: seed, menang: sim.over ? sim.winner : null, detik: Math.round(sim.time), sisa: [a.men, b.men], awal: [a.start, b.start] });
  return sim;
}
const maj = ['nus_bhayangkara', 'nus_tombak', 'nus_tombak', 'nus_tombak', 'nus_keris', 'nus_keris', 'nus_pemanah', 'nus_pemanah', 'nus_cetbang', 'nus_kav'];
const ayu = ['ten_gajah', 'ten_gajah', 'ten_tombak', 'ten_tombak', 'ten_tombak', 'ten_pedangganda', 'ten_pedangganda', 'ten_pemanah', 'ten_pemanah', 'ten_busursilang'];
const mon = ['stp_kavberat', 'stp_pemanahkuda', 'stp_pemanahkuda', 'stp_pemanahkuda', 'stp_pemanahkuda', 'stp_kavtombak', 'stp_kavtombak', 'stp_pengintai', 'stp_bangsawanpanah'];
const ming = ['chn_tombak', 'chn_tombak', 'chn_perisai', 'chn_perisai', 'chn_busursilang', 'chn_busursilang', 'chn_senapan', 'chn_roket', 'chn_kav', 'chn_kav'];
const tim = ['per_ghulam', 'per_kavberat', 'per_kavberat', 'per_pemanahkuda', 'per_pemanahkuda', 'per_tombak', 'per_tombak', 'per_pemanah', 'per_manjanik', 'per_gajah'];
const mirror = ['ten_tombak', 'ten_tombak', 'ten_tombak', 'ten_pemanah', 'ten_pemanah', 'ten_kav'];
for (let seed = first; seed <= last; seed++) {
  run('mirror (should be ~50/50)', side('A', 'ayutthaya', 'tenggara', mirror), side('B', 'ava', 'tenggara', mirror), 'dataran', 0, seed);
  run('Majapahit vs Ayutthaya', side('A', 'majapahit', 'nusantara', maj), side('B', 'ayutthaya', 'tenggara', ayu), 'sawah', 0, seed);
  run('Mongol vs Ming', side('A', 'mongol', 'stepa', mon), side('B', 'ming', 'tiongkok', ming), 'stepa', 0, seed);
  run('Timuriyah vs Ming', side('A', 'timuriyah', 'persia', tim), side('B', 'ming', 'tiongkok', ming), 'gurun', 0, seed);
  run('Ming assault on walled city', side('A', 'ming', 'tiongkok', ming), side('B', 'daiviet', 'tenggara', mirror), 'bukit', 2, seed);
  run('Big 20v20', side('A', 'majapahit', 'nusantara', [...maj, ...maj]), side('B', 'ayutthaya', 'tenggara', [...ayu, ...ayu]), 'dataran', 0, seed);
}
if (json) fs.writeFileSync(json, JSON.stringify(results));
