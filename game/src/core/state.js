// Creating, saving and loading campaign state.
import { T, toSource } from '../i18n/index.js';
import { PROV, PROV_IDS, pairKey } from './world.js';
import { FACTIONS, CULTURES, START_RELATIONS, START_WARS, START_VASSALS, START_PACTS, START_TRADE, GENERAL_NAMES, fmod } from '../data/factions.js';
import { newGeneral, generalFx, upgradeGenerals } from './generals.js';
import { FIGURE_NAMES } from '../data/figures.js';
import { UNITS, UNITS_BY_CULTURE } from '../data/units.js';
import { makeRng } from './util.js';
import { TRUST } from '../data/diplomacy.js';
import { initPop } from './population.js';
import { initPolitics } from './politics.js';
import { settle, hasEngine, ready } from './geo.js';

export const START_YEAR = 1405;
export const SAVE_VERSION = 1;

// Keadaan awal satu kerajaan, sebelum mendapat provinsi.
const freshFaction = id => {
  const F = FACTIONS[id];
  return {
    id, alive: false, gold: F.gold ?? (F.minor ? 700 : 1500), wibawa: F.wibawa ?? (F.minor ? 25 : 45),
    trust: TRUST.start, capital: null, tax: 'normal', techs: [...(F.techs || [])], research: null, mem: {}, lastWarTurn: -99,
    major: !!F.playable, personality: F.personality || (F.minor ? 'bertahan' : 'oportunis'), usedNames: [],
  };
};

export function newGame(playerId, opts = {}) {
  const seed = opts.seed ?? Math.floor(Math.random() * 1e9);
  const rng = makeRng(seed);
  const s = {
    version: SAVE_VERSION, seed, rng: 0, turn: 0, player: playerId, difficulty: opts.difficulty || 'normal',
    factions: {}, provinces: {}, armies: {}, nextArmyId: 1,
    wars: {}, alliances: {}, trade: {}, vassals: {}, truces: {}, tributeMing: {}, sieges: {}, // sieges: see core/siege.js
    naps: {}, access: {}, payments: [], resDeals: [], marriages: {}, claims: {}, // see core/diplomacy.js
    agents: {}, nextAgentId: 1, cool: {}, // see core/agents.js
    log: [], popups: [], offers: [], fired: {}, victory: null, defeated: false, rev: 0,
    stats: { battlesWon: 0, battlesLost: 0, captured: 0 },
    options: { portugis: opts.portugis !== false }, // pilihan di menu kampanye baru, lihat data/portugis.js
  };
  if (opts.geo) s.geo = true; // peta kontinu, lihat core/geo.js
  for (const id in FACTIONS) s.factions[id] = freshFaction(id);
  // provinces
  for (const pid of PROV_IDS) {
    const P = PROV[pid];
    const owner = P.owner;
    const F = FACTIONS[owner];
    const lvl = P.level;
    const b = {};
    b.pemerintahan = Math.min(3, Math.max(1, P.capital ? 3 : lvl - 1));
    if (lvl >= 2 || P.capital) b.barak = P.capital && F.playable ? 2 : 1;
    if (lvl >= 3 || P.capital) b.panahan = 1;
    if (P.res === 'kuda' || P.res === 'gajah' || CULTURES[F.culture]?.horsey || (P.capital && F.playable)) b.istal = P.capital && F.playable ? 2 : 1;
    if (P.terrain === 'sawah' || lvl >= 3) b.pertanian = 1;
    if (lvl >= 3) b.pasar = 1;
    if (P.coastal && lvl >= 2) b.pelabuhan = 1;
    if (lvl >= 3) b.ibadah = 1;
    if (P.capital) b.tembok = F.playable ? 2 : 1; else if (lvl >= 3) b.tembok = 1;
    if (P.capital) Object.assign(b, F.capitalBuildings);
    Object.assign(b, F.startBuildings?.[pid]);
    for (const k in b) if (k !== 'pemerintahan' && b[k] > b.pemerintahan) b[k] = b.pemerintahan;
    s.provinces[pid] = {
      owner, level: lvl, growth: 0, buildings: b, build: null, orderMods: [], unrest: 0, recent: 0,
      culture: F.culture, religion: F.religion, assim: 0, garrisonDmg: 0,
    };
    s.factions[owner].alive = true;
    if (P.capital) s.factions[owner].capital = pid;
  }
  for (const id in s.factions) {
    const f = s.factions[id];
    if (f.alive && !f.capital) f.capital = PROV_IDS.find(p => s.provinces[p].owner === id);
  }
  initPop(s);
  // armies
  for (const id in FACTIONS) {
    const F = FACTIONS[id];
    if (!s.factions[id].alive) continue;
    if (F.armies) {
      for (const a of F.armies) createArmy(s, id, a.prov, a.units, rng);
    } else if (F.minor) {
      const provs = PROV_IDS.filter(p => s.provinces[p].owner === id);
      const lv = provs.reduce((t, p) => t + s.provinces[p].level, 0);
      const roster = UNITS_BY_CULTURE[F.culture].filter(u => u.tier <= 2 && !u.tech && !(u.res || []).some(r => r === 'besi'));
      const melee = roster.filter(u => u.cls === 'spear' || u.cls === 'sword');
      const ranged = roster.filter(u => u.cls === 'archer' || u.cls === 'xbow' || u.cls === 'harcher');
      const n = Math.min(7, 2 + lv);
      const list = [];
      for (let i = 0; i < n; i++) list.push((i % 3 === 2 && ranged.length ? rng.pick(ranged) : rng.pick(melee)).id);
      if (F.culture === 'stepa') { const ha = roster.filter(u => u.cls === 'harcher' || u.cls === 'cav'); for (let i = 0; i < list.length; i += 2) list[i] = rng.pick(ha).id; }
      createArmy(s, id, s.factions[id].capital, list, rng);
    }
  }
  // relations memory from history
  for (const [a, b, v] of START_RELATIONS) {
    addMem(s, a, b, 'sejarah', v > 0 ? 'Hubungan bersejarah' : 'Permusuhan lama', v, true);
    addMem(s, b, a, 'sejarah', v > 0 ? 'Hubungan bersejarah' : 'Permusuhan lama', v, true);
  }
  // starting wars
  for (const [a, b] of START_WARS) setWar(s, a, b);
  Object.assign(s.vassals, START_VASSALS);
  for (const [a, b] of START_PACTS) s.alliances[pairKey(a, b)] = 'def';
  for (const [a, b] of START_TRADE) s.trade[pairKey(a, b)] = true;
  initPolitics(s);
  s.rng = rng.state();
  s.factions[playerId].isPlayer = true;
  return s;
}

