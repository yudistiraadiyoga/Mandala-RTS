// Combat formulas against numbers worked out by hand, then small staged fights that check the rules in the simulation itself.
import * as CM from '../../game/src/battle/combat-math.js';
import { BattleSim, DT } from '../../game/src/battle/sim.js';
import { generateTerrain } from '../../game/src/battle/terrain.js';
import { UNITS, GENERAL_UNIT } from '../../game/src/data/units.js';
import { FATIGUE, FORMATIONS, DOCTRINES, DOCTRINE_NEEDS, MORALE_WHY, doctrinesOf } from '../../game/src/data/combat.js';
import { canForm } from '../../game/src/battle/formations.js';

let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('GAGAL', m); } }, near = (a, b, m, e = 1e-6) => ok(Math.abs(a - b) <= e, `${m}: ${a} seharusnya ${b}`);

// ---------- melee: clamp(35% + attack − defence, 8%, 90%) ----------
near(CM.hitChance(30, 20), 0.45, 'peluang kena depan'); near(CM.hitChance(30, 20, 'flank'), 0.53, 'samping: tahan −40%'); near(CM.hitChance(30, 20, 'rear'), 0.6, 'belakang: tahan −75%');
near(CM.hitChance(5, 90), 0.08, 'batas bawah'); near(CM.hitChance(95, 10), 0.9, 'batas atas');
// ---------- damage: armour stops 50–100% of its value from the base part; at least 1 + piercing ----------
near(CM.damage(40, 0.25, 60, 1), 30 * 0.4 + 10, 'zirah 60, lemparan penuh'); near(CM.damage(40, 0.25, 60, 0), 30 * 0.7 + 10, 'zirah 60, lemparan terendah');
near(CM.damage(40, 0.25, 150, 1), 11, 'zirah tebal: minimal 1 + tembus'); near(CM.damage(40, 0, 500, 0.99), 1, 'zirah dibatasi 200 dan sisa minimal 1');
near(CM.armorShare(500, 0), 1, 'zirah 200 menahan 100% pada lemparan terendah'); ok(CM.meanDamage(30, 0, 50) < 30 && CM.meanDamage(30, 0, 50) > 15, 'rata-rata kerusakan');
// ---------- lethality: armour lowers it, never to zero ----------
near(CM.lethality(0.4, 0), 0.4, 'tanpa zirah'); near(CM.lethality(0.4, 60), 0.2, 'zirah 60 membagi dua'); near(CM.lethality(0.4, 200), 0.1, 'lantai 25%'); ok(CM.lethality(0.05, 200, 'ele') > 0, 'gajah tetap bisa tumbang');
// ---------- charge ----------
near(CM.chargeLeft(0), 1, 'awal terjangan'); near(CM.chargeLeft(6.5), 0.5, 'separuh setelah 6,5 detik'); near(CM.chargeLeft(13), 0, 'habis setelah 13 detik'); near(CM.chargeLeft(40), 0, 'tidak pernah negatif');
ok(CM.knockdown(6, 1, 1.1, 4) > CM.knockdown(4.5, 1, 1.1, 4) && CM.knockdown(6, 1, 1.1, 4) > CM.knockdown(6, 0.6, 1.1, 4) && CM.knockdown(6, 1, 1.1, 4) > CM.knockdown(6, 1, 1.1, 4, 2) * 3, 'tergilas: berat, laju, siap tombak');
near(CM.braceOf(true, 1, 1, 4), 0, 'belum cukup lama diam'); near(CM.braceOf(true, 3, 1, 4), 1, 'siap tombak'); near(CM.braceOf(false, 9, 2, 4), 0, 'bukan tombak');
// ---------- missiles ----------
near(CM.spread(9, 120, 50, 120), 6, 'sebaran di jarak kalibrasi'); near(CM.spread(9, 120, 50, 240), 12, 'dua kali jarak, dua kali sebaran'); ok(CM.shotChance(6, 150, 24, 6, 6, 1.9, false) > CM.shotChance(6, 150, 24, 8.4, 8.4, 1.9, false) * 1.3, 'barisan longgar lebih sulit kena');
// ---------- fatigue ----------
ok(FATIGUE.length === 6, 'enam tingkat kelelahan'); near(CM.fatigueStep(0), 0, 'segar'); near(CM.fatigueStep(1), 5, 'kehabisan tenaga');
for (let i = 1; i < 6; i++) for (const k of ['spd', 'atk', 'def', 'arm', 'chg', 'mor']) ok(FATIGUE[i][k] <= FATIGUE[i - 1][k], `kelelahan ${i} tidak boleh lebih baik: ${k}`);
// ---------- averages ----------
const d = k => ({ d: UNITS[k], men: UNITS[k].men }); near(CM.matchup([d('chn_tombak')], [d('chn_tombak')]), 1, 'pasukan sama = imbang', 1e-9); near(CM.matchup([d('chn_tombak')], [d('stp_kavtombak')]) * CM.matchup([d('stp_kavtombak')], [d('chn_tombak')]), 1, 'kebalikan', 1e-9);
ok(CM.matchup([d('chn_tombak')], [d('stp_kavtombak')]) > 1.1, 'tombak unggul atas kavaleri');

