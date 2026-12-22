// Army movement, battles (auto-resolve + applying results) and conquest.
import { PROV, NB, SEA, pairKey } from './world.js';
import { FACTIONS } from '../data/factions.js';
import { UNITS, GENERAL_UNIT, MOUNTED } from '../data/units.js';
import { FIG } from '../data/figures.js';
import * as R from './rules.js';
import { createArmy, generalName, maxMoves, addMem } from './state.js';
import { makeRng, clamp } from './util.js';
import { figureFalls, realmCount } from './figures.js';
import { T } from '../i18n.js';

// ---------- movement ----------
// Returns map pid -> { cost, path:[pid...], sea:boolean, hostile:boolean }
export function reachable(s, army) {
  const f = army.faction; const out = {};
  if (army.moves <= 0) return out;
  const enterCost = pid => {
    const o = s.provinces[pid].owner;
    if (o === f || R.friendly(s, f, o)) return 1;
    return 'stop';
  };
  // land BFS with move points
  const best = { [army.prov]: army.moves };
  const q = [[army.prov, army.moves, [army.prov]]];
  while (q.length) {
    const [p, mv, path] = q.shift();
    if (p !== army.prov && stopsHere(s, army, p)) continue;
    for (const n of NB[p]) {
      const o = s.provinces[n].owner;
      if (!canEnter(s, f, n)) continue;
      const c = enterCost(n);
      let left;
      if (c === 'stop') { if (mv < 1) continue; left = 0; } else { if (mv < c) continue; left = mv - c; }
      if (best[n] !== undefined && best[n] >= left) continue;
      best[n] = left;
      out[n] = { left, path: [...path, n], route: [...path, n], sea: false, hostile: o !== f && !R.friendly(s, f, o) };
      if (left > 0) q.push([n, left, [...path, n]]);
    }
  }
  // sea moves from any coastal province reached (including start) with moves left
  const starts = [army.prov, ...Object.keys(out).filter(p => out[p].left > 0 && !out[p].hostile)];
  for (const st of starts) {
    if (!PROV[st].coastal) continue;
    const range = R.seaRange(s, f, st, army);
    const dist = { [st]: 0 }; const sq = [[0, st, [st]]];
    while (sq.length) {
      sq.sort((a, b) => a[0] - b[0]);
      const [d, p, path] = sq.shift();
      for (const n of SEA[p]) {
        const hop = R.monsoonBonus(s, p, n) ? 0.6 : 1.4;
        const nd = d + hop; if (nd > range + 1e-9) continue;
        if (dist[n] !== undefined && dist[n] <= nd) continue;
        dist[n] = nd;
        const landPath = st === army.prov ? [army.prov] : out[st].path;
        if (canEnter(s, f, n) && (!out[n] || out[n].sea) && (!out[n] || out[n].route.length > path.length + 1)) {
          const o = s.provinces[n].owner;
          out[n] = { left: R.hasTech(s, f, 'armada') ? 1 : 0, path: [...landPath, n], route: [...landPath, ...path.slice(1), n], sea: true, hostile: o !== f && !R.friendly(s, f, o) };
        }
        // ships may pass by any coast, but only continue sailing from non-hostile coasts
        const o2 = s.provinces[n].owner;
        if (o2 === f || R.friendly(s, f, o2) || !hasEnemyArmy(s, f, n)) sq.push([nd, n, [...path, n]]);
      }
    }
  }
  delete out[army.prov];
  return out;
}
function hasEnemyArmy(s, f, pid) { return Object.values(s.armies).some(a => a.prov === pid && R.atWar(s, f, a.faction)); }
function stopsHere(s, army, pid) {
  // entering hostile territory or a province with enemies ends movement
  const o = s.provinces[pid].owner;
  if (o !== army.faction && !R.friendly(s, army.faction, o)) return true;
  return hasEnemyArmy(s, army.faction, pid);
}
export function canEnter(s, f, pid) {
  if (PROV[pid].wild) return false;
  const o = s.provinces[pid].owner;
  if (o === f || R.friendly(s, f, o) || R.atWar(s, f, o)) return true;
  return false; // peace: no military access
}
// Is entering this province possible after declaring war? (for UI prompts)
export function needsWarToEnter(s, f, pid) {
  const o = s.provinces[pid].owner;
  return !PROV[pid].wild && o !== f && !R.friendly(s, f, o) && !R.atWar(s, f, o) ? o : null;
}

