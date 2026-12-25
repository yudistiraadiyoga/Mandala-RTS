// Movement of formations: wheeling, about-face, narrowing at a gate, horse-archer kiting, and shield data.
import assert from 'node:assert/strict';
import { BattleSim } from '../../game/src/battle/sim.js';
import { generateTerrain, isBlocked, refreshWalls } from '../../game/src/battle/terrain.js';
import { angDiff, turnRate } from '../../game/src/battle/steering.js';
import { gapTo } from '../../game/src/battle/ai.js';
import { UNITS, GENERAL_UNIT, RANGED } from '../../game/src/data/units.js';

const side = (faction, culture, ids, isPlayer = true) => ({ name: faction, faction, color: '#f00', techs: [], isPlayer, units: [{ t: GENERAL_UNIT[culture].id, men: GENERAL_UNIT[culture].men, general: true, army: 'x', idx: -1 }, ...ids.map((t, i) => ({ t, men: UNITS[t].men, army: 'x', idx: i }))] });
const field = (a, b, o = {}) => { const T = generateTerrain({ terrain: 'dataran', walls: 0, seed: 1, ...o }); if (!o.walls) { T.river = null; T.rocks = []; T.forests = []; T.landGrid = T.grid = null; } const s = new BattleSim({ T, seed: 1, sides: [a, b] }); s.begin(); return s; };
// Puts a unit somewhere with its men in place and no orders.
const put = (s, u, x, y, a) => { Object.assign(u, { x, y, a, path: [], order: null, speedNow: 0 }); s.snapSoldiers(u); };
const steps = (s, sec, each) => { for (let i = 0; i < sec * 20; i++) { s.step(); each?.(); } };

{ // a line wheels: its heading never jumps, wide fronts wheel slower than narrow ones
  const s = field(side('ming', 'tiongkok', ['chn_tombak']), side('mongol', 'stepa', ['stp_milisi'])), u = s.units[1];
  put(s, u, 1000, 900, -Math.PI / 2); s.orderMove(u, 1250, 900, null, false);
  let last = u.a, worst = 0; steps(s, 8, () => { worst = Math.max(worst, Math.abs(angDiff(last, u.a))); last = u.a; });
  assert(worst <= turnRate(u) * 0.05 * 1.01 + 1e-9, `heading jumped by ${worst} in one step`);
  assert(u.x > 1040 && Math.abs(angDiff(u.a, 0)) < 0.2, 'the line should wheel east and march');
  const w = u.w; u.w = w * 2; const wide = turnRate(u); u.w = w / 2; assert(wide < turnRate(u), 'a wide front must wheel slower'); u.w = w;

  // about-face: the men turn on the spot instead of running round the block
  put(s, u, 1000, 900, -Math.PI / 2); const at = u.soldiers.filter(m => m.alive).map(m => [m, m.x, m.y]); s.orderMove(u, 1000, 1150, null, true); s.step();
  assert(Math.abs(angDiff(u.a, Math.PI / 2)) < 0.01, 'about-face turns the front at once');
  steps(s, 0.5); assert(Math.max(...at.map(([m, x, y]) => Math.hypot(m.x - x, m.y - y))) < u.sy * 2 + 12, 'nobody runs around the block');
}
{ // a wide line passes the gate on a narrow front and opens again behind it
  const s = field(side('ming', 'tiongkok', ['chn_tombak']), side('daiviet', 'tenggara', ['ten_tombak']), { walls: 2 }), u = s.units[1], g = s.T.gates?.[0] || s.T.gate;
  assert(g, 'a walled town has a gate'); for (const p of s.T.parts) if (p.kind === 'gate') p.open = true; refreshWalls(s.T); const gx = g.x, gy = g.y, wide = u.files;
  for (const o of s.units) if (o !== u) { put(s, o, o.side ? 120 : 200, 120, 0); o.state = 'gone'; }
  const dir = gy > 700 ? 1 : -1; put(s, u, gx, gy + dir * 190, -dir * Math.PI / 2); s.orderMove(u, gx, gy - dir * 170, null, false);
  let min = 99, inside = 0; for (let i = 0; i < 60 * 20 && u.path.length; i++) { s.moveUnit(u); s.updateSoldiers(u); min = Math.min(min, u.files); if (isBlocked(s.T, u.x, u.y)) inside++; }
  assert(!inside, 'the block never stands in a wall'); assert(min < wide, 'the front narrows at the gate');
  assert(Math.hypot(u.x - gx, u.y - (gy - dir * 170)) < 40, `the line passes the gate, but stopped at ${u.x | 0},${u.y | 0}`);
}
{ // horse archers keep away from foot while shooting
  const ha = Array(3).fill('stp_pemanahkuda'), s = field(side('mongol', 'stepa', ha, false), side('ming', 'tiongkok', ['chn_tombak', 'chn_tombak'], true));
  const foot = s.units.filter(u => u.side === 1), riders = s.units.filter(u => u.cls === 'harcher'); let caught = 0, n = 0;
  for (let i = 0; i < 100 * 20 && !s.over; i++) { if (i % 40 === 0) for (const f of foot) if (f.state === 'ready') s.orderAttack(f, riders.reduce((b, r) => s.d2(f, r) < s.d2(f, b) ? r : b), true); s.step(); for (const r of riders) { n++; if (r.engaged.length) caught++; } }
  assert(caught / n < 0.1, `horse archers were in melee ${(caught / n * 100).toFixed(0)}% of the time`);
  assert(riders.reduce((t, r) => t + r.kills, 0) > 15, 'horse archers must shoot while they evade');
  assert(foot.every(f => gapTo(riders[0], f) >= 0));
}
{ // every unit that carries a shield says which one; two-handed weapons, cannon and elephants carry none
  const kinds = new Set(['tameng', 'dang', 'rotan', 'dhal', 'salawaku', 'talawang', 'rodela']);
  for (const u of Object.values(UNITS)) {
    if (/perisai|tameng/i.test(`${u.name} ${u.desc || ''}`) && !RANGED.has(u.cls)) assert(u.shield > 0, `${u.id} is described with a shield but has none`);
    if (u.shield) { assert(kinds.has(u.shieldType), `${u.id}: unknown shieldType ${u.shieldType}`); assert(!['art', 'rocket', 'ele', 'gun'].includes(u.cls), `${u.id} cannot carry a shield`); }
    else assert(!u.shieldType, `${u.id} has a shieldType without a shield`);
  }
}
console.log('movement ok: wheeling, about-face, gate, kiting, shields');
