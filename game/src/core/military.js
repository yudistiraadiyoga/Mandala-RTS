// Army movement, battles (auto-resolve + applying results) and conquest.
import { PROV, NB, SEA, pairKey } from './world.js';
import { FACTIONS } from '../data/factions.js';
import { UNITS, GENERAL_UNIT, MOUNTED } from '../data/units.js';
import { FIG } from '../data/figures.js';
import * as R from './rules.js';
import { createArmy, generalName, maxMoves, addMem } from './state.js';
import { makeRng, clamp } from './util.js';
import { siegeOf, stageOf, wallWorth } from './siege.js';
import { BURNT_LOSS, AUTO } from '../data/siege.js';
import { matchup } from '../battle/combat-math.js';
import { figureFalls, realmCount } from './figures.js';
import { newGeneral, generalFx, generalTraits, battleFx, recordBattle } from './generals.js';
import { GEN_TRAITS } from '../data/traits.js';
import { gateOpen } from './agents.js';
import * as G from './geo.js';
import { autoNaval, navalBattle, prizeGold, stormLoss, stormNote } from './naval.js';
import { levy, sendHome, refill } from './population.js';
import { CLASSES, POP_RULES } from '../data/population.js';
import { ZOC } from '../data/geo.js';
import { FLEET } from '../data/naval.js';
import { MARRY } from '../data/diplomacy.js';
import { T, L, M, REFS } from '../i18n/index.js';
REFS.trait = v => L(GEN_TRAITS[v.trait]?.name);

// ---------- movement ----------
// Returns map pid -> { cost, path:[pid...], sea:boolean, hostile:boolean }
export function reachable(s, army) {
  if (s.geo) return G.survey(s, army).cities;
  const f = army.faction; const out = {};
  if (army.moves <= 0) return out;
  const sg = siegeOf(s, army.prov); if (sg && sg.by !== f && R.atWar(s, f, sg.by)) return out; // shut in: only a sally opens the way
  // nomad realms: mostly mounted armies cross steppe and desert at half cost
  const horse = army.units.filter(u => UNITS[u.t]?.mount === 'horse').length;
  const stride = R.fmod(f, 'steppeStride') && army.units.length && horse / army.units.length >= 0.6;
  const enterCost = pid => {
    const o = s.provinces[pid].owner;
    if (o === f || R.canPass(s, f, o)) return stride && (PROV[pid].terrain === 'stepa' || PROV[pid].terrain === 'gurun') ? 0.5 : 1;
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
      if (c === 'stop') { if (mv < 0.5) continue; left = 0; } else { if (mv < c) continue; left = mv - c; }
      if (best[n] !== undefined && best[n] >= left) continue;
      best[n] = left;
      out[n] = { left, path: [...path, n], route: [...path, n], sea: false, hostile: o !== f && !R.canPass(s, f, o) };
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
          out[n] = { left: R.hasTech(s, f, 'armada') ? 1 : 0, path: [...landPath, n], route: [...landPath, ...path.slice(1), n], sea: true, hostile: o !== f && !R.canPass(s, f, o) };
        }
        // ships may pass by any coast, but only continue sailing from non-hostile coasts
        const o2 = s.provinces[n].owner;
        if (o2 === f || R.canPass(s, f, o2) || !hasEnemyArmy(s, f, n)) sq.push([nd, n, [...path, n]]);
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
  if (o !== army.faction && !R.canPass(s, army.faction, o)) return true;
  return hasEnemyArmy(s, army.faction, pid);
}
export function canEnter(s, f, pid) {
  if (PROV[pid].wild) return false;
  const o = s.provinces[pid].owner;
  if (o === f || R.canPass(s, f, o) || R.atWar(s, f, o)) return true;
  return false; // peace: no military access
}
// Is entering this province possible after declaring war? (for UI prompts)
export function needsWarToEnter(s, f, pid) {
  const o = s.provinces[pid].owner;
  return !PROV[pid].wild && o !== f && !R.canPass(s, f, o) && !R.atWar(s, f, o) ? o : null;
}

// Move an army to a reachable destination. Returns { battle } when a fight blocks the way.
// Optional observer for army steps (the campaign map uses it to animate marches).
export const hooks = { move: null };

