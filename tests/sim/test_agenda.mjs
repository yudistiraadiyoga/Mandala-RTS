// Daftar "Urusan giliran ini": isinya cocok dengan keadaan, urut dari yang mendesak, dan membacanya tidak mengubah kampanye.
import assert from 'node:assert/strict';
import { newGame, serialize, maxMoves } from '../../game/src/core/state.js';
import { agenda, goldLasts, idleArmies, LOW_GOLD_TURNS } from '../../game/src/core/agenda.js';
import * as R from '../../game/src/core/rules.js';
import * as D from '../../game/src/core/diplomacy.js';
import * as SG from '../../game/src/core/siege.js';
import { TECHS } from '../../game/src/data/buildings.js';
import { FACTIONS } from '../../game/src/data/factions.js';

const me = 'majapahit', s = newGame(me, { seed: 7 }), of = (k, f = me) => agenda(s, f).find(m => m.kind === k), own = R.ownedProvinces(s, me);
const before = serialize(s);
for (const f of Object.keys(FACTIONS)) if (s.factions[f]?.alive) for (const m of agenda(s, f)) assert.ok(m.kind && Array.isArray(m.items));
assert.equal(serialize(s), before, 'reading the list must not change the state');

// Riset: muncul sampai ada yang dipilih.
assert.ok(of('riset')?.urgent); s.factions[me].research = { id: Object.keys(TECHS).find(t => R.techAvailable(s, me, t)), progress: 0 }; assert.equal(of('riset'), undefined);
// Pasukan: hilang dari daftar begitu melangkah atau punya tujuan.
const armies = R.factionArmies(s, me); assert.equal(of('pasukan').items.length, armies.length); armies[0].moves = maxMoves(armies[0]) - 1; assert.ok(!idleArmies(s, me).includes(armies[0])); armies[0].moves = maxMoves(armies[0]);
if (armies[1]) { armies[1].goal = { x: 1, y: 1 }; assert.ok(!idleArmies(s, me).includes(armies[1])); armies[1].goal = null; }
// Bangunan: hanya provinsi yang emasnya cukup dan belum membangun.
s.factions[me].gold = 99999; const list = of('bangun').items.map(i => i.prov); assert.ok(list.length); assert.ok(R.startBuilding(s, list[0], R.buildOptions(s, list[0]).find(o => o.ok).type)); assert.ok(!of('bangun').items.some(i => i.prov === list[0]));
s.factions[me].gold = 0; assert.equal(of('bangun'), undefined);
// Kas: hanya bila benar-benar akan habis.
assert.equal(goldLasts(s, me) === Infinity, R.factionIncome(s, me).net >= 0); const income = R.factionIncome(s, me).net; if (income >= 0) assert.equal(of('kas'), undefined);
const a = armies[0]; while (R.factionIncome(s, me).net > -50) { a.units.push({ ...a.units[0] }); R.touch?.(s); if (a.units.length > 400) break; } const net = R.factionIncome(s, me).net; assert.ok(net < 0);
s.factions[me].gold = -net * (LOW_GOLD_TURNS + 3); assert.equal(of('kas'), undefined); s.factions[me].gold = -net * 2; assert.equal(of('kas').turns, 2); assert.ok(of('kas').urgent);
// Keresahan dan kepungan berada di atas urusan biasa.
s.provinces[own[0]].unrest = 1; s.provinces[own[1]].unrest = 2; assert.deepEqual(of('resah').items.map(i => i.prov), [own[1], own[0]]);
const foe = Object.values(s.armies).find(x => x.faction !== me && x.faction !== 'rebels'); D.declareWar(s, foe.faction, me); assert.ok(SG.besiege(s, foe, own[2])); assert.deepEqual(of('kepung').items, [{ prov: own[2] }]); assert.ok(!of('bangun')?.items.some(i => i.prov === own[2]));
const order = agenda(s, me).map(m => m.urgent); assert.deepEqual(order, [...order].sort((x, y) => y - x), 'urgent matters come first'); assert.equal(agenda(s, me)[0].kind, 'kepung');
console.log(`agenda ok: ${agenda(s, me).map(m => m.kind).join(', ')}`);
