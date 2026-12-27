// Population, bargaining, court politics and agents: the rules of the campaign beyond war, and how the computer uses them.
import assert from 'node:assert/strict';
import { addMem, newGame, serialize, deserialize } from '../../game/src/core/state.js';
import { runEvents } from '../../game/src/core/events.js';
import * as R from '../../game/src/core/rules.js';
import * as M from '../../game/src/core/military.js';
import * as D from '../../game/src/core/diplomacy.js';
import * as P from '../../game/src/core/population.js';
import * as PO from '../../game/src/core/politics.js';
import * as A from '../../game/src/core/agents.js';
import * as SG from '../../game/src/core/siege.js';
import { aiTurn } from '../../game/src/core/ai.js';
import { endTurn } from '../../game/src/core/turn.js';
import { PROV, PROV_IDS, NB, pairKey } from '../../game/src/core/world.js';
import { makeRng } from '../../game/src/core/util.js';
import { FIGURES } from '../../game/src/data/figures.js';
import { UNITS } from '../../game/src/data/units.js';
import { FACTIONS } from '../../game/src/data/factions.js';
import { PROV_REGION } from '../../game/src/data/regions.js';
import { CLASSES, POP_RULES } from '../../game/src/data/population.js';
import { AI_PEACE, DEAL, TRUST, ITEMS, MARRY } from '../../game/src/data/diplomacy.js';
import { GARRISON } from '../../game/src/data/siege.js';
import { PLOT, ACTS, LAM_SON } from '../../game/src/data/politics.js';
import { AGENTS, ACTIONS, AGENT_RULES } from '../../game/src/data/agents.js';

const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;
const total = s => PROV_IDS.reduce((n, p) => n + CLASSES.reduce((t, k) => t + s.provinces[p].pop[k], 0), 0);

// ---------- population ----------
{
  const s = newGame('majapahit', { seed: 3 }), cap = s.factions.majapahit.capital, pv = s.provinces[cap];
  for (const p of PROV_IDS) for (const k of CLASSES) { assert(Number.isInteger(s.provinces[p].pop[k]) && s.provinces[p].pop[k] >= 0); assert(s.provinces[p].pop[k] <= P.popCap(s, p, k)); }
  assert.equal(P.classOf(UNITS[Object.keys(UNITS).find(u => UNITS[u].region)]), 'lokal');
  for (const u of Object.values(UNITS)) if (!u.region) assert.equal(P.classOf(u), u.tier >= 3 ? 'elite' : 'rakyat', u.id);
  // recruiting takes the men out of the right class, and an empty class stops it
  s.factions.majapahit.gold = 9999; pv.buildings.barak = 4; R.touch(s);
  const o = R.recruitOptions(s, cap).find(x => x.ok && x.d.tier <= 2 && !x.d.region); assert(o, 'something to recruit');
  const before = { ...pv.pop }; assert(M.recruit(s, cap, o.d.id).ok); assert.equal(before.rakyat - pv.pop.rakyat, P.heads(o.d, o.d.men)); assert.equal(pv.pop.elite, before.elite); assert.equal(pv.pop.lokal, before.lokal);
  pv.pop.rakyat = 0; R.touch(s); const o2 = R.recruitOptions(s, cap).find(x => x.d.id === o.d.id); assert(!o2.ok && /Commoners|Rakyat/.test(o2.reason), 'no commoners, no militia: ' + o2.reason);
  assert(R.provinceIncome(s, cap).total < (pv.pop.rakyat = P.popCap(s, cap, 'rakyat'), R.touch(s), R.provinceIncome(s, cap).total), 'empty farms pay less');
  // refilling an army costs people, never more than there are
  const a = R.factionArmies(s, 'majapahit')[0]; a.prov = cap; const un = a.units.find(u => !UNITS[u.t].region && P.classOf(UNITS[u.t]) === 'rakyat') || (a.units.push({ t: o.d.id, men: 100, xp: 0 }), a.units.at(-1));
  const t0 = total(s), got = P.refill(s, 'majapahit', cap, un, 30); assert.equal(got, 30); assert.equal(t0 - total(s), P.heads(UNITS[un.t], 30));
  for (const p of PROV_IDS) s.provinces[p].pop.rakyat = 0; assert.equal(P.refill(s, 'majapahit', cap, un, 30), 0, 'nobody left to send');
  // locals only from their own region
  const loc = Object.values(UNITS).find(u => u.region && u.region !== PROV_REGION[cap]); assert(P.sources(s, 'majapahit', cap, loc).every(p => PROV_REGION[p] === loc.region));
  // growth: never past the cap, nobles the slowest, hunger under siege
  for (let i = 0; i < 400; i++) P.growPop(s); for (const p of PROV_IDS) for (const k of CLASSES) assert.equal(s.provinces[p].pop[k], P.popCap(s, p, k), p + k);
  for (const k of CLASSES) pv.pop[k] = 0; const g = Object.fromEntries(CLASSES.map(k => [k, P.popGrowth(s, cap, k) / P.popCap(s, cap, k)])); assert(g.elite < g.lokal && g.lokal <= g.rakyat * 1.05);
}

