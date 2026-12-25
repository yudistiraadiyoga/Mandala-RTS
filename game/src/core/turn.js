// Turn processing: AI turns, rebels, economy, growth, research, unrest, vassals, events, victory.
import { T, M as Msg, REFS } from '../i18n/index.js';
import { PROV, PROV_IDS } from './world.js';
import { FACTIONS, CULTURES } from '../data/factions.js';
import { TECHS, BUILDINGS } from '../data/buildings.js';
import * as R from './rules.js';
import * as D from './diplomacy.js';
import * as M from './military.js';
import { aiTurn, fight } from './ai.js';
import { siegeTurn } from './siege.js';
import { growPop } from './population.js';
import { politicsTurn } from './politics.js';
import { agentsTurn } from './agents.js';
import { runEvents, spawnRebels } from './events.js';
import { yearOf } from './state.js';
import { updateFigures, realmCount } from './figures.js';
import { clamp, makeRng } from './util.js';
import { marchOn, geoTurn } from './geo.js';

export const VICTORY = {
  conquest: { name: T("Kemenangan Penaklukan"), provinces: 55, capitals: 3 },
  mandala: { name: T("Kemenangan Mandala"), vassals: 8, wibawa: 80 },
  trade: { name: T("Kemenangan Perdagangan"), gold: 200000, trades: 8 },
};

REFS.victory = v => { const n = v.victory === 'goal' ? T("Tujuan Sejarah Tercapai") : VICTORY[v.victory].name; return v.lower ? n.toLowerCase() : n; };

export async function endTurn(s, hooks) {
  if (s.geo) marchOn(s, s.player, M.march);
  const order = Object.keys(s.factions).filter(f => s.factions[f].alive && f !== s.player && f !== 'rebels');
  // majors first so the world feels responsive, then minors
  order.sort((a, b) => (FACTIONS[b].playable ? 1 : 0) - (FACTIONS[a].playable ? 1 : 0));
  let i = 0;
  for (const f of order) {
    hooks.progress?.(f, i++ / order.length);
    if (!s.factions[f].alive) continue;
    await aiTurn(s, f, hooks);
    if (s.defeated) return;
  }
  await rebelsAct(s, hooks);
  if (s.defeated) return;
  worldUpdate(s);
  s.turn++;
  updateFigures(s);
  runEvents(s);
  checkVictory(s);
  R.touch(s);
}

async function rebelsAct(s, hooks) {
  for (const a of Object.values(s.armies)) {
    if (a.faction !== 'rebels' || !s.armies[a.id]) continue;
    const o = s.provinces[a.prov].owner;
    if (o === 'rebels') continue;
    // rebels attack the province they rose in
    const b = M.battleAt(s, a, a.prov) || null;
    if (!b) { M.captureProvince(s, a.prov, 'rebels'); continue; }
    b.rebelRising = true;
    await fight(s, b, hooks);
  }
}

