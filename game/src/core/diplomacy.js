// Relations, diplomatic actions and how the AI evaluates offers.
import { pairKey, PROV, NB, SEA } from './world.js';
import { FACTIONS } from '../data/factions.js';
import { RESOURCES } from '../data/buildings.js';
import { ITEMS, QUICK, DEAL, TRUST } from '../data/diplomacy.js';
import { AGENT_RULES } from '../data/agents.js';
import { envoyAt } from './agents.js';
import * as R from './rules.js';
import { addMem, setWar } from './state.js';
import { clamp } from './util.js';
import { realmCount } from './figures.js';
import { T, L, M } from '../i18n/index.js';

export function relationParts(s, a, b) {
  // how faction a feels about faction b
  const A = FACTIONS[a], B = FACTIONS[b]; const parts = [];
  if (!A || !B) return parts;
  if (A.religion && A.religion === B.religion) parts.push([T("Kepercayaan sama"), 10]);
  else if (A.religion && B.religion) parts.push([T("Kepercayaan berbeda"), -5]);
  if (A.culture && A.culture === B.culture) parts.push([T("Budaya serumpun"), 8]);
  if (R.neighborsOf(s, a).includes(b)) parts.push([T("Berbatasan"), -8]);
  if (R.atWar(s, a, b)) parts.push([T("Sedang berperang"), -40]);
  if (R.allied(s, a, b)) parts.push([T("Sekutu"), 30]); else if (napOf(s, a, b)) parts.push([T("Pakta non-agresi"), 8]);
  if (R.trading(s, a, b)) parts.push([T("Mitra dagang"), 15]);
  if (s.vassals[a] === b) parts.push([T("Penguasa kami"), 15]);
  if (s.vassals[b] === a) parts.push([T("Vassal kami"), 20]);
  const commonEnemy = R.warsOf(s, a).some(x => R.atWar(s, b, x));
  if (commonEnemy) parts.push([T("Musuh bersama"), 15]);
  const fb = s.factions[b];
  if (fb && fb.wibawa >= 70) parts.push([T("Wibawa mereka tinggi"), 5]);
  const tr = Math.round((trust(s, b) - TRUST.need) / 4); if (tr < 0) parts.push([T("Ingkar janji"), tr]);
  const mem = s.factions[a]?.mem[b] || {};
  for (const k in mem) if (Math.round(mem[k].v)) parts.push([T(mem[k].text), Math.round(mem[k].v)]);
  if (realmCount(s, b, 'diplomacy')) parts.push([T('Diplomat ulung di istana mereka'), 10 * realmCount(s, b, 'diplomacy')]);
  if (b === s.player && s.difficulty === 'sulit') parts.push([T("Kecurigaan"), -10]);
  if (b === s.player && s.difficulty === 'maharaja') parts.push([T("Kecurigaan"), -20]);
  return parts;
}
export function relation(s, a, b) { return clamp(relationParts(s, a, b).reduce((t, p) => t + p[1], 0), -100, 100); }

export function decayMemories(s) {
  for (const f of Object.values(s.factions)) for (const b in f.mem) for (const k in f.mem[b]) {
    const m = f.mem[b][k]; if (m.permanent) continue;
    m.v = m.v > 0 ? Math.max(0, m.v - 1) : Math.min(0, m.v + 1);
    if (m.v === 0) delete f.mem[b][k];
  }
}

export function status(s, a, b) {
  if (R.atWar(s, a, b)) return 'perang';
  if (s.vassals[b] === a) return 'vassal';
  if (s.vassals[a] === b) return 'penguasa';
  if (R.allied(s, a, b)) return 'sekutu';
  return 'damai';
}
export const STATUS_NAMES = { perang: T("Perang"), vassal: T("Vassal kita"), penguasa: T("Penguasa kita"), sekutu: T("Sekutu"), damai: T("Damai") };

const note = (s, msg, fac, type = 'diplo') => s.log.push({ turn: s.turn, msg, fac, type });