// Move an army to a reachable destination. Returns { battle } when a fight blocks the way.
// Optional observer for army steps (the campaign map uses it to animate marches).
export const hooks = { move: null };

export function moveArmyTo(s, army, dest) {
  const r = reachable(s, army)[dest];
  if (!r) return { error: T("Tidak bisa ke sana") };
  const res = stepMove(s, army, r.path);
  if (!res) army.moves = army.prov === dest ? r.left : 0;
  return res || { done: true };
}

// Walk the army along a path. Returns { battle } if a battle is needed at the next step, otherwise null.
export function stepMove(s, army, path) {
  // path[0] is current province
  for (let i = 1; i < path.length; i++) {
    const nxt = path[i];
    const b = battleAt(s, army, nxt);
    if (b) { army.pendingPath = path.slice(i); return { battle: b }; }
    const o = s.provinces[nxt].owner;
    army.from = army.prov; army.prov = nxt;
    hooks.move?.(army, army.from, nxt);
    if (R.atWar(s, army.faction, o) && o !== army.faction) {
      // undefended enemy province: capture
      captureProvince(s, nxt, army.faction);
      army.moves = 0; break;
    }
  }
  R.touch(s);
  return null;
}

// Build a battle description if moving into pid triggers a fight.
export function battleAt(s, army, pid) {
  const f = army.faction; const o = s.provinces[pid].owner;
  const enemies = Object.values(s.armies).filter(a => a.prov === pid && R.atWar(s, f, a.faction));
  const hostileOwner = o !== f && R.atWar(s, f, o);
  let garrison = [];
  if (hostileOwner && o !== 'rebels') garrison = R.garrisonUnits(s, pid);
  if (!enemies.length && !garrison.length) return null;
  // main defender: owner if hostile, else strongest enemy army
  let defFaction = hostileOwner ? o : enemies.sort((a, b) => R.armyPower(b) - R.armyPower(a))[0].faction;
  const defArmies = enemies.sort((a, b) => (b.faction === defFaction) - (a.faction === defFaction) || R.armyPower(b) - R.armyPower(a));
  const walls = hostileOwner && o !== 'rebels' ? (s.provinces[pid].buildings.tembok || 0) : 0;
  return {
    pid, terrain: PROV[pid].terrain, walls, season: s.turn % 2 === 0 ? 'timur' : 'barat',
    attacker: { faction: f, armies: [army.id] },
    defender: { faction: defFaction, armies: defArmies.map(a => a.id), garrison: garrison.length ? o : null },
  };
}

// Collect unit lists for a battle (max 20 + general per side)
export function battleSides(s, b) {
  const side = (desc) => {
    const units = [];
    for (const aid of desc.armies) {
      const a = s.armies[aid]; if (!a) continue;
      const G = GENERAL_UNIT[R.armyCulture(a)];
      if (!units.some(u => u.general)) units.push({ t: G.id, men: G.men * (a.genHp ?? 1), xp: a.general.stars, general: true, army: aid, idx: -1, faction: a.faction, genName: a.general.name, stars: a.general.stars, genTrait: a.general.fig ? FIG[a.general.fig]?.gt : null, fig: a.general.fig || null });
      a.units.forEach((u, i) => units.push({ ...u, army: aid, idx: i, faction: a.faction }));
    }
    if (desc.garrison) R.garrisonUnits(s, b.pid).forEach((u, i) => units.push({ ...u, army: 'garrison', idx: i, faction: desc.garrison }));
    // cap 21 (general + 20)
    return units.slice(0, 21);
  };
  return { att: side(b.attacker), def: side(b.defender) };
}

