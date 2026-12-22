// Campaign AI: economy, diplomacy, recruitment and army movement for computer factions.
import { PROV, PROV_IDS, NB, SEA } from './world.js';
import { FACTIONS } from '../data/factions.js';
import { UNITS, RANGED, MOUNTED } from '../data/units.js';
import { BUILDINGS, TECHS } from '../data/buildings.js';
import { AI_SIEGE } from '../data/siege.js';
import * as R from './rules.js';
import * as D from './diplomacy.js';
import * as M from './military.js';
import * as S from './siege.js';
import { makeRng } from './util.js';

const hashStr = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0; };

export async function aiTurn(s, f, hooks) {
  const rng = makeRng((s.seed ^ hashStr(f)) + s.turn * 7919);
  const fs = s.factions[f];
  if (!fs.alive) return;
  aiEconomy(s, f, rng);
  aiDiplomacy(s, f, rng);
  aiRecruit(s, f, rng);
  aiUpgrade(s, f, rng);
  aiCourt(s, f);
  await aiMilitary(s, f, rng, hooks);
}

// ---------------- economy ----------------
// What a realm needs in hand: about two turns of gross income. Anything above it is idle money.
export const treasuryCap = inc => Math.max(6000, 2 * (inc.prov + inc.trade + inc.tribute));
// Once builders, scholars and barracks have all they can use, a rich court eases taxes (aiEconomy)
// and spends the idle money on monuments and festivals, which bring a little prestige.
function aiCourt(s, f) {
  const fs = s.factions[f];
  const idle = fs.gold - treasuryCap(R.factionIncome(s, f));
  if (idle <= 0) return;
  fs.gold -= Math.round(idle);
  fs.wibawa = Math.min(100, fs.wibawa + 0.5);
}
function aiEconomy(s, f, rng) {
  const fs = s.factions[f];
  const inc = R.factionIncome(s, f);
  const provs = R.ownedProvinces(s, f);
  const avgOrder = provs.reduce((t, p) => t + R.provinceOrder(s, p).total, 0) / Math.max(1, provs.length);
  if (fs.gold < 0 || inc.net < -50) fs.tax = 'tinggi';
  else if (avgOrder < -1 || fs.gold > treasuryCap(inc)) fs.tax = 'rendah';
  else fs.tax = 'normal';
  if (fs.tax === 'tinggi' && avgOrder < -3) fs.tax = 'normal';
  // bankrupt: disband the most expensive damaged units until the books balance
  let net = inc.net, guard = 30;
  while ((fs.gold < 0 || (net < 0 && fs.gold < -net * 4)) && guard-- > 0) {
    let worst = null;
    for (const a of R.factionArmies(s, f)) a.units.forEach((u, i) => {
      const val = R.unitUpkeep(s, f, u, a) / (0.3 + u.men / UNITS[u.t].men);
      if (!worst || val > worst.val) worst = { a, i, val, up: R.unitUpkeep(s, f, u, a) };
    });
    if (!worst) break;
    M.disband(s, worst.a.id, worst.i); net += worst.up;
  }
  if (fs.gold < -500) fs.gold = -500;
  // research
  if (!fs.research) {
    const avail = Object.keys(TECHS).filter(t => R.techAvailable(s, f, t));
    if (avail.length) {
      const pref = t => (TECHS[t].tree === 'militer' && fs.personality === 'ekspansionis' ? 2 : 0) + (TECHS[t].tree === 'maritim' && fs.personality === 'pedagang' ? 2 : 0) + (TECHS[t].tree === 'pemerintahan' ? 1 : 0) + rng();
      fs.research = { id: avail.sort((a, b) => pref(b) - pref(a))[0], progress: 0 };
    }
  }
  // construction
  const atWar = R.warsOf(s, f).length > 0;
  // spend what the treasury can bear: more projects the richer the realm, but keep a war chest
  const reserve = Math.min(250 + inc.upkeep * (atWar ? 2.5 : 1.2), 300 + fs.gold * 0.35);
  let builds = Math.min(8, (FACTIONS[f].playable ? 2 : 1) + Math.floor(Math.max(0, fs.gold - 1500) / 1400));
  const sorted = provs.slice().sort((a, b) => s.provinces[b].level - s.provinces[a].level);
  for (const pid of sorted) {
    if (builds <= 0) break;
    const P = s.provinces[pid]; if (P.build) continue;
    const frontier = [...NB[pid], ...SEA[pid]].some(n => { const o = s.provinces[n].owner; return o && o !== f && !R.friendly(s, f, o); });
    const ord = R.provinceOrder(s, pid).total;
    const res = R.factionResources(s, f);
    const opts = R.buildOptions(s, pid).filter(o => o.ok && fs.gold - o.cost > reserve);
    if (!opts.length) continue;
    const score = o => {
      let v = { pemerintahan: 10, pasar: 8, pertanian: 7, pelabuhan: 7, barak: 5, panahan: 4, istal: 3, ibadah: 3, tembok: 2, bengkel: 2 }[o.type];
      if (o.type === 'ibadah' && ord <= 1) v += 9;
      if (o.type === 'tembok' && frontier) v += atWar ? 8 : 4;
      if (o.type === 'istal' && (res.has('kuda') || res.has('gajah'))) v += 4;
      if (o.type === 'istal' && FACTIONS[f].culture === 'stepa') v += 6;
      if (o.type === 'barak' && pid === fs.capital) v += 4;
      if (o.type === 'bengkel' && R.hasTech(s, f, 'mesiu')) v += 4;
      if (o.type === 'pelabuhan' && fs.personality === 'pedagang') v += 5;
      if (o.type === 'pelabuhan' && R.fmod(f, 'portIncome') > 0) v += 4;
      if (o.type === 'pertanian' && PROV[pid].terrain === 'sawah' && R.fmod(f, 'sawahIncome') > 0) v += 4;
      if (o.type === 'tembok' && (R.fmod(f, 'wallHp') > 0 || R.fmod(f, 'garrison') > 0)) v += 4;
      if (o.type === 'bengkel' && R.fmod(f, 'cetbang')) v += 5;
      return v - o.cost / (fs.gold > 4000 ? 1500 : 500) + rng() * 2;
    };
    const best = opts.sort((a, b) => score(b) - score(a))[0];
    if (R.startBuilding(s, pid, best.type)) builds--;
  }
}

