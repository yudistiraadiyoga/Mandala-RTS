// Court politics: loyalty and ambition of commanders and governors, plots, rebellion and secession.
// People: a commander is army.general; a governor is s.factions[f].governors[region]. Both carry
// { name, loyal, amb, fav, titles, acted: { gift, title }, plot, traits, rec }. No random draw outside politicsTurn and act.
import { PROV, PROV_IDS, NB, SEA } from './world.js';
import { FACTIONS } from '../data/factions.js';
import { PROV_REGION, regionName } from '../data/regions.js';
import { UNITS, UNITS_BY_CULTURE } from '../data/units.js';
import { GOV_TRAITS } from '../data/traits.js';
import { LOYAL as Y, PLOT, ACTS, SECEDE, AI_COURT, governorNames } from '../data/politics.js';
import { TRUST } from '../data/diplomacy.js';
import * as R from './rules.js';
import { generalFx, gainTraits, newGeneral, newHeart } from './generals.js';
import { createArmy, addMem, setWar } from './state.js';
import { levy } from './population.js';
import { voidPacts } from './diplomacy.js';
import { figState, rulerOf } from './figures.js';
import { spawnRebels } from './events.js';
import { clamp, makeRng, hashStr } from './util.js';
import { T, M as Msg, REFS } from '../i18n/index.js';

REFS.region = v => regionName(v.region);
const note = (s, msg, fac, type = 'politics', prov) => s.log.push({ turn: s.turn, msg, fac, type, prov });
const tell = (s, f, title, text, kind, prov) => { if (f === s.player) s.popups.push({ title, text, kind, prov }); };

// ---------- people ----------
export const regionProvs = (s, f, reg) => R.ownedProvinces(s, f).filter(p => PROV_REGION[p] === reg);
// Everyone with a will of his own in a realm: { key, kind, who, army | region, f }.
export function people(s, f) {
  const out = R.factionArmies(s, f).filter(a => a.general).map(a => ({ key: 'gen:' + a.id, kind: 'gen', who: a.general, army: a, f }));
  for (const [region, who] of Object.entries(s.factions[f].governors || {})) if (regionProvs(s, f, region).length) out.push({ key: 'gov:' + region, kind: 'gov', who, region, f });
  return out;
}
export const personOf = (s, f, key) => people(s, f).find(p => p.key === key) || null;
export const ambition = who => clamp((who.amb ?? 40) + (generalFx(who).amb || 0) + (who.titles || 0) * ACTS.title.amb, 0, 100);
export const governorOf = (s, pid) => s.factions[s.provinces[pid].owner]?.governors?.[PROV_REGION[pid]] || null;
export const isPlotting = who => who.plot !== undefined && who.plot !== null;

function newGovernor(s, f, region) {
  const rng = makeRng(s.seed + hashStr(f + region) + s.turn * 131), list = governorNames(region);
  const taken = new Set(people(s, f).map(p => p.who.name)), free = list.filter(n => !taken.has(n));
  return { name: rng.pick(free.length ? free : list), traits: [rng.pick(GOV_TRAITS)], rec: {}, since: s.turn, ...newHeart(rng) };
}
// One governor for every region the court does not rule itself (the capital's region has none).
export function syncGovernors(s, f) {
  const fs = s.factions[f], gov = (fs.governors ||= {}); if (f === 'rebels') return;
  const home = PROV_REGION[fs.capital], held = new Set(fs.alive ? R.ownedProvinces(s, f).map(p => PROV_REGION[p]) : []);
  for (const r of Object.keys(gov)) if (!held.has(r) || r === home) delete gov[r];
  for (const r of held) if (r !== home && !gov[r]) gov[r] = newGovernor(s, f, r);
}
export function initPolitics(s) { for (const f in s.factions) syncGovernors(s, f); }

