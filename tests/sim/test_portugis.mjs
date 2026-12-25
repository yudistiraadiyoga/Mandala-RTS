// Kedatangan Portugis: kapan, dengan apa, bagaimana gagal, bagaimana berhasil, dan apa yang tetap sama bila pemain mematikannya.
import assert from 'node:assert/strict';
import { createArmy, newGame, serialize, deserialize } from '../../game/src/core/state.js';
import { runEvents } from '../../game/src/core/events.js';
import { updateFigures } from '../../game/src/core/figures.js';
import { endTurn } from '../../game/src/core/turn.js';
import * as M from '../../game/src/core/military.js';
import * as D from '../../game/src/core/diplomacy.js';
import { besiege } from '../../game/src/core/siege.js';
import { makeRng } from '../../game/src/core/util.js';
import * as R from '../../game/src/core/rules.js';
import { PROV } from '../../game/src/core/world.js';
import { FACTIONS, CULTURES } from '../../game/src/data/factions.js';
import { UNITS } from '../../game/src/data/units.js';
import { PORTUGIS as P } from '../../game/src/data/portugis.js';

const at = (turn, opts = {}) => { const s = newGame('ryukyu', { seed: 5, ...opts }); updateFigures(s, true); runEvents(s); s.turn = turn; updateFigures(s, true); s.popups = []; return s; };
const step = s => endTurn(s, { battle: async b => M.autoResolve(s, b) });
const armies = s => R.factionArmies(s, 'portugis'), ports = s => R.ownedProvinces(s, 'portugis');

// ---------- pilihan kampanye ----------
{
  assert.deepEqual(newGame('ryukyu', { seed: 1 }).options, { portugis: true }); assert.equal(newGame('ryukyu', { seed: 1, portugis: false }).options.portugis, false);
  const off = at(P.arrive, { portugis: false }); for (; off.turn < P.arrive + 3; off.turn++) runEvents(off);
  assert(!off.factions.portugis.alive && !armies(off).length && !Object.keys(off.fired).some(k => k.startsWith('portugis')), 'dimatikan: tidak pernah datang');
  // simpanan dari sebelum fitur ini: faksi ditambahkan, tetapi armada tidak muncul tiba-tiba
  const raw = JSON.parse(serialize(at(40))), st = raw.state || raw; delete st.options; delete st.factions.portugis; const old = deserialize(JSON.stringify(raw));
  assert.deepEqual(old.options, { portugis: false }); assert(old.factions.portugis && !old.factions.portugis.alive);
  assert(!at(0).factions.portugis.alive, '1405: belum ada Portugis di Asia');
}

// ---------- waktu ----------
{
  const s = at(P.scout - 1); runEvents(s); assert(!('portugis_1509' in s.fired)); s.turn = P.scout; runEvents(s); assert.equal(s.fired.portugis_1509, P.scout); assert(!armies(s).length, '1509 hanya singgah');
  s.turn = P.arrive - 1; runEvents(s); assert(!('portugis_1511' in s.fired)); s.turn = P.arrive; updateFigures(s); runEvents(s); assert.equal(s.fired.portugis_1511, P.arrive);
  const old = s.provinces.malaka.owner, [a, b] = armies(s); assert.equal(armies(s).length, 2); assert.equal(a.units.length + b.units.length, P.landing.length + P.fleet.length);
  assert(R.atWar(s, 'portugis', old)); assert.equal(R.siegeOf(s, 'malaka')?.by, 'portugis', 'pasukan pendarat langsung mengepung'); assert.equal(a.general.fig, 'albuquerque', 'dipimpin Albuquerque');
  const n = s.log.length; runEvents(s); assert.equal(armies(s).length, 2, 'hanya sekali'); assert(s.log.length >= n);
}