// ---------- auto resolve ----------
export function autoResolve(s, b, rngSeed) {
  const rng = makeRng(rngSeed ?? (s.rng + s.turn * 7919));
  const sides = battleSides(s, b);
  const pw = list => list.reduce((t, u) => t + R.unitPower(u), 0);
  let pa = pw(sides.att), pd = pw(sides.def);
  // modifiers
  pd *= 1 + 0.25 * b.walls;
  const lead = (list, f) => (list.find(u => u.general)?.genTrait ? 1.06 : 1) * (realmCount(s, f, 'army') ? 1.04 : 1);
  pa *= lead(sides.att, b.attacker.faction); pd *= lead(sides.def, b.defender.faction);
  const TX = b.terrain;
  const cavShare = list => list.filter(u => MOUNTED.has(UNITS[u.t].cls)).length / Math.max(1, list.length);
  if (TX === 'hutan' || TX === 'rawa' || TX === 'gunung') pa *= 1 - 0.2 * cavShare(sides.att);
  if (TX === 'stepa' || TX === 'gurun' || TX === 'dataran') pa *= 1 + 0.1 * cavShare(sides.att);
  const ga = s.armies[b.attacker.armies[0]]?.general?.stars || 0; pa *= 1 + 0.05 * ga;
  const gdArmy = s.armies[b.defender.armies[0]]; if (gdArmy) pd *= 1 + 0.05 * (gdArmy.general?.stars || 0);
  pa *= 0.85 + rng() * 0.3; pd *= 0.85 + rng() * 0.3;
  if (b.defender.faction === 'daiviet' && (TX === 'hutan' || TX === 'bukit')) pd *= 1.1;
  const attWins = pa > pd;
  const ratio = attWins ? pd / pa : pa / pd; // 0..1, closeness
  const winLoss = 0.08 + 0.32 * ratio, loseLoss = 0.35 + 0.4 * ratio;
  const res = { winner: attWins ? 'att' : 'def', att: [], def: [], genDead: { att: false, def: false }, auto: true };
  const apply = (list, loss, key) => {
    for (const u of list) {
      const l = clamp(loss * (0.7 + rng() * 0.6), 0, 1);
      res[key].push({ army: u.army, idx: u.idx, general: !!u.general, menLeft: Math.max(0, Math.round(u.men * (1 - l))) });
    }
  };
  apply(sides.att, attWins ? winLoss : loseLoss, 'att');
  apply(sides.def, attWins ? loseLoss : winLoss, 'def');
  res.genDead.att = !attWins && rng() < 0.12; res.genDead.def = attWins && rng() < 0.12;
  s.rng = (s.rng + 1013904223) >>> 0;
  return res;
}

