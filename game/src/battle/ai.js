// The battle AI: one commander per side, thinking every 0.7 seconds. It gives the same orders a player can give.
// Pure simulation code: no DOM; every choice is deterministic.
import { T } from '../i18n/index.js';
import { RANGED, MOUNTED } from '../data/units.js';
import * as TR from './terrain.js';
import { clamp } from '../core/util.js';
import { angDiff } from './steering.js';
import { doctrinesOf } from '../data/combat.js';
import { setForm, canMode } from './formations.js';
import { stormAI, guardAI } from './siege-ai.js';

// Distance between the edges of two blocks (0 when they touch), good enough for decisions.
export function gapTo(u, e, x = u.x, y = u.y) {
  const c = Math.cos(e.a), s = Math.sin(e.a), dx = x - e.x, dy = y - e.y;
  const f = Math.max(0, Math.abs(dx * c + dy * s) - e.d / 2), l = Math.max(0, Math.abs(dy * c - dx * s) - e.w / 2);
  return Math.max(0, Math.hypot(f, l) - Math.min(u.w, u.d) / 2 - Math.max(0, u.w - u.d) / 4);
}
// Nearest foe that is not a wall of spears.
function nearestSoft(S, u, en) { let b = null, bd = 1e18; for (const e of en) { const d = S.d2(u, e); if (e.cls !== 'spear' && d < bd) { bd = d; b = e; } } return b; }
const isShot = u => RANGED.has(u.cls) && !MOUNTED.has(u.cls), isFoot = u => u.cls === 'spear' || u.cls === 'sword';

// The doctrine that suits the army a side has brought; null when its culture has none or the units do not fit.
export function pickDoctrine(S, side) {
  const us = S.units.filter(u => u.side === side && !u.isGen), foot = us.filter(isFoot).length, horse = us.filter(u => u.mount === 'horse').length, shot = us.filter(isShot).length, open = !S.T.town || side === 0;
  const fit = { supit: foot >= 4 && open ? 1.5 + Math.min(2, horse / 2) : 0, garuda: foot >= 3 ? 2.5 : 0, tulughma: horse >= 3 ? 3 : 0, busur: shot >= 2 && foot >= 2 ? 3 : 0, samurai: foot >= 3 ? 3 : 0 };
  let best = null, bs = 0; for (const k of doctrinesOf(S.sides[side].culture)) if (fit[k] > bs) { bs = fit[k]; best = k; }
  return best;
}

// Switches that work without a commander: units told to keep their distance fall back by themselves, units on guard do not pursue.
const hand = { sim: null };
export function autoModes(S, dt) {
  if ((S.modeT = (S.modeT || 0) - dt) > 0) return; S.modeT = 0.4; hand.sim = S;
  for (const u of S.units) {
    if (u.state !== 'ready' || S.sides[u.side].aiCtl || u.panicT > 0) continue;
    if (u.guard && u.order?.type === 'attack' && u.order.target.state !== 'ready') S.orderHalt(u);
    if (!u.skirmish || u.ammo <= 0 || !canMode(u, 'skirmish')) { u.kite = 0; continue; }
    if (u.order?.type === 'move' && !u.kite && u.path.length) continue; // an order to march comes first
    const foes = S.units.filter(e => e.side !== u.side && S.active(e) && (!RANGED.has(e.cls) || e.mount === 'horse') && !e.engaged.some(x => x !== u)).map(e => [e, e.def.spd * 2 + 24]).filter(([e]) => gapTo(u, e) < 330);
    if (foes.some(([e, r]) => gapTo(u, e) < r) && (!u.engaged.length || u.mount === 'horse')) {
      const p = BattleAI.prototype.escape.call(hand, u, foes); if (p) { const back = u.kite ? u.back : u.order?.type === 'attack' ? u.order.target : null; S.orderMove(u, p[0], p[1], null, true); u.kite = 1; u.back = back; }
    } else if (u.kite && !(u.path.length && foes.some(([e, r]) => gapTo(u, e) < r + 45))) { const back = u.back; u.run = false; if (back && S.active(back)) S.orderAttack(u, back, false); else S.orderHalt(u); }
  }
}