export function truceUntil(s, a, b) { return s.truces[pairKey(a, b)] || -1; }

export function declareWar(s, a, b, opts = {}) {
  if (a === b || R.atWar(s, a, b)) return;
  const broken = R.allied(s, a, b) ? 'alliance' : napOf(s, a, b) ? 'nap' : s.vassals[b] === a ? 'vassal' : truceUntil(s, a, b) > s.turn ? 'truce' : s.payments.some(p => p.from === a && p.to === b) ? 'debt' : s.access[b + '>' + a] ? 'access' : null;
  setWar(s, a, b); voidPacts(s, a, b);
  if (broken && !opts.noCascade) addTrust(s, a, TRUST.war[broken]); // marching for an ally breaks nobody's word
  if (s.vassals[b] === a) delete s.vassals[b];
  if (s.vassals[a] === b) delete s.vassals[a];
  s.factions[a].lastWarTurn = s.turn;
  addMem(s, b, a, 'perang', "Menyatakan perang kepada kami", -30);
  if (broken === 'nap' && !opts.noCascade) addMem(s, b, a, 'ingkar', "Melanggar pakta non-agresi", -20);
  if (truceUntil(s, a, b) > s.turn && !opts.noCascade) {
    for (const f of Object.keys(s.factions)) if (f !== a && s.factions[f].alive) addMem(s, f, a, 'ingkar', "Melanggar gencatan senjata", -15);
    s.factions[a].wibawa = clamp(s.factions[a].wibawa - 10, 0, 100);
  }
  note(s, M("{0} menyatakan perang kepada {1}.", { fac: a }, { fac: b }), [a, b], 'war');
  if (opts.noCascade) { R.touch(s); return; }
  // allies and vassals of the defender join; vassals of the attacker join
  for (const k of Object.keys(s.alliances)) {
    const [x, y] = k.split('|'); const ally = x === b ? y : y === b ? x : null;
    if (ally && ally !== a && s.factions[ally].alive && !R.atWar(s, ally, a) && !R.allied(s, ally, a)) {
      if (ally === s.player) s.offers.push({ type: 'callToArms', from: b, against: a, turn: s.turn });
      else declareWar(s, ally, a, { noCascade: true });
    }
  }
  for (const v of R.vassalsOf(s, b)) if (v !== a && !R.atWar(s, v, a)) declareWar(s, v, a, { noCascade: true });
  for (const v of R.vassalsOf(s, a)) if (v !== b && !R.atWar(s, v, b)) declareWar(s, v, b, { noCascade: true });
  // a military ally of the attacker marches too, or breaks his word
  for (const k of Object.keys(s.alliances)) {
    const [x, y] = k.split('|'); const ally = x === a ? y : y === a ? x : null;
    if (!ally || ally === b || s.alliances[k] === 'def' || !s.factions[ally].alive || R.atWar(s, ally, b)) continue;
    if (ally === s.player) s.offers.push({ type: 'callToArms', from: a, against: b, attack: true, turn: s.turn });
    else if (R.friendly(s, ally, b) || napOf(s, ally, b) || truceUntil(s, ally, b) > s.turn) refuseCall(s, ally, a); else declareWar(s, ally, b, { noCascade: true });
  }
  R.touch(s);
}
export function refuseCall(s, ally, caller) { breakAlliance(s, ally, caller, true); addTrust(s, ally, TRUST.refuse); }

export function makePeace(s, a, b) {
  const k = pairKey(a, b); if (!s.wars[k]) return;
  delete s.wars[k];
  s.truces[k] = s.turn + 10;
  addMem(s, a, b, 'damai', "Berdamai dengan kami", 8); addMem(s, b, a, 'damai', "Berdamai dengan kami", 8);
  note(s, M("{0} dan {1} menandatangani perdamaian.", { fac: a }, { fac: b }), [a, b], 'peace');
  // vassals follow
  for (const v of R.vassalsOf(s, a)) if (R.atWar(s, v, b)) makePeaceQuiet(s, v, b);
  for (const v of R.vassalsOf(s, b)) if (R.atWar(s, v, a)) makePeaceQuiet(s, v, a);
  R.touch(s);
}
function makePeaceQuiet(s, a, b) { delete s.wars[pairKey(a, b)]; s.truces[pairKey(a, b)] = s.turn + 10; }

