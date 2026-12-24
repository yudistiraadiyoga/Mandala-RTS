// Membandingkan pertempuran Rust dengan versi JavaScript: rumus satu per satu, lalu hasil laga utuh lewat rata-rata banyak seed.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as CM from '../../game/src/battle/combat-math.js';
import { SAMPLE, battleSetup } from '../../game/src/battle/setup3d.js';
import { moraleReasons } from '../../game/src/battle/morale.js';
import { BattleSim } from '../../game/src/battle/sim.js';
import { generateTerrain } from '../../game/src/battle/terrain.js';
import { UNITS } from '../../game/src/data/units.js';
import { FATIGUE } from '../../game/src/data/combat.js';
import { makeRng } from '../../game/src/core/util.js';
import { formula, BattleHandle } from '../../game/wasm/mandala_sim.js';
import { loadSim } from '../../game/src/render3d/bridge.js';

const read = p => fs.readFileSync(new URL('../../' + p, import.meta.url));
await loadSim(read('game/wasm/mandala_sim_bg.wasm'));

// 1. Angka laga acuan untuk tes Rust masih sama dengan data permainan
const saved = read('crates/mandala-sim/tests/setup.txt').toString().trim().split(/\s+/).map(Number);
battleSetup(SAMPLE).forEach((v, i) => assert.ok(Math.abs(v - saved[i]) < 1e-5, `setup.txt baris ${i + 1} usang; jalankan npm run setup:3d`));

// 2. Rumus: ribuan masukan acak, termasuk di luar batas wajar
const r = makeRng(1405), U = (a, b) => a + r() * (b - a), SIDES = ['front', 'flank', 'rear'], steps = FATIGUE.map(f => f.from);
const same = (name, got, want) => assert.ok(Math.abs(got - want) <= 1e-4 * Math.max(1, Math.abs(want)), `${name}: Rust ${got}, JavaScript ${want}`);
for (let i = 0; i < 4000; i++) {
  const atk = U(-20, 120), def = U(-20, 120), k = i % 3, dmg = U(1, 120), ap = U(0, 1), arm = U(-10, 260), roll = r(), t = U(0, 20), f = U(0, 1);
  same('hitChance', formula('hitChance', [atk, def, k]), CM.hitChance(atk, def, SIDES[k]));
  same('damage', formula('damage', [dmg, ap, arm, roll]), CM.damage(dmg, ap, arm, roll));
  same('lethality', formula('lethality', [ap, arm]), CM.lethality(ap, arm));
  same('wear', formula('wear', [dmg, atk]), CM.wear(dmg, atk));
  same('chargeLeft', formula('chargeLeft', [t]), CM.chargeLeft(t));
  same('knockdown', formula('knockdown', [t + 0.5, f, 1.1, 1 + k * 3]), CM.knockdown(t + 0.5, f, 1.1, 1 + k * 3));
  if (steps.every(s => Math.abs(s - f) > 1e-5)) assert.equal(formula('fatigueStep', [f, ...steps]), CM.fatigueStep(f));
}

// 3. Moral: unit yang sama ditimbang oleh kedua versi
for (let i = 0; i < 2000; i++) {
  const men = Math.floor(U(10, 100)), fat = r(), eng = r() < 0.6, flank = r() < 0.2, rear = r() < 0.1, army = r(), doctrine = U(0, 8), pick = p => r() < p;
  const u = { id: 1, side: 0, x: 1000, y: 700, a: 0, w: 90, d: 40, mor: U(20, 80), stars: 0, men, startMen: 100, recentLoss: U(0, 0.4), shock: U(0, 20), fatigue: fat, engaged: eng ? [{}] : [], state: 'ready', dealt: U(0, 12), taken: U(0, 12), rearT: rear ? 1 : 0, flankedT: flank ? 1 : 0, doc: { mor: doctrine } };
  const secure = pick(0.5), foes = pick(0.4) ? 1 + Math.floor(r() * 3) : 0, friends = pick(0.4) ? 1 + Math.floor(r() * 4) : 0, units = [u], near = (side, state, y) => units.push({ id: units.length + 1, side, state, x: 1000, y, w: 90, d: 40 });
  if (secure) { near(0, 'ready', 640); near(0, 'ready', 760); } for (let n = 0; n < foes; n++) near(1, 'routing', 800); for (let n = 0; n < friends; n++) near(0, 'shattered', 600);
  const S = { units, T: FLAT(), sides: [{ fx: {}, lossShare: army, docPower: 1 }, { fx: {} }], d2: () => 1e9 };
  const want = Object.values(moraleReasons(S, u, null)).reduce((t, v) => t + v, 0);
  same('morale', formula('morale', [u.mor, doctrine, +secure, foes, friends, men, 100, u.recentLoss, u.shock, CM.fatigueOf(fat).mor, +eng, u.dealt, u.taken, +flank, +rear, army]), want);
}
function FLAT() { return FLAT.t ||= Object.assign(generateTerrain({ terrain: 'dataran', seed: 1 }), { hills: [], forests: [], river: null, rocks: [], coastal: false }); }

