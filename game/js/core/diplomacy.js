// Relations, diplomatic actions and how the AI evaluates offers.
import { pairKey, PROV } from './world.js';
import { FACTIONS } from '../data/factions.js';
import * as R from './rules.js';
import { addMem, setWar } from './state.js';
import { clamp } from './util.js';
import { realmCount } from './figures.js';
import { T } from '../i18n.js';

export function relationParts(s, a, b) {
  // how faction a feels about faction b
  const A = FACTIONS[a], B = FACTIONS[b]; const parts = [];
  if (!A || !B) return parts;
  if (A.religion && A.religion === B.religion) parts.push([T("Kepercayaan sama"), 10]);
  else if (A.religion && B.religion) parts.push([T("Kepercayaan berbeda"), -5]);
  if (A.culture && A.culture === B.culture) parts.push([T("Budaya serumpun"), 8]);
  if (R.neighborsOf(s, a).includes(b)) parts.push([T("Berbatasan"), -8]);
  if (R.atWar(s, a, b)) parts.push([T("Sedang berperang"), -40]);
  if (R.allied(s, a, b)) parts.push([T("Sekutu"), 30]);
  if (R.trading(s, a, b)) parts.push([T("Mitra dagang"), 15]);
  if (s.vassals[a] === b) parts.push([T("Penguasa kami"), 15]);
  if (s.vassals[b] === a) parts.push([T("Vassal kami"), 20]);
  const commonEnemy = R.warsOf(s, a).some(x => R.atWar(s, b, x));
  if (commonEnemy) parts.push([T("Musuh bersama"), 15]);
  const fb = s.factions[b];
  if (fb && fb.wibawa >= 70) parts.push([T("Wibawa mereka tinggi"), 5]);
  const mem = s.factions[a]?.mem[b] || {};
  for (const k in mem) if (Math.round(mem[k].v)) parts.push([mem[k].text, Math.round(mem[k].v)]);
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

const note = (s, text, fac, type = 'diplo') => s.log.push({ turn: s.turn, text, fac, type });

export function truceUntil(s, a, b) { return s.truces[pairKey(a, b)] || -1; }

export function declareWar(s, a, b, opts = {}) {
  if (a === b || R.atWar(s, a, b)) return;
  setWar(s, a, b);
  delete s.alliances[pairKey(a, b)]; delete s.trade[pairKey(a, b)];
  if (s.vassals[b] === a) delete s.vassals[b];
  if (s.vassals[a] === b) delete s.vassals[a];
  s.factions[a].lastWarTurn = s.turn;
  addMem(s, b, a, 'perang', T("Menyatakan perang kepada kami"), -30);
  if (truceUntil(s, a, b) > s.turn) {
    for (const f of Object.keys(s.factions)) if (f !== a && s.factions[f].alive) addMem(s, f, a, 'ingkar', T("Melanggar gencatan senjata"), -15);
    s.factions[a].wibawa = clamp(s.factions[a].wibawa - 10, 0, 100);
  }
  note(s, T("{0} menyatakan perang kepada {1}.", FACTIONS[a].name, FACTIONS[b].name), [a, b], 'war');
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
  R.touch(s);
}

export function makePeace(s, a, b) {
  const k = pairKey(a, b); if (!s.wars[k]) return;
  delete s.wars[k];
  s.truces[k] = s.turn + 10;
  addMem(s, a, b, 'damai', T("Berdamai dengan kami"), 8); addMem(s, b, a, 'damai', T("Berdamai dengan kami"), 8);
  note(s, T("{0} dan {1} menandatangani perdamaian.", FACTIONS[a].name, FACTIONS[b].name), [a, b], 'peace');
  // vassals follow
  for (const v of R.vassalsOf(s, a)) if (R.atWar(s, v, b)) makePeaceQuiet(s, v, b);
  for (const v of R.vassalsOf(s, b)) if (R.atWar(s, v, a)) makePeaceQuiet(s, v, a);
  R.touch(s);
}
function makePeaceQuiet(s, a, b) { delete s.wars[pairKey(a, b)]; s.truces[pairKey(a, b)] = s.turn + 10; }

export function formAlliance(s, a, b) { s.alliances[pairKey(a, b)] = true; note(s, T("{0} dan {1} bersekutu.", FACTIONS[a].name, FACTIONS[b].name), [a, b], 'ally'); R.touch(s); }
export function breakAlliance(s, a, b) { delete s.alliances[pairKey(a, b)]; addMem(s, b, a, 'khianat', T("Memutus persekutuan"), -20); note(s, T("{0} memutus persekutuan dengan {1}.", FACTIONS[a].name, FACTIONS[b].name), [a, b]); R.touch(s); }
export function formTrade(s, a, b) { s.trade[pairKey(a, b)] = true; note(s, T("{0} dan {1} membuka perjanjian dagang.", FACTIONS[a].name, FACTIONS[b].name), [a, b], 'trade'); R.touch(s); }
export function cancelTrade(s, a, b) { delete s.trade[pairKey(a, b)]; addMem(s, b, a, 'dagang', T("Membatalkan perjanjian dagang"), -10); R.touch(s); }
export function makeVassal(s, vassal, overlord) {
  // a vassal stops wars with the overlord and inherits its wars
  delete s.wars[pairKey(vassal, overlord)];
  if (s.vassals[overlord] === vassal) delete s.vassals[overlord];
  s.vassals[vassal] = overlord;
  s.factions[overlord].wibawa = clamp(s.factions[overlord].wibawa + 5, 0, 100);
  note(s, T("{0} menjadi vassal {1}.", FACTIONS[vassal].name, FACTIONS[overlord].name), [vassal, overlord], 'vassal');
  for (const e of R.warsOf(s, vassal)) if (!R.atWar(s, overlord, e) && e !== overlord) makePeaceQuiet(s, vassal, e);
  R.touch(s);
}
export function releaseVassal(s, vassal) { const o = s.vassals[vassal]; delete s.vassals[vassal]; if (o) note(s, T("{0} melepaskan diri dari {1}.", FACTIONS[vassal].name, FACTIONS[o].name), [vassal, o], 'vassal'); R.touch(s); }
export function sendGift(s, a, b, amount) {
  if (s.factions[a].gold < amount) return false;
  s.factions[a].gold -= amount; s.factions[b].gold += amount;
  addMem(s, b, a, 'hadiah', T("Menerima hadiah"), Math.min(30, Math.round(amount / 40)));
  R.touch(s); return true;
}
export function tributeMission(s, f) {
  if (f === 'ming' || !s.factions.ming.alive || R.atWar(s, f, 'ming')) return false;
  s.tributeMing[f] = true; s.trade[pairKey(f, 'ming')] = true;
  s.factions[f].wibawa = clamp(s.factions[f].wibawa - 8, 0, 100);
  s.factions.ming.wibawa = clamp(s.factions.ming.wibawa + 3, 0, 100);
  addMem(s, 'ming', f, 'upeti', T("Mengirim misi upeti"), 25);
  note(s, T("{0} mengirim misi upeti ke istana Ming.", FACTIONS[f].name), [f, 'ming'], 'trade');
  R.touch(s); return true;
}

// ---- AI evaluation of offers from `from` to `to` ----
export function evaluate(s, type, from, to) {
  const reasons = []; let score = 0;
  const add = (t, v) => { v = Math.round(v); if (v) { reasons.push([T(t), v]); score += v; } };
  const rel = relation(s, to, from);
  const pf = R.factionPower(s, from), pt = R.factionPower(s, to);
  const ratio = pf / Math.max(1, pt);
  const pers = s.factions[to].personality;
  if (type === 'peace') {
    if (!R.atWar(s, from, to)) return { ok: false, score: 0, reasons: [[T("Tidak sedang berperang"), 0]] };
    add('Hubungan', rel / 3);
    add('Kekuatan relatif', clamp((ratio - 1) * 30, -40, 40));
    const w = s.wars[pairKey(from, to)];
    const turns = s.turn - (w?.start ?? s.turn);
    add('Kelelahan perang', Math.min(30, turns * 1.5));
    if (w) add('Hasil perang', clamp(((w.score[from] || 0) - (w.score[to] || 0)) * 6, -36, 36));
    if (turns < 4) add('Perang baru dimulai', -25);
    add('Watak', pers === 'ekspansionis' ? -10 : pers === 'pedagang' ? 10 : 0);
  } else if (type === 'alliance') {
    if (R.atWar(s, from, to)) return { ok: false, score: -99, reasons: [[T("Sedang berperang"), -99]] };
    add('Hubungan', rel - 40);
    if (R.warsOf(s, from).some(x => R.atWar(s, to, x))) add('Musuh bersama', 25);
    add('Kekuatan Anda', ratio > 0.6 ? 10 : -20);
    if (R.warsOf(s, from).length > R.warsOf(s, to).length + 1) add('Takut terseret perang', -15);
  } else if (type === 'trade') {
    if (R.atWar(s, from, to)) return { ok: false, score: -99, reasons: [[T("Sedang berperang"), -99]] };
    add('Hubungan', rel / 2);
    add('Untung dagang', 15);
    add('Watak', pers === 'pedagang' ? 20 : pers === 'ekspansionis' ? -5 : 0);
    if (from === 'malaka') add('Reputasi pedagang Malaka', 10);
  } else if (type === 'vassal') {
    add('Hubungan', rel / 3);
    add('Kekuatan relatif', clamp((ratio - 2.5) * 22, -60, 50));
    if (R.atWar(s, from, to)) add('Sedang terdesak perang', ratio > 2 ? 15 : -10);
    if (FACTIONS[to].playable) add('Kerajaan besar menolak tunduk', -40);
    add('Harga diri', -30);
    if (R.ownedProvinces(s, to).length <= 2) add('Kerajaan kecil', 15);
    if (s.vassals[to]) add('Sudah menjadi vassal pihak lain', -50);
  }
  return { ok: score > 0, score, reasons };
}

export function proposeTo(s, type, from, to) {
  const ev = evaluate(s, type, from, to);
  if (ev.ok) {
    if (type === 'peace') makePeace(s, from, to);
    else if (type === 'alliance') formAlliance(s, from, to);
    else if (type === 'trade') formTrade(s, from, to);
    else if (type === 'vassal') makeVassal(s, to, from);
  } else if (type === 'vassal') {
    addMem(s, to, from, 'tuntut', T("Menuntut kami tunduk"), -15);
  }
  return ev;
}

export function vassalLoyalty(s, v) {
  const o = s.vassals[v]; if (!o) return 0;
  return relation(s, v, o) + (s.factions[o].wibawa - s.factions[v].wibawa) / 2 + (R.factionPower(s, o) > 2 * R.factionPower(s, v) ? 20 : -10);
}
export { PROV };