export function formAlliance(s, a, b, kind = 'mil') { s.alliances[pairKey(a, b)] = kind; delete s.naps[pairKey(a, b)]; note(s, kind === 'def' ? M("{0} dan {1} membentuk aliansi pertahanan.", { fac: a }, { fac: b }) : M("{0} dan {1} bersekutu.", { fac: a }, { fac: b }), [a, b], 'ally'); R.touch(s); }
export function breakAlliance(s, a, b, called = false) { cooldown(s, a, b); delete s.alliances[pairKey(a, b)]; s.truces[pairKey(a, b)] = s.turn + DEAL.truce; if (!called) addTrust(s, a, TRUST.cancel); addMem(s, b, a, 'khianat', "Memutus persekutuan", -20); note(s, M("{0} memutus persekutuan dengan {1}.", { fac: a }, { fac: b }), [a, b]); R.touch(s); }
export function formTrade(s, a, b) { s.trade[pairKey(a, b)] = true; note(s, M("{0} dan {1} membuka perjanjian dagang.", { fac: a }, { fac: b }), [a, b], 'trade'); R.touch(s); }
export function cancelTrade(s, a, b) { cooldown(s, a, b); delete s.trade[pairKey(a, b)]; addTrust(s, a, TRUST.cancel); addMem(s, b, a, 'dagang', "Membatalkan perjanjian dagang", -10); R.touch(s); }
export function makeVassal(s, vassal, overlord) {
  for (const v of R.vassalsOf(s, vassal)) if (v !== overlord) makeVassal(s, v, overlord); // no chains: his vassals now answer to the new overlord
  // a vassal stops wars with the overlord and inherits its wars
  delete s.wars[pairKey(vassal, overlord)]; delete s.naps[pairKey(vassal, overlord)]; delete s.alliances[pairKey(vassal, overlord)];
  if (s.vassals[overlord] === vassal) delete s.vassals[overlord];
  s.vassals[vassal] = overlord;
  s.factions[overlord].wibawa = clamp(s.factions[overlord].wibawa + 5, 0, 100);
  note(s, M("{0} menjadi vassal {1}.", { fac: vassal }, { fac: overlord }), [vassal, overlord], 'vassal');
  for (const e of R.warsOf(s, vassal)) if (!R.atWar(s, overlord, e) && e !== overlord) makePeaceQuiet(s, vassal, e);
  R.touch(s);
}
export function releaseVassal(s, vassal) { const o = s.vassals[vassal]; delete s.vassals[vassal]; if (o) note(s, M("{0} melepaskan diri dari {1}.", { fac: vassal }, { fac: o }), [vassal, o], 'vassal'); R.touch(s); }
export function sendGift(s, a, b, amount) {
  if (s.factions[a].gold < amount) return false;
  s.factions[a].gold -= amount; s.factions[b].gold += amount;
  addMem(s, b, a, 'hadiah', "Menerima hadiah", Math.min(30, Math.round(amount / 40)));
  R.touch(s); return true;
}
export function tributeMission(s, f) {
  if (f === 'ming' || !s.factions.ming.alive || R.atWar(s, f, 'ming')) return false;
  s.tributeMing[f] = true; s.trade[pairKey(f, 'ming')] = true;
  s.factions[f].wibawa = clamp(s.factions[f].wibawa - 8, 0, 100);
  s.factions.ming.wibawa = clamp(s.factions.ming.wibawa + 3, 0, 100);
  addMem(s, 'ming', f, 'upeti', "Mengirim misi upeti", 25);
  note(s, M("{0} mengirim misi upeti ke istana Ming.", { fac: f }), [f, 'ming'], 'trade');
  R.touch(s); return true;
}