// ---------------- diplomacy ----------------
function pendingOffer(s, from, type) { return s.offers.some(o => o.from === from && o.type === type); }

function aiDiplomacy(s, f, rng) {
  const fs = s.factions[f]; const F = FACTIONS[f];
  const myP = R.factionPower(s, f);
  // peace
  for (const e of R.warsOf(s, f)) {
    if (e === 'rebels') continue;
    const w = s.wars[[f, e].sort().join('|')]; const turns = s.turn - (w?.start ?? s.turn);
    const theirP = R.factionPower(s, e);
    const wantPeace = (turns >= 6 && myP < theirP * 0.85) || turns >= 24 || (turns >= 10 && rng() < 0.15);
    if (!wantPeace) continue;
    if (e === s.player) { if (!pendingOffer(s, f, 'peace') && rng() < 0.4) s.offers.push({ type: 'peace', from: f, turn: s.turn }); continue; }
    if (D.evaluate(s, 'peace', f, e).ok) D.makePeace(s, f, e);
  }
  // vassal loyalty: an overlord's demands
  // war declaration
  const wars = R.warsOf(s, f).filter(x => x !== 'rebels');
  const aggr = { ekspansionis: 0.1, oportunis: 0.06, pedagang: 0.025, bertahan: 0.02 }[fs.personality] * (F.minor ? 0.4 : 1);
  if (wars.length === 0 || (wars.length === 1 && fs.personality === 'ekspansionis' && rng() < 0.3)) {
    if (s.vassals[f]) { /* vassals don't start wars */ } else if (rng() < aggr) {
      const cands = R.neighborsOf(s, f).filter(n => {
        if (!s.factions[n]?.alive || n === 'rebels' || R.atWar(s, f, n) || R.friendly(s, f, n)) return false;
        if (D.truceUntil(s, f, n) > s.turn) return false;
        if (n === s.player && s.turn < ({ mudah: 16, normal: 8, sulit: 4, maharaja: 2 }[s.difficulty] ?? 8)) return false;
        const rel = D.relation(s, f, n);
        if (rel > (fs.personality === 'ekspansionis' ? 10 : -10)) return false;
        const ratio = myP / Math.max(1, R.factionPower(s, n));
        return ratio > (fs.personality === 'ekspansionis' ? 1.3 : 1.7);
      });
      if (cands.length) {
        const t = cands.sort((a, b) => R.factionPower(s, a) - R.factionPower(s, b))[0];
        D.declareWar(s, f, t);
      }
    }
  }
  if (R.warsOf(s, f).length) return;
  // trade
  if (rng() < (fs.personality === 'pedagang' ? 0.25 : 0.1)) {
    const cands = Object.keys(s.factions).filter(n => n !== f && s.factions[n].alive && n !== 'rebels' && !R.trading(s, f, n) && !R.atWar(s, f, n) && D.relation(s, f, n) > 5 && (R.neighborsOf(s, f).includes(n) || rng() < 0.05));
    if (cands.length) {
      const t = rng.pick(cands);
      if (t === s.player) { if (!pendingOffer(s, f, 'trade')) s.offers.push({ type: 'trade', from: f, turn: s.turn }); }
      else if (D.evaluate(s, 'trade', f, t).ok) D.formTrade(s, f, t);
    }
  }
  // vassalize weak neighbours
  if (!F.minor && rng() < 0.12) {
    const cands = R.neighborsOf(s, f).filter(n => FACTIONS[n]?.minor && s.factions[n].alive && !s.vassals[n] && !R.atWar(s, f, n) && myP > 4 * R.factionPower(s, n));
    if (cands.length) { const t = rng.pick(cands); D.proposeTo(s, 'vassal', f, t); }
  }
  // tribute to Ming
  if (F.minor && !s.tributeMing[f] && rng() < 0.04 && s.factions.ming.alive && D.relation(s, f, 'ming') > 0) D.tributeMission(s, f);
  // alliances
  if (rng() < 0.04) {
    const cands = Object.keys(s.factions).filter(n => n !== f && n !== s.player && s.factions[n].alive && n !== 'rebels' && !R.allied(s, f, n) && D.relation(s, f, n) > 45);
    if (cands.length) { const t = rng.pick(cands); if (D.evaluate(s, 'alliance', f, t).ok) D.formAlliance(s, f, t); }
  }
}

