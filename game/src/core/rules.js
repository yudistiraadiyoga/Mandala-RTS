// Campaign rules: economy, public order, Mandala rings, resources, recruitment.
import { PROV, PROV_IDS, NB, SEA, pairKey } from './world.js';
import { FACTIONS, CULTURES, RELIGIONS, fmod, factionMods } from '../data/factions.js';
import { generalFx, commandFx } from './generals.js';
import { UNITS, UNITS_BY_CULTURE, GENERAL_UNIT } from '../data/units.js';
import { BUILDINGS, TECHS, RESOURCES, TERRAIN } from '../data/buildings.js';
import { GARRISON, SIEGE, WALL_GAIN, fortOf } from '../data/siege.js';
import { FLEET, ROWERS } from '../data/naval.js';
import { clamp } from './util.js';
import { seasonOf } from './state.js';
import { realmCount, rulerOf, courtOf, figOfArmy } from './figures.js';
import { PROV_REGION, PORT_BONUS, REGIONS, regionName } from '../data/regions.js';
import { UNITS_BY_REGION } from '../data/units.js';
import { popFor, heads, taxLoss, classOf } from './population.js';
import { POP } from '../data/population.js';
import { agentMoney } from './agents.js';
import { T, L, REFS } from '../i18n/index.js';
import { inCity, idleNode, portClosed, raidedNodes } from './geo.js';
import { NODES, RAID } from '../data/geo.js';

// ---------- caches (invalidated when s.rev or s.turn changes) ----------
let cacheKey = null, cache = {};
function C(s) {
  const k = s.turn + ':' + s.rev;
  if (k !== cacheKey) { cacheKey = k; cache = {}; }
  return cache;
}
export function touch(s) { s.rev++; }
// Any value worked out from the state, kept until the state changes.
export function cached(s, k, make) { const c = C(s); return (c[k] ??= make()); }

export function ownedProvinces(s, f) {
  const c = C(s); const k = 'own:' + f;
  if (!c[k]) c[k] = PROV_IDS.filter(p => s.provinces[p].owner === f);
  return c[k];
}
export const armyCulture = a => a.culture || FACTIONS[a.faction]?.culture || 'nusantara';
export function factionArmies(s, f) { return Object.values(s.armies).filter(a => a.faction === f); }
export function armiesIn(s, pid) { return Object.values(s.armies).filter(a => a.prov === pid); }

// ---------- diplomatic status helpers ----------
export const atWar = (s, a, b) => a !== b && (a === 'rebels' || b === 'rebels' || !!s.wars[pairKey(a, b)]);
export const allied = (s, a, b) => !!s.alliances[pairKey(a, b)];
export const inLaws = (s, a, b) => s.marriages[pairKey(a, b)] || null; // see MARRY in data/diplomacy.js
export const claimOn = (s, f, of) => (s.claims[f + '>' + of] ?? -1) > s.turn;
export const trading = (s, a, b) => !!s.trade[pairKey(a, b)];
export const overlordOf = (s, f) => s.vassals[f] || null;
export const vassalsOf = (s, f) => Object.keys(s.vassals).filter(v => s.vassals[v] === f && s.factions[v]?.alive);
export function friendly(s, a, b) { // may enter each other's land
  return a === b || allied(s, a, b) || s.vassals[a] === b || s.vassals[b] === a;
}
// Armies may cross this land in peace: allies, vassals, overlords, and whoever was granted military access.
export const canPass = (s, a, b) => friendly(s, a, b) || !!s.access?.[b + '>' + a];
export function warsOf(s, f) {
  const out = [];
  for (const k in s.wars) { const [a, b] = k.split('|'); if (a === f) out.push(b); else if (b === f) out.push(a); }
  return out.filter(x => s.factions[x]?.alive);
}
export function tradePartners(s, f) {
  const out = [];
  for (const k in s.trade) { const [a, b] = k.split('|'); if (a === f) out.push(b); else if (b === f) out.push(a); }
  return out.filter(x => s.factions[x]?.alive);
}
export function neighborsOf(s, f) {
  const c = C(s); const k = 'nbf:' + f;
  if (c[k]) return c[k];
  const set = new Set();
  for (const p of ownedProvinces(s, f)) for (const n of [...NB[p], ...SEA[p]]) { const o = s.provinces[n].owner; if (o && o !== f) set.add(o); }
  return (c[k] = [...set]);
}
export const hasTech = (s, f, t) => s.factions[f].techs.includes(t);

