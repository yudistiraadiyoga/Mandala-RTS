// Pertempuran laut: aturan angin, tubruk, naik kapal, meriam, dan panah api; seed yang sama memberi laga yang sama. Tanpa WebAssembly.
import assert from 'node:assert/strict';
import { NavalSim, hullGap, playNaval, shipKey, windPush } from '../../game/src/battle/naval.js';
import { FLEET, FLEETS, GRADE, GUNS, SHIPS, STANCES, WIND } from '../../game/src/data/naval.js';
import { UNITS, GENERAL_UNIT } from '../../game/src/data/units.js';
import { newGame } from '../../game/src/core/state.js';
import * as R from '../../game/src/core/rules.js';
import { CULTURES } from '../../game/src/data/factions.js';

const G = { majapahit: 'nusantara', ming: 'tiongkok', ayutthaya: 'tenggara', portugis: 'portugal' };
const side = (f, list, o = {}) => { const g = GENERAL_UNIT[G[f]]; return { faction: f, name: f, techs: [], sea: 3, isPlayer: !!o.player, ...o, units: [{ t: g.id, men: g.men, general: true, army: 'x', idx: -1 }, ...list.map((t, i) => ({ t, men: UNITS[t].men, army: 'x', idx: i }))] }; };
const many = (n, t) => Array(n).fill(t), mix = ['nus_tombak', 'nus_tombak', 'nus_tombak', 'nus_keris', 'nus_keris', 'nus_pemanah', 'nus_pemanah', 'nus_pemanah', 'nus_cetbang'];
const wins = (A, B, naval, n = 12) => { let w = 0; for (let i = 0; i < n; i++) w += playNaval({ seed: 40 + i, sides: [A, B], naval }).winner === 0; return w; };
const wind = (a, v = 1) => ({ wind: { a, v } }), UP = -Math.PI / 2;
// Dua kapal saja, dikendalikan tes.
const duel = (a, b, o = {}) => { const s = new NavalSim({ seed: 5, sides: [side('majapahit', [a], { player: true }), side('majapahit', [b], { player: true })], naval: wind(0), ...o }), [ga, x, gb, y] = s.ships; ga.x = ga.px = 60; gb.x = gb.px = 1440; s.begin(); return { s, x, y, put(q, px, py, h, v = 0) { q.x = q.px = px; q.y = q.py = py; q.a = q.pa = h; q.v = v; }, run(secs) { for (let i = 0; i < secs * 10; i++) s.step(); } }; };