// ---------- applying results ----------
export function applyBattle(s, b, res) {
  const attF = b.attacker.faction, defF = b.defender.faction;
  const log = [];
  const touchArmies = new Set();
  for (const key of ['att', 'def']) {
    for (const r of res[key]) {
      if (r.army === 'garrison') continue;
      const a = s.armies[r.army]; if (!a) continue;
      touchArmies.add(a.id);
      if (r.general) { const g = GENERAL_UNIT[R.armyCulture(a)]; a.genHp = clamp(r.menLeft / g.men, 0.3, 1); continue; }
      const u = a.units[r.idx]; if (!u) continue;
      u.men = r.menLeft; u.xp = Math.min(3, (u.xp || 0) + (r.menLeft > 0 ? 0.34 : 0));
    }
  }
  // garrison damage
  const gRes = res.def.filter(r => r.army === 'garrison');
  if (gRes.length) {
    const g = R.garrisonUnits(s, b.pid);
    const before = g.reduce((t, u) => t + UNITS[u.t].men, 0) || 1;
    const after = gRes.reduce((t, r) => t + r.menLeft, 0);
    s.provinces[b.pid].garrisonDmg = clamp(1 - after / before, 0, 1);
  }
  // remove dead units; handle generals
  for (const aid of touchArmies) {
    const a = s.armies[aid];
    a.units = a.units.filter(u => u.men >= Math.max(2, UNITS[u.t].men * 0.08));
    const side = b.attacker.armies.includes(aid) ? 'att' : 'def';
    const primary = (side === 'att' ? b.attacker.armies[0] : b.defender.armies[0]) === aid;
    if (primary && res.genDead[side]) {
      log.push(T('{0} gugur dalam pertempuran.', a.general.name));
      if (a.general.fig) figureFalls(s, a.general.fig);
      a.general = { name: generalName(s, a.faction), stars: 0 }; a.genHp = 1;
      s.factions[a.faction].wibawa = clamp(s.factions[a.faction].wibawa - 2, 0, 100);
    }
  }
  const attWon = res.winner === 'att';
  const winF = attWon ? attF : defF, loseF = attWon ? defF : attF;
  // generals gain stars
  const winArmy = s.armies[attWon ? b.attacker.armies[0] : b.defender.armies[0]];
  if (winArmy) winArmy.general.stars = Math.min(5, winArmy.general.stars + (winArmy.general.stars < 2 ? 1 : 0.5));
  // prestige & war score
  const major = f => FACTIONS[f]?.playable;
  if (s.factions[winF]) s.factions[winF].wibawa = clamp(s.factions[winF].wibawa + (major(loseF) ? 3 : 1.5), 0, 100);
  if (s.factions[loseF]) s.factions[loseF].wibawa = clamp(s.factions[loseF].wibawa - 2, 0, 100);
  const wk = pairKey(attF, defF);
  if (s.wars[wk]) s.wars[wk].score[winF] = (s.wars[wk].score[winF] || 0) + 1;
  if (winF === s.player) s.stats.battlesWon++; else if (loseF === s.player) s.stats.battlesLost++;

  // losers retreat or are destroyed
  const loserArmies = attWon ? b.defender.armies : b.attacker.armies;
  for (const aid of loserArmies) {
    const a = s.armies[aid]; if (!a) continue;
    if (!a.units.length) { log.push(T("Pasukan {0} hancur.", a.general.name)); delete s.armies[aid]; continue; }
    if (!attWon) { a.moves = 0; a.pendingPath = null; continue; } // attacker stays where it was
    const dest = retreatTarget(s, a);
    if (dest) { a.prov = dest; a.moves = 0; log.push(T("Sisa pasukan {0} mundur ke {1}.", a.general.name, PROV[dest].name)); }
    else { log.push(T("Pasukan {0} terkepung dan menyerah.", a.general.name)); delete s.armies[aid]; }
  }
  // empty winner armies (pyrrhic) are removed too
  for (const aid of [...b.attacker.armies, ...b.defender.armies]) { const a = s.armies[aid]; if (a && !a.units.length) delete s.armies[aid]; }

  // attacker advances / captures
  let captured = false;
  const att = s.armies[b.attacker.armies[0]];
  if (attWon && att) {
    const stillEnemies = Object.values(s.armies).some(a => a.prov === b.pid && R.atWar(s, attF, a.faction));
    if (!stillEnemies) {
      att.from = att.prov; att.prov = b.pid; att.moves = 0;
      const o = s.provinces[b.pid].owner;
      if (o !== attF && R.atWar(s, attF, o)) {
        const gLeft = R.garrisonUnits(s, b.pid).length;
        void gLeft; captureProvince(s, b.pid, attF); captured = true;
      }
    }
  }
  if (att) { att.moves = 0; att.pendingPath = null; }
  R.touch(s);
  return { log, captured, winner: winF, loser: loseF };
}