// ---------- resources ----------
export function factionResources(s, f) {
  const c = C(s); const k = 'res:' + f;
  if (c[k]) return c[k];
  const set = new Set();
  const add = fid => { for (const p of ownedProvinces(s, fid)) if (PROV[p].res) set.add(PROV[p].res); };
  add(f); for (const t of tradePartners(s, f)) add(t);
  for (const d of s.resDeals || []) if (d.to === f) set.add(d.res);
  return (c[k] = set);
}

export function ownRes(s, f) { const out = new Set(); for (const p of ownedProvinces(s, f)) if (PROV[p].res) out.add(PROV[p].res); return out; }

// ---------- Mandala ----------
const FROM = {}; // jarak dari tiap ibu kota: petanya tidak berubah, jadi cukup dihitung sekali
export function mandalaDistances(s, f) {
  const cap = s.factions[f].capital; if (!cap) return {};
  if (FROM[cap]) return FROM[cap];
  const d = {};
  // Dijkstra with land cost 1, sea cost 2
  d[cap] = 0; const q = [[0, cap]];
  while (q.length) {
    q.sort((a, b) => a[0] - b[0]);
    const [dd, p] = q.shift(); if (dd > d[p]) continue;
    for (const n of NB[p]) if (d[n] === undefined || dd + 1 < d[n]) { d[n] = dd + 1; q.push([dd + 1, n]); }
    for (const n of SEA[p]) if (d[n] === undefined || dd + 2 < d[n]) { d[n] = dd + 2; q.push([dd + 2, n]); }
  }
  return (FROM[cap] = d);
}
export const RING_NAMES = [T("Inti"), T("Tengah"), T("Luar")];
export function mandalaRing(s, f, pid) {
  const d = mandalaDistances(s, f)[pid] ?? 99;
  const bonus = hasTech(s, f, 'administrasi') ? 1 : 0;
  if (d <= 2 + bonus) return 0;
  if (d <= 5 + bonus) return 1;
  return 2;
}
export function corruption(s, f, pid) {
  let c = [0, 0.12, 0.32][mandalaRing(s, f, pid)];
  c += fmod(f, 'corruption');
  if (hasTech(s, f, 'birokrasi')) c *= 0.5;
  return c;
}

// Realm effects: the faction's traits plus campaign effects of its commanders.
export function realmMod(s, f, k) {
  const c = C(s); const key = 'cfx:' + f;
  const cf = c[key] || (c[key] = commandFx(s, f));
  return fmod(f, k) + (cf[k] || 0);
}
export { factionMods, fmod };

// ---------- public order ----------
export function provinceOrder(s, pid) {
  const P = s.provinces[pid]; const f = P.owner; const F = FACTIONS[f] || {}; const parts = [];
  const add = (t, v) => { if (v) parts.push([T(t), v]); };
  add('Dasar', 2);
  const b = P.buildings;
  add(BUILDINGS.pemerintahan.name, b.pemerintahan || 0);
  if (b.ibadah && !idleNode(s, pid, 'ibadah')) add(BUILDINGS.ibadah.name, BUILDINGS.ibadah.order[b.ibadah - 1]);
  if (cached(s, 'guarded', () => new Set(Object.values(s.armies).map(a => a.faction + '|' + a.prov))).has(f + '|' + pid)) add('Pasukan berjaga', 2);
  if (F.culture) add(P.culture === F.culture ? T("Budaya sama") : T("Budaya berbeda"), P.culture === F.culture ? 2 : -3);
  if (F.religion) add(P.religion === F.religion ? T("Kepercayaan sama") : T("Kepercayaan berbeda"), P.religion === F.religion ? 1 : -2);
  const tax = s.factions[f]?.tax;
  add('Pajak', tax === 'rendah' ? 2 : tax === 'tinggi' ? -3 : 0);
  if (f !== 'rebels') add(T("Lingkar Mandala ") + RING_NAMES[mandalaRing(s, f, pid)], [1, 0, -3][mandalaRing(s, f, pid)]);
  if (P.recent > 0) add('Baru ditaklukkan', -P.recent);
  add('Bangunan luar kota dijarah', RAID.order * raidedNodes(s, pid));
  if (hasTech(s, f, 'hukum')) add('Kitab Hukum', 2);
  const w = s.factions[f]?.wibawa ?? 40;
  if (w >= 70) add('Wibawa tinggi', 1); else if (w < 20) add('Wibawa rendah', -1);
  for (const m of P.orderMods) add(m.text, m.v);
  if (P.level >= 4) add('Kota besar', -1);
  if (f !== 'rebels') add(FACTIONS[f]?.traits ? L(FACTIONS[f].traits.name) : 'Ciri kerajaan', realmMod(s, f, 'order'));
  const gv = f !== 'rebels' && governorFx(s, pid); if (gv) add(T('Gubernur {0}', gv.who.name), gv.fx.govOrder || 0);
  for (const x of [rulerOf(s, f), ...courtOf(s, f)]) if (x && (x.rt === 'order' || x.rt === 'tyrant')) add(x.name, x.rt === 'order' ? 1 : -1);
  const total = clamp(parts.reduce((t, p) => t + p[1], 0), -10, 10);
  return { total, parts };
}