export function worldUpdate(s) {
  const turn = s.turn;
  // economy for every faction
  for (const f of Object.keys(s.factions)) {
    const fs = s.factions[f]; if (!fs.alive || f === 'rebels') continue;
    const inc = R.factionIncome(s, f);
    fs.gold = Math.round(fs.gold + inc.net);
    fs.lastIncome = Math.round(inc.net);
    if (fs.gold < 0) {
      // unpaid soldiers desert
      for (const a of R.factionArmies(s, f)) for (const u of a.units) u.men = Math.round(u.men * 0.88);
      if (f === s.player) s.log.push({ turn, msg: Msg("Kas kosong! Prajurit yang tidak dibayar mulai desersi."), type: 'bad', fac: [f] });
    }
    // research
    if (fs.research) {
      fs.research.progress += R.researchRate(s, f);
      const cost = R.techCost(s, f, fs.research.id);
      if (fs.research.progress >= cost) {
        const t = fs.research.id; fs.techs.push(t); fs.research = null;
        if (f === s.player) {
          s.log.push({ turn, msg: Msg("Teknologi {0} selesai diteliti.", { tech: t }), type: 'good', fac: [f] });
          if (t === 'mesiu') s.popups.push({ title: Msg("Era Mesiu"), text: Msg("Para ahli kita menguasai rahasia mesiu. Senapan dan roket kini bisa direkrut di Bengkel Senjata."), kind: 'good' });
        }
      }
    }
    // wibawa drift
    const target = 20 + Math.min(45, R.ownedProvinces(s, f).length * 1.5) + R.vassalsOf(s, f).length * 3 + (FACTIONS[f].playable ? 10 : 0);
    fs.wibawa = clamp(fs.wibawa + (target - fs.wibawa) * 0.03 + realmCount(s, f, 'wibawa') + R.realmMod(s, f, 'wibawa'), 0, 100);
  }
  // provinces
  for (const pid of PROV_IDS) {
    const P = s.provinces[pid]; const f = P.owner; const fs = s.factions[f];
    const shut = R.siegeOf(s, pid);
    if (P.build && !shut) {
      P.build.turns--;
      if (P.build.turns <= 0) {
        P.buildings[P.build.type] = P.build.level;
        if (f === s.player) s.log.push({ turn, msg: Msg("{0} tingkat {1} selesai dibangun di {2}.", R.buildingRef(P.build.type, pid, s), P.build.level, { prov: pid }), type: 'good', fac: [f], prov: pid });
        P.build = null;
      }
    }
    // growth
    if (P.level < 5 && !shut) {
      P.growth += R.provinceGrowth(s, pid);
      if (P.growth >= R.growthNeeded(P.level)) {
        P.growth = 0; P.level++;
        if (f === s.player) s.log.push({ turn, msg: Msg("{0} tumbuh menjadi kota tingkat {1}.", { prov: pid }, P.level), type: 'good', fac: [f], prov: pid });
      }
    }
    // order & unrest
    if (f !== 'rebels') {
      const ord = R.provinceOrder(s, pid).total;
      if (ord <= -4) P.unrest++; else P.unrest = Math.max(0, P.unrest - 1);
      if (P.unrest >= 3) {
        P.unrest = 0;
        const hasRebels = Object.values(s.armies).some(a => a.prov === pid && a.faction === 'rebels');
        if (!hasRebels) {
          spawnRebels(s, pid, 2 + P.level);
          s.log.push({ turn, msg: Msg("Pemberontakan pecah di {0}!", { prov: pid }), type: 'bad', fac: [f], prov: pid });
          if (f === s.player) s.popups.push({ title: Msg("Pemberontakan!"), text: Msg("Ketertiban di {0} runtuh dan rakyat mengangkat senjata. Pasukan pemberontak akan menyerang kota pada akhir giliran berikutnya.", { prov: pid }), kind: 'war', prov: pid });
        }
      }
    }
    P.recent = Math.max(0, P.recent - 1);
    P.orderMods = P.orderMods.filter(m => --m.turns > 0);
    // assimilation
    const F = FACTIONS[f];
    if (F?.culture && !CULTURES[F.culture].foreign && (P.culture !== F.culture || P.religion !== F.religion)) {
      P.assim += 1 + (P.buildings.ibadah || 0);
      if (P.assim >= 24 && P.culture !== F.culture) { P.culture = F.culture; if (f === s.player) s.log.push({ turn, msg: Msg("Penduduk {0} kini berbudaya {1}.", { prov: pid }, { cul: F.culture }), type: 'good', fac: [f] }); }
      if (P.assim >= 36 && P.religion !== F.religion) { P.religion = F.religion; P.assim = 0; }
    } else P.assim = 0;
    // garrison recovery
    if (!Object.values(s.armies).some(a => a.prov === pid && R.atWar(s, f, a.faction))) P.garrisonDmg = Math.max(0, P.garrisonDmg - 0.25);
    void fs;
  }
  growPop(s);
  siegeTurn(s);
  // rebel-held provinces slowly fall back to the nearest neighbour lord when rebels have no army
  for (const pid of PROV_IDS) {
    const P = s.provinces[pid];
    if (P.owner !== 'rebels') continue;
    P.rebelTurns = (P.rebelTurns || 0) + 1;
    if (P.rebelTurns > 16 && !Object.values(s.armies).some(a => a.prov === pid)) {
      const prev = P.prevOwner; if (prev && s.factions[prev]?.alive) { M.captureProvince(s, pid, prev); }
    }
  }
  // armies: replenish, attrition, reset moves
  M.upkeepArmies(s);
  if (s.geo) geoTurn(s);
  // vassal loyalty
  const rng = makeRng(s.seed + turn * 17);
  for (const v of Object.keys(s.vassals)) {
    if (!s.factions[v]?.alive) { delete s.vassals[v]; continue; }
    if (D.vassalLoyalty(s, v) < -15 && rng() < 0.25) {
      const o = s.vassals[v];
      D.releaseVassal(s, v);
      if (o === s.player) s.popups.push({ title: Msg("Vassal Membelot"), text: Msg("{0} menganggap Wibawa kita terlalu lemah dan memutus ikatan vassal.", { fac: v }), kind: 'bad' });
    }
  }
  D.dealsTurn(s);
  politicsTurn(s);
  agentsTurn(s);
  // truces expire
  for (const k in s.truces) if (s.truces[k] <= turn) delete s.truces[k];
  D.decayMemories(s);
  // trim log
  if (s.log.length > 400) s.log = s.log.slice(-300);
  R.touch(s);
}

