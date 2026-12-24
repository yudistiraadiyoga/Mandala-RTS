// Agents on the campaign map: spies, envoys, religious teachers and merchants. State: s.agents[id] =
// { id, faction, kind, name, prov, skill, xp, moves, acted }, s.cool['act:province:faction'] = turn when that act works again.
// An agent walks through any land, does one thing per turn, and never fights. Numbers: data/agents.js.
import { PROV, PROV_IDS, NB, SEA } from './world.js';
import { FACTIONS, RELIGIONS } from '../data/factions.js';
import { RESOURCES, BUILDINGS, TECHS } from '../data/buildings.js';
import { FIG } from '../data/figures.js';
import { AGENTS, KINDS, ACTIONS, AGENT_RULES as A, AGENT_NAMES, TEACHER_NAMES } from '../data/agents.js';
import { PROV_REGION } from '../data/regions.js';
import * as R from './rules.js';
import * as D from './diplomacy.js';
import { addMem } from './state.js';
import { newGeneral } from './generals.js';
import { figureFalls } from './figures.js';
import { clamp, makeRng, hashStr } from './util.js';
import { T, L, M as Msg, REFS } from '../i18n/index.js';
import * as G from './geo.js';
import { hooks } from './military.js';

REFS.agent = v => L(AGENTS[v.agent].name);
REFS.act = v => L(ACTIONS[v.act].name);
REFS.faith = v => RELIGIONS[v.faith]?.name || '';

export const bldName = b => BUILDINGS[b].name, techName = t => TECHS[t].name;
export const agentsOf = (s, f, kind) => Object.values(s.agents || {}).filter(a => a.faction === f && (!kind || a.kind === kind));
export const agentsIn = (s, pid) => Object.values(s.agents || {}).filter(a => a.prov === pid);
// How many agents of a kind a realm may keep.
export function quota(s, f, kind) {
  const q = AGENTS[kind].quota; let n = 0; for (const p of R.ownedProvinces(s, f)) for (const b of q.bld) n += s.provinces[p].buildings[b] || 0;
  return Math.min(q.max, q.base + Math.floor(n / q.per) + q.tech.filter(t => R.hasTech(s, f, t)).length);
}
export function hireInfo(s, f, kind) {
  const have = agentsOf(s, f, kind).length, max = quota(s, f, kind), cost = AGENTS[kind].cost;
  return { have, max, cost, reason: !max ? T('Butuh {0} {1} tingkat', AGENTS[kind].quota.bld.map(b => bldName(b)).join(' / '), AGENTS[kind].quota.per) : have >= max ? T('Kuota penuh: {0} dari {1}', have, max) : s.factions[f].gold < cost ? T('Emas tidak cukup') : !s.factions[f].capital ? T('Tidak ada ibu kota') : '' };
}
export function hire(s, f, kind, prov = s.factions[f].capital) {
  const i = hireInfo(s, f, kind); if (i.reason || s.provinces[prov]?.owner !== f) return null;
  s.factions[f].gold -= i.cost;
  const id = 'g' + (s.nextAgentId++), rng = makeRng(s.seed + s.turn * 37 + hashStr(id + f)), list = (kind === 'pemuka' && TEACHER_NAMES[FACTIONS[f].religion]) || AGENT_NAMES[FACTIONS[f].culture] || AGENT_NAMES.nusantara, used = new Set(agentsOf(s, f).map(a => a.name)), free = list.filter(n => !used.has(n));
  s.agents[id] = { id, faction: f, kind, name: rng.pick(free.length ? free : list), prov, skill: 1, xp: 0, moves: 0, acted: s.turn };
  if (s.geo) G.settle(s, s.agents[id], prov);
  R.touch(s); return s.agents[id];
}
export function dismissAgent(s, id) { delete s.agents[id]; R.touch(s); }