// ---------- Deal Value ----------
const deal = (from, to, ...items) => ({ from, to, items });
{
  const s = newGame('majapahit', { seed: 11 }), me = 'majapahit', rng = makeRng(5), all = Object.keys(s.factions).filter(f => f !== 'rebels' && s.factions[f].alive);
  s.factions[me].gold = 20000; R.touch(s);
  // the reasons on screen add up to the number, for any mix of items; accepted exactly from 0
  let tried = 0;
  for (let i = 0; i < 1500; i++) {
    const to = rng.pick(all.filter(x => x !== me)), items = [], side = () => rng() < 0.5 ? me : to;
    for (const k of Object.keys(ITEMS)) if (rng() < 0.25) { const by = side(); items.push(ITEMS[k].both ? { k } : k === 'gold' ? { k, by, n: 100 * rng.int(1, 9) } : k === 'goldTurn' ? { k, by, n: 25 * rng.int(1, 5) } : k === 'prov' ? { k, by, p: rng.pick(R.ownedProvinces(s, by)) } : k === 'res' ? { k, by, r: rng.pick([...R.ownRes(s, by), 'besi']) } : { k, by }); }
    const ev = D.dealValue(s, deal(me, to, ...items)); if (ev.blocked) { assert(!ev.ok); assert(ev.reasons[0][0]); continue; }
    tried++; assert.equal(ev.reasons.reduce((n, r) => n + r[1], 0), ev.score); assert.equal(ev.ok, items.length > 0 && ev.score >= 0);
  }
  assert(tried > 200);
  // more gold is never worse for the receiver; the balance button makes a deal pass by a hair
  const to = R.neighborsOf(s, me).find(f => f !== 'rebels'), acc = { k: 'access', by: to }; let last = -Infinity;
  for (const n of [100, 500, 1000, 4000]) { const v = D.dealValue(s, deal(me, to, acc, { k: 'gold', by: me, n })).score; assert(v >= last); last = v; }
  const pay = D.goldToBalance(s, deal(me, to, acc)); assert(pay > 0); assert(D.dealValue(s, deal(me, to, acc, { k: 'gold', by: me, n: pay })).ok); assert(!D.dealValue(s, deal(me, to, acc, { k: 'gold', by: me, n: Math.max(0, pay - 150) })).ok);
  // no profit from selling a province and buying it back
  const p = R.ownedProvinces(s, me).find(x => x !== s.factions[me].capital); let sell = 0; s.factions[to].gold = 1e6; R.touch(s);
  while (D.dealValue(s, deal(me, to, { k: 'prov', by: me, p }, { k: 'gold', by: to, n: sell + 50 })).ok) sell += 50;
  D.signDeal(s, deal(me, to, { k: 'prov', by: me, p }, { k: 'gold', by: to, n: sell })); assert.equal(s.provinces[p].owner, to);
  s.factions[me].gold = 1e6; R.touch(s); assert(!D.dealValue(s, deal(me, to, { k: 'prov', by: to, p }, { k: 'gold', by: me, n: sell })).ok, 'buying back costs more');
  // a cancelled agreement cannot be sold again at once
  const t2 = all.find(f => f !== me && !R.trading(s, me, f) && !R.atWar(s, me, f) && D.dealValue(s, deal(me, f, { k: 'trade' })).ok); D.signDeal(s, deal(me, t2, { k: 'trade' })); D.cancelTrade(s, me, t2); assert(D.blocked(s, deal(me, t2, { k: 'trade' }), { k: 'trade' }));
  assert.equal(R.ownedProvinces(s, me).length > 1, true);
  const dc = s.factions[me].capital; assert(D.blocked(s, deal(me, to, { k: 'prov', by: me, p: dc }), { k: 'prov', by: me, p: dc }), 'a capital is not for sale');
}
{ // Reliability: breaking a promise costs once, keeping it heals; a loose word is worth less
  const s = newGame('ming', { seed: 4 }), f = 'ming', [a, b] = Object.keys(s.factions).filter(x => x !== f && x !== 'rebels' && s.factions[x].alive && !R.atWar(s, f, x) && !R.allied(s, f, x));
  const nap = x => D.dealValue(s, deal(f, x, { k: 'nap' })).score, v0 = nap(b); D.signDeal(s, deal(f, a, { k: 'nap' })); assert.equal(s.naps[[f, a].sort().join('|')], s.turn + DEAL.nap);
  const t0 = D.trust(s, f); D.declareWar(s, f, a); assert.equal(D.trust(s, f), t0 + TRUST.war.nap); assert(!D.napOf(s, f, a)); assert(nap(b) < v0, 'others trust us less');
  const t1 = D.trust(s, f); D.dealsTurn(s); assert(near(D.trust(s, f), t1 + TRUST.heal)); for (let i = 0; i < 300; i++) D.dealsTurn(s); assert(D.trust(s, f) <= TRUST.calm);
  // gold per turn arrives, ends, and default hurts
  const c = Object.keys(s.factions).find(x => ![f, a, b, 'rebels'].includes(x) && s.factions[x].alive && !R.atWar(s, f, x)); D.signDeal(s, deal(f, c, { k: 'goldTurn', by: f, n: 50 })); assert.equal(R.factionIncome(s, c).deals, 50); assert.equal(R.factionIncome(s, f).deals, -50);
  for (let i = 0; i < DEAL.turns; i++) D.dealsTurn(s); assert.equal(s.payments.length, 0);
  D.signDeal(s, deal(f, c, { k: 'goldTurn', by: f, n: 50 })); s.factions[f].gold = -10; const t2 = D.trust(s, f); D.dealsTurn(s); assert.equal(s.payments.length, 0); assert(D.trust(s, f) < t2);
}
{ // submission: far realms and great realms refuse, a lord with many vassals finds no more
  const s = newGame('ming', { seed: 4 }), f = 'ming', nb = new Set(R.neighborsOf(s, f)), free = x => x !== f && x !== 'rebels' && s.factions[x].alive && !s.vassals[x] && !R.atWar(s, f, x), sub = x => D.evaluate(s, 'vassal', f, x);
  for (const x of Object.keys(s.factions)) if (free(x) && !nb.has(x)) assert(!sub(x).ok, x + ' is out of reach');
  const small = Object.keys(s.factions).filter(x => free(x) && nb.has(x) && !FACTIONS[x].playable); let n = 0; for (const x of small) { const v = sub(x).score; if (sub(x).ok) { D.makeVassal(s, x, f); n++; } else assert(v < 0); } assert(n <= 7, n + ' vassals for free');
}