// The governor of a province's region, with the effects of his traits (core/politics.js).
export function governorFx(s, pid) { const who = s.factions[s.provinces[pid].owner]?.governors?.[PROV_REGION[pid]]; return who ? { who, fx: generalFx(who) } : null; }

// ---------- income ----------
export function provinceIncome(s, pid) {
  const P = s.provinces[pid]; const S = PROV[pid]; const f = P.owner; const parts = [];
  const TX = TERRAIN[S.terrain];
  let base = (30 + 36 * P.level) * TX.income;
  if (S.terrain === 'sawah') base *= 1 + fmod(f, 'sawahIncome');
  parts.push([T("Pajak penduduk"), base]);
  if (S.res && !(NODES.tambang.mineral.includes(S.res) && idleNode(s, pid, 'tambang'))) parts.push([RESOURCES[S.res].name, RESOURCES[S.res].value * (1 + fmod(f, 'resIncome') + (S.res === 'emas' || S.res === 'berlian' ? realmMod(s, f, 'gemIncome') : 0))]);
  const b = P.buildings;
  if (b.pasar && !idleNode(s, pid, 'dagang')) parts.push([T("Pasar"), BUILDINGS.pasar.income[b.pasar - 1]]);
  if (b.pertanian && !idleNode(s, pid, 'sawah')) parts.push([T("Sawah & Ladang"), BUILDINGS.pertanian.income[b.pertanian - 1] * (hasTech(s, f, 'irigasi') ? 1.25 : 1)]);
  const sg = siegeOf(s, pid);
  if (b.pelabuhan && !blockaded(s, pid) && !idleNode(s, pid, 'pelabuhan')) {
    let v = BUILDINGS.pelabuhan.income[b.pelabuhan - 1];
    if (hasTech(s, f, 'galangan')) v *= 1.25;
    v *= 1 + fmod(f, 'portIncome');
    v *= 1 + (PORT_BONUS[pid] || 0);
    parts.push([T("Pelabuhan"), v]);
  }
  let gross = parts.reduce((t, p) => t + p[1], 0);
  const mods = [];
  mods.push([T("Pemerintahan"), 0.1 * (b.pemerintahan || 0)]);
  if (fmod(f, 'income')) mods.push([T("Ciri kerajaan"), fmod(f, 'income')]);
  const tax = s.factions[f]?.tax;
  mods.push([T({ rendah: 'Pajak rendah', tinggi: 'Pajak tinggi' }[tax] || 'Pajak normal'), tax === 'rendah' ? -0.25 : tax === 'tinggi' ? 0.3 : 0]);
  const ord = provinceOrder(s, pid).total;
  if (ord < 0) mods.push([T("Ketertiban rendah"), Math.max(-0.5, ord * 0.06)]);
  const gv = governorFx(s, pid); if (gv?.fx.govIncome) mods.push([T('Gubernur {0}', gv.who.name), gv.fx.govIncome]);
  const empty = taxLoss(s, pid); if (empty > 0.005) mods.push([T("Rakyat berkurang"), -empty]);
  if (sg) mods.push([T("Kota dikepung"), SIEGE.income]);
  if (f !== 'rebels') mods.push([T("Korupsi"), -corruption(s, f, pid)]);
  const mult = Math.max(0.2, 1 + mods.reduce((t, m) => t + m[1], 0));
  return { total: gross * mult, gross, parts, mods, mult };
}