// ---------- Reliability ----------
export const trust = (s, f) => s.factions[f]?.trust ?? TRUST.start;
export const trustName = v => L(TRUST.names.find(([max]) => v < max)[1]);
export function addTrust(s, f, v) { const fs = s.factions[f]; if (fs) fs.trust = clamp(trust(s, f) + v, 0, 100); }

// ---------- pacts besides alliances, and payments ----------
// A cancelled agreement cannot be sold again at once.
const coolDeal = (a, b) => 'deal:' + pairKey(a, b);
function cooldown(s, a, b) { s.cool[coolDeal(a, b)] = s.turn + DEAL.wait; }
export const napOf = (s, a, b) => !!s.naps[pairKey(a, b)];
export const allianceKind = (s, a, b) => { const k = s.alliances[pairKey(a, b)]; return k ? (k === 'def' ? 'def' : 'mil') : null; };
export function cancelNap(s, a, b) { cooldown(s, a, b); delete s.naps[pairKey(a, b)]; s.truces[pairKey(a, b)] = s.turn + DEAL.truce; addTrust(s, a, TRUST.cancel); addMem(s, b, a, 'dagang', "Membatalkan perjanjian dengan kami", -10); note(s, M("{0} membatalkan pakta non-agresi dengan {1}. Gencatan senjata berlaku 10 giliran.", { fac: a }, { fac: b }), [a, b]); R.touch(s); }
export function endAccess(s, giver, user) { delete s.access[giver + '>' + user]; R.touch(s); }
// Everything two realms had signed ends with a war.
export function voidPacts(s, a, b) {
  const k = pairKey(a, b); delete s.naps[k]; delete s.access[a + '>' + b]; delete s.access[b + '>' + a];
  s.payments = s.payments.filter(p => pairKey(p.from, p.to) !== k); s.resDeals = s.resDeals.filter(p => pairKey(p.from, p.to) !== k);
}
export function dealsTurn(s) {
  for (const p of s.payments) {
    p.left--;
    if (s.factions[p.from].gold < 0 && p.left > 0) { p.left = 0; addTrust(s, p.from, TRUST.default); addMem(s, p.to, p.from, 'ingkar', "Berhenti membayar kami", -12); note(s, M("{0} berhenti membayar {1}.", { fac: p.from }, { fac: p.to }), [p.from, p.to], 'bad'); }
    else if (p.left <= 0) addTrust(s, p.from, TRUST.fulfilled);
  }
  for (const k in s.naps) if (s.naps[k] <= s.turn) { delete s.naps[k]; const [a, b] = k.split('|'); if (a === s.player || b === s.player) note(s, M("Pakta non-agresi {0} dan {1} berakhir.", { fac: a }, { fac: b }), [a, b]); }
  for (const p of s.resDeals) p.left--;
  s.payments = s.payments.filter(p => p.left > 0); s.resDeals = s.resDeals.filter(p => p.left > 0 && R.ownRes(s, p.from).has(p.res));
  for (const f in s.factions) if (s.factions[f].alive) { const t = trust(s, f); if (t < TRUST.calm) s.factions[f].trust = Math.min(TRUST.calm, t + TRUST.heal); }
}