{ // no money from nothing: promises have a limit, signatures alone are cheap, a war does not wipe a debt for free
  const s = newGame('majapahit', { seed: 2024 }), me = 'majapahit', all = Object.keys(s.factions).filter(f => f !== me && f !== 'rebels' && s.factions[f].alive && !R.atWar(s, me, f)), lim = D.promiseLimit(s, me);
  assert(lim > 0 && lim < R.factionIncome(s, me).prov); const [a, b] = all; assert(D.blocked(s, deal(me, a), { k: 'goldTurn', by: me, n: lim + 25 })); D.signDeal(s, deal(me, a, { k: 'goldTurn', by: me, n: lim })); assert(D.blocked(s, deal(me, b), { k: 'goldTurn', by: me, n: 25 }));
  const t0 = D.trust(s, me); D.declareWar(s, me, a); assert.equal(s.payments.length, 0); assert.equal(D.trust(s, me), t0 + TRUST.war.debt);
  let got = 0; for (const f of all) for (const k of ['trade', 'nap', 'defall']) { const d = deal(me, f, { k }); if (D.blocked(s, d, d.items[0])) continue; const n = D.goldToBalance(s, d); if (n < 0) { d.items.push({ k: 'gold', by: f, n: -n }); assert(D.dealValue(s, d).ok, 'the balance button never proposes a refused deal'); got -= n; D.signDeal(s, d); } } assert(got < 4000, 'signatures sold for ' + got);
  // a promise of passage is a promise; vassals of a vassal follow the new overlord
  const c = all.find(x => !R.atWar(s, me, x) && !R.friendly(s, me, x) && !D.napOf(s, me, x)); if (c) { s.access[c + '>' + me] = true; const t = D.trust(s, me); D.declareWar(s, me, c); assert(D.trust(s, me) < t); }
  D.makeVassal(s, 'nepal', 'kashmir'); D.makeVassal(s, 'kashmir', 'delhi'); assert.equal(s.vassals.nepal, 'delhi');
}