// ---------- loyalty ----------
// Why this person is loyal, as [text, value]; the sum is where loyalty is heading.
export function loyaltyParts(s, p) {
  const { who, f } = p, fs = s.factions[f], parts = [], add = (t, v) => { v = Math.round(v); if (v) parts.push([t, v]); };
  const n = R.ownedProvinces(s, f).length, amb = ambition(who);
  add(T('Sumpah setia'), Y.base);
  add(T('Wibawa takhta'), clamp((fs.wibawa - Y.wibawa.mid) / Y.wibawa.per, Y.wibawa.min, Y.wibawa.max));
  add(T('Watak dan riwayat'), generalFx(who).loyal || 0);
  add(T('Ambisi'), -Math.max(0, amb - Y.ambition.from) / Y.ambition.per);
  add(T('Gelar kehormatan'), (who.titles || 0) * Y.title);
  add(T('Hadiah'), who.fav || 0);
  add(T('Dihasut pihak asing'), -(who.agit || 0));
  if (p.kind === 'gen') {
    add(T('Bintang tanpa gelar'), Math.max(0, Math.floor(who.stars) - (who.titles || 0)) * Y.star);
    add(T('Menang bersama'), Math.min(Y.winsMax, (who.rec?.wins || 0) * Y.wins));
    if (mightiest(s, f) === p.army.id) add(T('Pasukannya terlalu kuat'), Y.mighty.v);
  } else {
    const pr = regionProvs(s, f, p.region), avg = g => pr.reduce((t, x) => t + g(x), 0) / Math.max(1, pr.length);
    add(T('Jarak dari pusat Mandala'), avg(x => Y.ring[R.mandalaRing(s, f, x)]));
    if (pr.filter(x => s.provinces[x].culture !== FACTIONS[f].culture).length * 2 > pr.length) add(T('Rakyatnya berbudaya lain'), Y.foreign);
    add(T('Pajak'), Y.tax[fs.tax] || 0);
    add(T('Ketertiban wilayah'), clamp(avg(x => R.provinceOrder(s, x).total), Y.order.min, Y.order.max));
  }
  add(T('Kerajaan terlalu luas'), Math.max(Y.wide.max, -Math.max(0, n - Y.wide.from - Y.wide.techs.filter(t => fs.techs.includes(t)).length * Y.wide.tech) / Y.wide.per));
  if (fs.gold < 0) add(T('Kas kosong'), Y.unpaid);
  if (s.turn - (fs.lostCapital ?? -99) < Y.lostCapital.turns) add(T('Ibu kota jatuh'), Y.lostCapital.v);
  if (s.turn - (fs.crown ?? -99) < Y.crown.turns) add(T('Takhta baru berganti'), Y.crown.v);
  const r = rulerOf(s, f); if (r?.rt === 'order') add(r.name, Y.order_talent); else if (r?.rt === 'tyrant') add(r.name, Y.tyrant);
  return parts;
}
export const loyaltyTarget = (s, p) => clamp(loyaltyParts(s, p).reduce((t, x) => t + x[1], 0), 0, 100);
function mightiest(s, f) {
  const list = R.factionArmies(s, f); if (list.length < Y.mighty.armies) return null;
  const pw = list.map(R.armyPower), sum = pw.reduce((a, b) => a + b, 0), i = pw.indexOf(Math.max(...pw)); return pw[i] > sum * Y.mighty.share ? list[i].id : null;
}
// Chance per turn that a plot turns into a rising (0 while he only grumbles).
export function riseChance(s, p) { return isPlotting(p.who) && s.turn - p.who.plot >= PLOT.warn ? PLOT.chance : 0; }