// ---------------- recruitment ----------------
function aiRecruit(s, f, rng) {
  const fs = s.factions[f];
  const inc = R.factionIncome(s, f);
  const wars = R.warsOf(s, f).length > 0;
  const gross = inc.prov + inc.trade + inc.tribute;
  // a rich treasury pays for a bigger, better army
  const rich = Math.max(0, Math.min(0.6, (fs.gold - 2500) / 6000));
  const capFrac = (wars ? 0.85 : 0.58) + rich;
  const quality = 0.8 + Math.min(2.2, fs.gold / 2500);
  let upkeep = inc.upkeep;
  const provs = R.ownedProvinces(s, f).slice().sort((a, b) => (b === fs.capital) - (a === fs.capital) || s.provinces[b].level - s.provinces[a].level);
  let guard = Math.min(26, 10 + Math.floor(fs.gold / 1200));
  while (guard-- > 0) {
    if (fs.gold < 400) break;
    if (upkeep > gross * capFrac * (FACTIONS[f].minor ? 0.8 : 1)) break;
    let done = false;
    for (const pid of provs) {
      const here = Object.values(s.armies).find(a => a.prov === pid && a.faction === f && a.units.length < R.MAX_UNITS);
      if (!here && R.factionArmies(s, f).length >= R.maxArmies(s, f)) continue;
      const opts = R.recruitOptions(s, pid).filter(o => o.ok && fs.gold - o.cost > 150);
      if (!opts.length) continue;
      const army = here;
      const comp = { melee: 0, ranged: 0, mounted: 0, special: 0 };
      for (const u of army?.units || []) comp[cat(UNITS[u.t])]++;
      const n = (army?.units.length || 0) + 1;
      const want = { melee: 0.45, ranged: 0.25, mounted: FACTIONS[f].culture === 'stepa' ? 0.55 : 0.2, special: 0.1 };
      const need = c => want[c] - comp[c] / n;
      const val = o => need(cat(o.d)) * 10 + o.d.tier * quality + (o.regional ? 1 : 0) + rng();
      const pick = opts.slice().sort((a, b) => val(b) - val(a))[0];
      const r = M.recruit(s, pid, pick.d.id);
      if (r.ok) { upkeep += pick.d.upk; done = true; break; }
    }
    if (!done) break;
  }
}
// A rich realm retires its militia for better troops where its barracks allow it.
function aiUpgrade(s, f, rng) {
  const fs = s.factions[f];
  let swaps = Math.min(6, Math.floor((fs.gold - 4500) / 1500));
  if (swaps <= 0) return;
  for (const a of R.factionArmies(s, f).sort((x, y) => R.armyPower(y) - R.armyPower(x))) {
    if (swaps <= 0) break;
    if (s.provinces[a.prov].owner !== f || a.units.length < R.MAX_UNITS) continue;
    const opts = R.recruitOptions(s, a.prov).filter(o => o.ok && o.d.tier >= 2);
    if (!opts.length) continue;
    while (swaps > 0) {
      let wi = -1, wv = 1e9;
      a.units.forEach((u, i) => { const d = UNITS[u.t]; const v = d.tier * 100 + d.cost / 20 + u.men / d.men * 10; if (v < wv) { wv = v; wi = i; } });
      const old = UNITS[a.units[wi].t];
      const better = opts.filter(o => o.d.tier > old.tier && fs.gold - o.cost > 3000 && cat(o.d) === cat(old));
      const pick = (better.length ? better : opts.filter(o => o.d.tier > old.tier + 1 && fs.gold - o.cost > 3000)).sort((x, y) => y.d.tier - x.d.tier || y.d.cost - x.d.cost)[0];
      if (!pick) break;
      M.disband(s, a.id, wi);
      if (!M.recruit(s, a.prov, pick.d.id).ok) break;
      swaps--;
    }
  }
}
function cat(d) {
  if (d.cls === 'gun' || d.cls === 'art' || d.cls === 'rocket' || d.cls === 'ele') return 'special';
  if (MOUNTED.has(d.cls)) return 'mounted';
  if (RANGED.has(d.cls)) return 'ranged';
  return 'melee';
}