// ---------- data ----------
for (const [id, u] of Object.entries(UNITS)) {
  ok([u.hp, u.dmg, u.every, u.leth, u.mass].every(v => v > 0) && u.ap >= 0 && u.ap < 1, `${id}: angka tempur lengkap`);
  if (u.range) ok([u.mdmg, u.mleth, u.calA, u.calD, u.acc, u.reload].every(v => v > 0) && ['high', 'flat'].includes(u.arc), `${id}: angka proyektil lengkap`);
  if (u.cls === 'gun') ok(u.arc === 'flat', `${id}: senapan menembak datar`); if (u.shield) ok(u.shield === 0.35 || u.shield === 0.55, `${id}: perisai ringan 35% atau berat 55%`);
}
for (const k in DOCTRINES) { ok(DOCTRINES[k].needs.every(n => DOCTRINE_NEEDS[n]?.id && DOCTRINE_NEEDS[n]?.en), `doktrin ${k}: syarat`); }
for (const k in MORALE_WHY) ok(MORALE_WHY[k].id && MORALE_WHY[k].en, `alasan moral ${k}`);
ok(doctrinesOf('nusantara').length === 2 && doctrinesOf('stepa')[0] === 'tulughma' && doctrinesOf('persia')[0] === 'tulughma' && doctrinesOf('korea')[0] === 'busur' && doctrinesOf('jepang')[0] === 'samurai', 'doktrin per budaya');

// ---------- staged fights ----------
// list: [unit type, x, y, facing, side]; nobody commands, so only the rules act.
function stage(list, seed = 1, general = false) {
  const T = generateTerrain({ terrain: 'dataran', seed }); T.rain = false; T.river = null; T.rocks = []; T.forests = []; T.landGrid = T.grid = null;
  const mk = s => ({ name: 'S' + s, faction: 'rebels', color: '#fff', techs: [], isPlayer: true, units: [...(general ? [{ t: GENERAL_UNIT.tiongkok.id, men: 20, general: true, army: 'x', idx: -1 }] : []), ...list.filter(l => l[4] === s).map((l, i) => ({ t: l[0], men: UNITS[l[0]].men, army: 'x', idx: i }))] });
  const S = new BattleSim({ T, seed, sides: [mk(0), mk(1)] }); S.begin(); S.rain = false; const us = S.units.filter(u => !u.isGen); let n = [0, 0];
  for (const l of [...list.filter(l => l[4] === 0), ...list.filter(l => l[4] === 1)]) { const u = us.filter(u => u.side === l[4])[n[l[4]]++]; u.x = l[1]; u.y = l[2]; u.a = l[3]; u.skirmish = false; u.fireAtWill = true; S.snapSoldiers(u); }
  return { S, a: us.filter(u => u.side === 0), b: us.filter(u => u.side === 1), run: (t, f) => { for (let i = 0; i < t / DT && !S.over; i++) { f?.(i * DT); S.step(); } } };
}
const UP = -Math.PI / 2, DOWN = Math.PI / 2, avg = (f, n = 6) => { let t = 0; for (let s = 1; s <= n; s++) t += f(s); return t / n; };