export function moveArmyTo(s, army, dest) {
  if (s.geo) return march(s, army, { city: dest });
  const r = reachable(s, army)[dest];
  if (!r) return { error: T("Tidak bisa ke sana") };
  const res = stepMove(s, army, r.path);
  if (!res) army.moves = army.prov === dest ? r.left : 0;
  return res || { done: true };
}

// Peta kontinu: berjalan ke kota { city }, pasukan musuh { foe }, bangunan { node: [pid, jenis] }, atau titik { x, y }.
// Perjalanan yang tidak selesai giliran ini disimpan di army.goal dan dilanjutkan saat giliran berakhir.
export function march(s, army, goal) {
  const go = G.advance(s, army, goal); if (go.error) return go;
  if (go.path.length > 1) hooks.move?.(army, go.from, army.prov, go.path);
  if (!go.contact) return go;
  const b = goal.foe ? fieldBattle(s, army, s.armies[goal.foe]) : battleAt(s, army, goal.city);
  if (b) return { battle: b };
  if (!goal.city) return go;
  const o = s.provinces[goal.city].owner; G.settle(s, army, goal.city);
  if (o !== army.faction && R.atWar(s, army.faction, o)) { captureProvince(s, goal.city, army.faction); army.moves = 0; }
  R.touch(s); return go;
}
// Armada lawan armada: pertempuran laut. Pertempuran di lapangan terbuka, di medan tempat musuh berdiri. Pasukan sendiri di dekatnya ikut di kedua pihak.
export function fieldBattle(s, army, foe) {
  if (!foe || !foe.sea !== !army.sea) return null; if (foe.sea) return navalBattle(s, army, foe);
  if (foe.at) return battleAt(s, army, foe.at);
  const near = f => Object.values(s.armies).filter(a => a.faction === f && a !== army && a !== foe && !a.sea && !a.at && G.gap(a, foe) <= ZOC.reinforce).map(a => a.id), P = s.provinces[foe.prov];
  return {
    pid: foe.prov, field: true, x: foe.x, y: foe.y, terrain: G.landAt(foe.x, foe.y), walls: 0, season: s.turn % 2 === 0 ? 'timur' : 'barat', culture: P.culture, religion: P.religion, coastal: !!PROV[foe.prov].coastal, siege: null,
    attacker: { faction: army.faction, armies: [army.id, ...near(army.faction)] }, defender: { faction: foe.faction, armies: [foe.id, ...near(foe.faction)], garrison: null },
  };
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
  // a siege by another enemy: he stands outside the walls and has to be beaten first
  const sg = siegeOf(s, pid), rising = f === 'rebels'; if (sg && !rising && sg.by !== f && R.atWar(s, f, sg.by)) return fieldAtSiege(s, pid, f, [army.id], false);
  const enemies = Object.values(s.armies).filter(a => G.inCity(s, a, pid) && R.atWar(s, f, a.faction) && !(rising && a.faction === sg?.by));
  const hostileOwner = o !== f && R.atWar(s, f, o);
  let garrison = [];
  if (hostileOwner && o !== 'rebels') garrison = R.garrisonUnits(s, pid);
  if (!enemies.length && !garrison.length) return null;
  // main defender: owner if hostile, else strongest enemy army
  let defFaction = hostileOwner ? o : enemies.sort((a, b) => R.armyPower(b) - R.armyPower(a))[0].faction;
  const defArmies = enemies.sort((a, b) => (b.faction === defFaction) - (a.faction === defFaction) || R.armyPower(b) - R.armyPower(a));
  const walls = hostileOwner && o !== 'rebels' ? (s.provinces[pid].buildings.tembok || 0) : 0;
  // the town's look follows its owner (or its people, for rebels)
  const P = s.provinces[pid];
  const culture = FACTIONS[o]?.culture || P.culture, religion = (FACTIONS[o]?.culture ? FACTIONS[o].religion : null) || P.religion;
  return {
    pid, terrain: PROV[pid].terrain, walls, season: s.turn % 2 === 0 ? 'timur' : 'barat', culture, religion, coastal: !!PROV[pid].coastal,
    siege: hostileOwner && garrison.length ? (sg ? { stage: stageOf(sg), gear: sg.by === f ? { ...sg.gear } : {}, hungry: sg.food <= 0, open: gateOpen(s, pid, f) } : { stage: 0, gear: {}, hungry: false, open: gateOpen(s, pid, f) }) : null,
    attacker: { faction: f, armies: [army.id, ...Object.values(s.armies).filter(a => a !== army && a.faction === f && G.inCity(s, a, pid)).map(a => a.id)] },
    defender: { faction: defFaction, armies: defArmies.map(a => a.id), garrison: garrison.length ? o : null },
  };
}