// ---------- what a ruler can do ----------
const gross = (s, f) => { const i = R.factionIncome(s, f); return Math.max(0, i.prov + i.trade + i.tribute); };
// The cost of an act and why it is not possible now: { gold, wibawa, reason, risk }.
export function actInfo(s, p, act) {
  const fs = s.factions[p.f], who = p.who, last = who.acted?.[act] ?? -99, A = ACTS[act];
  const gold = act === 'gift' ? A.gold + (p.kind === 'gen' ? A.star * Math.floor(who.stars) : A.prov * regionProvs(s, p.f, p.region).length) + Math.round(gross(s, p.f) * A.income / 10) * 10 : 0, wibawa = act === 'title' ? A.wibawa : 0;
  let reason = '';
  if (act !== 'sack' && s.turn - last < A.wait) reason = T('Tunggu {0} giliran lagi', A.wait - (s.turn - last));
  else if (act === 'title' && (who.titles || 0) >= A.max) reason = T('Tidak ada gelar yang lebih tinggi');
  else if (fs.gold < gold) reason = T('Emas tidak cukup'); else if (fs.wibawa < wibawa) reason = T('Wibawa tidak cukup');
  return { gold, wibawa, reason, risk: act === 'sack' && (isPlotting(who) || who.loyal < PLOT.loyal) ? A.risk : 0 };
}
export function act(s, f, key, what) {
  const p = personOf(s, f, key); if (!p) return { ok: false };
  const i = actInfo(s, p, what), who = p.who, fs = s.factions[f]; if (i.reason) return { ok: false, reason: i.reason };
  if (what === 'sack') {
    if (i.risk && makeRng(s.seed + s.turn * 53 + hashStr(key))() < i.risk) { rise(s, p); return { ok: true, rose: true }; }
    if (p.kind === 'gov') s.factions[f].governors[p.region] = newGovernor(s, f, p.region);
    else { if (who.fig) figState(s, who.fig).st = 'gone'; p.army.general = newGeneral(s, f); }
  } else {
    (who.acted ||= {})[what] = s.turn; fs.gold -= i.gold; fs.wibawa -= i.wibawa;
    if (what === 'gift') who.fav = Math.min(ACTS.gift.max, (who.fav || 0) + ACTS.gift.fav); else who.titles = (who.titles || 0) + 1;
    who.loyal = Math.min(100, who.loyal + ACTS[what].now); endPlot(who);
  }
  R.touch(s); return { ok: true };
}
function endPlot(who) {
  if (!isPlotting(who) || who.loyal < PLOT.calm) return; who.plot = null;
  (who.rec ||= {}).plots = (who.rec.plots || 0) + 1; gainTraits(who, who.since === undefined ? 'earned' : 'govEarned');
}

// ---------- the turn ----------
export function politicsTurn(s) {
  for (const f of Object.keys(s.factions)) {
    const fs = s.factions[f]; if (!fs.alive || f === 'rebels') continue;
    syncGovernors(s, f);
    for (const p of people(s, f)) {
      const who = p.who, aim = loyaltyTarget(s, p); who.loyal = clamp(who.loyal + clamp(aim - who.loyal, -Y.drift, Y.drift), 0, 100);
      if (who.fav) who.fav = Math.max(0, who.fav - 1); if (who.agit) who.agit = Math.max(0, who.agit - 2);
      const r = (who.rec ||= {}); r.calm = who.loyal >= 75 ? (r.calm || 0) + 1 : 0; if (p.kind === 'gov') r.years = s.turn - who.since;
      gainTraits(who, p.kind === 'gen' ? 'earned' : 'govEarned');
      if (isPlotting(who)) endPlot(who);
      else if ((who.loyal < PLOT.loyal && ambition(who) >= PLOT.amb) || who.loyal < PLOT.desperate) {
        who.plot = s.turn;
        tell(s, f, Msg('Bisik-bisik di istana'), p.kind === 'gen' ? Msg('{0} mulai menyusun kekuatan sendiri. Beri hadiah atau gelar, atau copot sebelum pasukannya berbalik. Peringatan ini datang sedikitnya {1} giliran sebelum pemberontakan.', who.name, PLOT.warn)
          : Msg('{0}, gubernur {1}, mulai menyusun kekuatan sendiri. Beri hadiah atau gelar, atau copot sebelum wilayahnya melepaskan diri. Peringatan ini datang sedikitnya {2} giliran sebelum pemberontakan.', who.name, { region: p.region }, PLOT.warn), 'bad', p.army?.prov || regionProvs(s, f, p.region)[0]);
      }
    }
    const rng = makeRng(s.seed + s.turn * 211 + hashStr(f)); let left = 1 + Math.floor(R.ownedProvinces(s, f).length / PLOT.perProvs);
    for (const p of people(s, f)) if (left > 0 && rng() < riseChance(s, p) && personOf(s, f, p.key)?.who === p.who) { rise(s, p); left--; }
  }
  R.touch(s);
}

// ---------- rebellion ----------
export function rise(s, p) { if (p.kind === 'gen') return revolt(s, p); return secede(s, p); }