export class BattleAI {
  constructor(sim, side) { this.sim = sim; this.side = side; this.t = 0; this.mode = null; this.started = sim.time; }
  update(dt) {
    this.t -= dt; if (this.t > 0) return; this.t = 0.7;
    const S = this.sim;
    const my = S.units.filter(u => u.side === this.side && S.active(u));
    const en = S.units.filter(u => u.side !== this.side && S.active(u));
    if (!my.length || !en.length) return;
    if (S.siege) { // walls: another way of fighting, until the defenders are strong enough to ride out
      this.sortie ||= !S.siege.F.gates || this.side === 1 && S.time - this.started > 150 && !S.units.some(u => u.side === 0 && (u.inTown || u.order?.part)) && my.reduce((t, u) => t + u.men, 0) > en.reduce((t, u) => t + u.men, 0) * 1.5;
      if (!this.sortie) { if (this.side === 0) stormAI(this, my, en); else guardAI(this, my, en); return; }
    }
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
    // or losing the exchange of arrows: strike with everything while the archers can still help
    const bows = S.units.filter(u => u.side === this.side && u.cls === 'harcher'), left = bows.reduce((t, u) => t + (u.state === 'ready' ? u.men : 0), 0) / Math.max(1, bows.reduce((t, u) => t + u.startMen, 0));
    this.allIn ||= (this.spentAt !== undefined && S.time - this.spentAt > 30) || (bows.length >= 2 && left < 0.7);
    // nobody has fallen for a while: stop circling and waiting, close with the enemy
    const alive = S.units.reduce((t, u) => t + (u.state === 'gone' ? 0 : u.men), 0); if (alive !== this.alive) { this.alive = alive; this.quietT = S.time; }
    if (S.time - this.quietT > 45 && S.time - this.started > 90 && !(S.T.town && this.side === 1)) this.boldT = S.time + 40; this.bold = S.time < (this.boldT || 0); if (this.bold) { this.allIn = true; this.mode = 'attack'; }
    const plan = this.plan(my, en), block = this.bold ? null : this.block(my, en);
    for (const u of my) {
      if (u.panicT > 0) continue;
      if (this.shapes(u, my, en)) continue;
      if (block && this.keepBlock(u, block, my, en)) continue;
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
        } else if (u.noSight) this.findLine(u, en, moveTo);
        else if (u.path.length && u.order?.type !== 'attack') S.orderHalt(u);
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
      if (plan && plan(u, dist)) continue;
      toward(near, dist < 230);
    }
  }

  // Foot cannot catch riders. Against a mounted host the army closes into a ring that has no flank: spears, swords and guns outside,
  // archers inside on the threatened side, its own riders in the middle. The ring walks on only while nobody is near.
  block(my, en) {
    const S = this.sim, foot = my.filter(u => (isFoot(u) || isShot(u)) && u.mount === 'foot' && !u.isGen);
    if (S.T.town || foot.length < 3 || !foot.some(isShot) || en.filter(e => e.mount === 'horse').length < en.length * 0.65) return this.anchor = null;
    let x = 0, y = 0, n = 0; for (const e of en) { x += e.x * e.men; y += e.y * e.men; n += e.men; } x /= n; y /= n;
    let A = this.anchor; if (!A) { let ax = 0, ay = 0; for (const u of foot) { ax += u.x; ay += u.y; } A = this.anchor = { x: ax / foot.length, y: ay / foot.length, a: 0, ring: [] }; A.a = Math.atan2(y - A.y, x - A.x); A.y += Math.sin(A.a) * 120; }
    const ring = foot.filter(u => isFoot(u) || u.def.arc === 'flat'), inner = foot.filter(u => !ring.includes(u));
    if (ring.length !== A.ring.length || ring.some(u => !A.ring.includes(u))) { // everyone takes the nearest place on the new ring
      const m = ring.length, r = A.r = Math.max(70, m * 165 / (2 * Math.PI)), free = ring.map((_, i) => A.a + (i + (m % 2 ? 0 : 0.5)) / m * Math.PI * 2); A.ring = ring;
      for (const u of [...ring].sort((a, b) => (b.cls === 'spear') - (a.cls === 'spear') || a.id - b.id)) { let k = 0, bd = 1e18; free.forEach((q, i) => { const d = Math.hypot(A.x + Math.cos(q) * r - u.x, A.y + Math.sin(q) * r - u.y); if (d < bd) { bd = d; k = i; } }); u.slotA = free.splice(k, 1)[0]; }
    }
    let foe = en[0], near = 1e9; for (const e of en) { const d = Math.hypot(e.x - A.x, e.y - A.y); if (d < near) { near = d; foe = e; } } A.near = near;
    const at = (u, f, l, a) => { const c = Math.cos(a), s = Math.sin(a); u.slotAt = [A.x + c * f - s * l, A.y + s * f + c * l]; };
    for (const u of ring) at(u, A.r, 0, u.slotA);
    const to = near < A.r + 330 ? Math.atan2(foe.y - A.y, foe.x - A.x) : A.a; if (A.to === undefined || Math.abs(angDiff(A.to, to)) > 0.7) A.to = to;
    inner.sort((a, b) => a.id - b.id).forEach((u, i) => at(u, Math.max(0, A.r - 38 - Math.floor(i / 2) * 34), inner.length === 1 ? 0 : (i % 2 ? 1 : -1) * 62, A.to));
    const late = ring.filter(u => !u.engaged.length && Math.hypot(u.x - u.slotAt[0], u.y - u.slotAt[1]) > 45).length;
    if (near > A.r + 300 && late <= ring.length / 3 && !foot.some(u => u.engaged.length)) { const a = Math.atan2(y - A.y, x - A.x); A.x = clamp(A.x + Math.cos(a) * 13, 200, TR.BW - 200); A.y = clamp(A.y + Math.sin(a) * 13, 180, TR.BH - 180); }
    return A;
  }
  // Returns true when the unit has its orders from the block.
  keepBlock(u, A, my, en) {
    const S = this.sim, spot = u.slotAt, reserve = () => [A.x + (u.id % 3 - 1) * 40, A.y + (u.id % 2 ? 20 : -20)];
    const go = (x, y, run) => { if (Math.hypot(u.x - x, u.y - y) > 26 && (!u.path.length || Math.hypot(u.path[u.path.length - 1][0] - x, u.path[u.path.length - 1][1] - y) > 22)) S.orderMove(u, clamp(x, 40, TR.BW - 40), clamp(y, 40, TR.BH - 40), u.slotA ?? A.to, run); };
    if (u.isGen || (u.mount === 'horse' && u.cls !== 'harcher') || u.mount === 'ele') { // the reserve strikes what bites into the block or strays too near, then returns
      const prey = en.filter(e => (e.engaged.some(o => o !== u && o.side === u.side) || Math.hypot(e.x - A.x, e.y - A.y) < (u.isGen ? 0 : A.r + 90)) && (!e.engaged.length || !u.isGen)).sort((a, b) => S.d2(u, a) - S.d2(u, b))[0];
      if (prey && !(u.isGen && u.men < u.startMen * 0.6)) { S.orderAttack(u, prey, true); return true; } go(...reserve(), false); return true;
    }
    if (!spot || u.mount !== 'foot') { if (u.mount === 'gun') { const r = reserve(); if (A.near > S.rangeOf(u) * 0.9) go(r[0], r[1], false); else if (u.path.length) S.orderHalt(u); return true; } return false; }
    if (isShot(u) && u.ammo > 0 && u.rangedTarget && Math.hypot(u.x - spot[0], u.y - spot[1]) < 60) { if (u.path.length) S.orderHalt(u); return true; }
    if (isFoot(u) || u.ammo <= 0) { const foe = en.find(e => gapTo(u, e) < 55 && (e.engaged.some(o => o.side === u.side) || e.speedNow < 20)); if (foe) { S.orderAttack(u, foe, false); return true; } }
    if (u.order?.type === 'attack') S.orderHalt(u);
    if (Math.hypot(u.x - spot[0], u.y - spot[1]) > 26) go(spot[0], spot[1], Math.hypot(u.x - spot[0], u.y - spot[1]) > 140 && u.fatigue < 0.4);
    else if (!u.path.length) { const e = en.reduce((b, x) => S.d2(u, x) < S.d2(u, b) ? x : b); const a = gapTo(u, e) < 240 && (u.slotA === undefined || Math.abs(angDiff(u.slotA, Math.atan2(e.y - u.y, e.x - u.x))) < 1.3) ? Math.atan2(e.y - u.y, e.x - u.x) : u.slotA; if (u.destA === null && a !== undefined && Math.abs(angDiff(u.a, a)) > 0.25) u.destA = a; }
    return true;
  }

  // The part of the foot in the doctrine. Returns a function that says whether a unit waits for now.
  plan(my, en) {
    const S = this.sim, key = S.sides[this.side].doctrine, foot = my.filter(isFoot); if (this.mode !== 'attack' || foot.length < 3) return null;
    const far = u => Math.min(...en.map(e => gapTo(u, e))), stop = u => { if (u.path.length) S.orderHalt(u); return true; };
    if (key === 'supit' || key === 'garuda') { // the pincers close first, the middle follows when they bite
      const mx = foot.reduce((t, u) => t + u.x, 0) / foot.length, order = [...foot].sort((a, b) => Math.abs(b.x - mx) - Math.abs(a.x - mx)), wings = new Set(order.slice(0, Math.max(2, Math.round(foot.length * 0.4))));
      if (key === 'garuda') return null;
      const lead = Math.min(...[...wings].map(far)), bite = [...wings].some(u => u.engaged.length); return u => !wings.has(u) && !bite && far(u) < lead + 45 && far(u) > 70 ? stop(u) : false;
    }
    if (key === 'samurai' || key === 'busur') { // keep step: whoever is well ahead of the line waits for the others
      const gaps = foot.filter(u => !u.engaged.length).map(far).sort((a, b) => a - b), mid = gaps[gaps.length >> 1] ?? 0, met = foot.some(u => u.engaged.length);
      return u => !met && far(u) < mid - 55 && far(u) > 110 ? stop(u) : false;
    }
    return null;
  }

  // Formations: spears set themselves against riders, loose order under fire, a wedge for the shock charge.
  // Returns true while the unit must stand still.
  shapes(u, my, en) {
    const S = this.sim, to = f => { if (u.form !== f) setForm(S, u, f); };
    if (u.mount === 'horse') { if (!u.isGen && u.chg >= 22 && !u.engaged.length) to('wedge'); return false; }
    if (u.mount !== 'foot' || u.isGen) return false;
    if (u.cls === 'spear') {
      const near = en.filter(e => (e.mount === 'horse' || e.mount === 'ele') && e.cls !== 'harcher' && e.panicT <= 0 && gapTo(u, e) < (u.form === 'line' ? 250 : 320) && (e.engaged.includes(u) || (!e.engaged.length && (e.order?.target === u || (e.order?.type === 'attack' && S.d2(e.order.target, u) < 150 * 150)))));
      const foot = en.some(e => isFoot(e) && gapTo(u, e) < 130), busy = u.engaged.some(e => !near.includes(e));
      if (near.length && !foot && !busy) {
        const ang = near.map(e => Math.atan2(e.y - u.y, e.x - u.x)), apart = ang.some(a => Math.abs(angDiff(ang[0], a)) > 1.6), lone = !my.some(o => o !== u && isFoot(o) && S.d2(o, u) < 130 * 130);
        to(apart && lone && u.men >= 40 ? 'square' : 'wall'); if (!u.engaged.length) { if (u.path.length || u.order) S.orderHalt(u); const k = near.reduce((b, e) => S.d2(u, e) < S.d2(u, b) ? e : b); u.destA = Math.atan2(k.y - u.y, k.x - u.x); }
        return true;
      }
      if (u.form !== 'line' && !u.engaged.length) to('line');
    }
    if (!u.engaged.length && u.formT <= 0) { // scattered against missiles, closed again before the clash
      const close = en.some(e => !RANGED.has(e.cls) && gapTo(u, e) < 170), fire = en.some(e => RANGED.has(e.cls) && e.rangedTarget === u);
      if (u.form === 'loose' ? close || (!fire && S.time - (u.lastHitT || 0) > 12) : false) to('line'); else if (u.form === 'line' && fire && !close && (isShot(u) || u.arm < 40)) to('loose');
    }
    return false;
  }

  // Guns whose own men stand in front look for a gap to shoot through.
  findLine(u, en, moveTo) {
    const S = this.sim, R = S.rangeOf(u); if (u.path.length && u.order?.type === 'move') return;
    const e = en.reduce((b, x) => S.d2(u, x) < S.d2(u, b) ? x : b), base = Math.atan2(u.y - e.y, u.x - e.x), ox = u.x, oy = u.y;
    for (const off of [0.3, -0.3, 0.6, -0.6, 0.95, -0.95, 1.3, -1.3]) {
      const far = u.mount === 'gun' ? Math.max(240, Math.sqrt(S.d2(u, e))) : R * 0.8, x = e.x + Math.cos(base + off) * far, y = e.y + Math.sin(base + off) * far; if (x < 40 || y < 40 || x > TR.BW - 40 || y > TR.BH - 40 || TR.isBlocked(S.T, x, y)) continue;
      u.x = x; u.y = y; u.sightOf = null; const ok = S.clearShot(u, e); u.x = ox; u.y = oy; u.sightOf = null; if (ok) { moveTo(x, y, false); return; }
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
      const lost = u.men < (u.menIn ?? u.men) * 0.86, help = foot.some(e => e !== t && !u.engaged.includes(e) && !e.engaged.length && gapTo(u, e) < 70), grind = u.chargeT > 6.5 && S.time - (u.inT ?? S.time) > 6 && t.morale > 14 && (t.cls === 'spear' || t.cls === 'sword' || lost);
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
    if ((hurry || u.engaged.length) && !(this.allIn && u.ammo <= 0)) { const p = this.escape(u, foes, danger); if (p) { S.orderMove(u, p[0], p[1], null, true); u.kite = 1; return; } }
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