// The open battle around a besieged city: a relieving army, a sally of the besieged, or both at once. The garrison joins when the
// city belongs to the attacker or his friend; it and the armies inside strike from behind (b.rear).
export function fieldAtSiege(s, pid, f, lead, sally) {
  const sg = siegeOf(s, pid), P = s.provinces[pid], o = P.owner, ours = R.friendly(s, f, o);
  const inside = ours ? Object.values(s.armies).filter(a => G.inCity(s, a, pid) && a.faction !== sg.by && !lead.includes(a.id) && R.friendly(s, a.faction, o) && R.atWar(s, a.faction, sg.by)).map(a => a.id) : [];
  const garrison = ours && R.garrisonUnits(s, pid).length ? o : null;
  return {
    pid, terrain: PROV[pid].terrain, walls: 0, season: s.turn % 2 === 0 ? 'timur' : 'barat', culture: P.culture, religion: P.religion, coastal: !!PROV[pid].coastal, siege: null,
    [sally ? 'sally' : 'relief']: true, rear: sally ? [] : [...inside, ...(garrison ? ['garrison'] : [])],
    attacker: { faction: f, armies: [...lead, ...inside], garrison },
    defender: { faction: sg.by, armies: Object.values(s.armies).filter(a => a.faction === sg.by && G.inCity(s, a, pid)).sort((a, b) => R.armyPower(b) - R.armyPower(a)).map(a => a.id), garrison: null },
  };
}

// Collect unit lists for a battle (max 20 + general per side)
export function battleSides(s, b) {
  const side = (desc) => {
    const units = [];
    for (const aid of desc.armies) {
      const a = s.armies[aid]; if (!a) continue;
      const G = GENERAL_UNIT[R.armyCulture(a)];
      if (!units.some(u => u.general)) units.push({ t: G.id, men: G.men * (a.genHp ?? 1), xp: a.general.stars, general: true, army: aid, idx: -1, faction: a.faction, genName: a.general.name, stars: a.general.stars, genTraits: generalTraits(a.general), genFx: generalFx(a.general), fig: a.general.fig || null });
      a.units.forEach((u, i) => units.push({ ...u, army: aid, idx: i, faction: a.faction }));
    }
    if (desc.garrison) R.garrisonUnits(s, b.pid).forEach((u, i) => units.push({ ...u, army: 'garrison', idx: i, faction: desc.garrison }));
    if (b.rear?.length && desc === b.attacker) for (const u of units) if (b.rear.includes(u.army)) u.rear = true;
    // cap 21 (general + 20)
    return units.slice(0, 21);
  };
  return { att: side(b.attacker), def: side(b.defender) };
}