// A commander turns his army: to an enemy at war with us, or to himself. Discontented governors rise with him: civil war.
function revolt(s, p) {
  const { f, who, army: a } = p, rng = makeRng(s.seed + s.turn * 307 + hashStr(who.name));
  if (who.fig) figState(s, who.fig).st = 'gone';
  who.plot = null; who.loyal = 60; who.fav = 0; who.titles = 0;
  const foes = R.warsOf(s, f).filter(x => x !== 'rebels' && ambition(who) < 70 && R.neighborsOf(s, f).includes(x)).sort((x, y) => R.factionPower(s, y) - R.factionPower(s, x));
  const to = foes.length && rng() < SECEDE.defect ? foes[0] : 'rebels';
  a.culture ||= FACTIONS[f].culture; a.faction = to; a.moves = 0; a.pendingPath = null; s.factions[to].alive = true;
  if (s.sieges[a.prov]?.by === f && !R.siegeOf(s, a.prov)) delete s.sieges[a.prov];
  s.factions[f].wibawa = clamp(s.factions[f].wibawa - 6, 0, 100);
  note(s, to === 'rebels' ? Msg('{0} memberontak terhadap {1} bersama seluruh pasukannya!', who.name, { fac: f }) : Msg('{0} membelot dari {1} ke {2} bersama seluruh pasukannya!', who.name, { fac: f }, { fac: to }), [f, to], 'rebellion', a.prov);
  const joined = to === 'rebels' ? people(s, f).filter(x => x.kind === 'gov' && x.who.loyal < PLOT.join).slice(0, 2) : [];
  tell(s, f, joined.length ? Msg('Perang saudara!') : Msg('Panglima memberontak!'), to === 'rebels' ? Msg('{0} berbalik melawan takhta di {1}. Ia akan menyerang kota itu pada akhir giliran berikutnya.', who.name, { prov: a.prov }) : Msg('{0} menyeberang ke pihak {1} di {2}.', who.name, { fac: to }, { prov: a.prov }), 'war', a.prov);
  R.touch(s); for (const g of joined) secede(s, g);
  return { to };
}