// ---------------- military ----------------
function graphPath(s, f, from, goalFn, maxNodes = 400) {
  // BFS over passable provinces we may enter (own, friendly, at war)
  const prev = { [from]: null }; const q = [from]; let n = 0;
  while (q.length && n++ < maxNodes) {
    const p = q.shift();
    if (p !== from && goalFn(p)) { const path = [p]; let c = p; while (prev[c]) { c = prev[c]; path.unshift(c); } return path; }
    for (const nb of [...NB[p], ...SEA[p]]) {
      if (prev[nb] !== undefined || PROV[nb].wild) continue;
      if (!M.canEnter(s, f, nb)) continue;
      prev[nb] = p; q.push(nb);
    }
  }
  return null;
}
function defenseAt(s, f, pid) {
  let d = 0;
  for (const a of Object.values(s.armies)) if (a.prov === pid && R.atWar(s, f, a.faction)) d += R.armyPower(a);
  const o = s.provinces[pid].owner;
  if (o !== f && R.atWar(s, f, o) && o !== 'rebels') d += R.garrisonPower(s, pid, S.wallWorth(R.siegeOf(s, pid)));
  return d;
}
async function aiMilitary(s, f, rng, hooks) {
  const fs = s.factions[f];
  const wars = R.warsOf(s, f);
  // merge armies sharing a province
  for (const a of R.factionArmies(s, f)) {
    if (!s.armies[a.id]) continue;
    const other = R.factionArmies(s, f).find(b => b.id !== a.id && b.prov === a.prov && s.armies[b.id]);
    if (other && a.units.length + other.units.length <= R.MAX_UNITS) M.mergeArmies(s, a.id, other.id);
  }
  const boldness = { ekspansionis: 1.0, oportunis: 1.15, pedagang: 1.3, bertahan: 1.35 }[fs.personality] || 1.2;
  const armies = R.factionArmies(s, f).sort((a, b) => R.armyPower(b) - R.armyPower(a));
  await aiSally(s, f, hooks);
  for (const army of armies) {
    if (!s.armies[army.id] || army.moves <= 0 || !army.units.length) continue;
    const power = R.armyPower(army);
    if (R.siegeOf(s, army.prov)?.by === f && await aiSiege(s, f, army, boldness, hooks)) continue;
    const full = army.units.reduce((t, u) => t + UNITS[u.t].men, 0);
    const cur = army.units.reduce((t, u) => t + u.men, 0);
    const reach = M.reachable(s, army);
    const P = s.provinces[army.prov];
    // weak army: go home to replenish
    if (cur < full * 0.45 && wars.length) {
      if (P.owner !== f) {
        const home = Object.keys(reach).filter(p => s.provinces[p].owner === f && !reach[p].hostile && !R.siegeOf(s, p)).sort((a, b) => reach[b].left - reach[a].left)[0];
        if (home) M.moveArmyTo(s, army, home);
      }
      continue;
    }
    if (!wars.length) {
      if (P.owner !== f && !R.friendly(s, f, P.owner)) {
        const path = graphPath(s, f, army.prov, p => s.provinces[p].owner === f);
        if (path) await advanceAlong(s, army, path, hooks, power, boldness);
      }
      continue;
    }
    // 1) defend threatened own provinces nearby
    let defended = false;
    for (const pid in reach) {
      if (s.provinces[pid].owner !== f || reach[pid].hostile) continue;
      const threat = [...NB[pid]].reduce((t, n) => t + Object.values(s.armies).filter(a => a.prov === n && R.atWar(s, f, a.faction)).reduce((x, a) => x + R.armyPower(a), 0), 0);
      const hasDef = Object.values(s.armies).some(a => a.prov === pid && a.faction === f);
      if (threat > R.garrisonPower(s, pid) * 1.3 && !hasDef && power > threat * 0.6 && (pid === fs.capital || s.provinces[pid].level >= 3)) {
        const r = M.moveArmyTo(s, army, pid); if (r.battle) await fight(s, r.battle, hooks); defended = true; break;
      }
    }
    if (defended) continue;
    // 2) attack a reachable target
    let best = null, bestScore = 0, invest = false;
    for (const pid in reach) {
      const r = reach[pid];
      const o = s.provinces[pid].owner;
      const enemyArmies = Object.values(s.armies).some(a => a.prov === pid && R.atWar(s, f, a.faction));
      if (!r.hostile && !enemyArmies) continue;
      const def = defenseAt(s, f, pid), sg = R.siegeOf(s, pid), help = sg && sg.by !== f && R.friendly(s, f, o) ? insidePower(s, pid) : 0;
      const storm = power + help >= def * boldness * (r.hostile && s.provinces[pid].buildings.tembok && !enemyArmies ? AI_SIEGE.storm : 1);
      if (!storm && !(r.hostile && S.canBesiege(s, army, pid) && power >= def * boldness * AI_SIEGE.invest)) continue;
      let val = 10 + s.provinces[pid].level * 6 + (PROV[pid].capital ? 25 : 0) + (PROV[pid].res ? 6 : 0);
      if (enemyArmies) val += 12;
      if (help) val += 25; else if (!storm) val *= 0.75;
      if (o === s.player) val += 4;
      const sc = val / (1 + r.path.length * 0.4) * (r.sea ? 0.8 : 1);
      if (sc > bestScore) { bestScore = sc; best = pid; invest = !storm; }
    }
    if (best) {
      const res = M.moveArmyTo(s, army, best);
      if (res.battle && invest && S.besiege(s, army, res.battle.pid)) continue;
      if (res.battle) await fight(s, res.battle, hooks);
      continue;
    }
    // 3) march toward the nearest weak enemy province
    const path = graphPath(s, f, army.prov, p => {
      const o = s.provinces[p].owner;
      return o !== f && R.atWar(s, f, o) && defenseAt(s, f, p) * boldness * AI_SIEGE.invest < power;
    });
    if (path) await advanceAlong(s, army, path, hooks, power, boldness);
  }
}