// ---------- movement ----------
// Provinces an agent can walk to this turn: { pid: steps }.
export function walk(s, a, limit = a.moves) {
  const out = { [a.prov]: 0 }; let edge = [a.prov];
  for (let i = 1; i <= limit; i++) { const next = []; for (const p of edge) for (const n of [...NB[p], ...SEA[p]]) if (out[n] === undefined) { out[n] = i; next.push(n); } edge = next; }
  return out;
}
export function moveAgent(s, a, pid) { const d = walk(s, a)[pid]; if (!d) return false; a.moves -= d; if (s.geo) { const from = [a.x, a.y]; G.settle(s, a, pid); hooks.move?.(a, null, pid, [from, [a.x, a.y]]); } a.prov = pid; R.touch(s); return true; }
// Peta kontinu: agen berjalan ke titik mana pun yang terjangkau.
export function moveAgentTo(s, a, x, y) { const go = G.advance(s, a, { x, y }, true); if (go.error) return false; if (go.path.length > 1) hooks.move?.(a, go.from, a.prov, go.path); R.touch(s); return true; }
// The first province on the way to a goal that can be reached now.
function toward(s, a, goal) {
  const near = walk(s, a); if (near[goal] !== undefined) return goal;
  const far = { [goal]: 0 }, q = [goal]; for (let i = 0; i < q.length; i++) { const p = q[i]; if (far[p] > A.reach) break; for (const n of [...NB[p], ...SEA[p]]) if (far[n] === undefined) { far[n] = far[p] + 1; q.push(n); } }
  let best = a.prov; for (const p in near) if ((far[p] ?? 999) < (far[best] ?? 999)) best = p; return best;
}