// army: the army the unit serves in; its commander may lower the pay (upkeep effect).
export function unitUpkeep(s, f, u, army = null) {
  const d = UNITS[u.t]; if (!d) return 0;
  let k = 0.55;
  if (d.mount === 'horse') k *= 1 + fmod(f, 'horseUpkeep');
  k *= 1 + fmod(f, 'upkeep') + (army?.general ? generalFx(army.general).upkeep || 0 : 0);
  return d.upk * k * (0.5 + 0.5 * u.men / d.men);
}
// Gold per turn for the ships that carry an army at sea. A seaborne realm sails its own.
export const shipHire = (f, army) => !army.sea || FACTIONS[f]?.seaborne ? 0 : army.units.reduce((t, u) => t + (UNITS[u.t] ? FLEET.hire[ROWERS.includes(UNITS[u.t].cls) ? 1 : 0] : 0), 0);
export function factionIncome(s, f) {
  const c = C(s); const k = 'inc:' + f;
  if (c[k]) return c[k];
  let prov = 0;
  for (const p of ownedProvinces(s, f)) prov += provinceIncome(s, p).total;
  let trade = 0;
  for (const t of tradePartners(s, f)) {
    let v = 30 + 0.12 * tradeValue(s, t);
    if (hasTech(s, f, 'jalurrempah')) v *= 1.5;
    v *= 1 + realmMod(s, f, 'tradeIncome');
    trade += v;
  }
  let tribute = 0;
  for (const v of vassalsOf(s, f)) tribute += 0.25 * (1 + fmod(f, 'vassalTax')) * Math.max(0, grossOf(s, v));
  tribute += fmod(f, 'tribute') * Object.keys(s.tributeMing).filter(x => s.factions[x]?.alive).length;
  let upkeep = 0, ships = 0;
  for (const a of factionArmies(s, f)) { ships += shipHire(f, a); for (const u of a.units) upkeep += unitUpkeep(s, f, u, a); }
  const ov = overlordOf(s, f);
  const paid = ov ? 0.25 * Math.max(0, prov) : 0;
  const diffMult = s.factions[f].isPlayer ? 1 : ({ mudah: 0.9, normal: 1, sulit: 1.2, maharaja: 1.4 }[s.difficulty] || 1);
  prov *= 1 + 0.1 * realmCount(s, f, 'income');
  let deals = 0; for (const p of s.payments || []) deals += p.to === f ? p.n : p.from === f ? -p.n : 0; // gold per turn agreed in deals
  const ag = agentMoney(s, f);
  const net = (prov + trade + tribute + ag.earn) * diffMult - upkeep - ships - paid + deals - ag.pay;
  return (c[k] = { prov, trade, tribute, upkeep, ships, paid, deals, merchants: ag.earn, agents: ag.pay, net, diffMult });
}
function grossOf(s, f) { let v = 0; for (const p of ownedProvinces(s, f)) v += provinceIncome(s, p).total; return v; }
export function tradeValue(s, f) {
  let v = 0; for (const p of ownedProvinces(s, f)) { const r = PROV[p].res; if (r) v += RESOURCES[r].value; if (s.provinces[p].buildings.pelabuhan) v += 20 * s.provinces[p].buildings.pelabuhan; }
  return v;
}

// ---------- growth ----------
export function provinceGrowth(s, pid) {
  const P = s.provinces[pid]; const S = PROV[pid];
  let g = 1 + TERRAIN[S.terrain].growth;
  if (P.buildings.pertanian && !idleNode(s, pid, 'sawah')) g += BUILDINGS.pertanian.growth[P.buildings.pertanian - 1];
  if (hasTech(s, P.owner, 'irigasi')) g += 1;
  if (provinceOrder(s, pid).total < 0) g -= 1;
  g += fmod(P.owner, 'growth') + (governorFx(s, pid)?.fx.govGrowth || 0);
  return Math.max(0, g);
}
export const growthNeeded = lvl => 10 * lvl * (lvl + 1);