// ---------- auto resolve ----------
export function autoResolve(s, b, rngSeed) {
  const rng = makeRng(rngSeed ?? (s.rng + s.turn * 7919));
  const sides = battleSides(s, b); if (b.naval) { const res = autoNaval(s, b, sides, (rngSeed ?? (s.rng + s.turn * 7919)) >>> 0); s.rng = (s.rng + 1013904223) >>> 0; return res; }
  const pw = list => list.reduce((t, u) => t + R.unitPower(u), 0);
  let pa = pw(sides.att), pd = pw(sides.def);
  // which weapons meet which bodies: the averages of the battle formulas, within limits so that numbers still count most
  const types = list => list.filter(u => UNITS[u.t]).map(u => ({ d: UNITS[u.t], men: u.men }));
  if (sides.att.length && sides.def.length) pa *= clamp(Math.sqrt(matchup(types(sides.att), types(sides.def))), 0.75, 1.33);
  // modifiers
  const TX = b.terrain;
  const defGen = sides.def.find(u => u.general)?.genFx || {};
  pd *= R.wallPower(b.walls, b.culture, wallWorth(b.siege), R.fmod(b.defender.faction, 'wallHp') + (defGen.wallHp || 0));
  if (b.siege?.hungry) pd *= AUTO.hungry;
  if (b.rear?.length) pa *= AUTO.rear; // caught between two fires
  // realm and commander effects: each point of morale, attack or defence is worth about 1% of power
  const fxPow = (list, f, defending) => {
    const fx = battleFx(f, null); const g = list.find(u => u.general)?.genFx || {};
    for (const k in g) fx[k] = (fx[k] || 0) + g[k];
    const cav = list.filter(u => MOUNTED.has(UNITS[u.t].cls)).length / Math.max(1, list.length);
    const rng = list.filter(u => UNITS[u.t].range).length / Math.max(1, list.length);
    const ele = list.filter(u => UNITS[u.t].cls === 'ele').length / Math.max(1, list.length);
    const forest = TX === 'hutan' || TX === 'bukit' || TX === 'rawa' || TX === 'gunung';
    const enemy = defending ? b.attacker.faction : b.defender.faction;
    let p = (fx.mor || 0) + (fx.atk || 0) + 0.7 * (fx.def || 0) + 0.5 * (fx.infAtk || 0) + cav * (0.6 * (fx.chg || 0) + (fx.cavAtk || 0))
      + rng * 60 * ((fx.acc || 0) + 0.5 * (fx.gunAcc || 0) + 0.5 * (fx.harcherAcc || 0)) + 0.5 * (fx.terror || 0) + 0.3 * (fx.bodyguard || 0)
      + ele * (fx.eleMor || 0) + 6 * (fx.rally || 0) + 4 * (fx.genAura || 0);
    if (forest) p += (fx.forestMor || 0) + (fx.forestAtk || 0);
    if (PROV[b.pid].coastal) p += fx.coastMor || 0;
    if (defending && b.walls) p += fx.defendMor || 0;
    if (!defending && b.walls) p += 30 * (fx.siegeDmg || 0);
    if (enemy === 'rebels') p += fx.rebelAtk || 0;
    return Math.max(0.7, 1 + p / 100) * (realmCount(s, f, 'army') ? 1.04 : 1);
  };
  pa *= fxPow(sides.att, b.attacker.faction, false); pd *= fxPow(sides.def, b.defender.faction, true);
  const cavShare = list => list.filter(u => MOUNTED.has(UNITS[u.t].cls)).length / Math.max(1, list.length);
  if (TX === 'hutan' || TX === 'rawa' || TX === 'gunung') pa *= 1 - 0.2 * cavShare(sides.att);
  if (TX === 'stepa' || TX === 'gurun' || TX === 'dataran') pa *= 1 + 0.1 * cavShare(sides.att);
  const ga = s.armies[b.attacker.armies[0]]?.general?.stars || 0; pa *= 1 + 0.05 * ga;
  const gdArmy = s.armies[b.defender.armies[0]]; if (gdArmy) pd *= 1 + 0.05 * (gdArmy.general?.stars || 0);
  pa *= 0.85 + rng() * 0.3; pd *= 0.85 + rng() * 0.3;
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
  // sizes before the losses, for commanders' records
  const sizeOf = list => list.reduce((t, r) => t + (r.army === 'garrison' ? (R.garrisonUnits(s, b.pid)[r.idx]?.men || 0) : r.general ? 0 : (s.armies[r.army]?.units[r.idx]?.men || 0)), 0);
  b.sizes = { att: sizeOf(res.att), def: sizeOf(res.def) };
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
  const gRes = [...res.def, ...res.att].filter(r => r.army === 'garrison');
  if (gRes.length) {
    const g = R.garrisonUnits(s, b.pid);
    const before = g.reduce((t, u) => t + UNITS[u.t].men, 0) || 1;
    const fought = new Set(gRes.map(r => r.idx)), after = gRes.reduce((t, r) => t + r.menLeft, 0) + g.reduce((t, u, i) => t + (fought.has(i) ? 0 : u.men), 0); // units beyond the size of the field sat it out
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
      a.general = newGeneral(s, a.faction); a.genHp = 1;
      s.factions[a.faction].wibawa = clamp(s.factions[a.faction].wibawa - 2, 0, 100);
    }
  }
  const attWon = res.winner === 'att';
  const winF = attWon ? attF : defF, loseF = attWon ? defF : attF;
  // generals gain stars
  const winArmy = s.armies[attWon ? b.attacker.armies[0] : b.defender.armies[0]];
  if (winArmy) winArmy.general.stars = Math.min(5, winArmy.general.stars + (winArmy.general.stars < 2 ? 1 : 0.5));
  // commanders' records: earned traits
  const forest = b.terrain === 'hutan' || b.terrain === 'rawa';
  const men = key => res[key].reduce((t, r) => t + r.menLeft, 0);
  for (const [key, desc] of [['att', b.attacker], ['def', b.defender]]) {
    const a = s.armies[desc.armies[0]]; if (!a?.general) continue;
    const won = (key === 'att') === attWon;
    const mine = (b.sizes?.[key]) || 1, theirs = (b.sizes?.[key === 'att' ? 'def' : 'att']) || 1;
    const gained = recordBattle(a.general, {
      won, forest, siege: key === 'att' && b.walls > 0, held: key === 'def' && b.walls > 0,
      upset: theirs > mine * 1.6, pyrrhic: won && men(key) < 0.45 * mine,
    });
    for (const t of gained) {
      log.push(T('{0} kini dikenal sebagai "{1}".', a.general.name, L(GEN_TRAITS[t].name)));
      if (a.faction === s.player) s.log.push({ turn: s.turn, msg: M('{0} kini dikenal sebagai "{1}".', a.general.name, { trait: t }), fac: [a.faction], type: GEN_TRAITS[t].bad ? 'bad' : 'good' });
    }
  }

  // prestige & war score
  const major = f => FACTIONS[f]?.playable;
  if (s.factions[winF]) s.factions[winF].wibawa = clamp(s.factions[winF].wibawa + (major(loseF) ? 3 : 1.5), 0, 100);
  if (s.factions[loseF]) s.factions[loseF].wibawa = clamp(s.factions[loseF].wibawa - 2, 0, 100);
  const wk = pairKey(attF, defF);
  if (s.wars[wk]) s.wars[wk].score[winF] = (s.wars[wk].score[winF] || 0) + 1;
  if (winF === s.player) s.stats.battlesWon++; else if (loseF === s.player) s.stats.battlesLost++;

  const prize = b.naval ? prizeGold(b, res) : 0; if (prize && s.factions[winF]) { s.factions[winF].gold += prize; log.push(T('{0} merampas {1} kapal, senilai {2} emas.', FACTIONS[winF].name, res.prizes[res.winner], prize)); }
  // losers retreat or are destroyed
  const loserArmies = attWon ? b.defender.armies : b.attacker.armies;
  for (const aid of loserArmies) {
    const a = s.armies[aid]; if (!a) continue;
    if (!a.units.length) { log.push(T("Pasukan {0} hancur.", a.general.name)); delete s.armies[aid]; continue; }
    if (s.geo ? !attWon && !a.at : !attWon && (a.prov !== b.pid || R.friendly(s, a.faction, s.provinces[b.pid].owner) || a.faction === 'rebels') || s.geo && !attWon && (a.faction === 'rebels' || R.friendly(s, a.faction, s.provinces[b.pid].owner))) { a.moves = 0; a.pendingPath = null; continue; } // attacker stays where it was; a beaten storming party falls back
    const dest = s.geo ? G.retreat(s, a) : retreatTarget(s, a);
    if (!dest && !attWon && siegeOf(s, b.pid)?.by === a.faction) { a.moves = 0; a.pendingPath = null; continue; } // nowhere to go: back to the siege lines
    if (dest) { if (!s.geo) a.prov = dest; a.moves = 0; log.push(b.naval ? T('Sisa armada {0} menyingkir ke lautan dekat {1}.', a.general.name, PROV[dest].name) : T("Sisa pasukan {0} mundur ke {1}.", a.general.name, PROV[dest].name)); }
    else { log.push(T("Pasukan {0} terkepung dan menyerah.", a.general.name)); delete s.armies[aid]; }
  }
  // empty winner armies (pyrrhic) are removed too
  for (const aid of [...b.attacker.armies, ...b.defender.armies]) { const a = s.armies[aid]; if (a && !a.units.length) delete s.armies[aid]; }

  // attacker advances / captures
  let captured = false;
  const att = b.attacker.armies.map(id => s.armies[id]).find(a => a);
  if (attWon && att) {
    const stillEnemies = !b.field && Object.values(s.armies).some(a => G.inCity(s, a, b.pid) && R.atWar(s, attF, a.faction));
    if (b.field) G.place(s, att, b.x, b.y);
    else if (!stillEnemies) {
      att.from = att.prov; att.prov = b.pid; att.moves = 0; if (s.geo) G.settle(s, att, b.pid);
      const o = s.provinces[b.pid].owner;
      if (o !== attF && R.atWar(s, attF, o) && (b.defender.garrison || !R.garrisonUnits(s, b.pid).length)) { captureProvince(s, b.pid, attF); captured = true; }
    }
  }
  for (const id of b.attacker.armies) { const a = s.armies[id]; if (a) { a.moves = 0; a.pendingPath = null; a.goal = null; } }
  if (b.sally && s.sieges[b.pid]) s.sieges[b.pid].sallied = s.turn;
  // fires leave their mark: the largest building besides the seat of government loses a level
  if ((res.burnt || 0) > BURNT_LOSS) {
    const B = s.provinces[b.pid].buildings, k = Object.keys(B).filter(k => k !== 'pemerintahan' && k !== 'tembok' && B[k] > 0).sort((x, y) => B[y] - B[x])[0];
    if (k) { B[k]--; log.push(T('Kebakaran merusak {0}.', R.buildingName(k, b.pid, s))); }
  }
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
  delete s.sieges[pid];
  if (old !== 'rebels' && newOwner !== 'rebels') for (const k of CLASSES) P.pop[k] = Math.round(P.pop[k] * POP_RULES.conquest);
  P.owner = newOwner; P.recent = 6; P.unrest = 0; P.garrisonDmg = 0.6; P.build = null; P.orderMods = [];
  if (P.buildings.tembok) P.buildings.tembok = Math.max(0, P.buildings.tembok - 1);
  if (old && R.claimOn(s, newOwner, old)) P.orderMods.push({ text: "Klaim takhta", v: MARRY.claim.order, turns: MARRY.claim.orderTurns });
  if (newOwner === s.player) s.stats.captured++;
  const of = s.factions[old];
  if (of) {
    of.wibawa = clamp(of.wibawa - (PROV[pid].capital ? 8 : 3), 0, 100);
    if (of.capital === pid) of.lostCapital = s.turn;
    addMem(s, old, newOwner, 'rebut', "Merebut wilayah kami", -25);
  }
  if (s.factions[newOwner]) {
    s.factions[newOwner].alive = true;
    s.factions[newOwner].gold += 60 * P.level; // plunder
    s.factions[newOwner].wibawa = clamp(s.factions[newOwner].wibawa + 2, 0, 100);
    if (!s.factions[newOwner].capital) s.factions[newOwner].capital = pid;
  }
  s.log.push({ turn: s.turn, msg: M("{0} merebut {1} dari {2}.", { fac: newOwner }, { prov: pid }, FACTIONS[old] ? { fac: old } : M("penguasa lama")), fac: [newOwner, old], type: 'capture' });
  R.touch(s);
  if (of && of.capital === pid) {
    const rest = R.ownedProvinces(s, old);
    if (rest.length) {
      of.capital = rest.slice().sort((a, b) => s.provinces[b].level - s.provinces[a].level)[0];
      of.wibawa = clamp(of.wibawa - 10, 0, 100);
      s.log.push({ turn: s.turn, msg: M("{0} kehilangan ibu kota dan pindah ke {1}.", { fac: old }, { prov: of.capital }), fac: [old], type: 'capital' });
    } else of.capital = null;
  }
  checkDestroyed(s, old);
}