// ---------- court politics ----------
function court(seed = 8) { // a realm with a governor
  const s = newGame('ming', { seed }), f = 'ming', gov = PO.people(s, f).find(p => p.kind === 'gov' && PO.regionProvs(s, f, p.region).length >= 1), gen = PO.people(s, f).find(p => p.kind === 'gen'); assert(gov && gen); return { s, f, gov, gen };
}
{
  const { s, f, gov, gen } = court();
  assert(!s.factions[f].governors[PROV_REGION[s.factions[f].capital]], 'the court rules its own region');
  for (const p of [gov, gen]) { const t = PO.loyaltyTarget(s, p); assert(t >= 0 && t <= 100); assert(PO.loyaltyParts(s, p).length >= 2); }
  // gifts and titles raise loyalty at a price, and cannot be repeated at once
  s.factions[f].gold = 9000; s.factions[f].wibawa = 90; gov.who.loyal = 20; const amb = PO.ambition(gov.who), i = PO.actInfo(s, gov, 'gift');
  assert(PO.act(s, f, gov.key, 'gift').ok); assert.equal(s.factions[f].gold, 9000 - i.gold); assert.equal(gov.who.loyal, 20 + ACTS.gift.now); assert(PO.act(s, f, gov.key, 'gift').reason);
  assert(PO.act(s, f, gov.key, 'title').ok); assert(PO.ambition(gov.who) > amb || amb === 100, 'a title feeds ambition');
  // a plot is always announced before it breaks out
  s.player = f; gen.who.loyal = 5; gen.who.amb = 95; gen.who.plot = null; s.popups = []; PO.politicsTurn(s); assert(PO.isPlotting(gen.who)); assert(s.popups.length); assert.equal(PO.riseChance(s, gen), 0); s.turn += PLOT.warn; assert.equal(PO.riseChance(s, gen), PLOT.chance);
}
{ // a commander takes his army, a governor his region, and never the capital
  const { s, f, gov, gen } = court(), army = gen.army.id, n = gen.army.units.length; PO.rise(s, gen); assert.notEqual(s.armies[army].faction, f); assert.equal(s.armies[army].units.length, n);
  const mine = R.ownedProvinces(s, f).length, cap = s.factions[f].capital, r = PO.secede(s, gov); assert(r && r.provs.length); assert.equal(R.ownedProvinces(s, f).length, mine - r.provs.length); assert.equal(s.provinces[cap].owner, f); for (const p of r.provs) assert.equal(s.provinces[p].owner, r.to);
  assert.equal(serialize(deserialize(serialize(s))), serialize(s));
}
{ // no region walks over to a realm its old king has a pact or a truce with; a plotter keeps his army to himself
  for (let seed = 1; seed < 12; seed++) { const s = newGame('majapahit', { seed }); for (const f of ['ming', 'timuriyah']) for (const x of R.neighborsOf(s, f)) if (!R.atWar(s, f, x)) s.naps[[f, x].sort().join('|')] = 99; for (const f of ['ming', 'timuriyah']) for (const g of PO.people(s, f).filter(p => p.kind === 'gov')) { const r = PO.heirOf(s, f, PO.regionProvs(s, f, g.region)); assert(r.how !== 'join' || R.atWar(s, f, r.to)); } }
  const s = newGame('ming', { seed: 8 }), [a, b] = R.factionArmies(s, 'ming'); b.prov = a.prov; a.units.length = b.units.length = 3; b.general.plot = 1; assert(!M.mergeArmies(s, a.id, b.id) && M.mergeBlock(a, b)); b.general.plot = null; assert(M.mergeArmies(s, a.id, b.id));
}

