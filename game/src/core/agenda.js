// What a realm still has to decide this turn. Pure reading of the state: nothing here changes it.
import { TECHS } from '../data/buildings.js';
import * as R from './rules.js';
import * as SG from './siege.js';
import * as PO from './politics.js';
import { agentsOf } from './agents.js';
import { maxMoves } from './state.js';

// Turns before the treasury runs dry at the present rate, or Infinity.
export function goldLasts(s, f) { const net = R.factionIncome(s, f).net, gold = s.factions[f].gold; return net >= 0 ? Infinity : Math.max(0, Math.floor(gold / -net)); }
// An army nobody has given an order to this turn: full moves, no journey planned, not holding a siege and not shut in by one.
export function idleArmies(s, f) {
  return R.factionArmies(s, f).filter(a => a.units.length && a.moves >= maxMoves(a) && !a.goal && !a.pendingPath && R.siegeOf(s, a.prov)?.by !== f && !SG.shutIn(s, a.prov).includes(a));
}
export const canResearch = (s, f) => !s.factions[f].research && Object.keys(TECHS).some(t => R.techAvailable(s, f, t));

// → [{ kind, urgent, items, turns? }], the most pressing first. items: { prov } | { army } | { agent } | { person }; empty for matters of the whole realm.
export const LOW_GOLD_TURNS = 4;
export function agenda(s, f) {
  const out = [], own = R.ownedProvinces(s, f), add = (kind, urgent, items, more = {}) => { if (items) out.push({ kind, urgent, items, ...more }); }, some = l => l.length ? l : null;
  add('kepung', true, some(own.filter(p => R.siegeOf(s, p)).map(prov => ({ prov }))));
  const left = goldLasts(s, f); add('kas', true, left <= LOW_GOLD_TURNS ? [] : null, { turns: left });
  add('resah', true, some(own.filter(p => s.provinces[p].unrest > 0).sort((a, b) => s.provinces[b].unrest - s.provinces[a].unrest).map(prov => ({ prov }))));
  add('makar', true, some(PO.people(s, f).filter(p => PO.isPlotting(p.who)).map(p => p.army ? { army: p.army.id, person: p.key } : { person: p.key })));
  add('riset', true, canResearch(s, f) ? [] : null);
  add('pasukan', false, some(idleArmies(s, f).map(a => ({ army: a.id }))));
  add('bangun', false, some(own.filter(p => !s.provinces[p].build && !R.siegeOf(s, p) && R.buildOptions(s, p).some(o => o.ok)).sort((a, b) => s.provinces[b].level - s.provinces[a].level).map(prov => ({ prov }))));
  add('agen', false, some(agentsOf(s, f).filter(a => a.moves > 0 && a.acted !== s.turn).map(a => ({ agent: a.id }))));
  return out;
}