export function checkDestroyed(s, f) {
  const fs = s.factions[f]; if (!fs || !fs.alive || f === 'rebels') return;
  if (R.ownedProvinces(s, f).length) return;
  if (FACTIONS[f].seaborne && R.factionArmies(s, f).length) return; // still afloat
  // armies without land: disband
  for (const a of R.factionArmies(s, f)) delete s.armies[a.id];
  fs.alive = false; fs.governors = {};
  for (const k of Object.keys(s.wars)) if (k.split('|').includes(f)) delete s.wars[k];
  for (const k of Object.keys(s.alliances)) if (k.split('|').includes(f)) delete s.alliances[k];
  for (const k of Object.keys(s.trade)) if (k.split('|').includes(f)) delete s.trade[k];
  delete s.vassals[f]; for (const v in s.vassals) if (s.vassals[v] === f) delete s.vassals[v];
  delete s.tributeMing[f];
  for (const k of Object.keys(s.naps)) if (k.split('|').includes(f)) delete s.naps[k];
  for (const k of Object.keys(s.marriages)) if (k.split('|').includes(f)) delete s.marriages[k];
  for (const k of Object.keys(s.claims)) if (k.split('>').includes(f)) delete s.claims[k];
  for (const k of Object.keys(s.access)) if (k.split('>').includes(f)) delete s.access[k];
  s.payments = s.payments.filter(p => p.from !== f && p.to !== f); s.resDeals = s.resDeals.filter(p => p.from !== f && p.to !== f);
  s.log.push({ turn: s.turn, msg: FACTIONS[f].seaborne ? M("Sisa armada {0} berlayar pulang.", { fac: f }) : M("{0} telah runtuh.", { fac: f }), fac: [f], type: 'fall' });
  if (f === s.player) s.defeated = true;
  R.touch(s);
}