// ---------- agents ----------
{
  const s = newGame('majapahit', { seed: 6 }), f = 'majapahit', fs = s.factions[f]; fs.gold = 99999;
  for (const k in AGENTS) { let n = 0; while (A.hire(s, f, k)) n++; assert.equal(n, A.quota(s, f, k)); assert(A.hireInfo(s, f, k).reason); }
  fs.techs.push('administrasi', 'hukum'); R.touch(s); assert.equal(A.quota(s, f, 'telik'), AGENTS.telik.quota.base + Math.floor(R.ownedProvinces(s, f).reduce((n, p) => n + (s.provinces[p].buildings.pemerintahan || 0), 0) / AGENTS.telik.quota.per) + 1);
  const a = A.agentsOf(s, f, 'telik')[0], to = R.neighborsOf(s, f).find(x => x !== 'rebels' && !R.friendly(s, f, x)), pid = s.factions[to].capital, Q = s.provinces[pid];
  assert(A.actBlock(s, a, 'gate'), 'a new agent waits a turn'); s.turn++; A.agentsTurn(s); assert.equal(a.moves, AGENT_RULES.range);
  const w = A.walk(s, a), far = Object.keys(w).find(p => w[p] === 2); assert(A.moveAgent(s, a, far)); assert.equal(a.moves, AGENT_RULES.range - 2); assert(!A.moveAgent(s, a, Object.keys(A.walk(s, a, 9)).find(p => A.walk(s, a, 9)[p] > 3)));
  // the chance on the button is the sum of its parts and the real rate
  a.prov = pid; Q.buildings.tembok = 1; R.touch(s); const c = A.chance(s, a, 'gate'); assert(near(c.value, Math.min(AGENT_RULES.max, Math.max(AGENT_RULES.min, c.parts.reduce((n, p) => n + p[1], 0)))));
  let ok = 0, caught = 0; const N = 600; for (let i = 0; i < N; i++) { const t = deserialize(serialize(s)); t.seed = i * 7919 + 1; const b = t.agents[a.id], r = A.perform(t, b, 'gate'); if (r.ok) { ok++; assert(A.gateOpen(t, pid, f) && !A.gateOpen(t, pid, 'ming')); } if (r.caught) { caught++; assert(!t.agents[a.id]); } else assert(A.actBlock(t, b, 'gate')); }
  assert(near(ok / N, c.value / 100, 0.07), `gate ${ok / N} for ${c.value}%`); assert(caught > 0 && caught < N - ok);
  // an open gate stands open in the battle, for three turns
  Q.sabotage = { by: f, until: s.turn + ACTIONS.gate.turns }; D.declareWar(s, f, to); const ar = R.factionArmies(s, f)[0]; ar.prov = NB[pid].find(n => s.provinces[n].owner === f) || NB[pid][0]; ar.moves = 3; R.touch(s); SG.besiege(s, ar, pid);
  assert(M.battleAt(s, ar, pid).siege?.open, 'the gate is open'); s.turn += 9; A.agentsTurn(s); assert(!Q.sabotage);
  // teaching changes the faith of a province only after several successes
  const t = A.agentsOf(s, f, 'pemuka')[0] || (s.agents.gx = { id: 'gx', faction: f, kind: 'pemuka', name: 'X', prov: pid, skill: 5, xp: 0, moves: 3, acted: 0 }); const tp = PROV_IDS.find(p => s.provinces[p].religion !== FACTIONS[f].religion); t.prov = tp; let wins = 0, guard = 0;
  while (s.provinces[tp].religion !== FACTIONS[f].religion && guard++ < 200) { s.turn += 3; A.agentsTurn(s); s.agents[t.id] ||= t; if (A.perform(s, t, 'teach').ok) wins++; } assert.equal(wins, Math.ceil(ACTIONS.teach.need / ACTIONS.teach.faith));
  // fog: a foreign spy stays unseen without a spy of ours
  assert(A.sees(s, f, fs.capital)); const spy = { id: 'gy', faction: 'ming', kind: 'telik', name: 'Y', prov: fs.capital, skill: 1, xp: 0, moves: 0, acted: 0 }; s.agents.gy = spy; for (const x of A.agentsOf(s, f, 'telik')) delete s.agents[x.id]; R.touch(s); assert(!A.agentSeen(s, f, spy)); spy.kind = 'duta'; R.touch(s); assert(A.agentSeen(s, f, spy));
}