// 4. Laga utuh satu unit lawan satu unit: pemenang, lama bentrok, dan sisa prajurit harus sejalan
const N = +process.env.SEEDS || 24;
function js(ids, seed) {
  const T = generateTerrain({ terrain: 'dataran', seed }); Object.assign(T, { rain: false, river: null, rocks: [], forests: [], hills: [], landGrid: null, grid: null });
  const S = new BattleSim({ T, seed, sides: ids.map(t => ({ name: 'S', faction: 'rebels', color: '#fff', techs: [], isPlayer: true, units: [{ t, men: 100, army: 'x', idx: 0 }] })) }); S.begin(); S.rain = false;
  const [a, b] = S.units; Object.assign(a, { x: 1000, y: 800, a: -Math.PI / 2 }); Object.assign(b, { x: 1000, y: 600, a: Math.PI / 2 }); S.snapSoldiers(a); S.snapSoldiers(b); S.orderAttack(a, b); S.orderAttack(b, a);
  let t = 0, met = 0; while (a.state === 'ready' && b.state === 'ready' && t < 18000) { S.step(); t++; if (!met && a.engaged.length) met = t; }
  return [a.state === 'ready' ? 1 : 0, (t - met) / 20, a.men, b.men];
}
function rust(ids, seed) {
  const v = battleSetup(SAMPLE), at = 25; // statistik kedua pihak ditimpa, supaya pasangan apa pun bisa diuji
  ids.forEach((id, k) => { const u = UNITS[id]; v.set([100, u.atk, u.def, u.arm, u.ap, u.dmg, u.every, u.leth, u.hp, u.mor, u.chg, u.mass, u.vsInf || 0, u.shield ? 1 : 0, 0, u.cls === 'spear' ? 1 : 0, 0], k * at); });
  const b = new BattleHandle(seed, 1, v); let t = 0, met = 0; while (b.winner() < 0 && t < 18000) { b.step(1); t++; if (!met && b.engaged()) met = t; }
  const [x, y] = b.alive(), out = [b.winner() === 0 ? 1 : 0, (t - met) / 20, x, y]; b.free(); return out;
}
const mean = f => { const s = [0, 0, 0, 0]; for (let i = 1; i <= N; i++) f(i).forEach((v, k) => { s[k] += v / N; }); return s; };
for (const ids of [['nus_bhayangkara', 'jpn_samuraitombak'], ['jpn_samuraitombak', 'jpn_samuraitombak'], ['jpn_samuraipedang', 'nus_bhayangkara'], ['jpn_ashigaru', 'jpn_samuraitombak'], ['jpn_sohei', 'jpn_samuraitombak']]) {
  const a = mean(s => js(ids, s)), b = mean(s => rust(ids, s)), show = v => `menang ${(v[0] * 100).toFixed(0)}%, ${v[1].toFixed(0)} detik, sisa ${v[2].toFixed(0)} / ${v[3].toFixed(0)}`;
  console.log(`${ids.join(' lawan ')}\n  JavaScript ${show(a)}\n  Rust       ${show(b)}`);
  if (process.env.LIHAT) continue;
  assert.ok(Math.abs(a[0] - b[0]) <= 0.35, 'peluang menang berbeda jauh');
  assert.ok(b[1] > a[1] * 0.7 && b[1] < a[1] * 1.4, 'lama bentrok berbeda jauh');
  for (const k of [2, 3]) assert.ok(Math.abs(a[k] - b[k]) <= 18, 'sisa prajurit berbeda jauh');
}
console.log('combat3d ok');
