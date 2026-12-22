// Three classes of people per province: who can be recruited, how they grow, and where armies find replacements.
import { UNITS } from '../data/units.js';
import { FACTIONS } from '../data/factions.js';
import { CLASSES, CAP, GROW, POP_RULES as RULE } from '../data/population.js';
import { PROV_REGION } from '../data/regions.js';
import { UNITS_BY_REGION } from '../data/units.js';
import { PROV_IDS, NB, SEA } from './world.js';
import { provinceGrowth, siegeOf, provinceOrder } from './rules.js';

export const classOf = d => d.region ? 'lokal' : d.tier >= 3 ? 'elite' : 'rakyat';
// people behind a number of soldiers of this unit
export const heads = (d, men) => Math.round(men * (RULE.crew[d.cls] || 1));

export function popCap(s, pid, k) {
  const P = s.provinces[pid], C = CAP[k], F = FACTIONS[P.owner];
  if (k === 'lokal' && !UNITS_BY_REGION[PROV_REGION[pid]]?.length) return 0;
  let n = C.base + C.level * P.level; for (const b in C.bld) n += C.bld[b] * (P.buildings[b] || 0);
  if (s.factions[P.owner]?.capital === pid) n += C.capital;
  return Math.round(n * (F?.culture && F.culture !== P.culture ? C.foreign : 1));
}
export function initPop(s, share = RULE.start) {
  for (const pid of PROV_IDS) s.provinces[pid].pop ||= Object.fromEntries(CLASSES.map(k => [k, Math.round(popCap(s, pid, k) * share)]));
}
// Men of one class that come of age in a province this turn.
export function popGrowth(s, pid, k) {
  const P = s.provinces[pid], cap = popCap(s, pid, k); if (P.pop[k] > cap) return -Math.ceil((P.pop[k] - cap) * 0.1);
  if (siegeOf(s, pid)) return k === 'rakyat' ? -Math.round(P.pop[k] * RULE.hunger) : 0;
  const food = 0.7 + 0.15 * provinceGrowth(s, pid), calm = provinceOrder(s, pid).total < 0 ? 0.6 : 1;
  return Math.min(cap - P.pop[k], Math.max(1, Math.round(cap * GROW[k] * food * calm)));
}
export function growPop(s) {
  const add = PROV_IDS.map(pid => CLASSES.map(k => popGrowth(s, pid, k)));
  PROV_IDS.forEach((pid, i) => CLASSES.forEach((k, j) => { const p = s.provinces[pid].pop; p[k] = Math.max(0, p[k] + add[i][j]); }));
}
// Empty farms and workshops pay less: 0 when the province is full.
export function taxLoss(s, pid) { const P = s.provinces[pid], cap = popCap(s, pid, 'rakyat'); return cap ? RULE.tax * Math.max(0, 1 - P.pop.rakyat / cap - (1 - RULE.start)) : 0; }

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
