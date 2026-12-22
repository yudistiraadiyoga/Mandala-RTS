// The battle AI: one commander per side, thinking every 0.7 seconds. It gives the same orders a player can give.
// Pure simulation code: no DOM; every choice is deterministic.
import { T } from '../i18n/index.js';
import { RANGED, MOUNTED } from '../data/units.js';
import * as TR from './terrain.js';
import { clamp } from '../core/util.js';
import { angDiff } from './steering.js';

// Distance between the edges of two blocks (0 when they touch), good enough for decisions.
export function gapTo(u, e, x = u.x, y = u.y) {
  const c = Math.cos(e.a), s = Math.sin(e.a), dx = x - e.x, dy = y - e.y;
  const f = Math.max(0, Math.abs(dx * c + dy * s) - e.d / 2), l = Math.max(0, Math.abs(dy * c - dx * s) - e.w / 2);
  return Math.max(0, Math.hypot(f, l) - Math.min(u.w, u.d) / 2 - Math.max(0, u.w - u.d) / 4);
}
// Nearest foe that is not a wall of spears.
function nearestSoft(S, u, en) { let b = null, bd = 1e18; for (const e of en) { const d = S.d2(u, e); if (e.cls !== 'spear' && d < bd) { bd = d; b = e; } } return b; }
export class BattleAI {
  constructor(sim, side) { this.sim = sim; this.side = side; this.t = 0; this.mode = null; this.started = sim.time; }
  update(dt) {
    this.t -= dt; if (this.t > 0) return; this.t = 0.7;
    const S = this.sim;
    const my = S.units.filter(u => u.side === this.side && S.active(u));
    const en = S.units.filter(u => u.side !== this.side && S.active(u));
    if (!my.length || !en.length) return;
    const centroid = list => { let x = 0, y = 0; for (const u of list) { x += u.x; y += u.y; } return [x / list.length, y / list.length]; };
    const [ecx, ecy] = centroid(en), [mcx, mcy] = centroid(my);
    const power = list => list.reduce((t, u) => t + u.men * (u.def.cost / u.maxMen), 0);
    const rangedPow = list => list.filter(u => RANGED.has(u.cls)).reduce((t, u) => t + u.men * (u.def.cost / u.maxMen), 0);
    if (!this.mode) {
      const defender = this.side === 1;
      this.mode = defender && (S.T.town || rangedPow(my) > rangedPow(en) * 1.2 || power(my) < power(en) * 0.8) ? 'defend' : 'attack';
    }
    const minDist = Math.min(...my.map(u => Math.min(...en.map(e => Math.sqrt(S.d2(u, e))))));
    if (this.mode === 'defend' && (S.time - this.started > (S.T.town ? 260 : 150) || (rangedPow(en) > rangedPow(my) * 1.3 && minDist < 320) || my.every(u => !RANGED.has(u.cls) || u.ammo <= 0) && S.time - this.started > 60)) this.mode = 'attack';
    const nearest = (u, list, pred = () => true) => { let b = null, bd = 1e18; for (const e of list) { if (!pred(e)) continue; const d = S.d2(u, e); if (d < bd) { bd = d; b = e; } } return b; };
    const allEn = S.units.filter(u => u.side !== this.side && (u.state === 'ready' || u.state === 'routing'));
    const routingShare = 1 - en.length / Math.max(1, S.units.filter(u => u.side !== this.side && u.state !== 'gone').length);
    const meleeLine = my.filter(u => !RANGED.has(u.cls) && !MOUNTED.has(u.cls) && !u.isGen);
    const anyFight = S.units.some(u => u.engaged.length);
    if (anyFight) this.lastFight = S.time;
    if (S.time - (this.lastFight ?? this.started) > 45 && this.mode === 'defend') this.mode = 'attack';
    const alone = my.every(u => u.isGen);
    // horse archers with arrows left fight a skirmish first
    const horseArmy = my.filter(u => MOUNTED.has(u.cls)).length >= my.length * 0.7 && en.some(e => e.cls === 'spear' && e.state === 'ready' && e.morale > 15);
    const skirmishPhase = my.filter(u => u.cls === 'harcher' && u.ammo > 3).length >= 2 && my.filter(u => u.cls === 'harcher').length >= my.length * 0.3;
    if (S.time - (this.lastFight ?? this.started) > 70) this.mode = 'attack';
    // quivers empty: a while to pick off stragglers, then the whole host charges home instead of riding in circles
    if (my.some(u => u.cls === 'harcher') && !my.some(u => u.cls === 'harcher' && u.ammo > 0)) this.spentAt ??= S.time;
    this.allIn = this.spentAt !== undefined && S.time - this.spentAt > 75;
    for (const u of my) {
      if (u.panicT > 0) continue;
      const shock = u.mount === 'horse' && u.cls !== 'harcher' && !u.isGen, steppe = (skirmishPhase || horseArmy) && !this.allIn;
      if (shock && this.cycle(u, en, steppe)) continue;
      if (u.engaged.length && !(u.cls === 'harcher' && u.engaged.some(e => e.state === 'ready'))) continue;
      const near = nearest(u, en); if (!near) continue;
      const dist = Math.sqrt(S.d2(u, near));
      const toward = (t, run) => { if (u.order?.type !== 'attack' || u.order.target !== t) S.orderAttack(u, t, run); else u.run = run; };
      const moveTo = (x, y, run) => { if (!u.path.length || Math.hypot(u.path[u.path.length - 1][0] - x, u.path[u.path.length - 1][1] - y) > 40) S.orderMove(u, x, y, null, run); };
      if (u.isGen && horseArmy && !alone && !this.allIn) {
        // a khan leads from behind his riders: stay out of reach and keep the aura over the archers
        const foes = en.filter(e => !RANGED.has(e.cls) || e.cls === 'harcher').map(e => [e, e.mount === 'horse' ? 190 : 130]).filter(([e, r]) => gapTo(u, e) < r + 160);
        if (foes.some(([e, r]) => gapTo(u, e) < r)) { const p = this.escape(u, foes); if (p) { S.orderMove(u, p[0], p[1], null, true); continue; } }
        if (u.path.length && u.run && foes.length) continue;
        const hs = my.filter(h => h.cls === 'harcher'); const [hx, hy] = centroid(hs.length ? hs : my);
        const dx = hx - ecx, dy = hy - ecy, L = Math.hypot(dx, dy) || 1;
        moveTo(clamp(hx + dx / L * 120, 60, TR.BW - 60), clamp(hy + dy / L * 120, 60, TR.BH - 60), false);
        continue;
      }
      if (u.isGen) {
        if (alone && en.reduce((t, e) => t + e.men, 0) > 90 && !u.engaged.length) { S.say(T("Panglima {0} meninggalkan medan perang.", S.sides[u.side].name), u.side); u.routCount = 2; S.rout(u); continue; }
        if (alone || (this.mode === 'attack' && S.time - (this.lastFight ?? this.started) > 60)) { toward(nearest(u, allEn) || near, true); continue; }
        const fleeing = nearest(u, allEn, e => e.state === 'routing' && !e.engaged.length);
        if (routingShare > 0.5 && fleeing && S.d2(u, fleeing) < 400 * 400) { toward(fleeing, true); continue; }
        const enemyCavNear = en.some(e => MOUNTED.has(e.cls) && S.d2(u, e) < 140 * 140);
        if (enemyCavNear) { toward(near, true); continue; }
        const base = meleeLine.length ? centroid(meleeLine) : [mcx, mcy];
        const dx = base[0] - ecx, dy = base[1] - ecy, L = Math.hypot(dx, dy) || 1;
        moveTo(base[0] + dx / L * 130, base[1] + dy / L * 130, false);
        continue;
      }
      if (u.cls === 'harcher') { this.skirmish(u, en, near, dist, moveTo, toward); continue; }
      if (RANGED.has(u.cls) && u.ammo > 0) {
        const meleeNear = nearest(u, en, e => !RANGED.has(e.cls));
        if (meleeNear && S.d2(u, meleeNear) < 75 * 75 && u.cls !== 'art') { const dx = u.x - meleeNear.x, dy = u.y - meleeNear.y, L = Math.hypot(dx, dy) || 1; moveTo(u.x + dx / L * 110, u.y + dy / L * 110, true); continue; }
        if (dist > S.rangeOf(u) * 0.92) {
          if (this.mode === 'attack' || (dist < S.rangeOf(u) + 160 && !S.T.town)) toward(near, false);
        } else if (u.path.length && u.order?.type !== 'attack') S.orderHalt(u);
        continue;
      }
      if (RANGED.has(u.cls)) { // out of ammo: join melee
        if (this.mode === 'attack') toward(near, dist < 200);
        continue;
      }
      if (MOUNTED.has(u.cls) || u.cls === 'ele') {
        // horse-archer armies: the shock cavalry guards the skirmishers and waits for the enemy to waver
        if (steppe && u.cls !== 'ele') {
          const foot = en.filter(x => x.cls === 'spear' || x.cls === 'sword'), covered = (e, r) => foot.some(x => x !== e && !x.engaged.some(o => o.cls === 'spear' || o.cls === 'sword') && x.morale > 8 && gapTo(e, x) < r);
          const archers = my.filter(h => h.cls === 'harcher'), spent = !archers.some(h => h.ammo > 0);
          const raider = nearest(u, en, e => (MOUNTED.has(e.cls) || e.isGen) && !covered(e, 190) && (S.d2(u, e) < 200 * 200 || archers.some(h => S.d2(h, e) < 260 * 260)));
          const shaken = nearest(u, en, e => !covered(e, 110) && (e.morale < (e.cls === 'spear' ? 10 : 22) || e.men < e.startMen * 0.5));
          const soft0 = nearest(u, en, e => RANGED.has(e.cls) && e.cls !== 'harcher' && !covered(e, 130));
          const tgt = raider && S.d2(u, raider) < 500 * 500 ? raider : shaken && S.d2(u, shaken) < 600 * 600 ? shaken : soft0 && S.d2(u, soft0) < 600 * 600 ? soft0 : spent ? nearest(u, en, e => e.cls !== 'spear') || near : null;
          if (tgt) { toward(tgt, true); continue; }
          const foes = en.filter(e => !RANGED.has(e.cls)).map(e => [e, e.mount === 'horse' ? 90 : 95]).filter(([e, r]) => gapTo(u, e) < r + 160);
          if (foes.some(([e, r]) => gapTo(u, e) < r)) { const p = this.escape(u, foes); if (p) { S.orderMove(u, p[0], p[1], null, true); continue; } }
          if (u.path.length && u.run && u.order?.type === 'move') continue;
          const lead = nearest(u, archers) || u, [hx, hy] = [lead.x, lead.y];
          const dx = hx - ecx, dy = hy - ecy, L = Math.hypot(dx, dy) || 1;
          moveTo(clamp(hx + dx / L * 110, 60, TR.BW - 60), clamp(hy + dy / L * 110, 60, TR.BH - 60), false);
          continue;
        }
        // prefer exposed ranged units, then flanking engaged enemies
        const soft = nearest(u, en, e => (RANGED.has(e.cls) || e.cls === 'art') && !en.some(x => !RANGED.has(x.cls) && x !== e && S.d2(x, e) < 90 * 90));
        const busy = nearest(u, en, e => e.engaged.length > 0 && e.cls !== 'spear');
        let target = u.cls === 'ele' ? near : (soft && S.d2(u, soft) < 700 * 700 ? soft : busy || null);
        if (!target && (this.mode === 'attack' || dist < 260)) target = nearest(u, en, e => e.cls !== 'spear') || near;
        if (target && (this.mode === 'attack' || dist < 300 || target.engaged.length)) toward(target, true);
        continue;
      }
      // melee infantry
      if (this.mode === 'defend' && dist > 210) { if (u.path.length && u.order?.type === 'attack') S.orderHalt(u); continue; }
      toward(near, dist < 230);
    }
  }