// ---------- old saves ----------
// ---------- political marriage ----------
{
  const s = newGame('majapahit', { seed: 5 }), a = 'majapahit', b = 'ayutthaya', k = [a, b].sort().join('|'), one = D.single('marriage', a, b), rel = D.relation(s, b, a);
  assert(ITEMS.marriage.both && D.blocked(s, D.single('marriage', a, 'ming'), { k: 'marriage' }), 'the Ming court never marries abroad'); assert.equal(D.blocked(s, one, one.items[0]), null);
  s.factions[a].wibawa = 50; D.signDeal(s, one); assert(s.marriages[k] && D.blocked(s, one, one.items[0]) && s.factions[a].wibawa === 50 + MARRY.wibawa); assert.equal(D.relation(s, b, a) - rel, MARRY.relation);
  const old = JSON.parse(serialize(s)); delete old.marriages; delete old.claims; const back = deserialize(JSON.stringify(old)); assert(back.marriages && back.claims && D.relation(back, b, a) === rel, 'old saves open');
  // a new ruler gives the in-laws a claim: asking for submission is worth more, and captured land calms down sooner
  const ask = () => D.dealValue(s, D.single('vassal', a, b)).score, before = ask(); D.dealsTurn(s); assert(!R.claimOn(s, a, b)); s.factions[b].crown = s.turn; D.dealsTurn(s); assert(R.claimOn(s, a, b) && !R.claimOn(s, b, a)); assert.equal(ask() - before, MARRY.claim.value); assert(s.popups.at(-1).fac === a);
  const land = R.ownedProvinces(s, b).find(p => p !== s.factions[b].capital); M.captureProvince(s, land, a); assert(s.provinces[land].orderMods.some(m => m.v === MARRY.claim.order));
  // war on in-laws costs trust and prestige, once; being dragged into a war by an ally does not
  const trust = D.trust(s, a), wib = s.factions[a].wibawa, dragged = deserialize(serialize(s)); D.declareWar(s, a, b); assert(near(D.trust(s, a), trust + TRUST.war.marriage) && s.factions[a].wibawa === wib + MARRY.betray && !s.marriages[k]);
  D.declareWar(dragged, a, b, { noCascade: true }); assert(near(D.trust(dragged, a), trust) && !dragged.marriages[k]);
  // the bond and the claim fade
  const t = newGame('majapahit', { seed: 6 }); D.signDeal(t, D.single('marriage', a, b)); t.turn = MARRY.turns - 1; D.dealsTurn(t); assert(t.marriages[k]); t.factions[a].crown = t.turn; t.turn++; D.dealsTurn(t); assert(!t.marriages[k]); t.claims[a + '>' + b] = t.turn; D.dealsTurn(t); assert.deepEqual(t.claims, {});
  // a realm without a list of rulers still changes hands now and then, and a vassal never claims the throne of its lord
  { const u = newGame('majapahit', { seed: 6 }), c = 'champa'; assert(u.factions[c] && !FIGURES[c]?.some(x => x.reign)); D.marry(u, a, c); for (let i = 0; i < MARRY.turns - 1 && !u.claims[a + '>' + c]; i++) { u.turn++; D.dealsTurn(u); } assert(u.claims[a + '>' + c], 'claim on a realm without named rulers');
    const w = newGame('majapahit', { seed: 6 }); D.marry(w, a, c); w.vassals[c] = a; w.factions[a].crown = ++w.turn; D.dealsTurn(w); assert(!w.claims[c + '>' + a], 'no claim on the lord'); }
  // no court has more than so many matches
  const f = Object.keys(t.factions).filter(x => t.factions[x].alive && ![a, 'ming', 'rebels'].includes(x) && !R.atWar(t, a, x)); for (const x of f.slice(0, MARRY.most)) D.marry(t, a, x); const q = D.single('marriage', a, f[MARRY.most]); assert(D.blocked(t, q, q.items[0]));
}