// text is a source (Indonesian) string; it is translated when shown, so saves hold no language.
export function addMem(s, a, b, key, text, v, permanent = false) {
  const f = s.factions[a]; if (!f) return;
  const m = (f.mem[b] ||= {});
  if (m[key]) { m[key].v = Math.max(-80, Math.min(80, m[key].v + v)); m[key].text = text; }
  else m[key] = { text, v, permanent };
}

export function setWar(s, a, b) {
  const k = pairKey(a, b);
  if (!s.wars[k]) s.wars[k] = { start: s.turn, score: { [a]: 0, [b]: 0 } };
  delete s.alliances[k]; delete s.trade[k];
}

export function generalName(s, faction, rng, culture = FACTIONS[faction]?.culture) {
  const f = s.factions[faction];
  const list = (GENERAL_NAMES[culture] || GENERAL_NAMES.nusantara).filter(n => !FIGURE_NAMES.has(n));
  const free = list.filter(n => !f.usedNames.includes(n));
  const name = free.length ? (rng ? rng.pick(free) : free[0]) : list[(f.usedNames.length) % list.length] + ' ' + ['II', 'III', 'IV', 'V'][f.usedNames.length % 4];
  f.usedNames.push(name);
  if (f.usedNames.length > list.length * 2) f.usedNames = [];
  return name;
}

export function createArmy(s, faction, prov, unitIds, rng, culture) {
  const id = 'a' + (s.nextArmyId++);
  const units = unitIds.map(t => ({ t, men: UNITS[t].men, xp: 0 }));
  s.armies[id] = { id, faction, prov, general: newGeneral(s, faction, rng, culture), units, moves: 0, from: null };
  s.armies[id].moves = maxMoves(s.armies[id]);
  if (s.geo) settle(s, s.armies[id], prov);
  s.rev++;
  return s.armies[id];
}

// Campaign moves: 2, or 3 for an all-mounted army. Nomad realms (mountedMoves) add a step for
// mostly mounted armies; a commander's own effects (moves) add on top.
export function maxMoves(army) {
  const n = army.units.length;
  const horse = army.units.filter(u => UNITS[u.t]?.mount === 'horse').length;
  let m = n > 0 && horse === n ? 3 : 2;
  const mm = fmod(army.faction, 'mountedMoves');
  if (mm && n > 0 && horse / n >= 0.6) m = Math.max(m, 3) + (horse === n ? mm : 0);
  m += generalFx(army.general).moves || 0;
  return m;
}

export const yearOf = turn => START_YEAR + Math.floor(turn / 2);
export const seasonOf = turn => turn % 2 === 0 ? 'timur' : 'barat';
export const SEASON_NAME = { timur: T("Musim Timur (Apr–Sep)"), barat: T("Musim Barat (Okt–Mar)") };

export function serialize(s) { return JSON.stringify(s); }
export function deserialize(str) {
  const s = JSON.parse(str);
  if (!s || !s.factions || !s.provinces) throw new Error(T("File simpanan tidak valid"));
  s.sieges ||= {}; // since sieges span turns
  initPop(s); // since provinces have population classes
  s.naps ||= {}; s.access ||= {}; s.payments ||= []; s.resDeals ||= []; s.agents ||= {}; s.nextAgentId ||= 1; s.cool ||= {}; s.marriages ||= {}; s.claims ||= {}; for (const f of Object.values(s.factions)) f.trust ??= TRUST.start; // since deals have many items
  s.options ||= { portugis: false }; for (const id in FACTIONS) s.factions[id] ||= freshFaction(id); // since the Portuguese may arrive: older saves never asked for them
  if (s.geo) ready(s, hasEngine());
  upgradeGenerals(s); if (!Object.values(s.factions).some(f => f.governors)) initPolitics(s); // only once: later regions get theirs at the end of a turn; since commanders have loyalty and regions have governors
  // saves up to v0.4 stored these texts already translated: turn them back into source strings
  for (const f of Object.values(s.factions)) for (const b in f.mem || {}) for (const m of Object.values(f.mem[b])) m.text = toSource(m.text);
  for (const P of Object.values(s.provinces)) for (const m of P.orderMods || []) m.text = toSource(m.text);
  return s;
}