// ---------- acts ----------
export const envoyAt = (s, from, to) => { for (const id in s.agents || {}) { const a = s.agents[id]; if (a.kind === 'duta' && a.faction === from && s.provinces[a.prov].owner === to) return true; } return false; };
const coolKey = (a, act) => act + ':' + a.prov + ':' + a.faction;
const commanders = (s, pid, o) => Object.values(s.armies).filter(x => x.prov === pid && x.faction === o && x.general).sort((x, y) => R.armyPower(y) - R.armyPower(x));
const visits = (s, a, b) => s.factions[a]?.mem[b]?.duta?.v || 0;
// Why an act is not possible here and now, or ''.
export function actBlock(s, a, act) {
  const X = ACTIONS[act], P = s.provinces[a.prov], o = P.owner, own = o === a.faction, f = a.faction;
  if (a.acted === s.turn) return T('Sudah bertindak giliran ini');
  if (X.where === 'own' && !own) return T('Hanya di wilayah sendiri'); if (X.where === 'foreign' && own) return T('Hanya di negeri lain');
  if ((s.cool[coolKey(a, act)] || 0) > s.turn) return T('Tunggu {0} giliran lagi', s.cool[coolKey(a, act)] - s.turn);
  if (o === 'rebels' && act !== 'teach' && X.where === 'foreign' && act !== 'murder') return T('Tidak ada istana yang bisa dituju');
  if (['gate', 'granary', 'murder', 'incite'].includes(act) && R.friendly(s, f, o)) return T('Mereka sahabat kita');
  if (act === 'gate' && !P.buildings.tembok) return T('Kota ini tidak bertembok');
  if (act === 'granary' && P.garrisonDmg >= 0.95) return T('Garnisunnya sudah habis');
  if (act === 'murder' && !commanders(s, a.prov, o).length) return T('Tidak ada panglima di sini');
  if (act === 'arrest' && !agentsIn(s, a.prov).some(x => x.faction !== f && !R.friendly(s, f, x.faction))) return T('Tidak ada agen asing di sini');
  if (act === 'court' && R.atWar(s, f, o)) return T('Sedang berperang'); if (act === 'court' && visits(s, o, f) > X.relMax - X.rel / 2) return T('Duta kita baru saja diterima dengan baik');
  if (act === 'incite' && !s.vassals[o] && !s.factions[o]?.governors?.[PROV_REGION[a.prov]] && !commanders(s, a.prov, o).length) return T('Tidak ada bawahan di sini');
  if (act === 'teach' && P.religion === FACTIONS[f].religion) return T('Kepercayaan mereka sudah sama');
  if (act === 'calm' && R.provinceOrder(s, a.prov).total >= 8 && !P.unrest) return T('Rakyat sudah tenteram');
  if ((act === 'caravan' || act === 'contract') && R.atWar(s, f, o)) return T('Sedang berperang');
  if (act === 'contract') { const r = PROV[a.prov].res; if (!r) return T('Tidak ada sumber daya di sini'); if (R.factionResources(s, f).has(r)) return T('Sudah punya akses'); if (s.factions[f].gold < X.gold) return T('Emas tidak cukup'); }
  return '';
}
// The chance of success as [text, value] parts, in percent; clamped to 5–95.
export function chance(s, a, act) {
  const X = ACTIONS[act], P = s.provinces[a.prov], o = P.owner, f = a.faction, own = o === f, parts = [], add = (t, v) => { v = Math.round(v); if (v) parts.push([t, v]); };
  add(T('Peluang dasar'), X.base); add(T('Kecakapan'), a.skill * A.skill);
  if (!own) {
    if (a.kind !== 'pemuka') add(T('Pengawasan pemerintah kota'), (P.buildings.pemerintahan || 0) * A.office);
    if (agentsIn(s, a.prov).some(x => x.kind === 'telik' && x.faction === o)) add(T('Telik sandi mereka berjaga'), A.guard);
    if (act === 'gate') add(T('Tembok'), P.buildings.tembok * A.wall);
    if (FACTIONS[f].culture === P.culture) add(T('Budaya sama'), A.kin);
    if (R.friendly(s, f, o)) add(T('Negeri sahabat'), A.ally); if (R.atWar(s, f, o)) add(T('Sedang berperang'), A.war[a.kind] || 0);
    if (act === 'court' || act === 'caravan' || act === 'contract') add(T('Hubungan'), clamp(D.relation(s, o, f) * A.relation, -20, 14));
    if (a.kind === 'telik') add(T('Ketertiban rendah'), Math.max(0, -R.provinceOrder(s, a.prov).total) * A.unrest);
  }
  if (act === 'murder') { const g = commanders(s, a.prov, o)[0]?.general; if (g) add(T('Pengawal panglima'), Math.floor(g.stars) * A.star); }
  if (act === 'incite') { const g = s.factions[o]?.governors?.[PROV_REGION[a.prov]]; if (g) add(T('Loyalitas mereka'), (50 - g.loyal) * 0.5); }
  if (act === 'arrest') { const x = target(s, a); if (x) add(T('Kecakapan lawan'), -x.skill * A.skill); }
  if (act === 'teach') add(T('Rumah ibadah kita di dekat sini'), Math.min(3, own ? P.buildings.ibadah || 0 : Math.max(0, ...NB[a.prov].map(n => s.provinces[n].owner === f ? s.provinces[n].buildings.ibadah || 0 : 0))) * A.faithLow);
  return { value: clamp(parts.reduce((t, p) => t + p[1], 0), A.min, A.max), parts };
}
const target = (s, a) => agentsIn(s, a.prov).filter(x => x.faction !== a.faction && !R.friendly(s, a.faction, x.faction)).sort((x, y) => (y.kind === 'telik') - (x.kind === 'telik') || y.skill - x.skill)[0];
const say = (s, a, msg, type, more = []) => s.log.push({ turn: s.turn, msg, fac: [a.faction, ...more], type, prov: a.prov });

