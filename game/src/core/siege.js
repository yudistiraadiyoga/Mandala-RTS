// Sieges on the campaign map: investing a city, hunger, escalation, siege works, sallies and relief.
// State: s.sieges[pid] = { by, since, meter 0–3, food, maxFood, gear: { ladder, ram, tower, sap }, build, work }.
import { PROV } from './world.js';
import { UNITS } from '../data/units.js';
import { SIEGE, STAGES, GEAR, GEAR_ORDER, WALL_LOSS } from '../data/siege.js';
import * as R from './rules.js';
import * as M from './military.js';
import { inCity, encamp } from './geo.js';
import { L, M as Msg, REFS } from '../i18n/index.js';
import { clamp } from './util.js';
REFS.gear = v => L(GEAR[v.gear].name);
REFS.stage = v => L(STAGES[v.stage].name);

export const siegeOf = R.siegeOf;
export const stageOf = sg => Math.min(3, Math.floor(sg.meter + 1e-6));
export const besiegers = (s, pid) => { const sg = s.sieges[pid]; return sg ? Object.values(s.armies).filter(a => a.faction === sg.by && inCity(s, a, pid)) : []; };
// Armies shut in with the garrison.
export const shutIn = (s, pid) => { const sg = s.sieges[pid]; return sg ? Object.values(s.armies).filter(a => inCity(s, a, pid) && a.faction !== sg.by && R.friendly(s, a.faction, s.provinces[pid].owner) && R.atWar(s, a.faction, sg.by)) : []; };
const guns = list => list.reduce((t, a) => t + a.units.filter(u => UNITS[u.t]?.cls === 'art').length, 0);
const menOf = list => list.reduce((t, a) => t + a.units.reduce((x, u) => x + u.men, 0), 0);

export function maxFood(s, pid) { const P = s.provinces[pid]; return Math.round((SIEGE.food + SIEGE.foodFarm * (P.buildings.pertanian || 0) + SIEGE.foodLevel * P.level) * 2) / 2; }
export const eats = (s, pid) => (PROV[pid].coastal && s.provinces[pid].buildings.pelabuhan && !R.blockaded(s, pid) ? SIEGE.portShare : 1);
export function escalation(s, pid) {
  const by = s.sieges[pid]?.by, list = besiegers(s, pid);
  return Math.max(0.25, SIEGE.rate + SIEGE.rateWall * (s.provinces[pid].buildings.tembok || 0) + Math.min(SIEGE.rateGunMax, guns(list) * SIEGE.rateGun) + 0.5 * R.fmod(by, 'siegeDmg'));
}
export function workRate(s, pid) { const by = s.sieges[pid]?.by, list = besiegers(s, pid); return (SIEGE.work + menOf(list) / SIEGE.workMen + guns(list) * SIEGE.workGun) * (1 + R.fmod(by, 'siegeDmg')); }

// May this army invest pid now? It must stand in the province or be able to step into it.
export function canBesiege(s, army, pid) {
  const o = s.provinces[pid].owner, f = army.faction, sg = siegeOf(s, pid);
  if (o === f || o === 'rebels' || f === 'rebels' || !R.atWar(s, f, o) || !army.units.length) return false;
  return !sg || sg.by === f;
}
// The army moves in front of the walls. A battle is not fought; whoever is inside stays inside.
export function besiege(s, army, pid) {
  if (!canBesiege(s, army, pid)) return false;
  if (s.geo) encamp(s, army, pid);
  else if (army.prov !== pid) { M.hooks.move?.(army, army.prov, pid); army.from = army.prov; army.prov = pid; }
  army.moves = 0; army.pendingPath = null;
  if (!siegeOf(s, pid)) {
    const food = maxFood(s, pid), o = s.provinces[pid].owner;
    s.sieges[pid] = { by: army.faction, since: s.turn, meter: 0, food, maxFood: food, gear: { ladder: 0, ram: 0, tower: 0, sap: 0 }, build: 'ladder', work: 0 };
    s.log.push({ turn: s.turn, msg: Msg('{0} mengepung {1}.', { fac: army.faction }, { prov: pid }), fac: [army.faction, o], type: 'war', prov: pid });
    if (o === s.player) s.popups.push({ title: Msg('Kota dikepung'), text: Msg('{0} mengepung {1}. Persediaan pangan cukup untuk {2} giliran. Kirim pasukan bantuan atau keluarlah menyerang sebelum kota kelaparan.', { fac: army.faction }, { prov: pid }, Math.ceil(food / eats(s, pid))), kind: 'war', prov: pid });
  }
  R.touch(s); return true;
}
export function liftSiege(s, pid) { delete s.sieges[pid]; R.touch(s); }
export function setWork(s, pid, kind) { const sg = s.sieges[pid]; if (!sg || !GEAR[kind] || sg.gear[kind] >= GEAR[kind].max) return false; sg.build = kind; R.touch(s); return true; }