export function victoryProgress(s, f = s.player) {
  const own = R.ownedProvinces(s, f);
  const caps = Object.keys(FACTIONS).filter(x => FACTIONS[x].playable && x !== f && own.includes(capitalHome(x))).length;
  const vass = R.vassalsOf(s, f).length;
  const trades = R.tradePartners(s, f).length;
  const F = FACTIONS[f]; const g = F.goal;
  const goalDone = g ? g.provinces.filter(p => own.includes(p)).length : 0;
  return {
    conquest: { own: own.length, caps, done: own.length >= VICTORY.conquest.provinces && caps >= VICTORY.conquest.capitals },
    mandala: { vassals: vass, wibawa: Math.round(s.factions[f].wibawa), done: vass >= VICTORY.mandala.vassals && s.factions[f].wibawa >= VICTORY.mandala.wibawa },
    trade: { gold: s.factions[f].gold, trades, done: s.factions[f].gold >= VICTORY.trade.gold && trades >= VICTORY.trade.trades },
    goal: g ? { done: goalDone === g.provinces.length && (!g.trade || trades >= g.trade) && (!g.vassals || vass >= g.vassals), have: goalDone, need: g.provinces.length } : null,
  };
}
const HOME = {}; for (const p of PROV_IDS) if (PROV[p].capital && PROV[p].owner) HOME[PROV[p].owner] = p;
const capitalHome = f => HOME[f];

function checkVictory(s) {
  if (!s.factions[s.player].alive) { s.defeated = true; return; }
  const v = victoryProgress(s);
  const got = [];
  if (v.conquest.done) got.push('conquest'); if (v.mandala.done) got.push('mandala'); if (v.trade.done) got.push('trade');
  if (v.goal?.done) got.push('goal');
  s.victories ||= [];
  for (const g of got) if (!s.victories.includes(g)) {
    s.victories.push(g);
    s.popups.push({ title: { k: '{0}', a: [{ victory: g }] }, text: Msg("Tahun {0}: {1} meraih {2}! Nama kerajaan kita akan dikenang sepanjang sejarah Asia. Anda boleh terus bermain.", yearOf(s.turn), { fac: s.player }, { victory: g, lower: true }), kind: 'victory' });
  }
}

// ---- offers from AI to the player ----
export function resolveOffer(s, offer, accept) {
  const p = s.player;
  if (!s.factions[offer.from]?.alive) return;
  if (offer.type === 'deal') { if (accept && offer.deal.items.every(it => !D.blocked(s, offer.deal, it))) D.signDeal(s, offer.deal); }
  else if (offer.type === 'peace') { if (accept) D.makePeace(s, p, offer.from); }
  else if (offer.type === 'trade') { if (accept) D.formTrade(s, p, offer.from); }
  else if (offer.type === 'alliance') { if (accept) D.formAlliance(s, p, offer.from); }
  else if (offer.type === 'callToArms') {
    if (accept) D.declareWar(s, p, offer.against, { noCascade: true });
    else D.refuseCall(s, p, offer.from);
  }
  if (!accept && offer.type !== 'callToArms') {
    s.factions[offer.from].mem[p] ||= {};
    const m = s.factions[offer.from].mem[p].tolak ||= { text: "Menolak tawaran kami", v: 0 };
    m.v = Math.max(-30, m.v - 8);
  }
}
export function offerText(s, o) {
  const n = FACTIONS[o.from].name;
  if (o.type === 'peace') return { title: T("Tawaran Damai dari {0}", n), text: T("{0} menawarkan perdamaian. Jika diterima, berlaku gencatan senjata 5 tahun (10 giliran).", n) };
  if (o.type === 'trade') return { title: T("Tawaran Dagang dari {0}", n), text: T("{0} ingin membuka perjanjian dagang. Kedua pihak mendapat emas tiap giliran dan berbagi akses sumber daya strategis.", n) };
  if (o.type === 'alliance') return { title: T("Tawaran Persekutuan dari {0}", n), text: T("{0} mengajak bersekutu.", n) };
  if (o.type === 'deal') return { title: T("Tawaran dari {0}", n), text: T("{0} mengajukan kesepakatan.", n) };
  if (o.type === 'callToArms' && o.attack) return { title: T("Seruan Perang dari {0}", n), text: T("Sekutu kita, {0}, menyerang {1} dan meminta kita ikut. Menolak berarti memutus persekutuan dan menurunkan Keandalan.", n, FACTIONS[o.against].name) };
  if (o.type === 'callToArms') return { title: T("Seruan Perang dari {0}", n), text: T("{0} menyerang sekutu kita, {1}. Menolak berarti memutus persekutuan.", FACTIONS[o.against].name, n) };
  return { title: T("Tawaran"), text: '' };
}
export { BUILDINGS };
