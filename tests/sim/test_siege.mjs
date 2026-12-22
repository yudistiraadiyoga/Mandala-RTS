// Sieges: the campaign phase (food, stages, blockade, works, surrender, sally, relief, saves) and the fight for the walls
// (gates, engines, climbing, towers and oil, capture points, fire), for every kind of fort.
import assert from 'node:assert/strict';
import { newGame, serialize, deserialize } from '../../game/src/core/state.js';
import * as R from '../../game/src/core/rules.js';
import * as M from '../../game/src/core/military.js';
import * as D from '../../game/src/core/diplomacy.js';
import * as SG from '../../game/src/core/siege.js';
import { aiTurn } from '../../game/src/core/ai.js';
import { PROV, NB, SEA } from '../../game/src/core/world.js';
import { SIEGE, FORTS, FORT_OF, ASSAULT, BURNT_LOSS } from '../../game/src/data/siege.js';
import { UNITS, GENERAL_UNIT } from '../../game/src/data/units.js';
import { BattleSim } from '../../game/src/battle/sim.js';
import * as TR from '../../game/src/battle/terrain.js';
import { hurtPart, ignite, burntShare, siegeTask } from '../../game/src/battle/siege.js';

// ---------- campaign ----------
// Ming before a walled neighbour that has one army inside.
function camp(edit) {
  const s = newGame('ming', { seed: 7 }), f = 'ming';
  const pid = Object.keys(s.provinces).find(p => { const o = s.provinces[p].owner; return o && o !== f && o !== 'rebels' && NB[p].some(n => s.provinces[n].owner === f); }), o = s.provinces[pid].owner;
  D.declareWar(s, f, o); const P = s.provinces[pid]; Object.assign(P.buildings, { tembok: 2, pertanian: 0, pelabuhan: 0 }); P.garrisonDmg = 0;
  for (const a of Object.values(s.armies)) if (a.prov === pid) delete s.armies[a.id];
  const mine = R.factionArmies(s, f)[0]; mine.prov = NB[pid].find(n => s.provinces[n].owner === f); mine.moves = 3; edit?.(s, pid, mine, o); R.touch(s);
  return { s, pid, o, a: mine, P };
}
{ // investing, hunger, escalation, surrender
  const { s, pid, a, o, P } = camp(); const before = R.provinceIncome(s, pid).total;
  assert(SG.canBesiege(s, a, pid) && SG.besiege(s, a, pid), 'an army at war may invest the city');
  assert.equal(a.prov, pid); assert.equal(a.moves, 0); assert.equal(P.owner, o, 'a siege does not take the city'); assert.equal(R.siegeOf(s, pid).by, 'ming');
  assert(R.provinceIncome(s, pid).total < before, 'a besieged province earns less');
  assert(R.recruitOptions(s, pid).every(x => !x.ok) && R.buildOptions(s, pid).every(x => !x.ok), 'no recruits and no building behind closed gates');
  const sg = s.sieges[pid], food = sg.food; SG.siegeTurn(s); assert.equal(sg.food, food - 1); const m1 = sg.meter; assert(m1 > 0 && m1 < 3);
  // a saved siege goes on as before
  const t = deserialize(serialize(s)); assert.deepEqual(t.sieges, s.sieges); SG.siegeTurn(t); SG.siegeTurn(s); assert.deepEqual(t.sieges[pid], s.sieges[pid]); assert.equal(serialize(t), serialize(s));
  let n = 0, stages = new Set([0]); while (s.sieges[pid] && n++ < 30) { stages.add(SG.stageOf(s.sieges[pid])); SG.siegeTurn(s); }
  assert.deepEqual([...stages], [0, 1, 2, 3], 'the meter passes through every stage'); assert.equal(s.provinces[pid].owner, 'ming', 'a starving city surrenders'); assert(n < 15);
}
{ // works: more men and guns build faster, the choice counts, nothing beyond the limit
  const { s, pid, a } = camp(); SG.besiege(s, a, pid); const rate = SG.workRate(s, pid); a.units.push({ t: 'chn_meriam', men: UNITS.chn_meriam.men, xp: 0 }); assert(SG.workRate(s, pid) > rate && SG.escalation(s, pid) > 0);
  assert(SG.setWork(s, pid, 'ram')); s.sieges[pid].work = 7.9; SG.siegeTurn(s); assert.equal(s.sieges[pid].gear.ram, 1); s.sieges[pid].gear.ram = 2; assert(!SG.setWork(s, pid, 'ram'));
  const sound = SG.wallWorth(null); assert.equal(sound, 1); assert(SG.wallWorth(s.sieges[pid]) < 1 && SG.wallWorth({ gear: { ram: 1 }, stage: 3 }) < SG.wallWorth({ gear: { ram: 1 }, stage: 0 }), 'works and escalation wear the walls down');
}
{ // a harbour feeds the city until it is blockaded
  const s = newGame('ming', { seed: 7 }), pid = Object.keys(s.provinces).find(p => PROV[p].coastal && SEA[p].some(n => s.provinces[n].owner !== s.provinces[p].owner && s.provinces[n].owner !== 'rebels')), o = s.provinces[pid].owner, from = SEA[pid].find(n => s.provinces[n].owner !== o && s.provinces[n].owner !== 'rebels'), f = s.provinces[from].owner;
  s.provinces[pid].buildings.pelabuhan = 1; for (const n of SEA[pid]) s.provinces[n].buildings.pelabuhan = 0; if (R.friendly(s, f, o)) for (const k of ['alliances', 'vassals']) s[k] = {}; D.declareWar(s, f, o);
  const a = R.factionArmies(s, f)[0]; for (const x of Object.values(s.armies)) if (x.prov === pid && x !== a) delete s.armies[x.id]; SG.besiege(s, a, pid); s.factions[f].techs = s.factions[f].techs.filter(t => t !== 'armada'); R.touch(s);
  assert.equal(SG.eats(s, pid), SIEGE.portShare); s.provinces[from].buildings.pelabuhan = 1; R.touch(s); assert(R.blockaded(s, pid)); assert.equal(SG.eats(s, pid), 1);
}
{ // sally and relief: a field battle outside the walls, the garrison in the besiegers' rear
  let inside; const { s, pid, a, o } = camp((s, pid, mine, o) => { inside = R.factionArmies(s, o)[0]; if (!inside) return; inside.prov = pid; });
  assert(inside, 'the defender has an army'); {
    SG.besiege(s, a, pid); assert.deepEqual(SG.shutIn(s, pid).map(x => x.id), [inside.id]); assert.equal(Object.keys(M.reachable(s, inside)).filter(p => p !== pid).length, 0, 'the besieged cannot march away');
    const b = SG.sallyBattle(s, pid, o); assert.equal(b.walls, 0); assert.equal(b.attacker.faction, o); assert.equal(b.defender.faction, 'ming'); assert.equal(b.attacker.garrison, o);
    const res = M.autoResolve(s, b, 5); res.winner = 'att'; for (const r of res.def) r.menLeft = Math.round(r.menLeft * 0.3); M.applyBattle(s, b, res); R.touch(s); assert.equal(R.siegeOf(s, pid), null, 'beaten besiegers leave'); assert.equal(s.provinces[pid].owner, o);
  }
  const { s: z, pid: q, a: w, o: u } = camp(); SG.besiege(z, w, q); const help = structuredClone(w); Object.assign(help, { id: 'help', faction: u, prov: NB[q].find(n => n !== q) }); z.armies.help = help; R.touch(z);
  const b = M.battleAt(z, help, q); assert(b.relief && b.rear.includes('garrison'), 'relief fights together with the garrison'); assert(M.battleSides(z, b).att.some(x => x.rear)); assert.equal(b.defender.faction, 'ming');
}
{ // assault: a storming party that is beaten withdraws; a city that burnt loses a building
  const { s, pid, a, o, P } = camp(); SG.besiege(s, a, pid); a.moves = 2; const b = M.battleAt(s, a, pid); assert.equal(b.walls, 2); assert.deepEqual(b.siege.gear, s.sieges[pid].gear);
  const res = M.autoResolve(s, b, 3), n = Object.values(P.buildings).reduce((t, v) => t + v, 0); res.winner = 'att'; res.burnt = BURNT_LOSS + 0.1; M.applyBattle(s, b, res);
  assert.equal(P.owner, 'ming'); assert(!s.sieges[pid]); assert(Object.values(P.buildings).reduce((t, v) => t + v, 0) < n, 'fire costs a building'); void o;
}

