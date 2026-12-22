// Trait checks: every realm has data-driven traits, every effect is known and really used, and the wired effects change the numbers.
// Usage: node tests/sim/test_traits.mjs
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { FACTIONS, FACTION_TRAITS, CULTURE_TRAITS, factionMods } from '../../game/src/data/factions.js';
import { FX, GEN_TRAITS, FIG_SIGNATURE, BORN_BY_CULTURE } from '../../game/src/data/traits.js';
import { FIG } from '../../game/src/data/figures.js';
import { UNITS } from '../../game/src/data/units.js';
import { newGame } from '../../game/src/core/state.js';
import { upkeepArmies } from '../../game/src/core/military.js';
import { recordBattle, generalTraits } from '../../game/src/core/generals.js';
import * as R from '../../game/src/core/rules.js';

const JS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'game', 'src');
const read = f => fs.readFileSync(path.join(JS, f), 'utf8');

// every realm, major, minor or event, has a trait
for (const f in FACTIONS) if (!FACTIONS[f].special) {
  const t = FACTION_TRAITS[f];
  assert.ok(t && Object.keys(t.bonuses).length, `${f} has no trait`);
  assert.ok(t.name.id && t.name.en, `${f}: trait name in both languages`);
}
// every effect key is defined, and read somewhere in the simulation
const sets = [...Object.values(FACTION_TRAITS).flatMap(t => [t.bonuses, t.malus]), ...Object.values(CULTURE_TRAITS), ...Object.values(GEN_TRAITS).map(t => t.fx)];
for (const fx of sets) for (const k in fx) assert.ok(FX[k], `unknown effect ${k}`);
const sim = fs.readdirSync(path.join(JS, 'core')).map(f => read('core/' + f)).join('\n') + read('battle/sim.js');
for (const k in FX) if (k !== 'cetbang') assert.match(sim, new RegExp(`\\w\\)?\\??\\.${k}\\b|(fmod|realmMod)\\([^)]*'${k}'\\)`), `effect ${k} is shown but never used`);
assert.ok(Object.values(UNITS).some(u => u.traitFree === 'cetbang'));
// commander traits
for (const [fig, id] of Object.entries(FIG_SIGNATURE)) { assert.ok(FIG[fig], `unknown figure ${fig}`); assert.equal(GEN_TRAITS[id]?.kind, 'sig', id); }
for (const fig of ['zhenghe', 'radengajah', 'hangtuah', 'leloi', 'minyekyawswa', 'zhangfu']) assert.ok(FIG_SIGNATURE[fig], `${fig} needs a signature trait`);
for (const c in BORN_BY_CULTURE) for (const id of BORN_BY_CULTURE[c]) assert.equal(GEN_TRAITS[id]?.kind, 'born', id);
for (const [id, t] of Object.entries(GEN_TRAITS)) assert.ok(t.name.id && t.name.en && Object.keys(t.fx).length, id);
// no faction rules left in the engine: campaign rules, movement, battles and the AI read data instead
const HARD = new RegExp(`(?:===|!==)\\s*'(${Object.keys(FACTIONS).filter(f => !FACTIONS[f].special && f !== 'ming').join('|')})'`);
for (const f of ['core/rules.js', 'core/state.js', 'core/military.js', 'core/ai.js', 'core/turn.js', 'core/diplomacy.js', 'core/generals.js', 'battle/sim.js']) assert.doesNotMatch(read(f), HARD, `${f} has a hardcoded faction rule`);

// ---------- behaviour ----------
const armyOf = (s, f) => Object.values(s.armies).find(a => a.faction === f);
const healed = (faction, traits) => { // men recovered in one turn by a half-strength army in its capital
  const s = newGame(faction, { seed: 1 }); const a = armyOf(s, faction);
  a.prov = s.factions[faction].capital; a.general = { name: 'x', stars: 0, traits, rec: {} };
  for (const u of a.units) u.men = Math.round(UNITS[u.t].men / 2);
  const before = a.units.reduce((t, u) => t + u.men, 0); upkeepArmies(s);
  return (a.units.reduce((t, u) => t + u.men, 0) - before) / a.units.reduce((t, u) => t + UNITS[u.t].men, 0);
};
assert.ok(healed('ava', []) > healed('ayutthaya', []) * 1.15, 'Ava replenishes faster');
assert.ok(healed('ayutthaya', ['b_monsoon']) > healed('ayutthaya', []) * 1.1, 'Monsoon Reader replenishes faster');
{
  const s = newGame('ming', { seed: 1 }); const a = armyOf(s, 'ming'), u = a.units[0];
  a.general = { name: 'x', stars: 0, traits: [], rec: {} }; const full = R.unitUpkeep(s, 'ming', u, a);
  a.general.traits = ['b_scholar'];
  assert.ok(Math.abs(R.unitUpkeep(s, 'ming', u, a) / full - 0.9) < 1e-9, 'Scholar-General lowers upkeep by 10%');
}
{
  const g = { name: 'x', stars: 0, traits: [], rec: {} };
  for (let i = 0; i < 3; i++) recordBattle(g, { won: true, siege: true });
  assert.ok(generalTraits(g).includes('e_citytaker'), 'three stormed cities make a City Taker');
}
{
  const s = newGame('vijayanagara', { seed: 1 }); const b = f => s.provinces[s.factions[f].capital].buildings;
  assert.equal(b('vijayanagara').tembok, 3); assert.equal(b('ming').istal, 3); assert.equal(b('majapahit').bengkel, 1);
  assert.ok(factionMods('mongol').mountedMoves && factionMods('timuriyah').siegeDmg && factionMods('majapahit').cetbang);
}
console.log(`traits ok: ${Object.keys(FACTION_TRAITS).length} realms, ${Object.keys(GEN_TRAITS).length} commander traits, ${Object.keys(FX).length} effects`);