function retreatTarget(s, a) {
  const opts = NB[a.prov].filter(n => {
    const o = s.provinces[n].owner;
    return (o === a.faction || R.friendly(s, a.faction, o)) && !hasEnemyArmy(s, a.faction, n);
  });
  if (!opts.length) {
    const sea = SEA[a.prov].filter(n => s.provinces[n].owner === a.faction && !hasEnemyArmy(s, a.faction, n));
    return sea[0] || null;
  }
  return opts.sort((x, y) => (s.provinces[y].owner === a.faction) - (s.provinces[x].owner === a.faction))[0];
}

export function captureProvince(s, pid, newOwner) {
  const P = s.provinces[pid]; const old = P.owner;
  if (old === newOwner) return;
  if (newOwner === 'rebels') { P.prevOwner = old; P.rebelTurns = 0; }
  P.owner = newOwner; P.recent = 6; P.unrest = 0; P.garrisonDmg = 0.6; P.build = null; P.orderMods = [];
  if (P.buildings.tembok) P.buildings.tembok = Math.max(0, P.buildings.tembok - 1);
  if (newOwner === s.player) s.stats.captured++;
  const of = s.factions[old];
  if (of) {
    of.wibawa = clamp(of.wibawa - (PROV[pid].capital ? 8 : 3), 0, 100);
    addMem(s, old, newOwner, 'rebut', T("Merebut wilayah kami"), -25);
  }
  if (s.factions[newOwner]) {
    s.factions[newOwner].alive = true;
    s.factions[newOwner].gold += 60 * P.level; // plunder
    s.factions[newOwner].wibawa = clamp(s.factions[newOwner].wibawa + 2, 0, 100);
    if (!s.factions[newOwner].capital) s.factions[newOwner].capital = pid;
  }
  s.log.push({ turn: s.turn, text: T("{0} merebut {1} dari {2}.", FACTIONS[newOwner].name, PROV[pid].name, FACTIONS[old]?.name || T("penguasa lama")), fac: [newOwner, old], type: 'capture' });
  R.touch(s);
  if (of && of.capital === pid) {
    const rest = R.ownedProvinces(s, old);
    if (rest.length) {
      of.capital = rest.slice().sort((a, b) => s.provinces[b].level - s.provinces[a].level)[0];
      of.wibawa = clamp(of.wibawa - 10, 0, 100);
      s.log.push({ turn: s.turn, text: T("{0} kehilangan ibu kota dan pindah ke {1}.", FACTIONS[old].name, PROV[of.capital].name), fac: [old], type: 'capital' });
    } else of.capital = null;
  }
  checkDestroyed(s, old);
}

export function checkDestroyed(s, f) {
  const fs = s.factions[f]; if (!fs || !fs.alive || f === 'rebels') return;
  if (R.ownedProvinces(s, f).length) return;
  // armies without land: disband
  for (const a of R.factionArmies(s, f)) delete s.armies[a.id];
  fs.alive = false;
  for (const k of Object.keys(s.wars)) if (k.split('|').includes(f)) delete s.wars[k];
  for (const k of Object.keys(s.alliances)) if (k.split('|').includes(f)) delete s.alliances[k];
  for (const k of Object.keys(s.trade)) if (k.split('|').includes(f)) delete s.trade[k];
  delete s.vassals[f]; for (const v in s.vassals) if (s.vassals[v] === f) delete s.vassals[v];
  delete s.tributeMing[f];
  s.log.push({ turn: s.turn, text: T("{0} telah runtuh.", FACTIONS[f].name), fac: [f], type: 'fall' });
  if (f === s.player) s.defeated = true;
  R.touch(s);
}