{
  const s = newGame('ayutthaya', { seed: 9 }), o = JSON.parse(serialize(s)), st = o.state || o; for (const k of ['agents', 'nextAgentId', 'cool', 'naps', 'access', 'payments', 'resDeals', 'offers']) delete st[k];
  for (const p in st.provinces) { delete st.provinces[p].pop; delete st.provinces[p].faith; } for (const f in st.factions) { delete st.factions[f].governors; delete st.factions[f].trust; } for (const a in st.armies) for (const k of ['loyal', 'amb', 'fav', 'titles']) if (st.armies[a].general) delete st.armies[a].general[k];
  const t = deserialize(JSON.stringify(o)); assert(t.provinces[t.factions.ayutthaya.capital].pop.rakyat > 0); assert.equal(D.trust(t, 'ayutthaya'), TRUST.start); assert(R.factionArmies(t, 'ayutthaya').every(a => a.general.loyal >= 0)); assert(PO.people(t, 'ming').some(p => p.kind === 'gov'));
  const h = { battle: async b => M.autoResolve(t, b) }; await aiTurn(t, t.player, h); await endTurn(t, h); assert.equal(t.turn, s.turn + 1);
}

{ // loading a campaign every turn changes nothing
  const run = async load => { let s = newGame('majapahit', { seed: 4242 }); for (let i = 0; i < 25; i++) { const h = { battle: async b => M.autoResolve(s, b) }; s.popups = []; s.offers = []; await aiTurn(s, s.player, h); if (load) s = deserialize(serialize(s)); const h2 = { battle: async b => M.autoResolve(s, b) }; await endTurn(s, h2); if (load) s = deserialize(serialize(s)); } return serialize(s); };
  assert.equal(await run(true), await run(false));
}

// ---------- the computer ----------
{ // a realm that is about to vanish serves its conqueror instead, and its city keeps its guard: the capital holds more soldiers than an equal city elsewhere
  let served = 0; for (const seed of [3, 4, 5, 6]) {
    const s = newGame('ming', { seed }), a = 'majapahit', b = 'pasai', h = { battle: async x => M.autoResolve(s, x) }; assert(s.factions[b].alive && R.ownedProvinces(s, b).length <= AI_PEACE.submit.last);
    for (const w of R.warsOf(s, b)) delete s.wars[pairKey(b, w)]; D.declareWar(s, a, b, { noCascade: true }); s.turn += AI_PEACE.submit.turns; await aiTurn(s, b, h); if (s.vassals[b] === a && !R.atWar(s, a, b)) served++;
  } assert(served >= 1, 'nobody bent the knee');
  const s = newGame('ming', { seed: 3 }), cap = s.factions.ming.capital, n = R.garrisonUnits(s, cap).length; s.factions.ming.capital = R.ownedProvinces(s, 'ming').find(p => p !== cap); R.touch(s); assert(n - R.garrisonUnits(s, cap).length >= GARRISON.capital);
}