// ---------- buildings ----------
export function buildingName(type, pid, s) {
  const P = s.provinces[pid]; const F = FACTIONS[P.owner];
  if (type === 'pemerintahan' && F?.culture) return CULTURES[F.culture].gov;
  if (type === 'ibadah' && P.religion) return RELIGIONS[P.religion].temple;
  return BUILDINGS[type].name;
}
// A language-independent reference to a building's name, for log messages.
export function buildingRef(type, pid, s) {
  const P = s.provinces[pid];
  return { bld: type, gov: FACTIONS[P.owner]?.culture || null, rel: P.religion || null };
}
REFS.bld = v => v.bld === 'pemerintahan' && v.gov ? CULTURES[v.gov].gov : v.bld === 'ibadah' && v.rel ? RELIGIONS[v.rel].temple : (BUILDINGS[v.bld]?.name || '');
REFS.unit = v => UNITS[v.unit]?.name || '';
export function buildSlots(s, pid) { return Math.round(2 + 1.5 * s.provinces[pid].level); }
export const slotUsed = P => Object.keys(P.buildings).filter(k => k !== 'pemerintahan' && k !== 'tembok' && k !== 'jalan' && P.buildings[k] > 0).length;
export function buildOptions(s, pid) {
  const P = s.provinces[pid]; const f = P.owner; const out = [];
  const used = slotUsed(P);
  for (const type in BUILDINGS) {
    const B = BUILDINGS[type]; const cur = P.buildings[type] || 0; const next = cur + 1;
    if (next > B.max) continue;
    let ok = true, reason = '';
    if (B.coastal && !PROV[pid].coastal || B.geo && !s.geo) continue;
    if (P.build) { ok = false; reason = T("Sedang membangun"); }
    else if (siegeOf(s, pid)) { ok = false; reason = T("Kota sedang dikepung"); }
    else if (type === 'pemerintahan' && next > Math.min(3, P.level)) { ok = false; reason = T("Butuh penduduk tingkat {0}", next); }
    else if (type !== 'pemerintahan' && next > (P.buildings.pemerintahan || 1)) { ok = false; reason = T("Butuh {0} tingkat {1}", buildingName('pemerintahan', pid, s), next); }
    else if (type !== 'pemerintahan' && type !== 'tembok' && type !== 'jalan' && cur === 0 && used >= buildSlots(s, pid)) { ok = false; reason = T("Slot bangunan penuh"); }
    else if (B.techFor && B.techFor[next - 1] && !hasTech(s, f, B.techFor[next - 1])) { ok = false; reason = T("Butuh teknologi ") + TECHS[B.techFor[next - 1]].name; }
    const cost = Math.round(B.cost[next - 1] * (1 + fmod(f, 'buildCost')));
    if (ok && s.factions[f].gold < cost) { ok = false; reason = T("Emas tidak cukup"); }
    out.push({ type, level: next, cost, turns: B.turns[next - 1], ok, reason, name: buildingName(type, pid, s) });
  }
  return out;
}
export function startBuilding(s, pid, type) {
  const opt = buildOptions(s, pid).find(o => o.type === type);
  if (!opt || !opt.ok) return false;
  const P = s.provinces[pid];
  s.factions[P.owner].gold -= opt.cost;
  P.build = { type, level: opt.level, turns: opt.turns, cost: opt.cost };
  touch(s); return true;
}
export function cancelBuilding(s, pid) {
  const P = s.provinces[pid]; if (!P.build) return;
  s.factions[P.owner].gold += Math.round(P.build.cost * 0.75); P.build = null; touch(s);
}