// Do it. Returns { ok, caught, msg } or { reason }.
export function perform(s, a, act) {
  const reason = actBlock(s, a, act); if (reason) return { reason };
  const X = ACTIONS[act], pid = a.prov, P = s.provinces[pid], o = P.owner, f = a.faction, rng = makeRng(s.seed + s.turn * 97 + hashStr(a.id + act)), ok = rng() * 100 < chance(s, a, act).value;
  const secret = a.kind === 'telik' || act === 'incite', victim = o === s.player && f !== o;
  a.acted = s.turn; a.moves = 0; s.cool[coolKey(a, act)] = s.turn + X.cool; let caught = false, msg;
  if (act === 'contract') s.factions[f].gold -= X.gold;
  if (ok) {
    msg = Msg('{0} {1} berhasil: {2} di {3}.', { agent: a.kind }, a.name, { act }, { prov: pid });
    if (act === 'gate') P.sabotage = { by: f, until: s.turn + X.turns };
    else if (act === 'granary') { P.garrisonDmg = Math.min(1, P.garrisonDmg + X.garrison); const sg = R.siegeOf(s, pid); if (sg) sg.food -= X.food; }
    else if (act === 'murder') { const x = commanders(s, pid, o)[0], g = x.general; msg = Msg('{0}, panglima {1}, dibunuh di {2}.', g.name, { fac: o }, { prov: pid }); x.general = newGeneral(s, x.faction); if (g.fig && FIG[g.fig]) figureFalls(s, g.fig); if (victim) s.popups.push({ title: Msg('Panglima dibunuh'), text: msg, kind: 'bad', prov: pid }); }
    else if (act === 'arrest') { const x = target(s, a); msg = Msg('{0} {1} dari {2} ditangkap di {3}.', { agent: x.kind }, x.name, { fac: x.faction }, { prov: pid }); delete s.agents[x.id]; if (x.faction === s.player) s.popups.push({ title: Msg('Agen tertangkap'), text: msg, kind: 'bad', prov: pid }); }
    else if (act === 'court') addMem(s, o, f, 'duta', 'Kunjungan duta', Math.min(X.rel, X.relMax - visits(s, o, f)));
    else if (act === 'incite') {
      const g = s.factions[o].governors?.[PROV_REGION[pid]]; for (const w of [g, ...commanders(s, pid, o).map(x => x.general)]) if (w) { w.agit = Math.min(40, (w.agit || 0) + X.agit); w.loyal = Math.max(0, w.loyal - X.agit / 3); }
      if (s.vassals[o] && s.vassals[o] !== f) addMem(s, o, s.vassals[o], 'hasut', 'Desas-desus tentang niat tuannya', X.vassal);
    } else if (act === 'calm') { P.orderMods.push({ text: 'Pemuka agama menenangkan rakyat', v: X.order, turns: X.turns }); P.unrest = 0; }
    else if (act === 'teach') {
      const rel = FACTIONS[f].religion; if (P.faith?.rel !== rel) P.faith = { rel, n: 0 }; P.faith.n += X.faith;
      if (P.faith.n >= X.need) { P.religion = rel; delete P.faith; msg = Msg('Sebagian besar rakyat {0} kini mengikuti {1}.', { prov: pid }, { faith: rel }); if (victim) s.log.push({ turn: s.turn, msg, fac: [o], type: 'event', prov: pid }); }
    } else if (act === 'caravan') { const n = Math.round(R.provinceIncome(s, pid).gross * X.share / 10) * 10; s.factions[f].gold += n; msg = Msg('Kafilah {0} pulang dari {1} membawa {2} emas.', a.name, { prov: pid }, n); }
    else if (act === 'contract') s.resDeals.push({ from: o, to: f, res: PROV[pid].res, left: X.turns });
    a.xp += 2;
  } else {
    a.xp += 1; caught = act !== 'arrest' && P.owner !== f && rng() < A.caught[a.kind];
    msg = caught ? a.kind === 'telik' ? Msg('{0} {1} gagal dan tertangkap di {2}.', { agent: a.kind }, a.name, { prov: pid }) : Msg('{0} {1} gagal dan diusir dari {2}.', { agent: a.kind }, a.name, { prov: pid }) : Msg('{0} {1} gagal: {2} di {3}.', { agent: a.kind }, a.name, { act }, { prov: pid });
    if (caught) {
      delete s.agents[a.id];
      if (secret && o !== 'rebels') { addMem(s, o, f, 'mata', 'Agen mereka tertangkap di negeri kami', A.scandal); D.addTrust(s, f, A.trust); }
      if (victim) s.popups.push({ title: Msg('Agen asing tertangkap'), text: Msg('{0} dari {1} tertangkap di {2} saat mencoba: {3}.', { agent: a.kind }, { fac: f }, { prov: pid }, { act }), kind: 'news', prov: pid });
    }
  }
  while (a.skill < A.maxSkill && a.xp >= A.xp[a.skill]) a.skill++;
  // the victim only learns who did it when the agent is caught
  if (f === s.player) say(s, a, msg, ok ? 'good' : 'bad'); else if (victim && ok && act !== 'murder' && ['gate', 'granary', 'incite'].includes(act)) s.log.push({ turn: s.turn, msg: Msg('Ada yang bekerja melawan kita di {0}: {1}.', { prov: pid }, { act }), fac: [o], type: 'bad', prov: pid });
  R.touch(s); return { ok, caught, msg };
}