// The besieged of faction f ride out against the besiegers.
export function sallyBattle(s, pid, f) {
  const sg = siegeOf(s, pid); if (!sg || sg.sallied === s.turn) return null; // one sally per turn
  const mine = shutIn(s, pid).filter(a => a.faction === f), o = s.provinces[pid].owner;
  if (!mine.length && o !== f) return null;
  if (!mine.length && !R.garrisonUnits(s, pid).length) return null;
  return M.fieldAtSiege(s, pid, f, mine.map(a => a.id), true);
}

// End of a turn: works, escalation, hunger, surrender.
export function siegeTurn(s) {
  for (const pid of Object.keys(s.sieges)) {
    const sg = siegeOf(s, pid), P = s.provinces[pid], o = P.owner;
    if (!sg) {
      const old = s.sieges[pid]; delete s.sieges[pid];
      if (o !== old.by && (o === s.player || old.by === s.player)) s.log.push({ turn: s.turn, msg: Msg('Pengepungan {0} berakhir.', { prov: pid }), fac: [o, old.by], type: 'war', prov: pid });
      continue;
    }
    const seen = o === s.player || sg.by === s.player, before = stageOf(sg);
    if (sg.build) {
      sg.work += workRate(s, pid);
      while (sg.build && sg.work >= GEAR[sg.build].cost) {
        sg.work -= GEAR[sg.build].cost; sg.gear[sg.build]++;
        if (sg.by === s.player) s.log.push({ turn: s.turn, msg: Msg('{0} selesai dibuat di depan {1}.', { gear: sg.build }, { prov: pid }), fac: [sg.by], type: 'good', prov: pid });
        if (sg.gear[sg.build] >= GEAR[sg.build].max || sg.build === 'ladder') sg.build = GEAR_ORDER.find(k => k !== 'ladder' && sg.gear[k] < GEAR[k].max) || GEAR_ORDER.find(k => sg.gear[k] < GEAR[k].max) || null;
      }
    }
    sg.meter = Math.min(3, sg.meter + escalation(s, pid)); sg.food -= eats(s, pid);
    const now = stageOf(sg), hungry = sg.food <= 0, loss = hungry ? SIEGE.starve : now >= 1 ? SIEGE.ration : null;
    if (now > before && seen) s.log.push({ turn: s.turn, msg: Msg('Pengepungan {0}: {1}.', { prov: pid }, { stage: now }), fac: [o, sg.by], type: o === s.player ? 'bad' : 'good', prov: pid });
    if (loss) {
      P.garrisonDmg = clamp(P.garrisonDmg + loss.garrison, 0, 1);
      for (const a of shutIn(s, pid)) { for (const u of a.units) u.men = Math.round(u.men * (1 - loss.army)); a.units = a.units.filter(u => u.men >= 2); if (!a.units.length) delete s.armies[a.id]; }
    }
    if (sg.food <= SIEGE.surrender || (!R.garrisonUnits(s, pid).length && !shutIn(s, pid).length)) surrender(s, pid, sg);
    else if (hungry && o === s.player) s.popups.push({ title: Msg('Lumbung kosong'), text: Msg('Rakyat {0} kelaparan. Kota akan menyerah jika kepungan tidak segera dipatahkan.', { prov: pid }), kind: 'bad', prov: pid });
  }
}
function surrender(s, pid, sg) {
  const o = s.provinces[pid].owner;
  for (const a of shutIn(s, pid)) delete s.armies[a.id]; // whoever is still inside lays down arms
  s.log.push({ turn: s.turn, msg: Msg('{0} menyerah karena kelaparan.', { prov: pid }), fac: [o, sg.by], type: 'capture', prov: pid });
  if (o === s.player) s.popups.push({ title: Msg('Kota menyerah'), text: Msg('{0} jatuh ke tangan {1} setelah lumbungnya kosong.', { prov: pid }, { fac: sg.by }), kind: 'bad', prov: pid });
  M.captureProvince(s, pid, sg.by);
}
// How much of its walls' worth a city still has against an assault (for estimates and automatic battles).
export function wallWorth(sg) {
  if (!sg) return 1; const g = sg.gear || {}, st = sg.stage ?? stageOf(sg);
  const W = WALL_LOSS; return clamp(1 - W.stage[st] - Math.min(1, g.ladder || 0) * W.ladder - Math.min(1, Math.max(g.ram || 0, sg.open ? 1 : 0)) * W.ram - (g.tower || 0) * W.tower - (g.sap || 0) * W.sap, W.least, 1);
}