// ---------- recruitment ----------
export function unitCost(s, f, d) {
  let c = d.cost * (1 + fmod(f, 'unitCost'));
  if (d.tier <= 2) c *= 1 + fmod(f, 'levyCost');
  if (d.mercenary) c *= 1 + fmod(f, 'mercCost');
  if (d.cls === 'art' || d.cls === 'rocket') c *= 1 + fmod(f, 'artCost');
  return Math.round(c);
}
export function recruitOptions(s, pid) {
  const P = s.provinces[pid]; const f = P.owner; const F = FACTIONS[f];
  const core = UNITS_BY_CULTURE[F.culture] || [];
  const reg = PROV_REGION[pid]; const regional = UNITS_BY_REGION[reg] || [];
  const res = factionResources(s, f);
  // locals of another culture only serve a ruler who keeps the peace
  const loyal = P.culture === F.culture || provinceOrder(s, pid).total >= 0;
  const opt = (d, isReg) => {
    let ok = true, reason = '';
    const [bt, bl] = d.req;
    if ((P.buildings[bt] || 0) < bl) { ok = false; reason = T('Butuh {0} tingkat {1}', BUILDINGS[bt].name, bl); }
    else if (d.tech && !hasTech(s, f, d.tech) && !(d.traitFree && fmod(f, d.traitFree))) { ok = false; reason = T('Butuh teknologi {0}', TECHS[d.tech].name); }
    else if (!isReg) {
      const need = (d.res || []).filter(r => !(r === 'sendawa' && d.noSendawa));
      const miss = need.filter(r => !res.has(r));
      if (miss.length) { ok = false; reason = T('Butuh sumber daya {0}', miss.map(r => RESOURCES[r].name).join(', ')); }
    }
    if (ok && isReg && !loyal) { ok = false; reason = T('Penduduk belum mau mengabdi: ketertiban harus 0 atau lebih'); }
    if (ok && siegeOf(s, pid)) { ok = false; reason = T('Kota sedang dikepung'); }
    const cost = unitCost(s, f, d), need = heads(d, d.men);
    if (ok && popFor(s, pid, d) < need) { ok = false; reason = T('{0} tidak cukup: butuh {1}, ada {2}', L(POP[classOf(d)].name), need, popFor(s, pid, d)); }
    if (ok && s.factions[f].gold < cost) { ok = false; reason = T('Emas tidak cukup'); }
    return { d, ok, reason, cost, heads: need, regional: isReg };
  };
  return [...core.map(d => opt(d, false)), ...regional.map(d => opt(d, true))];
}
export function provinceRegion(pid) { return PROV_REGION[pid]; }
export { regionName, REGIONS, UNITS_BY_REGION };
export const MAX_UNITS = 20;
// Army limit: 2, +1 per 4 provinces, +1 per 3,500 gold of gross income (at most +4) — a rich realm can field more.
export function maxArmies(s, f) {
  const inc = factionIncome(s, f);
  return 2 + Math.floor(ownedProvinces(s, f).length / 4) + Math.min(4, Math.floor(Math.max(0, inc.prov + inc.trade + inc.tribute) / 3500));
}

// ---------- sieges ----------
// The siege of a province while it still stands: the besieger has an army there and is at war with the owner.
export function siegeOf(s, pid) {
  const sg = s.sieges?.[pid]; if (!sg) return null;
  const o = s.provinces[pid].owner; if (o === sg.by || !atWar(s, o, sg.by)) return null;
  for (const id in s.armies) if (s.armies[id].faction === sg.by && inCity(s, s.armies[id], pid)) return sg;
  return null;
}
// A harbour is closed by an enemy fleet off the coast, or when the besieger has an equal one within a sea lane or a great fleet.
export function blockaded(s, pid) {
  const sg = siegeOf(s, pid), port = s.provinces[pid].buildings.pelabuhan || 0; if (!port) return false; if (portClosed(s, pid)) return true; if (!sg) return false;
  return hasTech(s, sg.by, 'armada') || SEA[pid].some(n => (s.provinces[n].owner === sg.by || friendly(s, sg.by, s.provinces[n].owner)) && (s.provinces[n].buildings.pelabuhan || 0) >= port);
}

// ---------- garrison ----------
export function garrisonUnits(s, pid) {
  const P = s.provinces[pid]; const F = FACTIONS[P.owner];
  if (!F || !F.culture) return [];
  const roster = UNITS_BY_CULTURE[F.culture];
  const spear = roster.find(u => u.cls === 'spear' && u.tier === 1) || roster[0];
  const spear2 = roster.find(u => u.cls === 'spear' && u.tier === 2) || spear;
  const arch = roster.find(u => (u.cls === 'archer' || u.cls === 'xbow') && u.tier <= 2) || spear;
  const n = Math.round((GARRISON.base + GARRISON.gov * (P.buildings.pemerintahan || 0) + GARRISON.wall * (P.buildings.tembok || 0) + (s.factions[P.owner].capital === pid ? GARRISON.capital : 0)) * (1 + fmod(P.owner, 'garrison')));
  const out = [];
  for (let i = 0; i < n; i++) {
    const d = i % 3 === 1 ? arch : (i >= 3 && i % 3 === 0 ? spear2 : spear);
    out.push({ t: d.id, men: Math.max(1, Math.round(d.men * (1 - P.garrisonDmg))), xp: 0, garrison: true });
  }
  return out.filter(u => u.men >= d0(u) * 0.1);
}
const d0 = u => UNITS[u.t].men;