// ---------- battle ----------
const side = (faction, culture, ids, gen = true) => ({ name: faction, faction, color: '#f00', techs: [], isPlayer: true, units: [...(gen ? [{ t: GENERAL_UNIT[culture].id, men: GENERAL_UNIT[culture].men, general: true, army: 'x', idx: -1 }] : []), ...ids.map((t, i) => ({ t, men: UNITS[t].men, army: 'x', idx: i }))] });
const town = (culture, walls, att, def, siege, o = {}) => { const T = TR.generateTerrain({ terrain: 'dataran', walls, seed: 3, culture, ...o }); T.forests = []; T.rocks = []; T.landGrid = null; T.rain = !!o.rain; TR.refreshWalls(T); const s = new BattleSim({ T, seed: 3, siege, sides: [side('ming', 'tiongkok', att), side('joseon', 'korea', def, false)] }); s.begin(); return s; };
const put = (s, u, x, y, a) => { Object.assign(u, { x, y, a, path: [], order: null, speedNow: 0 }); u.inTown = TR.insideTown(s.T, x, y); s.snapSoldiers(u); };
const steps = (s, sec, stop) => { for (let i = 0; i < sec * 20 && !s.over; i++) { s.step(); if (stop?.()) return true; } return false; };
const south = s => s.T.parts.find(p => p.kind === 'gate' && p.tier === 0 && p.ny > 0);