// ---------- Deal Value ----------
// A deal: { from, to, items: [{ k, by, n, p, r }] }. by is the side that gives the item; items of the kind "both" bind the two of them.
export const other = (d, f) => d.from === f ? d.to : d.from;
const goldUnit = (s, f) => { const i = R.factionIncome(s, f); return DEAL.goldUnit + Math.max(0, i.prov + i.trade + i.tribute) / DEAL.goldGross; };
// Worth of a province for a realm, in gold: what is left after the corruption of its Mandala ring, and how the people take to it.
export function provinceWorth(s, pid, f) {
  const P = s.provinces[pid], F = FACTIONS[f], u = goldUnit(s, f), gross = R.provinceIncome(s, pid).gross;
  const near = NB[pid].some(n => s.provinces[n].owner === f) || SEA[pid].some(n => s.provinces[n].owner === f);
  return gross * (1 - R.corruption(s, f, pid) * 1.6) * DEAL.provTurns + u * (P.level * DEAL.provLevel + (P.culture === F.culture ? DEAL.provCulture : -DEAL.provCulture / 2) + (near ? DEAL.provBorder : -DEAL.provBorder) + (s.factions[f].capital === pid ? DEAL.provCapital : 0));
}
// Why an item cannot be signed at all, or null.
export function blocked(s, d, it) {
  const { from: a, to: b } = d, g = it.by, r = g && other(d, g), war = R.atWar(s, a, b);
  if (!s.factions[a]?.alive || !s.factions[b]?.alive) return T("Kerajaan itu sudah runtuh");
  const wait = (s.cool[coolDeal(a, b)] || 0) - s.turn; if (wait > 0 && ['trade', 'nap', 'defall', 'alliance'].includes(it.k)) return T("Tunggu {0} giliran lagi", wait);
  switch (it.k) {
    case 'peace': return war ? null : T("Tidak sedang berperang");
    case 'trade': return R.trading(s, a, b) ? T("Sudah berlaku") : null;
    case 'nap': return napOf(s, a, b) || R.friendly(s, a, b) ? T("Sudah berlaku") : null;
    case 'access': return s.access[g + '>' + r] || R.friendly(s, a, b) ? T("Sudah berlaku") : null;
    case 'defall': return R.allied(s, a, b) ? T("Sudah berlaku") : s.vassals[a] || s.vassals[b] ? T("Vassal tidak bisa bersekutu sendiri") : null;
    case 'alliance': return allianceKind(s, a, b) === 'mil' ? T("Sudah berlaku") : s.vassals[a] || s.vassals[b] ? T("Vassal tidak bisa bersekutu sendiri") : null;
    case 'vassal': return s.vassals[g] === r ? T("Sudah berlaku") : s.vassals[g] ? T("Sudah menjadi vassal pihak lain") : s.vassals[r] ? T("Seorang vassal tidak bisa menerima vassal") : null;
    case 'tribute': return r !== TRIBUTE_COURT ? T("Misi ini hanya bisa dikirim ke istana Ming") : s.tributeMing[g] ? T("Sudah berlaku") : null;
    case 'gold': return s.factions[g].gold < it.n ? T("Emas tidak cukup") : null;
    case 'goldTurn': return s.payments.filter(p => p.from === g).reduce((t, p) => t + p.n, 0) + it.n > promiseLimit(s, g) ? T("Janji melebihi {0} emas per giliran", promiseLimit(s, g)) : null;
    case 'prov': return s.provinces[it.p]?.owner !== g ? T("Bukan miliknya") : R.ownedProvinces(s, g).length <= d.items.filter(x => x.k === 'prov' && x.by === g).length ? T("Provinsi terakhir tidak dijual") : s.factions[g].capital === it.p ? T("Ibu kota tidak dijual") : (R.siegeOf(s, it.p)?.by ?? r) !== r || Object.values(s.armies).some(x => x.prov === it.p && x.faction !== r && R.atWar(s, g, x.faction)) ? T("Kota sedang diperebutkan") : null;
    case 'res': return !R.ownRes(s, g).has(it.r) ? T("Bukan miliknya") : R.factionResources(s, r).has(it.r) ? T("Sudah punya akses") : null;
  }
  return null;
}
const TRIBUTE_COURT = 'ming';
// The most gold per turn a realm can credibly promise to everyone together.
export function promiseLimit(s, f) { const i = R.factionIncome(s, f); return Math.max(0, Math.floor(Math.max(0, i.prov + i.trade + i.tribute) * DEAL.promise / 25) * 25); }
// Deal Value: how the judge (normally the side that receives the offer) sees the deal, item by item. Signed when the sum is 0 or more.
export function dealValue(s, d, judge = d.to) {
  const o = other(d, judge), reasons = []; let score = 0, item = null;
  let goods = 0; const GOODS = ['gold', 'goldTurn', 'prov', 'res'];
  const add = (t, v) => { v = Math.round(v); if (v) { reasons.push([T(t), v, item]); score += v; if (item && GOODS.includes(item.k)) goods += v; } };
  const no = t => ({ ok: false, blocked: true, score: -99, reasons: [[t, -99, item]] });
  for (item of d.items) { const why = blocked(s, d, item); if (why) return no(why); }
  item = null; if (!d.items.length) return { ok: false, score: 0, reasons: [] };
  const war = R.atWar(s, judge, o), has = k => d.items.some(x => x.k === k);
  if (war && !has('peace') && !has('vassal')) return no(T("Sedang berperang"));
  const far = !R.neighborsOf(s, judge).includes(o), rel = relation(s, judge, o), ratio = R.factionPower(s, o) / Math.max(1, R.factionPower(s, judge)), pers = s.factions[judge].personality, u = goldUnit(s, judge);
  if (R.fmod(o, 'diplo') && FACTIONS[o].traits) add(L(FACTIONS[o].traits.name), R.fmod(o, 'diplo'));
  if (envoyAt(s, o, judge)) add('Duta mereka di istana', AGENT_RULES.envoy);
  if (d.items.some(x => ITEMS[x.k].promise)) add('Keandalan', clamp((trust(s, o) - TRUST.need) * TRUST.weight, -24, 8));
  else if (rel < 0 && !war) add('Hubungan', rel / 4);
  for (item of d.items) {
    const mine = item.by === judge; // I give this
    if (item.k === 'peace') {
      add('Hubungan', rel / 3); add('Kekuatan relatif', clamp((ratio - 1) * 30, -40, 40));
      const w = s.wars[pairKey(judge, o)], turns = s.turn - (w?.start ?? s.turn); add('Kelelahan perang', Math.min(30, turns * 1.5));
      if (w) add('Hasil perang', clamp(((w.score[o] || 0) - (w.score[judge] || 0)) * 6, -36, 36));
      if (turns < 4) add('Perang baru dimulai', -25); add('Watak', pers === 'ekspansionis' ? -10 : pers === 'pedagang' ? 10 : 0);
    } else if (item.k === 'trade') {
      add('Hubungan', rel / 2); add('Untung dagang', 15); add('Watak', pers === 'pedagang' ? 20 : pers === 'ekspansionis' ? -5 : 0);
    } else if (item.k === 'nap') {
      add('Hubungan', rel / 3); add(ratio > 1 ? 'Takut diserang' : 'Tidak merasa terancam', clamp((ratio - 1) * 18, -14, 22)); add('Watak', pers === 'ekspansionis' ? -12 : pers === 'bertahan' ? 8 : 0);
      if (R.warsOf(s, judge).length) add('Sibuk berperang', 8);
    } else if (item.k === 'access') {
      if (!mine) add('Jalan bagi pasukan kami', 4);
      else { add('Hubungan', rel / 3); add('Pasukan asing di tanah kami', -16); if (sharedFoe(s, judge, o)) add('Musuh bersama', 14); if (ratio > 1.5) add('Takut diserang', -8); }
    } else if (item.k === 'defall' || item.k === 'alliance') {
      const mil = item.k === 'alliance';
      add('Hubungan', rel - (mil ? 40 : 26)); if (sharedFoe(s, judge, o)) add('Musuh bersama', 25); if (sharedThreat(s, judge, o)) add('Ancaman bersama', 22); if (far) add('Terlalu jauh', DEAL.far.ally);
      add('Kekuatan mereka', ratio > 0.6 ? 10 : ratio > 0.3 ? (mil ? -20 : -10) : -32); if (R.warsOf(s, o).length > R.warsOf(s, judge).length + (mil ? 1 : 0)) add('Takut terseret perang', -15);
    } else if (item.k === 'vassal') {
      if (!mine) { add('Upeti dan Wibawa', 40); continue; }
      const V = DEAL.submit;
      add('Hubungan', rel / 3); add('Kekuatan relatif', clamp((ratio - V.from) * V.per, V.min, V.max)); if (far) add('Terlalu jauh', DEAL.far.vassal); add('Vassal yang sudah dimiliki', R.vassalsOf(s, o).length * V.each); add('Wibawa mereka', (s.factions[o].wibawa - 50) * V.wibawa); if (war) add('Sedang terdesak perang', ratio > 2 ? 15 : -10);
      if (FACTIONS[judge].playable) add('Kerajaan besar menolak tunduk', V.great); add('Harga diri', V.pride); if (R.ownedProvinces(s, judge).length <= 2) add('Kerajaan kecil', V.small);
    } else if (item.k === 'tribute') add('Penghormatan kepada istana', mine ? -8 : 25);
    else if (item.k === 'gold') { const v = item.n / u; if (!has('vassal')) add(mine ? 'Emas yang kami bayar' : 'Emas untuk kami', mine ? -v : v); else add(mine ? 'Emas yang kami bayar' : 'Emas untuk kami', mine ? -v : Math.min(v, 30)); }
    else if (item.k === 'goldTurn') { const v = item.n * DEAL.turns * DEAL.later / u; add(mine ? 'Emas yang kami bayar tiap giliran' : 'Emas tiap giliran untuk kami', mine ? -v / DEAL.later : has('vassal') ? Math.min(v, 30) : v); }
    else if (item.k === 'prov') { const v = provinceWorth(s, item.p, judge) / u; add(PROV[item.p].name, mine ? -Math.max(12, v) * DEAL.provSell : v); }
    else if (item.k === 'res') { const R1 = RESOURCES[item.r]; add(R1.name, mine ? -(R1.strategic ? DEAL.strategic : DEAL.resource) * DEAL.resourceGive : R1.strategic ? DEAL.strategic : DEAL.resource); }
  }
  item = null;
  // goodwill and signatures alone buy little: what the judge hands over must be paid for in kind, unless it buys peace
  const free = far ? 0 : DEAL.goodwill, soft = score - goods; if (goods < 0 && soft > free && !(war && has('peace'))) add('Tanda tangan saja tidak semahal itu', free - soft);
  return { ok: score >= 0, score, reasons };
}
export const sharedFoe = (s, a, b) => R.warsOf(s, a).some(x => x !== 'rebels' && R.atWar(s, b, x));
// A realm that outgrows its neighbours: both feel threatened by the same one.
export function threatTo(s, f) {
  let best = null, top = 0; const mine = R.factionPower(s, f), n = R.ownedProvinces(s, f).length;
  for (const x of R.neighborsOf(s, f)) { if (x === 'rebels' || !s.factions[x]?.alive || R.friendly(s, f, x)) continue; const p = R.factionPower(s, x); if (p > mine * 1.5 && R.ownedProvinces(s, x).length > Math.max(14, n * 1.5) && p > top) { top = p; best = x; } }
  return best;
}
export const sharedThreat = (s, a, b) => { const t = threatTo(s, a); return !!t && t !== b && (threatTo(s, b) === t || R.atWar(s, b, t)); };