const TESTS = {
  data_kapal() {
    for (const c in CULTURES) { assert.ok(FLEETS[c], `budaya ${c} tidak punya kapal`); const [sail, oar] = FLEETS[c]; assert.equal(SHIPS[sail].rig, 'layar'); assert.equal(SHIPS[oar].rig, CULTURES[c].foreign ? 'layar' : 'dayung', c); // armada samudra Portugis: nau dan karavel, tanpa dayung
    }
    for (const k in SHIPS) { const K = SHIPS[k]; assert.ok(K.name.id && K.name.en && K.desc.id && K.desc.en, k); assert.ok(K.len > K.beam * 2 && K.hull > 300 && K.up > 0.4, k); }
    for (const t in UNITS) assert.ok(SHIPS[shipKey(UNITS[t].culture, t)], t); assert.equal(Object.keys(STANCES).length, 3);
  },
  angin_mendorong_layar() {
    const J = SHIPS.jung, w = { a: 0, v: 1 }, on = windPush(J, 0, w), side1 = windPush(J, Math.PI / 2, w), against = windPush(J, Math.PI, w);
    assert.ok(Math.abs(on - WIND.with) < 1e-9 && Math.abs(side1 - WIND.beam) < 1e-9 && Math.abs(against - J.up) < 1e-9); assert.ok(windPush(SHIPS.dau, Math.PI, w) > against, 'layar miring lebih pandai melawan angin');
    const go = (t, h) => { const d = duel(t, 'nus_pemanah'); d.put(d.x, 750, 550, h); d.put(d.y, 60, 60, 0); d.s.ships.forEach(q => { q.ammo = 0; q.guns = 0; }); d.s.orderMove(d.x, 750 + Math.cos(h) * 600, 550); d.run(40); return Math.abs(d.x.x - 750); };
    assert.ok(go('nus_pemanah', 0) > go('nus_pemanah', Math.PI) * 1.8, 'kapal layar'); const a = go('nus_keris', 0), b = go('nus_keris', Math.PI); assert.ok(Math.abs(a - b) < 6, `kapal dayung tidak terpengaruh angin: ${a} ${b}`);
  },
  mata_angin_menguntungkan() { const A = side('majapahit', mix), L = side('ming', many(6, 'chn_pemanah')), up = wins(L, L, wind(UP), 30), down = wins(L, L, wind(-UP), 30); assert.ok(up > down + 4, `datang dari arah angin menang ${up}, melawan angin ${down}`); const mid = wins(A, A, wind(0), 20); assert.ok(mid >= 5 && mid <= 15, `laga cermin dengan angin samping ${mid}/20`); },
  cermin_adil_dari_segala_angin() { // dua armada nau yang sama: dulu selalu berbelok ke lambung yang sama dan satu pihak menang 97%
    const A = { ...side('portugis', [...many(5, 'por_marujo'), 'por_besteiro', 'por_espingardeiro'], { techs: ['mesiu', 'meriam'] }), fx: {} }; for (const a of [0, Math.PI]) { const w = wins(A, A, wind(a), 30); assert.ok(w >= 6 && w <= 24, `angin ${a.toFixed(1)}: ${w}/30`); }
  },
  lepas_dari_kait() { // tali yang diputus memberi waktu untuk menjauh
    const d = duel('nus_keris', 'nus_pemanah'); d.put(d.x, 700, 500, 0); d.put(d.y, 700, 510, 0); d.s.orderAttack(d.x, d.y, 'naik'); for (let i = 0; i < 300 && !d.y.holds; i++) d.s.step(); assert.ok(d.y.holds, 'terkait'); d.y.cut = 0.05; d.s.step(); assert.ok(!d.y.holds && d.x.free > 5 && d.y.free > 5, `${d.x.free}`);
  },
  panglima_gajah_berjalan_kaki() { const s = new NavalSim({ seed: 1, sides: [{ ...side('ayutthaya', ['ten_pemanah']) }, side('majapahit', ['nus_pemanah'])], naval: wind(0) }), f = s.ships[0]; assert.equal(f.men, 30); const r = s.result().att.find(u => u.general); assert.ok(r.menLeft <= GENERAL_UNIT.tenggara.men, `${r.menLeft} penunggang kembali`); },
  pendayung_lelah() { const d = duel('nus_keris', 'nus_keris'); d.put(d.x, 100, 800, 0); d.put(d.y, 1400, 100, 0); d.x.run = true; d.s.orderMove(d.x, 1400, 800); d.run(60); assert.ok(d.x.tired > 0.6, `${d.x.tired}`); const t = d.x.tired; d.s.orderHalt(d.x); d.run(30); assert.ok(d.x.tired < t - 0.1); },
  tubruk_dari_samping() {
    const hit = h => { const d = duel('nus_keris', 'nus_keris'); d.put(d.x, 700, 500, 0, 9); d.put(d.y, h ? 726 : 738, 500, h ? Math.PI / 2 : Math.PI, 0); d.s.setStance(d.y, 'tembak'); d.y.ammo = 0; d.x.run = true; d.s.orderAttack(d.x, d.y, 'tubruk'); d.run(4); return [d.y.maxHull - d.y.hull, d.x.maxHull - d.x.hull]; };
    const [side1, own] = hit(true), [head] = hit(false); assert.ok(side1 > 150, `${side1}`); assert.ok(side1 > head * 1.8, `samping ${side1}, haluan ${head}`); assert.ok(own < side1 * 0.4);
    const big = duel('nus_keris', 'nus_pemanah'); big.put(big.x, 700, 500, 0, 9); big.put(big.y, 730, 500, Math.PI / 2, 0); big.s.orderAttack(big.x, big.y, 'tubruk'); big.run(4); assert.ok((big.y.maxHull - big.y.hull) / big.y.maxHull < side1 / 620 * 0.6, 'lambung tebal jong menahan tubrukan');
  },
  naik_kapal_dan_rampasan() {
    const d = duel('nus_keris', 'nus_pemanah'); d.put(d.x, 700, 500, 0); d.put(d.y, 700, 512, 0); d.y.men = 55; d.s.orderAttack(d.x, d.y, 'naik'); d.run(3); assert.equal(d.s.links.length, 1); assert.equal(d.x.holds, 1); d.run(200); assert.equal(d.y.state, 'taken'); assert.equal(d.s.prizes[0], 1); assert.equal(d.x.holds, 0); assert.ok(hullGap(d.x, d.y) > -4);
    const e = duel('nus_keris', 'nus_pemanah'); e.put(e.x, 700, 500, 0); e.put(e.y, 700, 512, 0); e.s.orderAttack(e.x, e.y, 'naik'); e.run(3); e.s.orderMove(e.x, 300, 500); e.run(12); assert.equal(e.s.links.length, 0, 'tali kait diputus oleh perintah gerak');
  },
  meriam_dan_api() {
    const fire = (o, rain) => { const d = duel('nus_cetbang', 'nus_pemanah', { naval: { ...wind(0), rain } }); d.y.ammo = 0; d.y.guns = 0; d.put(d.x, 700, 500, 0); d.put(d.y, 700, 600, 0); o?.(d); d.run(60); return d; };
    assert.ok(fire().y.hull < fire().y.maxHull - 60); assert.equal(fire(d => { d.x.a = Math.PI / 2; d.x.guns = 4; d.s.sides[0].techs = []; }).y.hull, fire().y.maxHull, 'meriam lambung tidak menembak ke depan');
    const burn = rain => { const d = duel('nus_pemanah', 'nus_pemanah', { naval: { ...wind(0), rain } }); for (const q of d.s.ships) q.guns = 0; d.y.ammo = 0; d.x.flame = true; d.put(d.x, 700, 500, 0); d.put(d.y, 700, 560, 0); d.run(90); return d.y.maxHull - d.y.hull; }; const dry = burn(false), wet = burn(true); assert.ok(dry > 20 && dry > wet * 2, `panah api kering ${dry}, hujan ${wet}`);
  },
  mesiu_terbatas() { // meriam berhenti saat mesiu habis, dan armada layar bermeriam bukan jaminan menang
    const d = duel('nus_cetbang', 'nus_pemanah'); d.y.ammo = 0; d.y.guns = 0; d.put(d.x, 700, 500, 0); d.put(d.y, 700, 600, 0); d.y.hull = d.y.maxHull = 1e6; let n = 0; for (let i = 0; i < 4000; i++) { d.y.hull = 1e6; d.s.step(); for (const e of d.s.events) if (e.t === 'gun' && e.from === d.x.id) n++; d.s.events.length = 0; }
    assert.equal(n, GUNS.shots); assert.equal(d.x.guns, 0);
    const T = { techs: ['mesiu', 'meriam'] }, w = wins(side('majapahit', many(11, 'nus_pemanah'), T), side('majapahit', many(8, 'nus_keris'), T), wind(0), 24); assert.ok(w >= 4 && w <= 23, `layar bermeriam menang ${w}/24`);
  },
  tiga_cara_saling_mengalahkan() {
    const inf = side('majapahit', many(8, 'nus_keris')), arc = side('majapahit', many(8, 'nus_pemanah')), cav = side('majapahit', many(8, 'nus_kav'));
    assert.ok(wins(inf, cav, wind(0)) >= 10, 'armada pengangkut kuda mudah direbut'); const down = wins(arc, inf, wind(-UP)), up = wins(arc, inf, wind(UP)); assert.ok(up >= down, `pemanah dengan angin ${up}, tanpa ${down}`);
    assert.ok(wins(side('majapahit', mix, { sea: 6 }), side('majapahit', mix, { sea: 2 }), wind(0)) >= 9, 'pelaut ulung unggul');
  },
  mutu_dan_sewa_kapal() { // kapal milisi lebih lemah daripada kapal pasukan terlatih, dan setiap kapal di laut disewa per giliran
    const gold = n => list => list.reduce((t, k) => t + UNITS[k].cost, 0) <= n, fill = (t, n) => { const l = []; while (gold(n)([...l, t]) && l.length < 19) l.push(t); return l; };
    assert.ok(GRADE.hull[1] < GRADE.hull[2] && GRADE.hull[2] < GRADE.hull[3]); const w = wins(side('ming', fill('chn_busursilang', 3000)), side('ming', fill('chn_pemanah', 3000)), wind(0)); assert.ok(w <= 3, `busur silang murah menang ${w}/12`);
    const s = newGame('majapahit', { seed: 1 }), a = R.factionArmies(s, 'majapahit')[0]; assert.equal(R.shipHire('majapahit', a), 0); const before = R.factionIncome(s, 'majapahit'); a.sea = true; const hire = R.shipHire('majapahit', a);
    assert.ok(hire >= a.units.length * FLEET.hire[1] && hire <= a.units.length * FLEET.hire[0]); R.touch(s); assert.equal(R.factionIncome(s, 'majapahit').ships, hire); assert.equal(before.ships, 0); assert.equal(R.shipHire('portugis', a), 0, 'Portugis memiliki kapalnya sendiri');
  },
  deterministik_dan_hasil() {
    const run = () => { const s = playNaval({ seed: 77, sides: [side('majapahit', mix), side('ming', ['chn_tombak', 'chn_perisai', 'chn_pemanah', 'chn_busursilang'])], naval: wind(0.4) }); return JSON.stringify([s.time, s.result(), s.ships.map(q => [q.x, q.y, q.hull])]); }; assert.equal(run(), run());
    const r = JSON.parse(run())[1]; assert.ok(['att', 'def'].includes(r.winner)); assert.equal(r.att.length, 10); assert.equal(r.def.length, 5); for (const x of [...r.att, ...r.def]) assert.ok(Number.isInteger(x.menLeft) && x.menLeft >= 0);
    const big = playNaval({ seed: 8, sides: [side('majapahit', many(20, 'nus_keris')), side('ming', many(20, 'chn_perisai'))], naval: wind(0) }); assert.ok(big.time < 840, 'laga 21 lawan 21 selesai sebelum malam');
    const s = new NavalSim({ seed: 1, sides: [side('majapahit', mix, { player: true }), side('ming', ['chn_tombak'])], naval: wind(0) }); s.begin(); s.retreat(0); assert.equal(s.winner, 1); assert.ok(s.result().att.reduce((t, x) => t + x.menLeft, 0) > 500, 'armada yang mundur sebagian besar selamat');
  },
};
const t0 = Date.now(), only = process.argv[2]; let ok = 0; const names = Object.keys(TESTS).filter(k => !only || k.includes(only));
for (const k of names) { try { await TESTS[k](); ok++; console.log(`  ok ${k}`); } catch (e) { console.log(`  GAGAL ${k}\n${e.stack}`); } }
console.log(`${ok === names.length ? 'ok' : 'GAGAL'} ${ok} dari ${names.length} (${((Date.now() - t0) / 1000).toFixed(1)} detik)`); if (ok !== names.length) process.exit(1);