// a frontal charge into standing spears costs the riders far more than the same charge into their rear
const charge = (seed, facing, form) => { const { S, a, b, run } = stage([['stp_kavtombak', 1000, 900, UP, 0], ['chn_tombak', 1000, 600, facing, 1]], seed); if (form) S.orderForm(b[0], form); run(3); S.orderAttack(a[0], b[0], true); run(14); return { horse: 1 - a[0].men / 60, foot: 1 - b[0].men / 120, S, a, b }; };
const front = avg(s => { const r = charge(s, DOWN); return r.horse - r.foot; }), rear = avg(s => { const r = charge(s, UP); return r.horse - r.foot; }), wall = avg(s => charge(s, DOWN, 'wall').foot), line = avg(s => charge(s, DOWN).foot);
ok(front > 0.12, `tombak siap menang dari depan (${front.toFixed(2)})`); ok(rear < front - 0.2, `dari belakang jauh lebih baik bagi kavaleri (${rear.toFixed(2)})`); ok(wall < line, `dinding tombak kehilangan lebih sedikit (${wall.toFixed(2)} < ${line.toFixed(2)})`);
{ const r = charge(1, DOWN); ok(r.b[0].flankedT === 0 && r.a[0].chargePow === 0, 'bonus terjangan hilang pada tombak yang siap'); const q = charge(1, UP); ok(q.a[0].chargePow > 0.8, 'bonus terjangan penuh dari belakang'); }
{ const { S, a, b, run } = stage([['stp_kavtombak', 1000, 900, UP, 0], ['chn_tombak', 1000, 600, DOWN, 1]]); S.orderForm(b[0], 'square'); run(5); ok(['front'].includes(S.sideOf(b[0], { x: 1000, y: 300 })) && S.braceAgainst(b[0], { x: 1000, y: 300 }) > 0, 'kotak berongga tidak punya belakang'); ok(b[0].path.length === 0 && Math.hypot(b[0].x - 1000, b[0].y - 600) < 1, 'kotak berongga diam di tempat'); S.orderMove(b[0], 1000, 400); run(3); ok(b[0].form === 'line' && b[0].y < 590, 'perintah gerak membuka kotak dulu'); ok(!canForm(a[0], 'square') && !canForm(a[0], 'wall') && canForm(a[0], 'wedge') && !canForm(b[0], 'wedge'), 'siapa boleh formasi apa'); }

// missiles: loose order loses 30–60% fewer men; a shield covers the front, not the back
const shoot = (seed, tgt, facing, form, gun = 'nus_pemanah') => { const { S, a, b, run } = stage([[gun, 1000, 900, UP, 0], [tgt, 1000, 730, facing, 1]], seed); if (form) S.orderForm(b[0], form); run(40); return UNITS[tgt].men - b[0].men; };
const L0 = avg(s => shoot(s, 'chn_milisi', DOWN)), L1 = avg(s => shoot(s, 'chn_milisi', DOWN, 'loose')), cut = 1 - L1 / L0; ok(L0 > 12 && cut > 0.3 && cut < 0.62, `barisan longgar memotong korban panah ${(cut * 100).toFixed(0)}% (${L0.toFixed(0)} → ${L1.toFixed(0)})`);
const F = avg(s => shoot(s, 'chn_perisai', DOWN)), B = avg(s => shoot(s, 'chn_perisai', UP)); ok(F < B * 0.62, `perisai berat menangkis dari depan (${F.toFixed(1)} lawan ${B.toFixed(1)})`);
// line of fire: guns need a free line, bows shoot over their own men
{ const block = gun => { const { S, a, b, run } = stage([[gun, 1000, 900, UP, 0], ['chn_tombak', 1000, 850, UP, 0], ['chn_milisi', 1000, 745, DOWN, 1]]); S.units.filter(u => u.side === 1).forEach(u => { u.path = []; }); run(12); return { ammo: a[0].ammo - UNITS[gun].ammo, blind: a[0].noSight, S }; };
  const g = block('chn_senapan'), w = block('chn_pemanah'); ok(g.ammo === 0 && g.blind, 'senapan tertahan kawan di depannya'); ok(w.ammo < 0, 'panah melengkung melewati kawan'); }