const HOMES = {}; for (const p of PROV_IDS) (HOMES[PROV[p].owner] ||= []).push(p);
// Who takes a region that leaves: a fallen realm at home there, a rival next door, or the rebels.
export function heirOf(s, f, provs) {
  const fallen = Object.keys(HOMES).filter(x => x !== f && x !== s.player && FACTIONS[x]?.culture && !s.factions[x].alive).map(x => [x, provs.filter(p => HOMES[x].includes(p)).length]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
  if (fallen.length) return { to: fallen[0][0], how: 'reborn' };
  const near = [...new Set(provs.flatMap(p => [...NB[p], ...SEA[p]].map(n => s.provinces[n].owner)))].filter(x => x !== f && x !== 'rebels' && s.factions[x]?.alive && !R.friendly(s, f, x) && !s.naps[[f, x].sort().join('|')] && (s.truces[[f, x].sort().join('|')] || 0) <= s.turn && (x !== s.player || R.atWar(s, f, x)) && R.ownedProvinces(s, x).length < R.ownedProvinces(s, f).length);
  const kin = near.filter(x => FACTIONS[x].culture === s.provinces[provs[0]].culture || R.atWar(s, f, x)).sort((a, b) => R.atWar(s, f, b) - R.atWar(s, f, a) || R.factionPower(s, b) - R.factionPower(s, a));
  return kin.length ? { to: kin[0], how: 'join' } : { to: 'rebels', how: 'rebels' };
}
export function secede(s, p) {
  const { f, who, region } = p, fs = s.factions[f], dist = R.mandalaDistances(s, f);
  // the farthest part of the region leaves, never the capital and never a city with a loyal army or a siege in it
  const provs = regionProvs(s, f, region).filter(x => x !== fs.capital && !R.siegeOf(s, x) && !R.factionArmies(s, f).some(a => a.prov === x)).sort((a, b) => (dist[b] ?? 99) - (dist[a] ?? 99)).slice(0, SECEDE.size);
  delete fs.governors[region];
  if (!provs.length || provs.length >= R.ownedProvinces(s, f).length) { note(s, Msg('{0} mencoba memberontak, tetapi pasukan kerajaan menggagalkannya.', who.name), [f]); syncGovernors(s, f); return null; }
  const { to, how } = heirOf(s, f, provs), H = s.factions[to], cul = FACTIONS[to].culture || s.provinces[provs[0]].culture;
  if (how === 'reborn') {
    Object.assign(H, { alive: true, capital: null, gold: SECEDE.gold, wibawa: SECEDE.wibawa, trust: TRUST.start, techs: [...new Set([...H.techs, ...fs.techs])], research: null, tax: 'normal', governors: {}, lostCapital: undefined });
    H.capital = provs.slice().sort((a, b) => !!PROV[b].capital - !!PROV[a].capital || s.provinces[b].level - s.provinces[a].level)[0];
  }
  for (const x of provs) {
    const P = s.provinces[x]; if (to === 'rebels') { P.prevOwner = f; P.rebelTurns = 0; }
    delete s.sieges[x]; P.owner = to; P.recent = 0; P.unrest = 0; P.build = null; P.garrisonDmg = 0.2;
    P.orderMods = to === 'rebels' ? [] : [{ text: 'Takhta sendiri kembali', v: SECEDE.order, turns: 10 }];
  }
  R.touch(s);
  if (to === 'rebels') for (const x of provs) { const a = spawnRebels(s, x, SECEDE.army + s.provinces[x].level); if (x === provs[0]) a.general.name = who.name; }
  else {
    const roster = UNITS_BY_CULTURE[cul].filter(u => u.tier <= 2 && !u.tech && u.cls !== 'art' && u.cls !== 'ele'), rng = makeRng(s.seed + s.turn * 401 + hashStr(region)), seat = how === 'reborn' ? H.capital : provs[0];
    const a = createArmy(s, to, seat, Array.from({ length: SECEDE.army + provs.length * 2 }, () => rng.pick(roster).id), rng); a.general = { ...a.general, name: who.name, stars: 1 }; for (const u of a.units) levy(s, provs[Math.floor(rng() * provs.length)], UNITS[u.t], u.men);
    if (!R.atWar(s, f, to)) { setWar(s, to, f); voidPacts(s, to, f); delete s.trade[[f, to].sort().join('|')]; } addMem(s, f, to, 'rebut', 'Merebut wilayah kami', -25);
    if (how === 'reborn') addMem(s, to, f, 'jajah', 'Pernah memerintah kami', -30);
  }
  s.factions[f].wibawa = clamp(fs.wibawa - 5, 0, 100);
  const msg = how === 'reborn' ? Msg('{0} memimpin {1} melepaskan diri dari {2}. {3} bangkit kembali!', who.name, { region }, { fac: f }, { fac: to }) : how === 'join' ? Msg('{0} membawa {1} lepas dari {2} dan bergabung dengan {3}.', who.name, { region }, { fac: f }, { fac: to }) : Msg('{0} memimpin {1} melepaskan diri dari {2}.', who.name, { region }, { fac: f });
  note(s, msg, [f, to], 'rebellion', provs[0]); tell(s, f, Msg('Wilayah melepaskan diri!'), msg, 'war', provs[0]); if (to === s.player) tell(s, to, Msg('Wilayah bergabung!'), msg, 'good', provs[0]);
  syncGovernors(s, f); syncGovernors(s, to); R.touch(s); return { to, how, provs };
}

// ---------- the computer's court ----------
// The same acts and costs as the player's.
export function aiPolitics(s, f, rng) {
  const fs = s.factions[f];
  for (const p of people(s, f).filter(p => p.who.loyal < AI_COURT.care || isPlotting(p.who)).sort((a, b) => a.who.loyal - b.who.loyal).slice(0, 4)) {
    const gift = actInfo(s, p, 'gift'), title = actInfo(s, p, 'title');
    if (!gift.reason && fs.gold > gift.gold * AI_COURT.rich) act(s, f, p.key, 'gift');
    else if (!title.reason && fs.wibawa > AI_COURT.title) act(s, f, p.key, 'title');
    else if (isPlotting(p.who) && !p.who.fig && rng() < AI_COURT.sack) act(s, f, p.key, 'sack');
  }
}