// ---------- strength estimates ----------
export function unitPower(u) {
  const d = UNITS[u.t]; if (!d) return 0;
  const rating = d.general ? 900 : (d.cost + 150) * (d.worth || 1);
  return rating * (u.men / d.men) * (1 + 0.1 * (u.xp || 0));
}
export function armyPower(a) { return a.units.reduce((t, u) => t + unitPower(u), 0) * (1 + 0.06 * (a.general?.stars || 0)) + 300; }
// What walls multiply the defenders' power by. sound: how much of them still counts (core/siege.js wallWorth); hp: bonus to wall strength.
export const wallPower = (level, culture, sound = 1, hp = 0) => 1 + WALL_GAIN[Math.min(3, level)] * fortOf(culture).worth * sound * (1 + hp);
export function garrisonPower(s, pid, sound = 1) { const P = s.provinces[pid]; return garrisonUnits(s, pid).reduce((t, u) => t + unitPower(u), 0) * wallPower(P.buildings.tembok || 0, FACTIONS[P.owner]?.culture, sound, fmod(P.owner, 'wallHp')) * (1 + 0.01 * fmod(P.owner, 'defendMor')); }
export function factionPower(s, f) {
  const c = C(s); const k = 'pow:' + f;
  if (c[k] !== undefined) return c[k];
  let p = 0; for (const a of factionArmies(s, f)) p += armyPower(a);
  for (const pid of ownedProvinces(s, f)) p += garrisonPower(s, pid) * 0.35;
  return (c[k] = p);
}

// ---------- research ----------
export function researchRate(s, f) {
  let r = 1.5; for (const p of ownedProvinces(s, f)) r += 0.3 * (s.provinces[p].buildings.pemerintahan || 0) + (s.provinces[p].buildings.ibadah === 3 ? 0.4 : 0);
  r = Math.min(r, 18);
  r *= 1 + fmod(f, 'research');
  r *= 1 + 0.25 * realmCount(s, f, 'research');
  return Math.round(r * 10) / 10;
}
export function techCost(s, f, t) {
  let c = TECHS[t].cost * 3.5;
  const others = new Set([...neighborsOf(s, f), ...tradePartners(s, f)]);
  if ([...others].some(o => s.factions[o]?.techs.includes(t))) c *= 0.7;
  return Math.round(c);
}
export function techAvailable(s, f, t) {
  const T = TECHS[t]; const fs = s.factions[f];
  return !fs.techs.includes(t) && T.req.every(r => fs.techs.includes(r));
}
export function eraOf(s, f) {
  const fs = s.factions[f];
  if (fs.techs.includes('meriam') || fs.techs.length >= 9) return 3;
  if (fs.techs.includes('mesiu')) return 2;
  return 1;
}
export const ERA_NAMES = ['', T("Era Kerajaan"), T("Era Mesiu"), T("Era Kekaisaran")];

// ---------- sea range ----------
export function seaRange(s, f, fromPid, army = null) {
  let r = 2 + realmCount(s, f, 'navy') + fmod(f, 'seaRange');
  if (army?.general) r += generalFx(army.general).seaRange || 0;
  if (hasTech(s, f, 'navigasi')) r += 1;
  const P = s.provinces[fromPid];
  if (P && P.owner === f && (P.buildings.pelabuhan || 0) >= 2) r += 1;
  return r;
}
export function monsoonBonus(s, fromPid, toPid) {
  // Musim Barat: westerly winds push ships east; Musim Timur: easterlies push west
  const east = PROV[toPid].ax > PROV[fromPid].ax;
  return (seasonOf(s.turn) === 'barat') === east;
}
export { GENERAL_UNIT };