// ---------- every turn ----------
export function agentsTurn(s) {
  for (const a of Object.values(s.agents)) { if (!s.factions[a.faction]?.alive) { delete s.agents[a.id]; continue; } a.moves = A.range; }
  for (const k in s.cool) if (s.cool[k] <= s.turn) delete s.cool[k];
  for (const p of PROV_IDS) if (s.provinces[p].sabotage?.until <= s.turn) delete s.provinces[p].sabotage;
}
// Is an outer gate open for this attacker?
export const gateOpen = (s, pid, f) => s.provinces[pid].sabotage?.by === f;
// Gold per turn from merchants in the cities of trade partners, once per realm, and the pay of all agents.
export function agentMoney(s, f) {
  let earn = 0, pay = 0; const seen = new Set();
  for (const a of agentsOf(s, f)) { pay += AGENTS[a.kind].upkeep; const o = s.provinces[a.prov].owner; if (a.kind === 'saudagar' && o !== f && !seen.has(o) && R.trading(s, f, o)) { seen.add(o); earn += A.trade.base + A.trade.value * R.tradeValue(s, o); } }
  return { earn, pay };
}

// ---------- fog ----------
// Provinces where a realm sees armies and agents: its own land, that of allies and vassals, the lands next to them, next to its armies and next to its spies.
export function visible(s, f) {
  return R.cached(s, 'eyes:' + f, () => {
    if (s.geo) return new Set(PROV_IDS.filter(p => G.knows(s, f, p)));
    const out = new Set(), look = p => { out.add(p); for (const n of NB[p]) out.add(n); };
    const mine = {}; for (const p of PROV_IDS) { const o = s.provinces[p].owner; if (mine[o] ??= R.friendly(s, f, o)) { look(p); if (o === f) for (const n of SEA[p]) out.add(n); } }
    for (const a of Object.values(s.armies)) if (a.faction === f) look(a.prov);
    for (const a of agentsOf(s, f)) if (a.kind === 'telik') look(a.prov); else out.add(a.prov);
    return out;
  });
}
// A foreign spy is only seen by a spy of ours in the same or the next province.
export const agentSeen = (s, f, x) => R.friendly(s, f, x.faction) || (sees(s, f, x.prov) && (x.kind !== 'telik' || agentsOf(s, f, 'telik').some(a => a.prov === x.prov || NB[a.prov].includes(x.prov))));
export const sees = (s, f, pid) => visible(s, f).has(pid);