// ---------- army management ----------
export function recruit(s, pid, unitId) {
  const P = s.provinces[pid]; const f = P.owner;
  const opt = R.recruitOptions(s, pid).find(o => o.d.id === unitId);
  if (!opt || !opt.ok) return { ok: false, reason: opt?.reason || T("Tidak tersedia") };
  let army = Object.values(s.armies).find(a => a.faction === f && a.units.length < R.MAX_UNITS && G.inCity(s, a, pid));
  if (!army) {
    if (R.factionArmies(s, f).length >= R.maxArmies(s, f)) return { ok: false, reason: T("Batas pasukan ({0}) tercapai", R.maxArmies(s, f)) };
    army = createArmy(s, f, pid, [], makeRng(s.rng + s.turn));
    army.moves = 0;
  }
  s.factions[f].gold -= opt.cost;
  levy(s, pid, opt.d, opt.d.men);
  army.units.push({ t: unitId, men: opt.d.men, xp: 0 });
  R.touch(s);
  return { ok: true, army };
}
export function disband(s, armyId, idx) {
  const a = s.armies[armyId]; if (!a) return;
  const [u] = a.units.splice(idx, 1); if (u) sendHome(s, a.prov, UNITS[u.t], u.men, a.faction);
  if (!a.units.length) delete s.armies[armyId];
  R.touch(s);
}
// A plotting commander does not hand his army over: he must be won back or dismissed first.
export const mergeBlock = (a, b) => [a, b].some(x => x.general && x.general.plot != null) ? T("Panglima yang bersekongkol menolak bergabung") : '';
export function mergeArmies(s, intoId, fromId) {
  const a = s.armies[intoId], b = s.armies[fromId];
  if (!a || !b || !G.together(s, a, b) || a.faction !== b.faction) return false;
  const room = R.MAX_UNITS - a.units.length;
  if (mergeBlock(a, b)) return false;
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
  nb.units = moving; nb.moves = a.moves; if (s.geo) G.beside(s, nb, a);
  R.touch(s); return nb;
}

