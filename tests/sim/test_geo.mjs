// Kampanye di peta kontinu dengan mesin Rust. Butuh: npm run build:wasm. Dijalankan npm run test:3d.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadMap } from '../../game/src/campaign3d/engine.js';
import * as G from '../../game/src/core/geo.js';
import * as M from '../../game/src/core/military.js';
import * as R from '../../game/src/core/rules.js';
import * as D from '../../game/src/core/diplomacy.js';
import * as S from '../../game/src/core/siege.js';
import * as A from '../../game/src/core/agents.js';
import { newGame, serialize, deserialize, createArmy, maxMoves } from '../../game/src/core/state.js';
import { endTurn } from '../../game/src/core/turn.js';
import * as N from '../../game/src/core/naval.js';
import { FLEET } from '../../game/src/data/naval.js';
import { UNITS } from '../../game/src/data/units.js';
import { runEvents } from '../../game/src/core/events.js';
import { updateFigures } from '../../game/src/core/figures.js';
import { PORTUGIS } from '../../game/src/data/portugis.js';
import { makeRng } from '../../game/src/core/util.js';
import { PROV, PROV_IDS, NB } from '../../game/src/core/world.js';
import { MAP } from '../../game/src/data/map.js';
import { ZOC, MOVE, NODE_KINDS } from '../../game/src/data/geo.js';