export function signDeal(s, d) {
  const { from: a, to: b } = d;
  for (const it of d.items) {
    const g = it.by, r = g && other(d, g);
    if (it.k === 'peace') makePeace(s, a, b); else if (it.k === 'trade') formTrade(s, a, b); else if (it.k === 'alliance') formAlliance(s, a, b); else if (it.k === 'defall') formAlliance(s, a, b, 'def');
    else if (it.k === 'nap') { s.naps[pairKey(a, b)] = s.turn + DEAL.nap; note(s, M("{0} dan {1} menandatangani pakta non-agresi.", { fac: a }, { fac: b }), [a, b], 'ally'); }
    else if (it.k === 'access') { s.access[g + '>' + r] = true; note(s, M("{0} memberi {1} akses militer.", { fac: g }, { fac: r }), [a, b], 'ally'); }
    else if (it.k === 'vassal') makeVassal(s, g, r); else if (it.k === 'tribute') tributeMission(s, g);
    else if (it.k === 'gold') { s.factions[g].gold -= it.n; s.factions[r].gold += it.n; if (d.items.every(x => x.k === 'gold')) addMem(s, r, g, 'hadiah', "Menerima hadiah", Math.min(30, Math.round(it.n / 40))); }
    else if (it.k === 'goldTurn') s.payments.push({ from: g, to: r, n: it.n, left: DEAL.turns });
    else if (it.k === 'res') s.resDeals.push({ from: g, to: r, res: it.r, left: DEAL.turns });
    else if (it.k === 'prov') cede(s, it.p, r);
  }
  R.touch(s);
}
function cede(s, pid, f) {
  const P = s.provinces[pid], old = P.owner; P.owner = f; P.recent = 3; P.unrest = 0; P.build = null; delete s.sieges[pid];
  note(s, M("{0} menyerahkan {1} kepada {2}.", { fac: old }, { prov: pid }, { fac: f }), [old, f], 'capture'); R.touch(s);
}
export const itemBoth = k => !!ITEMS[k].both;
export const single = (type, from, to) => ({ from, to, items: [{ k: type, ...(ITEMS[type].both ? {} : { by: type === 'tribute' ? from : to }) }] });
export function evaluate(s, type, from, to) { return dealValue(s, single(type, from, to)); }
export function propose(s, d) {
  const ev = dealValue(s, d); if (ev.ok) signDeal(s, d); else if (d.items.some(x => x.k === 'vassal' && x.by === d.to)) addMem(s, d.to, d.from, 'tuntut', "Menuntut kami tunduk", -15);
  return ev;
}
export const proposeTo = (s, type, from, to) => propose(s, single(type, from, to));
// Gold the proposer must add for the other side to say yes (or could ask for when it is already happy); null when gold cannot help.
export function goldToBalance(s, d) {
  const base = { ...d, items: d.items.filter(x => x.k !== 'gold') }, ev = dealValue(s, base); if (ev.blocked) return null; if (!base.items.length) return 0;
  const n = Math.ceil(-ev.score * goldUnit(s, d.to) / 50) * 50, t = { ...base, items: [...base.items, { k: 'gold', by: n > 0 ? d.from : d.to, n: Math.abs(n) }] };
  if (n > 0) { for (let i = 0; i < 4 && !dealValue(s, t).ok; i++) t.items.at(-1).n += 50; return s.factions[d.from].gold >= t.items.at(-1).n && dealValue(s, t).ok ? t.items.at(-1).n : null; }
  let ask = -Math.floor(-ev.score * goldUnit(s, d.to) / 50) * 50; ask = Math.min(Math.max(0, ask - 50), Math.floor(Math.max(0, s.factions[d.to].gold) / 50) * 50);
  const fits = n => dealValue(s, { ...base, items: [...base.items, { k: 'gold', by: d.to, n }] }).ok; // goodwill has a limit, so search downwards
  let lo = 0, hi = ask / 50; while (lo < hi) { const m = Math.ceil((lo + hi) / 2); if (fits(m * 50)) lo = m; else hi = m - 1; }
  return lo ? -lo * 50 : 0;
}
// Quick Deal: what every living realm thinks of every kind of agreement, in one table.
export function quickDeals(s, f) {
  return Object.keys(s.factions).filter(x => x !== f && x !== 'rebels' && s.factions[x].alive).map(to => ({ to, cells: QUICK.map(k => { const d = single(k, f, to), why = blocked(s, d, d.items[0]), ev = why ? null : dealValue(s, d); return { k, why, ev: ev && !ev.blocked ? ev : null, war: !!ev?.blocked }; }) }));
}

export function vassalLoyalty(s, v) {
  const o = s.vassals[v]; if (!o) return 0;
  return relation(s, v, o) + (s.factions[o].wibawa - s.factions[v].wibawa) / 2 + (R.factionPower(s, o) > 2 * R.factionPower(s, v) ? 20 : -10);
}
export { PROV };