// ---------- army management ----------
export function recruit(s, pid, unitId) {
  const P = s.provinces[pid]; const f = P.owner;
  const opt = R.recruitOptions(s, pid).find(o => o.d.id === unitId);
  if (!opt || !opt.ok) return { ok: false, reason: opt?.reason || T("Tidak tersedia") };
  let army = Object.values(s.armies).find(a => a.prov === pid && a.faction === f && a.units.length < R.MAX_UNITS);
  if (!army) {
    if (R.factionArmies(s, f).length >= R.maxArmies(s, f)) return { ok: false, reason: T("Batas pasukan ({0}) tercapai", R.maxArmies(s, f)) };
    army = createArmy(s, f, pid, [], makeRng(s.rng + s.turn));
    army.moves = 0;
  }
  s.factions[f].gold -= opt.cost;
  army.units.push({ t: unitId, men: opt.d.men, xp: 0 });
  R.touch(s);
  return { ok: true, army };
}
export function disband(s, armyId, idx) {
  const a = s.armies[armyId]; if (!a) return;
  a.units.splice(idx, 1);
  if (!a.units.length) delete s.armies[armyId];
  R.touch(s);
}
export function mergeArmies(s, intoId, fromId) {
  const a = s.armies[intoId], b = s.armies[fromId];
  if (!a || !b || a.prov !== b.prov || a.faction !== b.faction) return false;
  const room = R.MAX_UNITS - a.units.length;
  const moved = b.units.splice(0, room);
  a.units.push(...moved);
  a.moves = Math.min(a.moves, b.moves);
  if (b.general?.fig && !a.general?.fig) { const g = a.general; a.general = b.general; b.general = g; }
  if (!b.units.length) delete s.armies[fromId];
  R.touch(s); return true;
}
export function splitArmy(s, armyId, indices) {
  const a = s.armies[armyId]; if (!a || !indices.length || indices.length >= a.units.length) return null;
  if (R.factionArmies(s, a.faction).length >= R.maxArmies(s, a.faction)) return null;
  const set = new Set(indices);
  const moving = a.units.filter((_, i) => set.has(i));
  a.units = a.units.filter((_, i) => !set.has(i));
  const nb = createArmy(s, a.faction, a.prov, [], makeRng(s.rng + s.turn + 17));
  nb.units = moving; nb.moves = a.moves;
  R.touch(s); return nb;
}

// replenishment & attrition at end of turn
export function upkeepArmies(s) {
  const season = s.turn % 2 === 0 ? 'timur' : 'barat';
  for (const a of Object.values(s.armies)) {
    const P = s.provinces[a.prov]; const TX = PROV[a.prov].terrain; const F = FACTIONS[a.faction];
    const own = P.owner === a.faction || R.friendly(s, a.faction, P.owner);
    for (const u of a.units) {
      const d = UNITS[u.t];
      if (own) {
        let rate = 0.08 + 0.04 * (P.buildings.barak ? 1 : 0) + (P.owner === a.faction ? 0.03 * (P.buildings.pemerintahan || 0) : 0);
        u.men = Math.min(d.men, Math.round(u.men + d.men * rate));
      } else {
        let loss = 0.02;
        if (season === 'barat' && (TX === 'hutan' || TX === 'rawa') && !['nusantara', 'tenggara'].includes(F.culture)) loss += 0.04;
        if (season === 'barat' && (TX === 'stepa' || TX === 'gunung') && F.culture !== 'stepa') loss += 0.04;
        if (TX === 'gurun' && !['persia', 'stepa'].includes(F.culture)) loss += 0.03;
        u.men = Math.max(1, Math.round(u.men * (1 - loss)));
      }
    }
    a.genHp = Math.min(1, (a.genHp ?? 1) + 0.25);
    a.units = a.units.filter(u => u.men >= 2);
    if (!a.units.length && a.faction !== 'rebels') { delete s.armies[a.id]; continue; }
    a.moves = maxMoves(a); a.pendingPath = null;
  }
  R.touch(s);
}
