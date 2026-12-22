// Morale: a rolling average of everything that lifts or frightens a unit, and what happens when it breaks.
// States: ready (wavering while morale is below MORALE.waver) → routing → rallied or shattered; elephants run amok.
import { T } from '../i18n/index.js';
import { MORALE } from '../data/combat.js';
import { fatigueOf } from './combat-math.js';
import { docBonus } from './formations.js';
import * as TR from './terrain.js';
import { siegeMorale } from './siege.js';
import { clamp } from '../core/util.js';

const DT = 0.05, EVERY = 5; // the reasons are weighed four times a second, in turn
const fled = u => u.state === 'routing' || u.state === 'shattered';

// Everything that acts on a unit now, as { reason: value } (reasons: MORALE_WHY in data/combat.js).
export function moraleReasons(S, u, gen) {
  const w = {}, sd = S.sides[u.side], fx = sd.fx, aura = 300 * (1 + (fx.genAura || 0));
  w.base = u.mor + 6 + (u.isGen ? 20 : 0);
  if (u.stars) w.stars = u.stars * 2;
  if (gen && gen !== u && S.d2(u, gen) < aura * aura) w.aura = 10 + gen.stars;
  if (!gen && sd.genDead) w.noGen = -10;
  const high = TR.elevation(S.T, u.x, u.y); if (high > 0.1) w.height = clamp(high * 6, 0, 6);
  if (u.inTown && u.side === 1) w.town = 8 + (fx.defendMor || 0);
  if (S.T.coastal && fx.coastMor) w.coast = fx.coastMor;
  if (fx.forestMor && (high > 0.3 || TR.inForest(S.T, u.x, u.y))) w.wild = fx.forestMor;
  const doc = docBonus(S, u, 'mor'); if (doc > 0.5) w.doctrine = doc;
  // neighbours: friends beside us, friends and enemies on the run
  let left = false, right = false, routs = 0, chase = 0; const c = Math.cos(u.a), s = Math.sin(u.a);
  for (const o of S.units) {
    if (o === u || o.state === 'gone') continue; const dx = o.x - u.x, dy = o.y - u.y, d2 = dx * dx + dy * dy; if (d2 > 67600) continue;
    if (o.side !== u.side) { if (fled(o)) chase++; continue; }
    if (fled(o)) routs++;
    else if (o.state === 'ready' && d2 < ((u.w + o.w) / 2 + 60) ** 2) { const l = -dx * s + dy * c; if (l > u.w * 0.3) right = true; else if (l < -u.w * 0.3) left = true; }
  }
  if (left && right) w.secure = 5; if (chase) w.chase = Math.min(9, 4 + chase * 2); if (routs) w.rout = -Math.min(20, routs * 5);
  w.losses = -(1 - u.men / Math.max(1, u.startMen)) * 46;
  if (u.recentLoss > 0.02) w.recent = -Math.min(40, u.recentLoss * 60 + Math.max(0, u.recentLoss - 0.15) * 120); // over 15% of the men within ten seconds is a shock of its own
  if (u.shock > 0.5) w.shock = -u.shock;
  const tired = fatigueOf(u.fatigue).mor; if (tired) w.tired = tired;
  if (u.engaged.length && u.state === 'ready') { const k = u.dealt - u.taken, m = (u.dealt + u.taken) || 1; if (m > 3) { if (k > m * 0.2) w.winning = Math.min(8, 4 + k * 0.4); else if (k < -m * 0.2) w.losing = -Math.min(8, 4 - k * 0.4); } }
  if (u.rearT > 0) w.rear = -20; else if (u.flankedT > 0) w.flank = -12;
  if (S.siege) siegeMorale(S, u, w);
  const army = sd.lossShare || 0; if (army > 0.45) w.army = -Math.min(40, (army - 0.45) * 80);
  return w;
}

export function updateMorale(S) {
  S.tick = (S.tick || 0) + 1;
  const gens = S.sides.map(sd => S.units.find(u => u.side === sd.index && u.isGen && u.state === 'ready'));
  if (S.tick % 20 === 1) for (const sd of S.sides) { let all = 0, now = 0; for (const u of S.units) if (u.side === sd.index) { all += u.startMen * u.def.hp; if (u.state === 'ready') now += u.men * u.def.hp; } sd.lossShare = 1 - now / Math.max(1, all); }
  for (const u of S.units) {
    if (u.state === 'gone') continue;
    u.recentLoss *= 1 - 0.1 * DT; u.dealt *= 1 - 0.1 * DT; u.taken *= 1 - 0.1 * DT;
    u.shock = Math.max(0, u.shock - 3 * DT); u.flankedT = Math.max(0, u.flankedT - DT); u.rearT = Math.max(0, u.rearT - DT);
    if (!u.why || (S.tick + u.id) % EVERY === 0) { u.why = moraleReasons(S, u, gens[u.side]); u.moraleTo = 0; for (const k in u.why) u.moraleTo += u.why[k]; }
    u.morale += (u.moraleTo - u.morale) * Math.min(1, DT / MORALE.rollSecs);
    if (u.state === 'ready') {
      if (u.mount === 'ele' && u.panicT <= 0 && u.morale < 12 && S.rng() < 0.01) amokStart(S, u);
      u.breakT = u.morale < 0 ? u.breakT + DT : u.morale > 5 ? 0 : u.breakT;
      if (u.breakT > MORALE.breakSecs || u.morale < MORALE.crash || u.men < u.startMen * 0.12) S.rout(u);
    } else if (u.state === 'routing') rally(S, u, gens[u.side]);
  }
}
export function amokStart(S, u) { u.panicT = 7 + S.rng() * 5; S.say(T("{0} panik dan mengamuk!", u.name), u.side); S.ev({ t: 'elephant', x: u.x, y: u.y }); }

function rally(S, u, gen) {
  if (u.morale < MORALE.shatter) { u.state = 'shattered'; S.say(T("{0} bubar!", u.name), u.side); return; }
  const fx = S.sides[u.side].fx, near = S.units.some(e => e.side !== u.side && S.active(e) && S.d2(u, e) < 180 * 180), aura = 300 * (1 + (fx.genAura || 0));
  u.rallyTimer = near ? 0 : u.rallyTimer + DT * Math.max(0.3, 1 + (fx.rally || 0));
  const bonus = (gen && S.d2(u, gen) < aura * aura ? 15 : 0) + 20 * (fx.rally || 0);
  if (u.rallyTimer > 7 && u.moraleTo + 18 + bonus > 0 && u.men >= u.startMen * 0.2) {
    u.state = 'ready'; u.routCount++; u.mor -= MORALE.rallyLoss; u.shock = 0; u.recentLoss = 0; u.breakT = 0; u.morale = Math.max(MORALE.waver, u.moraleTo); u.path = []; u.order = null; u.rallyTimer = 0;
    S.say(T("{0} berhasil dihimpun kembali.", u.name), u.side);
  }
}