// fire and explosions drive elephants amok
{ let n = 0; for (let s = 1; s <= 10; s++) { const { a, b, run } = stage([['chn_senapan', 1000, 900, UP, 0], ['chn_senapan', 1180, 900, UP, 0], ['ten_gajah', 1000, 740, DOWN, 1]], s); let mad = false; run(40, () => { mad ||= b[0].panicT > 0; }); n += mad; } ok(n >= 6, `gajah mengamuk oleh senapan (${n} dari 10)`); }
// morale: a flank attack hurts, and the listed reasons add up to the goal of the rolling average
{ const { S, a, b, run } = stage([['nus_keris', 1000, 700, UP, 0], ['nus_keris', 1000, 560, DOWN, 0], ['chn_tombak', 1000, 650, DOWN, 1]]); for (const u of a) S.orderAttack(u, b[0]); run(6); ok(b[0].why?.flank < 0 || b[0].why?.rear < 0, 'alasan moral menyebut serangan samping/belakang'); near(Object.values(b[0].why).reduce((t, v) => t + v, 0), b[0].moraleTo, 'jumlah alasan = tujuan moral'); ok(b[0].morale > b[0].moraleTo, 'moral turun bertahap'); let routed = false; run(90, () => { routed ||= b[0].state !== 'ready'; }); ok(routed, 'unit yang dikepung akhirnya kabur'); ok(a.some(u => u.chargeT > 13), 'waktu sejak terjangan berjalan'); }
// armour wears down but never below half
{ const { S, a, b, run } = stage([['nus_keris', 1000, 700, UP, 0], ['chn_perisai', 1000, 640, DOWN, 1]]); S.orderAttack(a[0], b[0]); run(40); ok(b[0].wear > 0.02 && b[0].wear <= CM.WEAR_MAX && S.armorOf(b[0]) < b[0].arm, `zirah aus (${b[0].wear.toFixed(2)})`); }
// skirmish mode keeps archers away from swordsmen
{ const { S, a, b, run } = stage([['nus_pemanah', 1000, 900, UP, 0], ['chn_perisai', 1000, 700, DOWN, 1]]); S.orderMode(a[0], 'skirmish', true); S.orderAttack(b[0], a[0], false); let hit = 0; run(12, () => { hit += a[0].engaged.length ? DT : 0; }); ok(hit === 0 && a[0].y > 910, 'jaga jarak: pemanah mundur sendiri'); }
// findings of the stage review, so that they stay fixed
{ const { S, a, b, run } = stage([['nus_pemanah', 1000, 900, UP, 0], ['chn_perisai', 1000, 780, DOWN, 1]]); S.orderMode(a[0], 'skirmish', true); S.orderAttack(b[0], a[0], false); run(2); ok(a[0].kite === 1, 'pemanah sedang mundur'); S.orderHalt(b[0]); S.orderMove(a[0], 700, 1150, null, true); run(20); ok(Math.hypot(a[0].x - 700, a[0].y - 1150) < 30, 'perintah pemain menang atas jaga jarak'); }
{ const off = (dx, a) => { const { S, a: [h], b: [t] } = stage([['stp_kavtombak', 1000 + dx, 640, a, 0], ['chn_tombak', 1000, 600, DOWN, 1]]); return S.sideOf(t, h); }; ok(off(0, UP) === 'front' && off(80, UP) === 'front', 'terjangan ke ujung barisan tetap dari depan'); const { S, a: [h], b: [t] } = stage([['stp_kavtombak', 1115, 600, Math.PI, 0], ['chn_tombak', 1000, 600, DOWN, 1]]); ok(S.sideOf(t, h) === 'flank', 'dari samping'); h.y = 560; h.x = 1000; h.a = DOWN; ok(S.sideOf(t, h) === 'rear', 'dari belakang'); }
{ const { S, a, b } = stage([['nus_pemanah', 1000, 900, UP, 0], ['chn_meriam', 1000, 700, DOWN, 1]]); ok(S.shotOdds(a[0], b[0]).p < 0.4, 'awak meriam tidak lebih mudah kena daripada barisan'); ok(S.units.every(u => u.repathT === 0), 'semua unit bisa mencari jalan'); }
{ const T = generateTerrain({ terrain: 'dataran', walls: 2, seed: 1 }), mk = (t, p) => ({ name: 'x', faction: 'rebels', color: '#fff', techs: [], isPlayer: p, units: [{ t, men: UNITS[t].men, army: 'x', idx: 0 }] }), S = new BattleSim({ T, seed: 1, sides: [mk('chn_senapan', true), mk('chn_milisi', true)] }), w = T.wallSegs.find(w => w[1] === w[3] || Math.abs(w[1] - w[3]) < 2), x = (w[0] + w[2]) / 2; S.begin(); Object.assign(S.units[0], { x, y: w[1] + 60 }); Object.assign(S.units[1], { x, y: w[1] - 60 }); ok(!S.clearShot(...S.units), 'tembok menahan peluru senapan'); }
{ const { S, a, b, run } = stage([['stp_kavtombak', 1000, 900, UP, 0], ['nus_pemanah', 1000, 650, DOWN, 1]]); S.orderAttack(a[0], b[0], false); run(14); ok(a[0].chargePow > 0.5, 'serangan berjalan tetap berakhir dengan terjangan'); }