// ---------- sieges ----------
// storm: strength over the usual margin needed to rush a walled city at once; invest: strength that is enough to surround it
const insidePower = (s, pid) => S.shutIn(s, pid).reduce((t, a) => t + R.armyPower(a), 0) + R.garrisonPower(s, pid, 0);
// Our cities under siege: ride out when it can succeed, or while there is still bread.
async function aiSally(s, f, hooks) {
  for (const pid of Object.keys(s.sieges)) {
    const sg = R.siegeOf(s, pid); if (!sg || s.provinces[pid].owner !== f) continue;
    const mine = insidePower(s, pid), foe = S.besiegers(s, pid).reduce((t, a) => t + R.armyPower(a), 0);
    if (mine > foe * 1.15 || (sg.food <= 1 && mine > foe * 0.75)) { const b = S.sallyBattle(s, pid, f); if (b) await fight(s, b, hooks); }
  }
}
// An army before a city: storm it, keep starving it, or leave when a relief army is too strong. True when the turn of the army is over.
async function aiSiege(s, f, army, boldness, hooks) {
  const pid = army.prov, sg = R.siegeOf(s, pid), all = S.besiegers(s, pid).reduce((t, a) => t + R.armyPower(a), 0);
  const relief = NB[pid].reduce((t, n) => t + Object.values(s.armies).filter(a => a.prov === n && a.faction !== 'rebels' && R.atWar(s, f, a.faction)).reduce((x, a) => x + R.armyPower(a), 0), 0);
  if (relief + insidePower(s, pid) > all * AI_SIEGE.flee && relief > all * 0.6) return false; // look for something better, or go home
  const ready = Object.values(sg.gear).some(n => n > 0) || sg.meter >= 2 || !s.provinces[pid].buildings.tembok;
  if (ready && all >= defenseAt(s, f, pid) * boldness * (sg.food <= 1 ? AI_SIEGE.last : AI_SIEGE.press)) { const b = M.battleAt(s, army, pid); if (b) { await fight(s, b, hooks); return true; } }
  S.setWork(s, pid, sg.gear.ladder < 1 ? 'ladder' : sg.gear.ram < 1 ? 'ram' : R.fmod(f, 'siegeDmg') > 0 && sg.gear.sap < 1 ? 'sap' : sg.build);
  army.moves = 0; return true;
}

async function advanceAlong(s, army, path, hooks, power, boldness) {
  const reach = M.reachable(s, army);
  // farthest reachable province along the path
  for (let i = path.length - 1; i >= 1; i--) {
    const pid = path[i]; const r = reach[pid]; if (!r) continue;
    if (r.hostile || Object.values(s.armies).some(a => a.prov === pid && R.atWar(s, army.faction, a.faction))) {
      if (power < defenseAt(s, army.faction, pid) * boldness) {
        if (!S.canBesiege(s, army, pid) || power < defenseAt(s, army.faction, pid) * boldness * AI_SIEGE.invest) continue;
        const res = M.moveArmyTo(s, army, pid); if (res.battle) S.besiege(s, army, res.battle.pid); return;
      }
    }
    const res = M.moveArmyTo(s, army, pid);
    if (res.battle) await fight(s, res.battle, hooks);
    return;
  }
}

export async function fight(s, b, hooks) {
  const res = await hooks.battle(b);
  if (!res) return null; // cancelled (player chose to withdraw before battle)
  const out = M.applyBattle(s, b, res);
  hooks.afterBattle?.(b, res, out);
  return out;
}
export { BUILDINGS };