// ---------- kota sudah dikepung pihak lain, atau dikuasai pemberontak ----------
{
  const s = at(P.arrive); const o = s.provinces.malaka.owner; D.declareWar(s, 'ayutthaya', o, { noCascade: true }); const siege = createArmy(s, 'ayutthaya', 'malaka', ['ten_pemanah'], makeRng(1)); assert(besiege(s, siege, 'malaka')); runEvents(s); assert(!armies(s).length, 'menunggu sampai kepungan lain selesai'); delete s.sieges.malaka; delete s.armies[siege.id]; R.touch(s); s.turn++; runEvents(s); assert.equal(R.siegeOf(s, 'malaka')?.by, 'portugis');
  const r = at(P.arrive); r.provinces.malaka.owner = 'rebels'; R.touch(r); runEvents(r); assert.equal(r.provinces.malaka.owner, 'portugis'); assert(r.popups.some(p => /pemberontak/.test(p.text.k)) && !r.popups.some(p => /mengepung/.test(p.text.k)), 'teks sesuai kejadian');
  // kota terakhir hilang lama sesudah mendarat: sisa armada masih punya waktu mencari pelabuhan
  M.captureProvince(r, 'malaka', 'rebels'); r.factions.portugis.lostCapital = r.turn += 20; runEvents(r); assert(r.factions.portugis.alive && armies(r).length); r.turn += P.stay; runEvents(r); assert(!r.factions.portugis.alive);
}

// ---------- gagal: pulang, lalu armada kedua, lalu selesai ----------
{
  const s = at(P.arrive); runEvents(s); const foe = s.provinces.malaka.owner, w = s.factions[foe].wibawa;
  s.turn += P.stay - 1; runEvents(s); assert(s.factions.portugis.alive && armies(s).length); s.turn++; runEvents(s);
  assert(!s.factions.portugis.alive && !armies(s).length && !R.siegeOf(s, 'malaka'), 'terlalu lama tanpa pelabuhan: pulang'); assert.equal(s.factions[foe].wibawa, Math.min(100, w + 5));
  s.turn += P.again - 1; runEvents(s); assert(!armies(s).length); s.turn++; runEvents(s); assert.equal(armies(s).length, 2, 'armada kedua'); assert.equal(R.siegeOf(s, 'malaka')?.by, 'portugis');
  s.turn += P.stay; runEvents(s); assert(!s.factions.portugis.alive); s.turn += P.again * 3; runEvents(s); assert(!armies(s).length, 'tidak ada armada ketiga');
}

// ---------- berhasil: Malaka jatuh ----------
{
  const s = at(P.arrive); runEvents(s); const pop = { ...s.provinces.malaka.pop }, gold = Object.fromEntries(Object.keys(s.factions).map(f => [f, s.factions[f].gold]));
  M.captureProvince(s, 'malaka', 'portugis'); runEvents(s); assert('malaka_jatuh' in s.fired);
  const won = Object.keys(gold).filter(f => s.factions[f].gold > gold[f] && f !== 'portugis'); for (const f of won) assert(FACTIONS[f].religion === 'islam' && s.factions[f].gold - gold[f] === P.fall.gold, f);
  assert(s.provinces.malaka.orderMods.some(o => o.v === P.fall.order)); assert(pop);
  assert(CULTURES.portugal.foreign, 'penduduk tidak berubah menjadi Portugis'); const c = s.provinces.malaka.culture;
  for (let i = 0; i < 16; i++) { await step(s); s.defeated = false; if (s.provinces.malaka.owner === 'portugis') assert.equal(s.provinces.malaka.culture, c); }
}

// ---------- jalannya kampanye: hanya pesisir, dan hasil yang sama untuk seed yang sama ----------
{
  const run = async seed => {
    const s = at(P.scout, { seed }); let most = 0;
    for (let i = 0; i < 30; i++) { await step(s); s.defeated = false; for (const p of ports(s)) assert(PROV[p].coastal, `${p} tidak berpantai`); most = Math.max(most, ports(s).length); for (const a of armies(s)) for (const u of a.units) assert(UNITS[u.t] && u.men > 0); }
    return [serialize(s), most];
  };
  const [a, x] = await run(1), [b] = await run(1), [, y] = await run(5), [, z] = await run(14); assert.equal(a, b, 'seed yang sama, kampanye yang sama'); assert(x + z > 0, 'kadang berhasil'); assert(Math.max(x, y, z) <= 12, `tidak melahap peta: ${x}, ${y}, ${z}`);
  // simpan lalu lanjutkan di tengah pengepungan
  const s = at(P.arrive); runEvents(s); const t = deserialize(serialize(s)); await step(s); await step(t); assert.equal(serialize(s), serialize(t));
  console.log(`portugis ok: pelabuhan terbanyak dalam 30 giliran ${x}, ${y}, ${z} (seed 1, 5, 14)`);
}