{ // forts: every culture has its own; tiers, moats and doors follow the data
  for (const [c, k] of Object.entries(FORT_OF)) for (const lv of [1, 2, 3]) { const T = TR.generateTerrain({ walls: lv, seed: 5, culture: c }), F = FORTS[k]; assert.equal(T.fort, k); assert.equal(!!T.moat, F.moat > 0); assert.equal(!!T.inner, F.tiers[lv - 1] > 1); assert.equal(T.parts.some(p => p.kind === 'gate'), F.gates); assert.equal(TR.connected(T, 1000, 1200, 1000, 400), !F.gates, `${c}: closed gates keep strangers out`); }
  const T = TR.generateTerrain({ walls: 2, seed: 5, culture: 'tiongkok' }), g = T.gates[0]; assert(TR.isBlocked(T, g.x, g.y) && !TR.isBlocked(T, g.x, g.y, true), 'a closed gate opens only for its own people');
  const all = TR.planPath(T, 1000, 900, 1000, 500), own = TR.planPath(T, 1000, 900, 1000, 500, true); assert(all.at(-1)[1] > g.y, 'strangers stop before the gate'); assert(Math.abs(own.at(-1)[1] - 500) < 1, 'defenders walk through');
}
{ // a ram is much faster than axes; the broken gate lets everyone in
  const time = gear => { const s = town('tiongkok', 1, ['chn_tombak'], ['kor_tombak'], { stage: 0, gear }), u = s.units[1], g = south(s); s.units[2].x = 700; put(s, s.units[2], 700, 330, 0); put(s, u, g.x, g.y + 60, -Math.PI / 2); assert.equal(u.gear || null, gear.ram ? 'ram' : null); assert(s.orderPart(u, g)); assert(steps(s, 400, () => g.down), 'the gate must break'); assert(TR.connected(s.T, 1000, 1200, 1000, 500)); return s.time; };
  const ram = time({ ram: 1 }), axes = time({}); assert(ram * 2 < axes, `ram ${ram.toFixed(0)} s, axes ${axes.toFixed(0)} s`);
}
{ // climbing: with ladders anywhere, on terraces without them, never up bare stone; hacking at a wall across a moat is refused
  const s = town('tiongkok', 1, ['chn_tombak', 'chn_perisai', 'chn_kav'], ['kor_tombak'], { stage: 0, gear: { ladder: 1 } }), w = s.T.parts.find(p => p.kind === 'wall' && p.ny > 0), l = s.units.find(u => u.gear === 'ladder'), bare = s.units.find(u => u.side === 0 && !u.isGen && u !== l && u.mount === 'foot');
  put(s, s.units.at(-1), 700, 330, 0); assert.equal(siegeTask(s, l, w), 'climb'); assert.equal(siegeTask(s, bare, w), 'breach'); put(s, l, w.x, w.y + 50, -Math.PI / 2); s.orderPart(l, w); assert(steps(s, 60, () => l.inTown && !l.climb), 'the ladder party gets over the wall'); assert.equal(siegeTask(s, bare, w), 'climb', 'others follow on the same ladders');
  const j = town('jepang', 2, ['chn_tombak'], ['kor_tombak'], { stage: 0, gear: {} }), u = j.units[1], v = j.T.parts.find(p => p.kind === 'wall' && p.ny > 0 && p.tier === 0), men = u.men; put(j, j.units.at(-1), 700, 330, 0); put(j, u, v.x, v.y + 50, -Math.PI / 2); j.orderPart(u, v); assert(steps(j, 90, () => u.inTown && !u.climb), 'terraces can be climbed bare-handed'); assert(u.men < men, 'at a price'); assert(!TR.connected(j.T, u.x, u.y, j.siege.centre.x, j.siege.centre.y), 'and the next terrace is still closed');
  const n = town('nusantara', 1, ['chn_tombak'], ['kor_tombak'], { stage: 0, gear: {} }); assert.equal(siegeTask(n, n.units[1], n.T.parts.find(p => p.kind === 'wall')), null);
}
{ // towers and hot oil hurt those before the gate, until the attackers hold them
  const s = town('tiongkok', 2, ['chn_tombak'], ['kor_tombak'], { stage: 0, gear: {} }), u = s.units[1], g = south(s); put(s, s.units.at(-1), 700, 330, 0); put(s, u, g.x, g.y + 60, -Math.PI / 2); s.orderPart(u, g); let oil = 0; steps(s, 40, () => { oil += s.events.splice(0).filter(e => e.t === 'oil').length; }); assert(oil >= 2, 'oil is poured'); assert(u.men < u.startMen - 5, 'and arrows fall');
  const q = s.siege.points.find(p => p.kind === 'gate' && p.part === g); put(s, u, q.x, q.y - 10, -Math.PI / 2); steps(s, ASSAULT.takeGate + 2); assert.equal(q.own, 0); assert(g.open, 'a captured gate stands open'); oil = 0; s.events.length = 0; put(s, u, g.x, g.y + 40, -Math.PI / 2); steps(s, 15, () => { oil += s.events.splice(0).filter(e => e.t === 'oil').length; }); assert.equal(oil, 0, 'no oil from a captured gatehouse');
}
{ // the city centre: taken, contested, held to victory
  const s = town('korea', 1, ['chn_tombak', 'chn_perisai'], ['kor_tombak'], { stage: 0, gear: {} }), Q = s.siege, c = Q.centre, u = s.units[1], d = s.units.at(-1); put(s, d, 640, 300, 0); put(s, u, c.x, c.y, Math.PI / 2); d.side = 1;
  steps(s, ASSAULT.takeCentre + 1); assert.equal(c.own, 0); steps(s, 10); const h = Q.hold; assert(h > 8); put(s, d, c.x, c.y + 40, -Math.PI / 2); steps(s, 3); assert(c.fight && Q.hold <= h + 1.5, 'the countdown stops while the centre is contested'); put(s, d, 640, 300, 0); d.engaged = []; put(s, u, c.x, c.y, Math.PI / 2); steps(s, ASSAULT.hold + 5); assert(s.over && s.winner === 0, 'whoever holds the centre takes the city');
}
{ // fire spreads, more slowly in the rain; burnt houses are counted; cannon break stone
  const run = rain => { const s = town('nusantara', 1, ['chn_tombak'], ['kor_tombak'], { stage: 0, gear: {} }, { rain }); s.rain = rain; put(s, s.units.at(-1), 640, 640, 0); const h = s.T.houses[2]; for (const q of [[0, 0], [6, 0], [0, 6]]) ignite(s, h.x + q[0], h.y + q[1]); steps(s, 60); return { lit: s.siege.burnt * 100 + [...s.siege.fuel.values()].filter(c => c.fuel < ASSAULT.burnSecs * 0.6).length, share: burntShare(s) }; };
  const dry = run(false), wet = run(true); assert(dry.lit > 0 && dry.share > 0, 'houses burn down'); assert(wet.lit < dry.lit, 'rain holds the fire back');
  const s = town('tiongkok', 2, ['chn_meriam'], ['kor_tombak'], { stage: 0, gear: {} }), u = s.units[1], w = s.T.parts.find(p => p.kind === 'wall' && p.ny > 0); put(s, s.units.at(-1), 700, 330, 0); put(s, u, w.x, w.y + 260, -Math.PI / 2); assert.equal(siegeTask(s, u, w), 'bombard'); s.orderPart(u, w); steps(s, 40); assert(w.hp < w.max, 'shot wears the wall down'); hurtPart(s, w, 1e6); assert(w.down && TR.connected(s.T, 1000, 1200, 1000, 500), 'and a breach is a way in');
}
{ // escalation shows on the field; sappers bring down a wall at the start; a garrison in the rear of the besiegers
  const s = town('tiongkok', 3, ['chn_tombak'], ['kor_tombak'], { stage: 3, gear: { sap: 1 } }); const down = k => s.T.parts.filter(p => p.kind === k && p.down).length, w = down('wall'); assert(w >= 2 && down('tower') >= 3 && s.siege.stage === 3); steps(s, 5); assert(s.siege.burning > 0, 'fires already burn'); assert(down('wall') > w, 'the mine goes off');
  const T = TR.generateTerrain({ terrain: 'dataran', walls: 0, seed: 1 }), a = side('ming', 'tiongkok', ['chn_tombak', 'chn_tombak']); a.units[2].rear = true; const f = new BattleSim({ T, seed: 1, sides: [a, side('joseon', 'korea', ['kor_tombak'])] }); assert(f.units[2].y < 300 && f.units[1].y > 800);
}
{ // review findings: two walls back to back, reserves behind the enemy, garrison beyond the field, sallies, third parties, relief
  for (const lv of [2, 3]) { const s = town('jepang', lv, ['jpn_ashigaru'], ['kor_tombak'], { stage: 0, gear: { ladder: 2 } }), u = s.units[1]; u.gear = 'ladder';
    for (const p of s.T.parts) if (p.kind === 'wall' && p.tier === 0 && siegeTask(s, u, p) === 'climb') { const x = p.x - p.nx * (15 + u.d / 2), y = p.y - p.ny * (15 + u.d / 2), I = s.T.inner; assert(!I || !(x > I.x && x < I.x + I.w && y > I.y && y < I.y + I.h), 'a climb never lands inside the next ring'); } }
  const T = TR.generateTerrain({ terrain: 'dataran', walls: 0, seed: 1 }), a = side('ming', 'tiongkok', Array(20).fill('chn_tombak')); for (let i = 11; i < 21; i++) a.units[i].rear = true;
  const f = new BattleSim({ T, seed: 1, sides: [a, side('joseon', 'korea', Array(20).fill('kor_tombak'))] }), back = f.units.filter(u => u.src.rear), foe = f.units.filter(u => u.side === 1), pos = back.map(u => [u.x, u.y]); assert.equal(back.length, 10);
  for (const u of back) for (const o of [...foe, ...back]) if (o !== u) assert(Math.abs(o.x - u.x) > (o.w + u.d) / 2 - 1 || Math.abs(o.y - u.y) > (o.d + u.d) / 2 - 1, 'reserves do not stand inside other units');
  f.orderMove(back[0], 1000, 1000); f.setDoctrine(0, null); assert.deepEqual(back.map(u => [u.x, u.y]), pos, 'reserves stay behind the enemy before the battle');
}
{ // a garrison that did not fit on the field is not dead
  const { s, pid, a } = camp(); s.provinces[pid].buildings.tembok = 3; const g = R.garrisonUnits(s, pid), b = M.battleAt(s, a, pid); const res = { winner: 'def', att: [], def: g.slice(0, 1).map((u, i) => ({ army: 'garrison', idx: 0, menLeft: u.men })), genDead: {} };
  M.applyBattle(s, b, res); assert.equal(s.provinces[pid].garrisonDmg, 0, 'who did not fight is not lost');
}
{ // a relief army sent by the AI fights the besiegers instead of standing before their camp
  const s = newGame('ming', { seed: 7 }), pid = 'thanglong', o = 'daiviet'; D.declareWar(s, 'ming', o, { noCascade: true }); const base = R.factionArmies(s, 'ming')[0], u = base.units[0];
  for (const k of Object.keys(s.armies)) if (k !== base.id && ['ming', o].includes(s.armies[k].faction)) delete s.armies[k];
  const men = n => Array.from({ length: n }, () => ({ ...u })); base.prov = 'guangxi'; base.units = men(3); base.moves = 3; R.touch(s); assert(SG.besiege(s, base, pid));
  s.armies.r1 = { ...structuredClone(base), id: 'r1', faction: o, prov: 'thanhhoa', moves: 3, units: men(20) }; s.armies.r1.general.fig = null; s.provinces.thanhhoa.owner = o; s.factions[o].gold = 0; R.touch(s);
  let relief = 0; await aiTurn(s, o, { battle: async b => { if (b.relief || b.sally) relief++; return M.autoResolve(s, b); } }); assert(relief >= 1 && !R.siegeOf(s, pid), 'the siege is broken');
}
{ // rebels in the province and strangers are no help to the city; one sally a turn; only the besieger owns his engines
  const { s, pid, a, o } = camp(); SG.besiege(s, a, pid); s.sieges[pid].gear.ram = 2;
  const own = R.factionArmies(s, o)[0]; own.prov = pid; own.units = Array.from({ length: 12 }, () => ({ t: 'kor_tombak', men: UNITS.kor_tombak.men, xp: 0 })); const reb = structuredClone(own); reb.id = 'reb1'; reb.faction = 'rebels'; s.armies.reb1 = reb; R.touch(s);
  assert.deepEqual(SG.shutIn(s, pid).map(x => x.id), [own.id], 'rebels are not shut in with the city');
  const b = SG.sallyBattle(s, pid, o); assert(b && !b.attacker.armies.includes('reb1') && !(b.rear || []).includes('reb1')); const res = M.autoResolve(s, b); M.applyBattle(s, b, res); if (s.sieges[pid]) assert.equal(SG.sallyBattle(s, pid, o), null, 'one sally per turn');
}
{ // every army that stormed the city is spent; a beaten party without a way home goes back to its lines
  const { s, pid, a, o } = camp(); const two = structuredClone(a); two.id = 'x2'; two.moves = 3; s.armies.x2 = two; SG.besiege(s, a, pid); two.prov = pid; R.touch(s);
  const b = M.battleAt(s, a, pid); b.attacker.armies = [a.id, 'x2']; a.moves = two.moves = 2;
  for (const n of [...NB[pid], ...SEA[pid]]) s.provinces[n].owner = o; R.touch(s);
  M.applyBattle(s, b, { winner: 'def', att: [], def: [], genDead: {} }); assert(s.armies[a.id] && s.armies.x2 && s.armies[a.id].prov === pid, 'a besieger with no way home stays'); assert.equal(s.armies.x2.moves, 0);
}
{ // whole assaults led by the AI on both sides: every fort and wall level ends, repeats exactly, and leaves nobody standing idle
  const pick = c => { const U = Object.values(UNITS).filter(u => u.culture === c && !u.general && u.tier <= 2), by = k => U.find(u => u.cls === k); return [by('spear'), by('sword') || by('spear'), by('archer') || by('xbow'), by('spear')].map(u => u.id); };
  const run = (c, lv, seed, gear) => { const T = TR.generateTerrain({ terrain: 'dataran', walls: lv, seed, culture: c }), A = side('ming', 'tiongkok', ['chn_tombak', 'chn_perisai', 'chn_perisai', 'chn_busursilang', 'chn_tombak', 'chn_kav']), B = side('joseon', 'korea', pick(c)); A.isPlayer = B.isPlayer = false; const s = new BattleSim({ T, seed, siege: { stage: 0, gear }, sides: [A, B] }); s.begin(); let k = 0; while (!s.over && k++ < 26000) s.step(); return s; };
  const wins = [0, 0]; for (const c of ['tiongkok', 'jepang', 'nusantara', 'stepa']) for (const lv of [1, 2, 3]) { const s = run(c, lv, lv, lv === 2 ? { ladder: 1, ram: 1 } : {}); assert(s.over && s.time < 1150, `${c} ${lv}: the assault got stuck`); wins[s.winner]++; }
  assert(wins[0] > 0 && wins[1] > 0, 'neither side always wins'); const x = run('jepang', 3, 9, { ladder: 2 }), y = run('jepang', 3, 9, { ladder: 2 }); assert.equal(JSON.stringify(x.result()), JSON.stringify(y.result()), 'the same seed gives the same siege'); assert.equal(x.time, y.time);
}
console.log('pengepungan ok: kampanye (pangan, eskalasi, blokade, alat, menyerah, keluar menyerang, bantuan, simpanan) dan pertempuran (4 benteng, gerbang, panjat, minyak, titik rebut, api, terowongan)');
