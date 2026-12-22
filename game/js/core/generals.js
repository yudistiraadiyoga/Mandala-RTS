// Commanders: born traits for procedural generals, earned traits from their record,
// signature traits of historical figures, and the combined effects of an army's leader.
import { FACTIONS, factionMods } from '../data/factions.js';
import { FIG } from '../data/figures.js';
import { GEN_TRAITS, FIG_SIGNATURE, BORN_BY_CULTURE, addFx } from '../data/traits.js';
import { generalName } from './state.js';

// A new procedural commander with one born trait that fits his realm's culture.
export function newGeneral(s, faction, rng, culture) {
  const cul = culture || FACTIONS[faction]?.culture || 'nusantara';
  const pool = BORN_BY_CULTURE[cul] || BORN_BY_CULTURE.nusantara;
  const pick = rng ? rng.pick(pool) : pool[(s.nextArmyId + s.turn) % pool.length];
  return { name: generalName(s, faction, rng, cul), stars: 0, traits: [pick], rec: {} };
}

// Every trait a commander has: basic talent and signature of a historical figure, then born and earned traits.
export function generalTraits(g) {
  if (!g) return [];
  const out = [];
  const x = g.fig ? FIG[g.fig] : null;
  if (x?.gt && GEN_TRAITS[x.gt]) out.push(x.gt);
  if (x && FIG_SIGNATURE[x.id]) out.push(FIG_SIGNATURE[x.id]);
  for (const t of g.traits || []) if (GEN_TRAITS[t] && !out.includes(t)) out.push(t);
  return out;
}
export function generalFx(g) {
  const fx = {};
  for (const t of generalTraits(g)) addFx(fx, GEN_TRAITS[t].fx);
  return fx;
}
// Effects a side brings to battle: the realm's traits plus its commander's.
export function battleFx(faction, g) { return addFx(addFx({}, factionMods(faction)), generalFx(g)); }

// Campaign effects of commanders count for the whole realm while they lead an army.
const REALM_KEYS = ['tradeIncome', 'wibawa', 'gemIncome', 'order'];
export function commandFx(s, f) {
  const fx = {};
  for (const a of Object.values(s.armies)) if (a.faction === f && a.general) {
    const g = generalFx(a.general);
    for (const k of REALM_KEYS) if (g[k]) fx[k] = (fx[k] || 0) + g[k];
  }
  return fx;
}

// ---------- earned traits ----------
// Called after every battle for the commander of each side's main army.
// ctx: { won, siege (attacked walls), held (defended walls and won), forest, upset (beat a far larger force), pyrrhic }
export function recordBattle(g, ctx) {
  if (!g) return [];
  const r = (g.rec ||= {});
  const inc = k => { r[k] = (r[k] || 0) + 1; };
  if (ctx.won) inc('wins'); else inc('losses');
  if (ctx.won && ctx.siege) inc('sieges');
  if (ctx.won && ctx.held) inc('holds');
  if (ctx.won && ctx.forest) inc('forest');
  if (ctx.won && ctx.upset) inc('upsets');
  if (ctx.won && ctx.pyrrhic) inc('pyrrhic');
  if (ctx.won && r.losses) r.losses = Math.max(0, r.losses - 0.5);
  const gained = [];
  g.traits ||= [];
  for (const id in GEN_TRAITS) {
    const t = GEN_TRAITS[id];
    if (t.kind !== 'earned' || g.traits.includes(id)) continue;
    if (Object.entries(t.need).every(([k, n]) => (r[k] || 0) >= n)) { g.traits.push(id); gained.push(id); }
  }
  // a coward who wins three times sheds the name
  if (g.traits.includes('e_coward') && (r.wins || 0) >= (r.losses || 0) + 3) g.traits = g.traits.filter(t => t !== 'e_coward');
  return gained;
}
// Old saves: give procedural commanders a born trait.
export function upgradeGenerals(s) {
  for (const a of Object.values(s.armies)) {
    const g = a.general; if (!g) continue;
    g.rec ||= {};
    if (!g.fig && !(g.traits && g.traits.length)) {
      const pool = BORN_BY_CULTURE[FACTIONS[a.faction]?.culture] || BORN_BY_CULTURE.nusantara;
      g.traits = [pool[a.id.length % pool.length]];
    }
  }
}