// ---------- the computer's agents ----------
// The same quota, prices, steps and chances as the player's.
export function aiAgents(s, f, rng) {
  const fs = s.factions[f], inc = R.factionIncome(s, f);
  for (const kind of KINDS) if (fs.gold > AGENTS[kind].cost * 4 && inc.net > 60 && !hireInfo(s, f, kind).reason) { hire(s, f, kind); break; }
  const taken = new Set();
  for (const a of agentsOf(s, f)) {
    const plan = PLANS[a.kind](s, f, a, rng, taken); if (!plan) continue; taken.add(plan.at);
    if (a.prov !== plan.at) moveAgent(s, a, toward(s, a, plan.at));
    if (a.prov === plan.at && plan.act && !actBlock(s, a, plan.act) && chance(s, a, plan.act).value >= (plan.least || 30)) perform(s, a, plan.act);
  }
}
const best = (list, score) => { let b = null, top = -Infinity; for (const x of list) { const v = score(x); if (v > top) { top = v; b = x; } } return top > -Infinity ? b : null; };
const PLANS = {
  telik(s, f, a, rng, taken) {
    const mine = R.ownedProvinces(s, f), spy = mine.find(p => !taken.has(p) && agentsIn(s, p).some(x => x.kind === 'telik' && !R.friendly(s, f, x.faction) && agentSeen(s, f, x)));
    if (spy) return { at: spy, act: 'arrest' };
    const foes = R.warsOf(s, f).filter(x => x !== 'rebels'); if (!foes.length) { const edge = best(mine.filter(p => !taken.has(p)), p => NB[p].filter(n => s.provinces[n].owner !== f).length + (p === a.prov ? 0.5 : 0)); return edge && { at: edge }; }
    const near = walk(s, a, 8), armies = R.factionArmies(s, f);
    const at = best(PROV_IDS.filter(p => near[p] !== undefined && !taken.has(p) && foes.includes(s.provinces[p].owner)), p => (NB[p].some(n => armies.some(x => x.prov === n)) || armies.some(x => x.prov === p) ? 6 : NB[p].some(n => s.provinces[n].owner === f) ? 3 : 0) + (s.provinces[p].buildings.tembok || 0) + s.provinces[p].level - near[p] * 0.8);
    if (!at) return null; if (at !== a.prov) return { at, act: 'gate' };
    return { at, act: ['gate', 'granary', 'murder'].find(k => !actBlock(s, a, k) && chance(s, a, k).value >= 30) };
  },
  duta(s, f, a, rng, taken) {
    const threat = D.threatTo(s, f), foes = R.warsOf(s, f).filter(x => x !== 'rebels' && R.factionPower(s, x) > R.factionPower(s, f) * 0.8), big = foes[0] || threat;
    if (big && D.trust(s, f) > 45) { // turn the least loyal governor of the realm we fear
      const gov = s.factions[big].governors || {}, known = r => R.ownedProvinces(s, big).some(p => PROV_REGION[p] === r && sees(s, f, p)), weak = Object.keys(gov).filter(known).sort((x, y) => gov[x].loyal - gov[y].loyal)[0], at = weak && gov[weak].loyal < 55 && R.ownedProvinces(s, big).find(p => PROV_REGION[p] === weak && !taken.has(p)); if (at) return { at, act: 'incite', least: 25 };
    }
    const at = best(R.neighborsOf(s, f).filter(x => x !== 'rebels' && s.factions[x]?.alive && !R.atWar(s, f, x) && !R.friendly(s, f, x) && s.factions[x].capital && !taken.has(s.factions[x].capital)), x => R.factionPower(s, x) / R.factionPower(s, f) * 10 - Math.abs(D.relation(s, x, f) - 10) * 0.2);
    return at && { at: s.factions[at].capital, act: 'court' };
  },
  pemuka(s, f, a, rng, taken) {
    const at = best(R.ownedProvinces(s, f).filter(p => !taken.has(p)), p => -R.provinceOrder(s, p).total + s.provinces[p].unrest * 3 + (s.provinces[p].religion !== FACTIONS[f].religion ? 3 : 0) + (p === a.prov ? 1 : 0)); if (!at) return null;
    return { at, act: R.provinceOrder(s, at).total < 0 && !((s.cool['calm:' + at + ':' + f] || 0) > s.turn) ? 'calm' : s.provinces[at].religion !== FACTIONS[f].religion ? 'teach' : 'calm' };
  },
  saudagar(s, f, a, rng, taken) {
    const have = R.factionResources(s, f), near = walk(s, a, 9);
    const at = best(PROV_IDS.filter(p => near[p] !== undefined && !taken.has(p) && ![f, 'rebels'].includes(s.provinces[p].owner) && !R.atWar(s, f, s.provinces[p].owner)), p => { const o = s.provinces[p].owner, r = PROV[p].res; return s.provinces[p].level * 3 + (R.trading(s, f, o) ? 8 : 0) + (r && RESOURCES[r].strategic && !have.has(r) ? 10 : 0) - near[p] * 1.2 + (p === a.prov ? 3 : 0); });
    if (!at) return null; const r = PROV[at].res; return { at, act: r && RESOURCES[r].strategic && !have.has(r) && s.factions[f].gold > ACTIONS.contract.gold * 4 ? 'contract' : 'caravan' };
  },
};
