// Armada di peta kampanye: siapa yang bertemu di laut, angin saat bertemu, kekuatan, badai, dan persiapan laganya.
// Setiap pasukan yang berlayar menjadi armada: satu unit satu kapal (data/naval.js). Laganya sendiri di battle/naval.js.
import { FLEET, FLEET_WORTH, GRADE, RESCUE, SHIPS, WIND } from '../data/naval.js';
import { UNITS } from '../data/units.js';
import { FACTIONS } from '../data/factions.js';
import { gradeOf, deckPower0, gunsOf, playNaval, shipKey } from '../battle/naval.js';
import * as R from './rules.js';
import * as G from './geo.js';
import { realmCount } from './figures.js';
import { seasonOf } from './state.js';
import { clamp, hashStr, makeRng } from './util.js';
import { M } from '../i18n/index.js';

const cultureOf = (a, f) => R.armyCulture(a || { faction: f }) || 'nusantara';
// Kepiawaian melaut: sama dengan jangkauan pelayaran armada itu.
export const seamanship = (s, a) => R.seaRange(s, a.faction, a.prov, a);
const armed = (s, f) => ({ techs: s.factions[f]?.techs || [], fx: R.factionMods(f) });
// Nilai satu kapal beserta isinya, dalam satuan yang sama dengan R.unitPower().
export function shipPower(u, culture, techs, fx, sea = 2) {
  const d = UNITS[u.t]; if (!d) return 0; const K = SHIPS[shipKey(culture, u.t)], guns = gunsOf(K, d, u.men, techs, fx);
  return (K.hull * GRADE.hull[gradeOf(d)] * K.stout * FLEET_WORTH.ship + guns * FLEET_WORTH.guns * (techs.includes('meriam') ? FLEET_WORTH.heavy : 1) + R.unitPower(u) * deckPower0(d) * FLEET_WORTH.men) * (FLEET_WORTH.crew[0] + FLEET_WORTH.crew[1] * u.men / d.men) * (1 + FLEET_WORTH.skill * clamp(sea - 2, -2, 5));
}
export function fleetPower(s, a) { const { techs, fx } = armed(s, a.faction), cul = cultureOf(a), sea = seamanship(s, a); return a.units.reduce((t, u) => t + shipPower(u, cul, techs, fx, sea), 0) * (1 + FLEET_WORTH.star * (a.general?.stars || 0)) + FLEET_WORTH.flag; }
export function sidePower(s, desc, units) { const { techs, fx } = armed(s, desc.faction), lead = s.armies[desc.armies[0]], sea = lead ? seamanship(s, lead) : 2; return units.reduce((t, u) => t + shipPower(u, cultureOf(s.armies[u.army], u.faction), techs, fx, sea), 0); }

// Arah tujuan angin muson di satu titik peta.
export const windAt = (x, y, season) => (G.lonlat(x, y)[1] >= WIND.north.lat ? WIND.north : WIND.shift)[season];
// Dua armada bertemu. Angin dihitung terhadap arah serangan: yang datang dari arah angin memulai laga dengan angin di punggungnya.
export function navalBattle(s, army, foe) {
  const near = f => Object.values(s.armies).filter(a => a.faction === f && a !== army && a !== foe && a.sea && G.gap(a, foe) <= FLEET.join).map(a => a.id), season = seasonOf(s.turn), P = s.provinces[foe.prov];
  const from = army.cameFrom || [army.x - 1, army.y], aim = Math.atan2(foe.y - from[1], foe.x - from[0]);
  return {
    pid: foe.prov, field: true, naval: { wind: { a: windAt(foe.x, foe.y, season) - aim - Math.PI / 2, v: 1 }, rain: season === 'barat', season }, x: foe.x, y: foe.y, terrain: 'dataran', walls: 0, season, culture: P.culture, religion: P.religion, coastal: true, siege: null,
    attacker: { faction: army.faction, armies: [army.id, ...near(army.faction)] }, defender: { faction: foe.faction, armies: [foe.id, ...near(foe.faction)], garrison: null },
  };
}
// Bahan untuk NavalSim, dipakai layar laga dan hasil otomatis. `extra` per pihak: warna dan siapa pemainnya.
export function navalSetup(s, b, sides, seed, extra = [{}, {}]) {
  return {
    seed, naval: b.naval, sides: [[b.attacker, sides.att], [b.defender, sides.def]].map(([d, units], i) => ({
      name: FACTIONS[d.faction].name, faction: d.faction, techs: s.factions[d.faction]?.techs || [], traits: realmCount(s, d.faction, 'army') ? ['army'] : [], sea: s.armies[d.armies[0]] ? seamanship(s, s.armies[d.armies[0]]) : 2,
      units: units.map(u => ({ ...u, culture: cultureOf(s.armies[u.army], u.faction) })), ...extra[i],
    })),
  };
}
export const autoNaval = (s, b, sides, seed) => ({ ...playNaval(navalSetup(s, b, sides, seed)).result(), auto: true });
// Angin bagi satu pihak: 1 mendorong dari belakang, -1 menahan dari depan. Pihak penyerang memulai dari selatan perairan.
export const windFor = (b, side) => Math.cos(b.naval.wind.a - (side ? Math.PI / 2 : -Math.PI / 2));
// Emas dari kapal rampasan pemenang.
export const prizeGold = (b, res) => Math.round((res.prizes?.[res.winner] || 0) * RESCUE.prize);

// ---------- badai ----------
// Laut mana yang berbadai di musim ini: Samudra Hindia dan Laut Tiongkok saat Musim Timur, perairan Nusantara saat Musim Barat.
export function stormy(x, y, season) { const [lon, lat] = G.lonlat(x, y); return (FLEET.storm.seas.find(q => lon >= q.lon[0] && lon < q.lon[1] && lat >= q.lat[0] && lat < q.lat[1])?.season || 'barat') === season; }
// Bagian prajurit yang hilang di laut giliran ini.
export function stormLoss(s, a) {
  const S = FLEET.storm, rng = makeRng((s.seed ^ hashStr(a.id)) + s.turn * 7349); if (!stormy(a.x, a.y, seasonOf(s.turn)) || rng() > S.chance) return 0;
  return (S.loss[0] + (S.loss[1] - S.loss[0]) * rng()) * clamp(1 - S.skill * (seamanship(s, a) - 2), 0.25, 1.2);
}
export function stormNote(s, a, loss) {
  if (a.faction !== s.player) return; const men = Math.round(a.units.reduce((t, u) => t + u.men, 0) * loss);
  s.log.push({ turn: s.turn, msg: M('Badai menghantam armada {0} di dekat {1}: {2} orang hilang.', a.general.name, { prov: a.prov }, men), fac: [a.faction], type: 'bad', prov: a.prov });
}