  // The best way out for riders: the widest gap between the foes, away from missiles, edges and broken ground.
  // foes: [[unit, distance it is dangerous at], …]
  escape(u, foes, danger = () => 0) {
    const S = this.sim; let best = null, bs = -1e9;
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2, c = Math.cos(a), n = Math.sin(a), x = u.x + c * 190, y = u.y + n * 190; if (x < 60 || y < 60 || x > TR.BW - 60 || y > TR.BH - 60) continue;
      let clear = 320; for (const [e, r] of foes) clear = Math.min(clear, gapTo(u, e, x, y) - r * 0.4, gapTo(u, e, u.x + c * 75, u.y + n * 75) * 2.2 - r * 0.4);
      let s = Math.min(230, clear) - danger(x, y) * 3 - Math.abs(angDiff(u.a, a)) * 9 + Math.min(0, Math.min(x, TR.BW - x, y, TR.BH - y) - 200) * 0.35;
      if (!TR.lineFree(S.T, u.x, u.y, x, y)) s -= 260; if (TR.inForest(S.T, x, y) || TR.inMarsh(S.T, x, y)) s -= 60;
      if (s > bs) { bs = s; best = [x, y]; }
    }
    return best;
  }

  // Heavy riders: strike, pull out before the melee grinds them down, gather speed, strike again.
  // Returns true when it has given an order.
  cycle(u, en, hold) {
    const S = this.sim, foot = en.filter(e => e.cls === 'spear' || e.cls === 'sword');
    if (u.engaged.length) {
      const t = u.meleeTarget; if (!t || t.state !== 'ready') return true;
      const lost = u.men < (u.menIn ?? u.men) * 0.86, help = foot.some(e => e !== t && !u.engaged.includes(e) && !e.engaged.length && gapTo(u, e) < 70), grind = u.chargeT <= 0 && S.time - (u.inT ?? S.time) > 6 && t.morale > 14 && (t.cls === 'spear' || t.cls === 'sword' || lost);
      if (!help && !grind) return true;
      const p = this.escape(u, en.filter(e => !RANGED.has(e.cls) && gapTo(u, e) < 260).map(e => [e, 70])); if (p) { u.again = t; S.orderMove(u, p[0], p[1], null, true); }
      return true;
    }
    u.inT = S.time; u.menIn = u.men;
    if (u.again) { // riding clear for the next charge
      const t = u.again; if (!S.active(t)) u.again = null;
      else if (u.path.length && gapTo(u, t) < 105) return true;
      else { u.again = null; if (!hold) { S.orderAttack(u, t, true); return true; } }
    }
    return false;
  }

  // Horse archers: shoot from beyond the reach of the foot, ride off in time while loosing arrows over the shoulder,
  // and keep circling while enemy missiles can answer.
  skirmish(u, en, near, dist, moveTo, toward) {
    const S = this.sim, R = S.rangeOf(u), shooters = en.filter(e => RANGED.has(e.cls) && e.ammo > 0);
    // how near a foe may come: the ground it covers while the riders turn and gather speed
    const reach = e => (e.panicT > 0 ? 120 : e.engaged.length && !e.engaged.includes(u) ? 0 : RANGED.has(e.cls) ? (e.cls === 'harcher' ? 20 : 0) : e.def.spd * (e.order?.type === 'attack' && e.order.target === u ? 2.6 : 2.1) + 24);
    const foes = []; let hurry = false;
    for (const e of en) { const r = reach(e); if (!r) continue; const g = gapTo(u, e); if (g < r) hurry = true; if (g < 420) foes.push([e, r]); }
    const danger = (x, y) => { let d = 0; for (const q of shooters) { const rr = S.rangeOf(q) + 6, k = (q.x - x) ** 2 + (q.y - y) ** 2; if (k < rr * rr) d += q.men * (q.def.rdmg || 1) * (q.def.acc || 0.3) / (q.def.reload || 6); } return d; };
    if ((hurry || u.engaged.length) && !(this.allIn && u.ammo <= 0)) { const p = this.escape(u, foes, danger); if (p) { u.kite = 1; S.orderMove(u, p[0], p[1], null, true); return; } }
    if (u.kite && u.path.length && foes.some(([e, r]) => gapTo(u, e) < r + 45)) return; // ride on until there is air between us
    u.kite = 0;
    if (u.ammo <= 0) {
      const prey = this.preyOf(u, en); // out of arrows: ride down stragglers and loose archers, otherwise stay behind the lines
      if (prey) toward(prey, true); else if (this.allIn) { if (!u.engaged.length) toward(nearestSoft(S, u, en) || near, true); } else if (this.mode === 'attack' && S.time - (this.lastFight ?? this.started) > 25) toward(near, true);
      return;
    }
    // the best target: soft, near, already under fire from friends, and to be shot from a spot the enemy archers do not cover
    let tgt = null, tb = -1e18, spot = null;
    for (const e of en) {
      if (e.engaged.some(x => x.side === u.side)) continue;
      const ax = u.x - e.x, ay = u.y - e.y, base = Math.atan2(ay, ax), soft = (1 - (e.arm || 0) / 130) * (1 - (e.def.shield || 0) * 0.6) * (e.mount === 'horse' ? 0.75 : 1) * Math.min(1, e.men / 40);
      const mates = this.sim.units.filter(o => o !== u && o.side === u.side && o.cls === 'harcher' && o.rangedTarget === e).length;
      for (const off of [0, 0.5, -0.5, 1.1, -1.1]) {
        const x = e.x + Math.cos(base + off) * R * 0.88, y = e.y + Math.sin(base + off) * R * 0.88; if (x < 50 || y < 50 || x > TR.BW - 50 || y > TR.BH - 50 || TR.isBlocked(S.T, x, y)) continue;
        let near1 = 0; for (const [f, r] of foes) near1 += Math.max(0, r + 25 - gapTo(u, f, x, y));
        const score = soft * 230 + mates * 24 - Math.hypot(u.x - x, u.y - y) * 0.42 - danger(x, y) * 7 - near1 * 3 - (TR.inForest(S.T, x, y) ? 50 : 0);
        if (score > tb) { tb = score; tgt = e; spot = [x, y]; }
      }
    }
    if (!tgt) { tgt = near; spot = [near.x + (u.x - near.x) / dist * R * 0.88, near.y + (u.y - near.y) / dist * R * 0.88]; }
    const d = Math.sqrt(S.d2(u, tgt)); u.prefer = tgt;
    if (d > R * 0.97 || Math.hypot(u.x - spot[0], u.y - spot[1]) > R * 0.6) { moveTo(spot[0], spot[1], d > R * 1.5 || danger(u.x, u.y) > 0); return; }
    if (danger(u.x, u.y) > 0) { // the circle: never a standing target
      if (u.path.length && u.order?.type === 'move') return;
      const b = Math.atan2(u.y - tgt.y, u.x - tgt.x), w = u.id % 2 ? 0.55 : -0.55;
      for (const k of [w, -w]) { const x = tgt.x + Math.cos(b + k) * R * 0.9, y = tgt.y + Math.sin(b + k) * R * 0.9; if (x > 60 && y > 60 && x < TR.BW - 60 && y < TR.BH - 60 && !foes.some(([e, r]) => gapTo(u, e, x, y) < r + 10)) { S.orderMove(u, x, y, null, true); return; } }
    }
    u.order = { type: 'attack', target: tgt }; if (u.path.length) u.path = [];
  }
  preyOf(u, en) {
    const S = this.sim; let b = null, bd = 600 * 600;
    for (const e of en) {
      const soft = e.state === 'routing' || (RANGED.has(e.cls) && e.cls !== 'harcher' && !en.some(x => !RANGED.has(x.cls) && x !== e && S.d2(x, e) < 100 * 100)) || (e.engaged.length && e.cls !== 'spear');
      if (!soft) continue;
      const d = S.d2(u, e); if (d < bd) { bd = d; b = e; }
    }
    return b;
  }
}