// doctrine: an army that lines up in its shape earns the bonus
{ const T = generateTerrain({ terrain: 'dataran', seed: 4 }), ids = ['nus_tombak', 'nus_tombak', 'nus_tombak', 'nus_keris', 'nus_keris', 'nus_pemanah', 'nus_kav', 'nus_kav'], mk = p => ({ name: 'x', faction: 'rebels', color: '#fff', techs: [], isPlayer: p, units: [{ t: GENERAL_UNIT.nusantara.id, men: 30, general: true, army: 'x', idx: -1 }, ...ids.map((t, i) => ({ t, men: UNITS[t].men, army: 'x', idx: i }))] });
  const S = new BattleSim({ T, seed: 4, sides: [mk(true), mk(true)] }); ok(S.setDoctrine(0, 'supit') && !S.setDoctrine(0, 'samurai'), 'doktrin hanya untuk budayanya'); S.begin(); for (let i = 0; i < 200; i++) S.step(); ok(S.sides[0].docNeeds.every(Boolean) && S.sides[0].docPower > 0.9, `Supit Urang terbentuk saat diatur (${S.sides[0].docNeeds})`); ok(!S.sides[1].docPower, 'tanpa doktrin tidak ada bonus'); ok(!S.setDoctrine(0, null), 'doktrin tidak bisa diganti di tengah pertempuran'); }

console.log(bad ? `${bad} pemeriksaan tempur gagal` : `tempur ok: rumus, ${Object.keys(UNITS).length} unit, ${Object.keys(FORMATIONS).length} formasi, ${Object.keys(DOCTRINES).length} doktrin, dan adegan uji`); process.exit(bad ? 1 : 0);