const { map } = await loadMap(readFileSync(new URL('../../game/wasm/mandala_sim_bg.wasm', import.meta.url)));
const hooks = { battle: async b => M.autoResolve(s0, b) }; let s0 = null;
const TESTS = {
  async portugis() {
    const s = s0 = newGame('ryukyu', { seed: 5, geo: true }); updateFigures(s, true); runEvents(s); s.turn = PORTUGIS.arrive; updateFigures(s, true); runEvents(s);
    const [land, fleet] = R.factionArmies(s, 'portugis'); assert.equal(R.siegeOf(s, 'malaka')?.by, 'portugis'); assert.ok(fleet.sea, 'armada menunggu di laut, bukan di darat'); assert.ok(!land.sea, 'pasukan pendarat ada di darat');
    assert.ok(G.portClosed(s, 'malaka'), 'armada menutup pelabuhan Malaka'); await endTurn(s, hooks); s.defeated = false;
    if (R.siegeOf(s, 'malaka')?.by === 'portugis' && s.armies[fleet.id]) assert.ok(G.portClosed(s, 'malaka'), 'armada tetap berjaga selama kota dikepung');
  },
  simpanan_dengan_armada_dibuka_tanpa_mesin() {
    const s = newGame('ryukyu', { seed: 5, geo: true }); s.turn = PORTUGIS.arrive; runEvents(s); const id = R.factionArmies(s, 'portugis')[1].id, txt = serialize(s); assert.ok(s.armies[id].sea);
    G.setEngine(null); try { const t = deserialize(txt); assert.ok(!t.geo && !t.armies[id].sea && t.armies[id].x === undefined, 'kembali ke aturan per provinsi'); } finally { G.setEngine(map); }
  },
  peta() {
    assert.equal(map.hash(), '06c06b8f03a76d5b', 'bentuk daratan berubah: perbarui sidik jari ini bila memang disengaja');
    const sites = map.sites(), [,, cols] = map.size(), step = MAP.w / cols, near = [[step, 0], [-step, 0], [0, step], [0, -step]], closed = [];
    MAP.provinces.forEach((p, i) => {
      if (p.wild) return;
      assert.equal(map.province_at(p.ax, p.ay), i, `kota ${p.id} tidak berada di provinsinya`); assert.ok(map.passable(p.ax, p.ay), p.id);
      NODE_KINDS.forEach((k, j) => { if (k === 'pelabuhan' && !p.coastal) return; const x = sites[(i * 5 + j) * 2], y = sites[(i * 5 + j) * 2 + 1]; assert.ok(!Number.isNaN(x), `${k} ${p.id} tidak punya tempat`); assert.equal(map.province_at(x, y), i, `${k} ${p.id}`); assert.ok(map.passable(x, y));
        if (k === 'pelabuhan') { const wet = near.filter(([a, b]) => map.at_sea(x + a, y + b)); assert.ok(wet.length, `pelabuhan ${p.id} tidak menyentuh air`); if (!wet.some(([a, b]) => map.passable(x + a, y + b))) closed.push(p.id); } });
    });
    // Setiap provinsi pesisir punya pelabuhan yang menyentuh laut terbuka; hanya pantai Kaspia yang lautnya tertutup.
    assert.deepEqual(closed, ['mazandaran']);
    assert.ok(map.bridges().length / 5 > 50);
  },
  setiap_tetangga_darat_bisa_dicapai() {
    const s = newGame('majapahit', { seed: 1, geo: true }), rng = makeRng(1), far = [];
    for (const p of PROV_IDS) {
      const a = { ...createArmy(s, 'rebels', p, ['nus_tombak'].filter(t => t), rng, 'nusantara') }; G.settle(s, a, p); G.explore(s, a, 700); delete s.armies[a.id];
      for (const n of NB[p]) if (!(map.cost_at(PROV[n].ax, PROV[n].ay) >= 0)) far.push(p + '>' + n);
    }
    // Pemberontak berperang dengan semua orang, jadi kota di tengah jalan boleh menahan mereka; yang terputus harus sedikit.
    assert.ok(far.length < 40, `${far.length}: ${far.slice(0, 12)}`);
  },
  celah_dijaga() {
    const s = newGame('ming', { seed: 5, geo: true }), f = 'ming', o = 'daiviet'; D.declareWar(s, f, o, { noCascade: true });
    const a = R.factionArmies(s, f)[0]; G.settle(s, a, 'guangxi'); a.moves = 3; const free = G.survey(s, a).cities.thanglong; assert.ok(free, 'Thăng Long terjangkau');
    G.explore(s, a, 300); const t = map.trail(PROV.thanglong.ax, PROV.thanglong.ay, 7), mid = Math.floor(t.length / 6) * 3;
    const e = R.factionArmies(s, o)[0]; G.place(s, e, t[mid], t[mid + 1]); e.at = null; R.touch(s);
    const v = G.survey(s, a); assert.ok(!v.cities.thanglong || v.cities.thanglong.cost > free.cost * 1.15, 'pasukan di jalan harus menahan atau memaksa memutar');
    assert.ok(map.cost_at(e.x, e.y) >= 0, 'penghadang bisa diserang');
    const r = M.march(s, a, { foe: e.id }); assert.ok(r.battle?.field, 'pertempuran lapangan'); assert.equal(r.battle.walls, 0); assert.ok(G.gap(a, e) <= ZOC.army);
    const before = { x: e.x, y: e.y }; M.applyBattle(s, r.battle, M.autoResolve(s, r.battle, 3)); const lost = s.armies[e.id] && s.armies[a.id] && (G.gap(e, before) > 5 ? e : a); if (lost) assert.equal(lost.moves, 0);
  },
  kepung_dan_jarah() {
    const s = newGame('ming', { seed: 5, geo: true }), f = 'ming', o = 'daiviet', pid = 'thanglong'; D.declareWar(s, f, o, { noCascade: true });
    for (const e of R.factionArmies(s, o)) delete s.armies[e.id]; s.provinces[pid].buildings.tembok = 2; s.provinces[pid].buildings.pasar = 2; R.touch(s);
    const a = R.factionArmies(s, f)[0]; G.settle(s, a, 'guangxi'); a.moves = 9;
    const r = M.moveArmyTo(s, a, pid); assert.equal(r.battle?.pid, pid); assert.equal(a.at, null, 'berhenti di depan kota'); assert.ok(S.besiege(s, a, pid)); assert.ok(R.siegeOf(s, pid)); assert.equal(a.at, pid);
    const hit = Math.hypot(a.x - PROV[pid].ax, a.y - PROV[pid].ay); assert.ok(hit > 4 && hit <= ZOC.city + 3);
    const inc = R.provinceIncome(s, pid).gross, gold = s.factions[f].gold; a.moves = 3; const n = G.nodesOf(s, pid).find(n => n.kind === 'dagang'); assert.ok(n);
    M.march(s, a, { node: [pid, 'dagang'] }); assert.equal(G.raidBlock(s, a, pid, 'dagang'), ''); assert.equal(R.siegeOf(s, pid), null, 'kepungan lepas saat pasukan pergi');
    const g = G.raid(s, a, pid, 'dagang', 'burn'); assert.ok(g.gold > 60); assert.equal(s.factions[f].gold, gold + g.gold); assert.ok(R.provinceIncome(s, pid).gross < inc - 50); assert.equal(s.provinces[pid].buildings.pasar, 1);
    G.settle(s, a, 'guangxi'); const left = s.provinces[pid].raid.dagang.left; for (let i = 0; i < left; i++) G.geoTurn(s); assert.equal(s.provinces[pid].raid, undefined);
  },
  jalan_dan_musim() {
    const s = newGame('majapahit', { seed: 3, geo: true }), a = R.factionArmies(s, 'majapahit')[0], from = a.at, near = NB[from].find(p => s.provinces[p].owner === 'majapahit'); a.moves = 9;
    const c0 = G.survey(s, a).cities[near].cost; for (const p of [from, near]) s.provinces[p].buildings.jalan = 3; R.touch(s); assert.ok(G.survey(s, a).cities[near].cost < c0 * 0.85, 'jalan raya mempercepat');
    const old = newGame('majapahit', { seed: 3 }); assert.ok(!R.buildOptions(old, from).some(o => o.type === 'jalan')); assert.ok(R.buildOptions(s, near).every(o => o.type !== 'jalan' || o.level <= 3));
  },
  perjalanan_panjang_agen_dan_kabut() {
    const s = newGame('majapahit', { seed: 3, geo: true }), f = 'majapahit', a = R.factionArmies(s, f)[0]; a.moves = 0.4;
    const goal = R.ownedProvinces(s, f).filter(p => p !== a.at).sort((x, y) => Math.hypot(PROV[y].ax - a.x, PROV[y].ay - a.y) - Math.hypot(PROV[x].ax - a.x, PROV[x].ay - a.y))[0], d0 = Math.hypot(PROV[goal].ax - a.x, PROV[goal].ay - a.y);
    M.march(s, a, { city: goal }); assert.ok(a.goal, 'tujuan diingat'); a.moves = 9; G.marchOn(s, f, M.march); assert.ok(a.at === goal || Math.hypot(PROV[goal].ax - a.x, PROV[goal].ay - a.y) < d0);
    s.factions[f].gold = 9999; const g = A.hire(s, f, 'telik'); g.moves = 3; const x0 = g.x; assert.ok(A.moveAgentTo(s, g, g.x + 40, g.y)); assert.ok(g.x > x0 + 5); assert.ok(g.moves < 3);
    const foe = R.factionArmies(s, 'ming')[0]; assert.ok(!G.armySeen(s, f, foe)); assert.ok(G.armySeen(s, f, a));
  },
  armada_mencegat_dan_memblokade() {
    const sea = (a, x, y) => { G.place(s, a, x, y); assert.ok(a.sea, `${x},${y} bukan laut`); a.moves = 3; R.touch(s); };
    const s = newGame('majapahit', { seed: 9, geo: true }), f = 'majapahit', o = 'ayutthaya'; for (const k in s.armies) if (![f, o].includes(s.armies[k].faction)) delete s.armies[k]; s.wars = {}; D.declareWar(s, f, o, { noCascade: true });
    const mine = R.factionArmies(s, f)[0], foe = R.factionArmies(s, o)[0]; for (const u of mine.units) u.men = UNITS[u.t].men;
    // Laut Jawa: perairan terbuka di utara Jawa.
    const [cx, cy] = G.project([110.5, -5]); sea(foe, cx, cy); sea(mine, cx - 36, cy);
    const z = G.zones(s, f).find(q => q.army === foe.id); assert.ok(z.sea && z.r === FLEET.zoc);
    const past = [cx + 36, cy], c1 = (G.explore(s, mine, 900), map.cost_at(...past)); delete s.armies[foe.id]; R.touch(s); G.explore(s, mine, 900); const c0 = map.cost_at(...past); s.armies[foe.id] = foe; R.touch(s); assert.ok(c1 < 0 || c1 > c0 * 1.03, `armada musuh tidak menahan pelayaran: ${c0} ${c1}`);
    assert.ok(G.survey(s, mine).foes.some(e => e.army === foe)); const r = M.march(s, mine, { foe: foe.id }); assert.ok(r.battle?.naval, 'pencegatan menjadi pertempuran laut'); assert.equal(r.battle.field, true); assert.ok(mine.sea);
    const twin = deserialize(serialize(s)), res = M.autoResolve(s, r.battle), again = M.autoResolve(twin, r.battle); assert.deepEqual(res.att, again.att); assert.ok(res.naval); M.applyBattle(s, r.battle, res); const lost = res.winner === 'att' ? foe : mine; assert.ok(!s.armies[lost.id] || s.armies[lost.id].sea, 'yang kalah tetap di laut atau habis');
    // Pasukan darat tidak menyerang armada, dan sebaliknya.
    const L0 = createArmy(s, o, s.factions[o].capital, [Object.keys(UNITS)[0]], makeRng(1)); assert.equal(M.fieldBattle(s, L0, { ...foe, sea: true }), null);
    // Blokade menutup pendapatan pelabuhan; armada kawan membukanya.
    const pid = R.ownedProvinces(s, f).find(p => G.nodeLevel(s, p, 'pelabuhan') && PROV[p].coastal), n = G.nodesOf(s, pid).find(q => q.kind === 'pelabuhan'); s.armies[foe.id] = foe; foe.units.forEach(u => { u.men = Math.max(u.men, 60); });
    const spot = Array.from({ length: 32 }, (_, i) => [n.x + Math.cos(i / 5) * (6 + i % 3 * 4), n.y + Math.sin(i / 5) * (6 + i % 3 * 4)]).find(([x, y]) => map.passable(x, y) && map.at_sea(x, y)); delete s.armies[mine.id]; const open = (R.touch(s), R.provinceIncome(s, pid).gross);
    sea(foe, ...spot); assert.equal(G.portClosed(s, pid), foe); assert.ok(R.blockaded(s, pid)); assert.ok(R.provinceIncome(s, pid).gross < open, 'blokade memotong pendapatan'); s.armies[mine.id] = mine; if (!mine.units.length) mine.units = [{ t: 'nus_tombak', men: 100 }]; sea(mine, ...spot); assert.equal(G.portClosed(s, pid), null);
    const back = deserialize(serialize(s)); assert.ok(back.armies[foe.id].sea);
  },
  badai_dan_pelaut() {
    const s = newGame('ming', { seed: 4, geo: true }), a = R.factionArmies(s, 'ming')[0]; G.place(s, a, ...G.project([118, 20])); assert.ok(a.sea); assert.ok(N.stormy(a.x, a.y, 'timur') && !N.stormy(a.x, a.y, 'barat')); assert.ok(N.stormy(...G.project([110, -5]), 'barat'));
    let hit = 0, sum = 0; for (let t = 0; t < 400; t += 2) { s.turn = t; const l = N.stormLoss(s, a); if (l) { hit++; sum += l; } assert.equal(l, N.stormLoss(s, a)); } assert.ok(hit > 15 && hit < 60, `${hit} badai dari 200 musim`); assert.ok(sum / hit < 0.13); s.turn = 1; assert.equal(N.stormLoss(s, a), 0);
  },
  async simpan_deterministik_dan_kembali_ke_25d() {
    const run = async cut => { let s = newGame('ming', { seed: 77, geo: true }); for (let i = 0; i < 6; i++) { s0 = s; await endTurn(s, hooks); if (i === cut) s = deserialize(serialize(s)); } return serialize(s); };
    const [x, y] = [await run(-1), await run(2)]; assert.equal(x.length, y.length); assert.equal(x, y);
    const s = deserialize(x); G.leave(s); s0 = s; for (const a of Object.values(s.armies)) assert.ok(PROV[a.prov] && a.x === undefined); await endTurn(s, hooks); G.ready(s); assert.ok(Object.values(s.armies).every(a => Number.isFinite(a.x) && maxMoves(a) > 0)); void MOVE;
  },
};
let bad = 0; const t0 = performance.now(); for (const [name, run] of Object.entries(TESTS)) try { await run(); console.log('  ok', name); } catch (e) { bad++; console.error('  GAGAL', name, e.message); }
console.log(`${bad ? 'GAGAL' : 'ok'} ${Object.keys(TESTS).length - bad} dari ${Object.keys(TESTS).length} (${((performance.now() - t0) / 1000).toFixed(1)} detik)`); process.exit(bad ? 1 : 0);
