// Campaign AI: economy, diplomacy, recruitment and army movement for computer factions.
import { PROV, PROV_IDS, NB, SEA } from './world.js';
import { FACTIONS } from '../data/factions.js';
import { UNITS, RANGED, MOUNTED } from '../data/units.js';
import { BUILDINGS, TECHS, TERRAIN } from '../data/buildings.js';
import { RESOURCES } from '../data/buildings.js';
import { AI_SIEGE } from '../data/siege.js';
import { AI_DIPLO, AI_PEACE, AI_REACH, COALITION, MARRY } from '../data/diplomacy.js';
import * as R from './rules.js';
import * as D from './diplomacy.js';
import * as M from './military.js';
import * as S from './siege.js';
import { addMem } from './state.js';
import { makeRng, hashStr } from './util.js';
import { M as Msg } from '../i18n/index.js';
import * as G from './geo.js';
import { fleetPower } from './naval.js';
import { FLEET } from '../data/naval.js';
import { AI_GEO, ZOC } from '../data/geo.js';
import { popFor } from './population.js';
import { aiAgents, sees } from './agents.js';
import { aiPolitics, people, isPlotting } from './politics.js';

const STRATEGIC = Object.keys(RESOURCES).filter(r => RESOURCES[r].strategic);

export async function aiTurn(s, f, hooks) {
  const rng = makeRng((s.seed ^ hashStr(f)) + s.turn * 7919);
  const fs = s.factions[f];
  if (!fs.alive) return;
  aiEconomy(s, f, rng);
  aiDiplomacy(s, f, rng);
  aiAgents(s, f, rng);
  aiRecruit(s, f, rng);
  aiUpgrade(s, f, rng);
  aiPolitics(s, f, rng);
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
      let v = { pemerintahan: 10, pasar: 8, pertanian: 7, pelabuhan: 7, barak: 5, panahan: 4, istal: 3, ibadah: 3, tembok: 2, bengkel: 2, jalan: 2 }[o.type];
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
const pendingOffer = (s, from, type) => s.offers.some(o => o.from === from && (o.type === type || o.deal?.items.some(it => it.k === type)));
// Sign a deal between two computer realms, or lay it before the player. True when something happened.
function offerDeal(s, d) {
  if (d.items.some(it => D.blocked(s, d, it))) return false;
  if (d.to === s.player) { if (pendingOffer(s, d.from, d.items[0].k)) return false; s.offers.push({ type: 'deal', from: d.from, deal: d, turn: s.turn }); return true; }
  return D.propose(s, d).ok;
}
// Add gold until the other side agrees, if it costs no more than the limit.
function sweeten(s, d, limit) {
  if (d.to === s.player || D.dealValue(s, d).ok) return d;
  const n = D.goldToBalance(s, d); return n > 0 && n <= limit ? { ...d, items: [...d.items, { k: 'gold', by: d.from, n }] } : null;
}

// Everyone who fears the same realm marches on it together, once they are strong enough together.
function aiCoalition(s, f, foe) {
  const free = x => x !== s.player && s.factions[x].alive && !s.vassals[x] && !R.friendly(s, x, foe) && !R.atWar(s, x, foe) && !D.napOf(s, x, foe) && D.truceUntil(s, x, foe) <= s.turn && !R.warsOf(s, x).some(w => w !== 'rebels');
  if (!free(f) || R.ownedProvinces(s, foe).length < COALITION.provs || s.turn - (s.factions[foe].coalition ?? -99) < COALITION.rest) return;
  const mates = R.neighborsOf(s, foe).filter(x => x !== f && x !== 'rebels' && free(x) && D.threatTo(s, x) === foe && D.relation(s, x, f) > -20);
  const sum = [f, ...mates].reduce((t, x) => t + R.factionPower(s, x), 0), busy = R.warsOf(s, foe).filter(w => w !== 'rebels').reduce((t, w) => t + R.factionPower(s, w), 0);
  if (!mates.length && !busy || sum + busy < R.factionPower(s, foe) * COALITION.share) return;
  s.factions[foe].coalition = s.turn; D.declareWar(s, f, foe); for (const m of mates) D.declareWar(s, m, foe, { noCascade: true });
  s.log.push({ turn: s.turn, msg: Msg('Koalisi melawan {0}: {1} kerajaan bangkit bersama.', { fac: foe }, mates.length + 1), fac: [f, foe, ...mates], type: 'war' });
}

// A realm at war that would rather serve than vanish. The terms are the ones it would accept from a player, and worse ones when its throne is about to fall.
function bendKnee(s, f, e, rng) {
  const L0 = AI_PEACE.submit, mine = R.factionPower(s, f), theirs = R.factionPower(s, e); if (f === s.player || !R.atWar(s, f, e) || mine * L0.ratio >= theirs || rng() >= L0.chance) return false;
  const d = { from: f, to: e, items: [{ k: 'vassal', by: f }] }, v = D.dealValue(s, d, f), long = s.turn - (s.wars[[f, e].sort().join('|')]?.start ?? s.turn) >= L0.turns, dire = R.ownedProvinces(s, f).length <= L0.last || long && mine * L0.crush < theirs || s.turn - (s.factions[f].lostCapital ?? -99) <= L0.fallen;
  if (!(dire || long && !R.vassalsOf(s, f).length) || v.blocked || v.score < (dire ? L0.floor : 0) || !offerDeal(s, d)) return false; // its own vassals follow it to the new overlord
  if (s.vassals[f] === e) addMem(s, f, e, 'ampun', 'Mengampuni kami saat kalah', L0.oath); // spared, it keeps its oath for a generation
  return true;
}

function aiDiplomacy(s, f, rng) {
  const fs = s.factions[f]; const F = FACTIONS[f];
  const myP = R.factionPower(s, f), pers = AI_DIPLO[fs.personality] || AI_DIPLO.oportunis;
  // peace: the losing side pays for it, in gold and then in land
  for (const e of R.warsOf(s, f)) {
    if (e === 'rebels') continue;
    const w = s.wars[[f, e].sort().join('|')]; const turns = s.turn - (w?.start ?? s.turn);
    const theirP = R.factionPower(s, e), losing = turns >= 6 && myP < theirP * 0.85;
    // a realm that is being overrun bends the knee instead of vanishing, when the terms are ones it would accept from a player too
    if (turns >= 1 && bendKnee(s, f, e, rng)) return;
    if (!losing && turns < 24 && !(turns >= 10 && rng() < 0.15)) continue;
    if (e === s.player && rng() >= 0.4) continue;
    const d = D.single('peace', f, e);
    if (losing && myP < theirP * 0.6) {
      const n = Math.floor(Math.min(fs.gold * 0.5, 200 + (theirP - myP) * 0.05) / 50) * 50;
      if (e === s.player) { if (n >= 100) d.items.push({ k: 'gold', by: f, n }); }
      else if (!D.dealValue(s, d).ok) {
        const land = R.ownedProvinces(s, f).filter(p => p !== fs.capital && [...NB[p], ...SEA[p]].some(x => s.provinces[x].owner === e)).sort((a, b) => s.provinces[a].level - s.provinces[b].level)[0];
        const paid = sweeten(s, d, fs.gold * 0.6) || (land && sweeten(s, { ...d, items: [...d.items, { k: 'prov', by: f, p: land }] }, fs.gold * 0.6)); if (paid) d.items = paid.items;
      }
    }
    offerDeal(s, d);
  }
  const alive = n => n !== f && n !== 'rebels' && s.factions[n]?.alive, nbs = R.neighborsOf(s, f).filter(alive);
  // a neighbour that outgrows everyone: those who fear the same realm stand together
  const threat = D.threatTo(s, f);
  if (threat && rng() < 0.2) {
    const mates = [...new Set([...nbs, ...R.neighborsOf(s, threat)])].filter(n => alive(n) && n !== threat && !R.friendly(s, f, n) && !R.atWar(s, f, n)).map(n => [n, D.evaluate(s, 'defall', f, n)]).filter(([, e]) => e.ok).sort((a, b) => b[1].score - a[1].score);
    if (mates.length) offerDeal(s, D.single('defall', f, mates[0][0]));
  }
  if (threat && threat !== s.player ? rng() < COALITION.chance : threat && s.turn > 20 && rng() < COALITION.chance / 2) aiCoalition(s, f, threat);
  if (rng() < pers.pact) {
    const n = nbs.filter(n => !R.friendly(s, f, n) && !D.napOf(s, f, n) && !R.atWar(s, f, n) && R.factionPower(s, n) > myP * pers.fear && D.relation(s, f, n) > -35).sort((a, b) => R.factionPower(s, b) - R.factionPower(s, a))[0];
    if (n) { const d = sweeten(s, D.single('nap', f, n), fs.gold * 0.15); if (d) offerDeal(s, d); }
  }
  // an opportunist drops a pact with a much weaker neighbour, and waits for the truce to run out
  if (rng() < pers.drop) { const n = nbs.find(n => D.napOf(s, f, n) && R.factionPower(s, n) * 2.2 < myP); if (n) D.cancelNap(s, f, n); }
  // an alliance nobody needs any more
  if (s.turn - Math.max(0, fs.lastWarTurn) > AI_PEACE.stale && rng() < AI_PEACE.part) { const n = nbs.find(n => D.allianceKind(s, f, n) && !D.sharedFoe(s, f, n) && !D.sharedThreat(s, f, n)); if (n) D.breakAlliance(s, f, n); }
  // war declaration
  const wars = R.warsOf(s, f).filter(x => x !== 'rebels');
  const uneasy = people(s, f).filter(p => isPlotting(p.who)).length ? AI_PEACE.uneasy : 1; // trouble at home comes first
  const idle = s.turn - Math.max(0, fs.lastWarTurn), aggr = pers.war * (F.minor ? 0.4 : 1) * uneasy * Math.min(AI_PEACE.most, 1 + idle / AI_PEACE.calm), maxRel = pers.relation + Math.min(AI_PEACE.relationMax, idle * AI_PEACE.relation), ratio = Math.max(AI_PEACE.ratioMin, pers.ratio - Math.max(0, idle - AI_PEACE.calm) * AI_PEACE.ratio);
  // a claim to the throne of an in-law: ask for submission first, then the sword
  const heirs = nbs.filter(n => R.claimOn(s, f, n) && !R.atWar(s, f, n)); for (const n of heirs) if (!s.vassals[f] && rng() < 0.3 && offerDeal(s, D.single('vassal', f, n))) break;
  if (wars.length === 0 || (wars.length === 1 && fs.personality === 'ekspansionis' && rng() < 0.3)) {
    if (s.vassals[f]) { /* vassals don't start wars */ } else if (rng() < aggr * (heirs.length ? MARRY.claim.war : 1)) {
      const abroad = rng() < AI_REACH.war;
      const cands = nbs.filter(n => {
        if (R.atWar(s, f, n) || R.friendly(s, f, n) || D.napOf(s, f, n) || !abroad && R.mandalaRing(s, f, s.factions[n].capital) === 2 || R.ownedProvinces(s, n).every(p => inland(f, p))) return false;
        if (D.truceUntil(s, f, n) > s.turn) return false;
        if (n === s.player && s.turn < ({ mudah: 16, normal: 8, sulit: 4, maharaja: 2 }[s.difficulty] ?? 8)) return false;
        const rel = D.relation(s, f, n);
        if (rel > maxRel) return false;
        const friends = Object.keys(s.factions).filter(x => x !== f && x !== n && s.factions[x].alive && (R.allied(s, n, x) || s.vassals[n] === x)).reduce((t, x) => t + R.factionPower(s, x) * 0.5, 0);
        return myP / Math.max(1, R.factionPower(s, n) + friends) > ratio + (R.inLaws(s, f, n) && !heirs.includes(n) ? MARRY.ai.ratio : 0);
      });
      if (cands.length) {
        const t = cands.sort((a, b) => heirs.includes(b) - heirs.includes(a) || R.factionPower(s, a) - R.factionPower(s, b))[0];
        D.declareWar(s, f, t);
      }
    }
  }
  if (R.warsOf(s, f).length) return;
  // trade
  if (rng() < pers.trade) {
    const cands = Object.keys(s.factions).filter(n => alive(n) && !R.trading(s, f, n) && !R.atWar(s, f, n) && D.relation(s, f, n) > 5 && (nbs.includes(n) || rng() < 0.05));
    if (cands.length) offerDeal(s, D.single('trade', f, rng.pick(cands)));
  }
  // a match between two courts
  if (rng() < MARRY.ai.chance) {
    const cands = Object.keys(s.factions).filter(n => alive(n) && (nbs.includes(n) || R.trading(s, f, n)) && !R.inLaws(s, f, n) && !R.atWar(s, f, n) && D.relation(s, f, n) > MARRY.ai.relation && D.evaluate(s, 'marriage', n, f).ok);
    if (cands.length) offerDeal(s, D.single('marriage', f, rng.pick(cands)));
  }
  // a strategic resource it lacks, bought for ten turns
  if (fs.gold > 3500 && rng() < 0.08) {
    const have = R.factionResources(s, f), need = STRATEGIC.filter(r => !have.has(r));
    if (need.length) { const r = rng.pick(need), sellers = Object.keys(s.factions).filter(n => alive(n) && n !== s.player && !R.atWar(s, f, n) && R.ownRes(s, n).has(r)); if (sellers.length) { const n = rng.pick(sellers), d = sweeten(s, { from: f, to: n, items: [{ k: 'res', by: n, r }] }, fs.gold * 0.25); if (d) offerDeal(s, d); } }
  }
  // vassalize weak neighbours
  if (!F.minor && rng() < 0.12) {
    const cands = nbs.filter(n => FACTIONS[n]?.minor && n !== s.player && !s.vassals[n] && !R.atWar(s, f, n) && myP > 4 * R.factionPower(s, n));
    if (cands.length) { const t = rng.pick(cands), d = sweeten(s, D.single('vassal', f, t), fs.gold * 0.3); if (d) offerDeal(s, d); else D.proposeTo(s, 'vassal', f, t); }
  }
  // tribute to Ming
  if (F.minor && !s.tributeMing[f] && rng() < 0.04 && s.factions.ming.alive && D.relation(s, f, 'ming') > 0) D.tributeMission(s, f);
  // alliances
  if (rng() < 0.04) {
    const cands = Object.keys(s.factions).filter(n => alive(n) && D.allianceKind(s, f, n) !== 'mil' && D.relation(s, f, n) > 45);
    if (cands.length) offerDeal(s, D.single('alliance', f, rng.pick(cands)));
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
      const here = Object.values(s.armies).find(a => a.faction === f && a.units.length < R.MAX_UNITS && G.inCity(s, a, pid));
      if (!here && R.factionArmies(s, f).length >= R.maxArmies(s, f)) continue;
      const opts = R.recruitOptions(s, pid).filter(o => o.ok && fs.gold - o.cost > 150);
      if (!opts.length) continue;
      const army = here;
      const comp = { melee: 0, ranged: 0, mounted: 0, special: 0 };
      for (const u of army?.units || []) comp[cat(UNITS[u.t])]++;
      const n = (army?.units.length || 0) + 1;
      const want = { melee: 0.45, ranged: 0.25, mounted: FACTIONS[f].culture === 'stepa' ? 0.55 : 0.2, special: 0.1 };
      const need = c => want[c] - comp[c] / n;
      const val = o => need(cat(o.d)) * 10 + o.d.tier * quality + (o.regional ? 1 : 0) - 5 * o.heads / Math.max(1, popFor(s, pid, o.d)) + rng(); // a class that runs dry is spared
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
    if (s.provinces[a.prov].owner !== f || a.units.length < R.MAX_UNITS || !G.inCity(s, a, a.prov)) continue;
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
// What stands in the way there, as far as our eyes reach: an army in the fog is not counted.
function defenseAt(s, f, pid) {
  let d = 0;
  if (sees(s, f, pid)) for (const a of Object.values(s.armies)) if (G.inCity(s, a, pid) && R.atWar(s, f, a.faction)) d += R.armyPower(a);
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
    const other = R.factionArmies(s, f).find(b => b.id !== a.id && G.together(s, a, b) && s.armies[b.id]);
    if (other && a.units.length + other.units.length <= R.MAX_UNITS) M.mergeArmies(s, a.id, other.id);
  }
  const boldness = { ekspansionis: 1.0, oportunis: 1.15, pedagang: 1.3, bertahan: 1.35 }[fs.personality] || 1.2;
  const armies = R.factionArmies(s, f).sort((a, b) => R.armyPower(b) - R.armyPower(a));
  await aiSally(s, f, hooks);
  const abroad = !fs.capital || FACTIONS[f].seaborne || rng() < AI_REACH.army, tooFar = p => !abroad && s.provinces[p].owner !== f && R.mandalaRing(s, f, p) === 2;
  if (s.geo) for (const p of R.ownedProvinces(s, f)) for (const n of s.provinces[p].raid ? G.nodesOf(s, p) : []) if (n.left && fs.gold > G.repairCost(s, p, n.kind) * AI_GEO.repair) G.repair(s, p, n.kind);
  for (const army of armies) {
    if (!s.armies[army.id] || army.moves <= 0 || !army.units.length) continue;
    const power = R.armyPower(army);
    if (R.siegeOf(s, army.prov)?.by === f && G.inCity(s, army, army.prov) && await aiSiege(s, f, army, boldness, hooks)) continue;
    const full = army.units.reduce((t, u) => t + UNITS[u.t].men, 0);
    if (army.sea && besieging(s, f, army, full)) continue;
    const cur = army.units.reduce((t, u) => t + u.men, 0);
    const P = s.provinces[army.prov];
    if (!wars.length) {
      if (s.geo && !army.at) homeward(s, army);
      else if (P.owner !== f && !R.friendly(s, f, P.owner)) {
        const path = graphPath(s, f, army.prov, p => s.provinces[p].owner === f);
        if (path) await advanceAlong(s, army, path, hooks, power, boldness);
      }
      continue;
    }
    // looking around costs time, so only armies at war do it
    const view = s.geo ? G.survey(s, army) : null, reach = view ? view.cities : M.reachable(s, army);
    // weak army: go home to replenish
    if (cur < full * 0.45) {
      if (P.owner !== f) {
        const home = Object.keys(reach).filter(p => s.provinces[p].owner === f && !reach[p].hostile && !R.siegeOf(s, p)).sort((a, b) => reach[b].left - reach[a].left)[0];
        if (home) M.moveArmyTo(s, army, home); else if (view) homeward(s, army);
      } else if (view && !army.at) homeward(s, army);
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
    // 2) attack a reachable target. Cities beyond the Mandala cost more order and corruption than they bring, so armies seldom go there (tooFar)
    let best = null, bestScore = 0, invest = false, prey = null;
    for (const pid in reach) {
      const r = reach[pid];
      const o = s.provinces[pid].owner;
      const enemyArmies = Object.values(s.armies).some(a => G.inCity(s, a, pid) && R.atWar(s, f, a.faction) && sees(s, f, pid));
      if (!r.hostile && !enemyArmies || inland(f, pid) || tooFar(pid)) continue;
      const def = defenseAt(s, f, pid), sg = R.siegeOf(s, pid), help = sg && sg.by !== f && R.friendly(s, f, o) ? insidePower(s, pid) : 0;
      const storm = power + help >= def * boldness * (r.hostile && s.provinces[pid].buildings.tembok && !enemyArmies ? AI_SIEGE.storm : 1);
      if (!storm && !(r.hostile && S.canBesiege(s, army, pid) && power >= def * boldness * AI_SIEGE.invest)) continue;
      let val = (10 + s.provinces[pid].level * 6) * (s.provinces[pid].culture === FACTIONS[f].culture ? 1 : TERRAIN[PROV[pid].terrain].income ** AI_REACH.land) + (PROV[pid].capital ? 25 : 0) + (PROV[pid].res ? 6 : 0);
      if (enemyArmies) val += 12;
      if (help) val += 25; else if (!storm) val *= 0.75;
      if (o === s.player) val += 4;
      const sc = val / (1 + (r.steps ?? r.path.length) * 0.4) * (r.sea ? 0.8 : 1);
      if (sc > bestScore) { bestScore = sc; best = pid; invest = !storm; }
    }
    // the open field: an army on its own, worth most when it stands on our land
    if (view) for (const { army: foe, cost } of view.foes) {
      if (foe.sea) { // armada lawan armada: dinilai dari kapal dan isinya; armada yang menutup pelabuhan kita lebih mendesak
        const fleet = view.foes.reduce((t, e) => t + (e.army.sea && (e.army === foe || G.gap(e.army, foe) <= FLEET.join) ? fleetPower(s, e.army) : 0), 0); if (fleetPower(s, army) < fleet * boldness) continue;
        const home = R.ownedProvinces(s, f).some(p => G.portClosed(s, p) === foe), sc = (FLEET.ai.foe + (home ? FLEET.ai.home : 0)) / (1.4 + cost / G.AP * 0.4); if (sc > bestScore) { bestScore = sc; prey = foe; } continue;
      }
      const def = view.foes.reduce((t, e) => t + (e.army === foe || !e.army.sea && G.gap(e.army, foe) <= ZOC.reinforce ? R.armyPower(e.army) : 0), 0); if (power < def * boldness) continue;
      const sc = (AI_GEO.foe + (s.provinces[foe.prov].owner === f ? AI_GEO.home : 0)) / (1.4 + cost / G.AP * 0.4); if (sc > bestScore) { bestScore = sc; prey = foe; }
    }
    if (prey) { const res = M.march(s, army, { foe: prey.id }); if (res.battle) await fight(s, res.battle, hooks); continue; }
    if (best) {
      const lord = s.provinces[best].owner, master = s.vassals[f] || f; // the last city of a realm: its envoys come out before the ladders go up
      if (lord !== 'rebels' && lord !== s.player && R.atWar(s, f, lord) && R.ownedProvinces(s, lord).length === 1 && bendKnee(s, lord, master, rng)) continue;
      const res = M.moveArmyTo(s, army, best);
      if (res.battle && invest && S.besiege(s, army, res.battle.pid)) continue;
      if (res.battle) await fight(s, res.battle, hooks);
      continue;
    }
    // 3) march toward the nearest weak enemy province
    const path = graphPath(s, f, army.prov, p => {
      const o = s.provinces[p].owner;
      return o !== f && !inland(f, p) && !tooFar(p) && R.atWar(s, f, o) && defenseAt(s, f, p) * boldness * AI_SIEGE.invest < power;
    });
    if (view && aiBlockade(s, f, army, view, cur / full, !!path, rng)) continue;
    if (view && (!path || rng() < AI_GEO.raid) && aiRaid(s, f, army, view, power, rng)) continue;
    if (path) await advanceAlong(s, army, path, hooks, power, boldness); else if (view && !army.at && P.owner !== f) homeward(s, army);
  }
}
// A realm that lives from its fleet takes ports and leaves the interior alone.
const inland = (f, pid) => !!FACTIONS[f].seaborne && !PROV[pid].coastal;
// Peta kontinu: pulang ke kota sendiri yang terdekat, atau menjarah bangunan musuh ketika kotanya terlalu kuat.
function homeward(s, army) {
  const f = army.faction, near = PROV_IDS.filter(p => s.provinces[p].owner === f && !R.siegeOf(s, p)).sort((a, b) => Math.hypot(PROV[a].ax - army.x, PROV[a].ay - army.y) - Math.hypot(PROV[b].ax - army.x, PROV[b].ay - army.y));
  if (!near.length || !M.march(s, army, { city: near[0] }).error || !army.sea) return;
  G.settle(s, army, near[0]); army.moves = 0; // hak lewat hilang selagi berlayar: menumpang kapal dagang pulang, jangan terdampar
}
// Pasukan dari negeri pelaut menutup pelabuhan musuh dari laut, selama tidak ada armada musuh yang lebih kuat di dekatnya.
// Armada yang menutup pelabuhan kota yang sedang dikepung kawannya tetap di tempat: itulah yang membuat kota kelaparan.
const besieging = (s, f, army, full) => army.units.reduce((t, u) => t + u.men, 0) >= full * FLEET.ai.tired && Object.keys(s.sieges).some(p => s.sieges[p].by === f && G.portClosed(s, p) === army);
function aiBlockade(s, f, army, view, whole, path, rng) {
  const L0 = FLEET.ai, held = army.sea && PROV_IDS.find(p => G.portClosed(s, p) === army);
  if (held) { if (whole < L0.tired) { homeward(s, army); return true; } if (rng() > 0.15) return true; }
  if (!R.ownedProvinces(s, f).some(p => PROV[p].coastal) && !FACTIONS[f].seaborne) return false; // tanpa pelabuhan sendiri tidak ada tempat pulang
  if (whole < L0.tired || R.seaRange(s, f, army.prov, army) < L0.skill || rng() > L0.blockade * (path ? L0.busy : 1)) return false;
  const danger = view.foes.reduce((t, e) => t + (e.army.sea ? fleetPower(s, e.army) : 0), 0); if (fleetPower(s, army) < danger) return false;
  const pick = PROV_IDS.filter(p => PROV[p].coastal && s.provinces[p].buildings.pelabuhan && R.atWar(s, f, s.provinces[p].owner) && !G.portClosed(s, p)).map(p => ({ p, at: G.offshore(s, p) })).filter(q => q.at)
    .sort((a, b) => s.provinces[b.p].buildings.pelabuhan * 60 - b.at.cost - s.provinces[a.p].buildings.pelabuhan * 60 + a.at.cost)[0]; if (!pick) return false;
  M.march(s, army, { x: pick.at.x, y: pick.at.y }); return true;
}
function aiRaid(s, f, army, view, power, rng) {
  const danger = n => Object.values(s.armies).reduce((t, a) => t + (!a.sea && R.atWar(s, f, a.faction) && Math.hypot(a.x - n.x, a.y - n.y) < AI_GEO.danger && G.armySeen(s, f, a) ? R.armyPower(a) : 0), 0);
  const n = view.nodes.filter(n => power > danger(n)).sort((a, b) => G.nodeWorth(s, b.pid, b.kind) - b.cost * 0.3 - G.nodeWorth(s, a.pid, a.kind) + a.cost * 0.3)[0]; if (!n) return false;
  M.march(s, army, { node: [n.pid, n.kind] }); if (army.moves <= 0) army.moves = 0.01; return !!G.raid(s, army, n.pid, n.kind, rng() < AI_GEO.burn ? 'burn' : 'loot').gold;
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
    if (r.hostile || Object.values(s.armies).some(a => G.inCity(s, a, pid) && R.atWar(s, army.faction, a.faction))) {
      if (power < defenseAt(s, army.faction, pid) * boldness) {
        if (!S.canBesiege(s, army, pid) || power < defenseAt(s, army.faction, pid) * boldness * AI_SIEGE.invest) continue;
        const res = M.moveArmyTo(s, army, pid); if (res.battle) S.besiege(s, army, res.battle.pid); return;
      }
    }
    const res = M.moveArmyTo(s, army, pid);
    if (res.battle) await fight(s, res.battle, hooks);
    return;
  }
  if (s.geo) { const next = path.find((p, i) => i > 0 && p !== army.at); if (next) M.march(s, army, { city: next }); } // several turns away
}

export async function fight(s, b, hooks) {
  const res = await hooks.battle(b);
  if (!res) return null; // cancelled (player chose to withdraw before battle)
  const out = M.applyBattle(s, b, res);
  hooks.afterBattle?.(b, res, out);
  return out;
}
export { BUILDINGS };