{ // a realm that was spared keeps its oath for a while, even to an old enemy
  const s = newGame('majapahit', { seed: 9 }); D.makeVassal(s, 'daiviet', 'ming'); const bitter = D.vassalLoyalty(s, 'daiviet'); addMem(s, 'daiviet', 'ming', 'ampun', 'Mengampuni kami saat kalah', AI_PEACE.submit.oath); assert(D.vassalLoyalty(s, 'daiviet') >= bitter + AI_PEACE.submit.oath * 0.8 && D.vassalLoyalty(s, 'daiviet') > -15);
}

{ // 1405: Ming protects Melaka
  const s = newGame('majapahit', { seed: 9 }); assert(s.alliances[pairKey('ming', 'malaka')], 'pakta Ming dan Malaka'); assert(!R.atWar(s, 'ming', 'malaka'));
}

{ // Lam Sơn: a conquered Đại Việt rises once between 1418 and 1427 with an army of its own; a free one does not
  const lost = newGame('majapahit', { seed: 9 }); for (const p of R.ownedProvinces(lost, 'daiviet').slice()) lost.provinces[p].owner = 'ming'; for (const a of R.factionArmies(lost, 'daiviet')) delete lost.armies[a.id]; lost.factions.daiviet.alive = false; for (const a of R.factionArmies(lost, 'ming')) if (LAM_SON.homes.includes(a.prov)) a.prov = 'nanjing';
  R.touch(lost); lost.turn = LAM_SON.from - 1; runEvents(lost); assert(!lost.factions.daiviet.alive); lost.turn = LAM_SON.from + LAM_SON.span; runEvents(lost);
  assert(lost.factions.daiviet.alive && R.atWar(lost, 'daiviet', 'ming') && LAM_SON.homes.includes(lost.factions.daiviet.capital)); assert.equal(R.factionArmies(lost, 'daiviet')[0].units.length, LAM_SON.units); assert.equal(deserialize(JSON.stringify(lost)).factions.daiviet.alive, true);
  const free = newGame('majapahit', { seed: 9 }), n = R.factionArmies(free, 'daiviet').length; free.turn = LAM_SON.from + LAM_SON.span; runEvents(free); assert.equal(R.factionArmies(free, 'daiviet').length, n);
}

{ // two campaigns of 45 turns: the same limits hold for every realm, and all four kinds of agents, pacts, marriages and plots are in use (one campaign alone can pass without a plot)
  const kinds = new Set(); let naps = 0, plots = 0, weddings = 0, agents = 0;
  for (const seed of [21, 5]) { const s = newGame('majapahit', { seed }), h = { battle: async b => M.autoResolve(s, b) }; for (let i = 0; i < 45; i++) {
    await aiTurn(s, s.player, h);
    for (const f in s.factions) { if (f === 'rebels' || !s.factions[f].alive) continue; for (const k in AGENTS) assert(A.agentsOf(s, f, k).length <= AGENTS[k].quota.max); }
    for (const p of PROV_IDS) for (const k of CLASSES) { const v = s.provinces[p].pop[k]; assert(Number.isFinite(v) && v >= 0, p + ' ' + k + ' ' + v); }
    for (const a of Object.values(s.agents)) kinds.add(a.kind); naps = Math.max(naps, Object.keys(s.naps).length); weddings = Math.max(weddings, Object.keys(s.marriages).length); for (const f in s.factions) assert(D.marriagesOf(s, f).length <= MARRY.most); agents = Object.keys(s.agents).length;
    await endTurn(s, h); s.popups = []; s.offers = []; for (const f in s.factions) if (s.factions[f].alive && f !== 'rebels') plots += PO.people(s, f).filter(p => PO.isPlotting(p.who)).length;
  } }
  assert.equal(kinds.size, 4, [...kinds].join()); assert(naps > 0 && plots > 0 && weddings > 0);
  console.log(`tata negara ok: populasi, Deal Value, Keandalan, istana, agen, simpanan lama, pernikahan; 2 × 45 giliran AI dengan ${agents} agen, ${weddings} ikatan pernikahan, dan ${plots} giliran persekongkolan`);
}