// replenishment & attrition at end of turn
export function upkeepArmies(s) {
  const season = s.turn % 2 === 0 ? 'timur' : 'barat';
  for (const a of Object.values(s.armies)) {
    const P = s.provinces[a.prov]; const TX = PROV[a.prov].terrain; const F = FACTIONS[a.faction];
    const own = !a.sea && (P.owner === a.faction || R.friendly(s, a.faction, P.owner)), cut = own && siegeOf(s, a.prov); // no recruits reach a besieged city
    const replen = 1 + R.fmod(a.faction, 'replen') + (generalFx(a.general).replen || 0);
    const storm = a.sea ? stormLoss(s, a) : 0; if (storm) stormNote(s, a, storm);
    for (const u of a.units) {
      const d = UNITS[u.t];
      if (cut) continue; if (a.sea) { u.men = Math.max(1, Math.round(u.men * (1 - FLEET.attrition - storm))); continue; }
      if (own) {
        let rate = 0.08 + 0.04 * (P.buildings.barak ? 1 : 0) + (P.owner === a.faction ? 0.03 * (P.buildings.pemerintahan || 0) : 0);
        const want = Math.min(d.men - u.men, Math.round(d.men * rate * replen));
        if (want > 0) u.men += a.faction === 'rebels' ? want : refill(s, a.faction, a.prov, u, want); // replacements are real people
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
