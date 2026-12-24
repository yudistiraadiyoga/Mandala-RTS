// Three classes of people per province: who can be recruited, how they grow, and where armies find replacements.
import { UNITS } from '../data/units.js';
import { FACTIONS } from '../data/factions.js';
import { CLASSES, CAP, POP_RULES as RULE } from '../data/population.js';
import { PROV_REGION } from '../data/regions.js';
import { UNITS_BY_REGION } from '../data/units.js';
import { PROV_IDS, NB, SEA } from './world.js';
import { N } from './formulas.js';
import { provinceGrowth, siegeOf, provinceOrder } from './rules.js';

export const classOf = d => d.region ? 'lokal' : d.tier >= 3 ? 'elite' : 'rakyat';
// people behind a number of soldiers of this unit
export const heads = (d, men) => Math.round(men * (RULE.crew[d.cls] || 1));

export function popCap(s, pid, k) {
  const P = s.provinces[pid], F = FACTIONS[P.owner]; let built = 0;
  if (k === 'lokal' && !UNITS_BY_REGION[PROV_REGION[pid]]?.length) return 0;
  for (const b in CAP[k].bld) built += CAP[k].bld[b] * (P.buildings[b] || 0);
  return N.popCap(CLASSES.indexOf(k), P.level, built, s.factions[P.owner]?.capital === pid, !!F?.culture && F.culture !== P.culture);
}
export function initPop(s, share = RULE.start) {
  for (const pid of PROV_IDS) s.provinces[pid].pop ||= Object.fromEntries(CLASSES.map(k => [k, Math.round(popCap(s, pid, k) * share)]));
}
// Men of one class that come of age in a province this turn.
export function popGrowth(s, pid, k) {
  const P = s.provinces[pid], cap = popCap(s, pid, k), shut = !!siegeOf(s, pid), open = !shut && P.pop[k] <= cap;
  return N.popGrowth(CLASSES.indexOf(k), P.pop[k], cap, open ? provinceGrowth(s, pid) : 0, open && provinceOrder(s, pid).total < 0, shut);
}
export function growPop(s) {
  const add = PROV_IDS.map(pid => CLASSES.map(k => popGrowth(s, pid, k)));
  PROV_IDS.forEach((pid, i) => CLASSES.forEach((k, j) => { const p = s.provinces[pid].pop; p[k] = Math.max(0, p[k] + add[i][j]); }));
}
// Empty farms and workshops pay less: 0 when the province is full.
export function taxLoss(s, pid) { return N.taxLoss(s.provinces[pid].pop.rakyat, popCap(s, pid, 'rakyat')); }

export const popFor = (s, pid, d) => s.provinces[pid].pop[classOf(d)];
export function levy(s, pid, d, men) { const p = s.provinces[pid].pop, k = classOf(d); p[k] = Math.max(0, p[k] - heads(d, men)); }
export function sendHome(s, pid, d, men, f) {
  const P = s.provinces[pid], k = classOf(d); if (P.owner !== f || (k === 'lokal' && PROV_REGION[pid] !== d.region)) return;
  P.pop[k] += Math.round(heads(d, men) * RULE.disband);
}
// Provinces that send replacements to an army: where it stands, its own neighbours, then the capital. Locals only come from their region.
export function sources(s, f, pid, d) {
  if (d.region) return PROV_IDS.filter(p => s.provinces[p].owner === f && PROV_REGION[p] === d.region && !siegeOf(s, p));
  const out = new Set([pid, ...NB[pid], ...SEA[pid], s.factions[f]?.capital]);
  return [...out].filter(p => p && s.provinces[p].owner === f && !siegeOf(s, p));
}
// Takes up to n soldiers for a unit out of the population; returns how many came.
export function refill(s, f, pid, unit, n) {
  const d = UNITS[unit.t], k = classOf(d), per = RULE.crew[d.cls] || 1; let left = n;
  for (const p of sources(s, f, pid, d)) {
    if (left <= 0) break; const pop = s.provinces[p].pop, near = p === pid;
    const take = Math.min(near ? left : Math.ceil(left * RULE.far), Math.floor(pop[k] / per)); pop[k] -= take * per; left -= take;
  }
  return n - left;
}
export function realmPop(s, f) { const t = { elite: 0, rakyat: 0, lokal: 0 }, c = { ...t }; for (const p of PROV_IDS) if (s.provinces[p].owner === f) for (const k of CLASSES) { t[k] += s.provinces[p].pop[k]; c[k] += popCap(s, p, k); } return { have: t, cap: c }; }
