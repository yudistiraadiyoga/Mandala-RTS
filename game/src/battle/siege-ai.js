// The battle AI before and behind walls. Called by BattleAI instead of its field plan while S.siege exists.
// Besiegers: open a way in (engines, ladders, cannon, axes), then take the city centre. Defenders: hold what is threatened, then the centre.
import { RANGED, MOUNTED } from '../data/units.js';
import * as TR from './terrain.js';
import { orderPart, siegeTask, wayIn } from './siege.js';
import { gapTo } from './ai.js';
import { clamp } from '../core/util.js';

const shooter = u => RANGED.has(u.cls) && u.ammo > 0, heavy = u => u.cls === 'art' || u.cls === 'rocket';
const go = (S, u, x, y, run, a = null) => { x = clamp(x, 30, TR.BW - 30); y = clamp(y, 30, TR.BH - 30); const e = u.path[u.path.length - 1]; if (Math.hypot(u.x - x, u.y - y) > 26 && (u.order?.type !== 'move' || !e || (u.goX - x) ** 2 + (u.goY - y) ** 2 > 900)) { S.orderMove(u, x, y, a, run); u.goX = x; u.goY = y; } };
const strike = (S, u, t, run) => { if (u.order?.type !== 'attack' || u.order.target !== t) S.orderAttack(u, t, run); else u.run = run; };
const closest = (S, u, list) => { let b = null, bd = 1e18; for (const e of list) { const d = S.d2(u, e); if (d < bd) { bd = d; b = e; } } return b; };

export function stormAI(ai, my, en) {
  const S = ai.sim, tally = S.units.reduce((n, u) => n + (u.state === 'gone' ? 0 : u.men), 0) + S.T.parts.reduce((n, p) => n + p.hp, 0); if (tally !== ai.tally) { ai.tally = tally; ai.quietT = S.time; }
  const still = S.time - ai.quietT; if (still > 35) ai.allIn = S.time + 60; const all = S.time < (ai.allIn || 0); // nothing happens any more: archers and guards join the assault
  if (still > 30 && S.time - ai.started > 120 && my.every(u => u.mount === 'gun' && (u.ammo <= 0 || still > 60))) { S.retreat(0); return; } // only guns are left, and they cannot take a city
  const shot = all ? () => false : shooter, Q = S.siege, tr = S.T, t = tr.town, c = Q.centre, can = (u, x, y) => TR.connected(tr, u.x, u.y, x, y);
  const outside = { x: 0, y: TR.BH - 60 }, entry = TR.connected(tr, outside.x + 200, outside.y, c.x, c.y), inside = my.filter(u => u.inTown);
  // the front: the gate in the south, unless another one is already open
  const outer = tr.parts.filter(p => p.kind === 'gate' && p.tier === 0); ai.focus ||= outer[0] || tr.parts.find(p => p.ny > 0); const F = ai.focus;
  const engines = my.some(u => u.gear === 'ram' || (heavy(u) && u.ammo > 0)), climbers = my.filter(u => u.order?.type === 'climb').length;
  const hackers = my.filter(u => u.order?.type === 'breach' && !u.gear).length; let hacks = hackers, k = 0;
  const wait = (u, i, n) => go(S, u, F.x + F.nx * 320 + (F.ny ? ((i % 8) - Math.min(7, n - 1) / 2) * 118 : 0), F.y + F.ny * (Q.F.tower ? 300 : 210) + (F.ny ? Math.floor(i / 8) * 56 : 0), false, Math.atan2(-F.ny, -F.nx));
  const reserve = my.filter(u => !u.inTown && !shot(u) && !u.isGen && !heavy(u));
  for (const u of my) {
    if (u.panicT > 0 || u.climb) continue; if (u.engaged.some(e => e.state === 'ready')) continue;
    if (heavy(u)) { bombardAI(ai, u, en, entry); continue; }
    const near = closest(S, u, en); if (!near) continue; const d = Math.sqrt(S.d2(u, near));
    if (u.isGen && my.length > 1 && !all) { const lead = inside.filter(o => o !== u); if (entry && lead.length > 2 && can(u, c.x, c.y)) go(S, u, (lead[0].x + F.x) / 2, (lead[0].y + F.y) / 2, false); else go(S, u, F.x + F.nx * 400, F.y + F.ny * 380, false); continue; }
    if (shot(u)) { // archers clear the wall behind the gate, just out of reach of the towers unless they are silenced
      const free = can(u, near.x, near.y), R = S.rangeOf(u); if (d <= R * 0.95 && S.clearShot(u, near)) { if (u.path.length) S.orderHalt(u); continue; }
      if (free && entry) { strike(S, u, near, false); continue; } const i = u.id % 5 - 2; go(S, u, F.x + (F.ny ? i * 95 : F.nx * 190), F.y + (F.ny ? F.ny * Math.min(R * 0.72, 190) : i * 70), false); continue;
    }
    if (u.gear === 'ram') { if (!F.down && !F.open) { if (u.order?.part !== F) orderPart(S, u, F, false); continue; } u.gear = null; }
    if (u.gear && !u.inTown) { // ladders and towers: a stretch beside the gate that nobody else is climbing
      if (u.order?.type === 'climb') continue;
      const w = tr.parts.filter(p => p.kind === 'wall' && p.tier === 0 && !p.down && p.nx === F.nx && p.ny === F.ny && !my.some(o => o.order?.part === p)).sort((a, b) => Math.abs(Math.hypot(a.x - F.x, a.y - F.y) - 190) - Math.abs(Math.hypot(b.x - F.x, b.y - F.y) - 190))[0];
      if (w && orderPart(S, u, w, false)) continue; u.gear = null;
    }
    if (can(u, c.x, c.y)) { // the way to the centre is open
      const foe = closest(S, u, en.filter(e => can(u, e.x, e.y) && (u.inTown || e.inTown === false || MOUNTED.has(u.cls) || S.d2(u, e) < 260 * 260))), fd = foe ? Math.sqrt(S.d2(u, foe)) : 1e9;
      if (foe && (fd < 190 || c.own === 0)) strike(S, u, foe, fd < 200 || MOUNTED.has(u.cls)); else go(S, u, c.x + (u.id % 3 - 1) * 60, c.y + (u.id % 2) * 40, u.fatigue < 0.35); continue;
    }
    const reach = closest(S, u, en.filter(e => can(u, e.x, e.y))); if (reach && Math.sqrt(S.d2(u, reach)) < (u.inTown ? 330 : 280)) { strike(S, u, reach, true); continue; }
    if (u.inTown || (u.mount === 'foot' && (Q.F.climb || tr.parts.some(p => p.stair && !p.down)))) { // the next ring of walls, or the ladders others have raised
      if (u.order?.part && !u.order.part.down) continue; const stair = u.mount === 'foot' && !u.inTown && tr.parts.filter(p => p.stair && !p.down && my.filter(o => o.order?.part === p).length < 1).sort((a, b) => S.d2(u, a) - S.d2(u, b))[0];
      const gate = u.inTown && Q.points.filter(q => q.kind === 'gate' && q.own === 1 && q.part && !q.part.down && can(u, q.x, q.y)).sort((a, b) => S.d2(u, a) - S.d2(u, b))[0];
      if (gate) { go(S, u, gate.x, gate.y, true); continue; } // open it from within for the others
      if (stair && orderPart(S, u, stair, true)) continue;
      if (u.inTown || (Q.F.climb && climbers + k < Math.max(2, reserve.length * 0.5))) { const p = freeWall(S, u, my, F) || wayIn(S, u, c.x, c.y); if (p && orderPart(S, u, p, false)) { k++; continue; } }
    }
    // nothing opens the city yet: axes against the gate, a few units at a time; everybody else waits beyond the towers
    if (u.order?.part && !u.order.part.down && !u.order.part.open) continue;
    if (hacks < (all ? 4 : engines ? 0 : S.time - ai.started > 240 ? 3 : 2) || (engines && S.time - ai.started > 150 && hacks < 2) || F.hp < F.max * 0.2 && hacks < 2) { const p = F.down || F.open ? wayIn(S, u, c.x, c.y) : F; if (p && siegeTask(S, u, p) === 'breach' && orderPart(S, u, p, false)) { hacks++; continue; } }
    wait(u, reserve.indexOf(u), reserve.length);
  }
}
function freeWall(S, u, my, F) {
  const p = S.T.parts.filter(p => p.kind === 'wall' && !p.down && (u.inTown ? p.tier === 1 : p.tier === 0 && p.nx === F.nx && p.ny === F.ny) && !my.some(o => o.order?.part === p) && TR.connected(S.T, u.x, u.y, p.x + p.nx * 30, p.y + p.ny * 30));
  return p.sort((a, b) => S.d2(u, a) - S.d2(u, b))[0];
}
function bombardAI(ai, u, en, entry) {
  const S = ai.sim, F = ai.focus; if (u.order?.type === 'bombard' && !u.order.part.down && !u.order.part.open) return;
  if (!entry && u.ammo > 0) { // cannon make one wide breach beside the gate; rockets and trebuchets also set the houses on fire
    const p = u.cls === 'rocket' ? F : S.T.parts.filter(p => p.kind === 'wall' && !p.down && p.tier === 0 && p.nx === F.nx && p.ny === F.ny).sort((a, b) => a.hp - b.hp || Math.hypot(a.x - F.x, a.y - F.y) - Math.hypot(b.x - F.x, b.y - F.y))[0] || F; if (!p.down && orderPart(S, u, p, false)) return;
  }
  const t = closest(S, u, en); if (t && u.ammo > 0 && Math.sqrt(S.d2(u, t)) > S.rangeOf(u) * 0.9) { if (u.order?.type !== 'attack') S.orderAttack(u, t, false); } else if (u.path.length) S.orderHalt(u);
}

export function guardAI(ai, my, en) {
  const S = ai.sim, Q = S.siege, tr = S.T, t = tr.town, c = Q.centre, inside = en.filter(e => e.inTown || e.climb);
  // places under threat: climbed walls, gates at the axe, breaches with enemies before them
  const spots = [], add = (x, y, v) => { const q = spots.find(q => Math.hypot(q.x - x, q.y - y) < 70); if (q) q.v += v; else spots.push({ x, y, v, n: 0 }); };
  for (const e of en) { const p = e.climb?.part || (e.order?.part && gapTo(e, { ...e, x: e.order.part.x, y: e.order.part.y, w: 0, d: 0 }) < 130 ? e.order.part : null); if (p && p.kind !== 'tower') add(p.x - p.nx * 52, p.y - p.ny * 52, e.climb ? 3 : 2); }
  for (const p of tr.parts) if ((p.down || p.open) && p.kind !== 'tower' && en.some(e => (e.x - p.x) ** 2 + (e.y - p.y) ** 2 < 330 * 330)) add(p.x - p.nx * 55, p.y - p.ny * 55, 2);
  for (const q of Q.points) if (q.kind === 'gate' && q.own === 0 && Math.hypot(q.x - c.x, q.y - c.y) < 420) add(q.x, q.y, 1);
  spots.sort((a, b) => b.v - a.v);
  const men = l => l.reduce((s, u) => s + u.men * u.def.cost / u.maxMen, 0), lost = c.own === 0 || c.prog > 0 || men(my) < men(inside) * 0.8;
  const front = en.reduce((b, e) => !b || e.y < b.y ? e : b, null), mx = clamp(en.reduce((s, e) => s + e.x, 0) / en.length, t.x + 120, t.x + t.w - 120); let i = 0; void front;
  for (const u of my) {
    if (u.panicT > 0) continue; if (u.engaged.some(e => e.state === 'ready') && !(RANGED.has(u.cls) && !u.engaged.some(e => e.state === 'ready'))) continue;
    const foe = closest(S, u, inside), fd = foe ? gapTo(u, foe) : 1e9;
    if (heavy(u) && u.ammo > 0) continue;
    if (shooter(u)) { // archers line the threatened wall, and fall back to the square when the enemy is among the houses
      if (fd < 85) { const a = Math.atan2(c.y - 30 - u.y, c.x - u.x); if (Math.hypot(c.x - u.x, c.y - u.y) > 60) { go(S, u, u.x + Math.cos(a) * 130, u.y + Math.sin(a) * 130, true); continue; } }
      const near = closest(S, u, en); if (near && Math.sqrt(S.d2(u, near)) < S.rangeOf(u) * 0.95) { if (u.path.length && u.order?.type === 'move') S.orderHalt(u); continue; }
      if (!inside.length) { const j = i++ - 1; go(S, u, clamp(mx + j * 130, t.x + 90, t.x + t.w - 90), t.y + t.h - 52, false, Math.PI / 2); } continue;
    }
    if (u.isGen && my.length > 1) { if (fd < 70 && lost) strike(S, u, foe, true); else go(S, u, c.x, c.y - 20, false, Math.PI / 2); continue; }
    if (foe && (fd < 130 || (lost && fd < 500) || (MOUNTED.has(u.cls) && !foe.climb))) { strike(S, u, foe, fd < 160); continue; }
    const s = lost ? null : spots.filter(q => q.n < 1 + (q.v > 3)).sort((a, b) => (Math.hypot(a.x - u.x, a.y - u.y) - a.v * 40) - (Math.hypot(b.x - u.x, b.y - u.y) - b.v * 40))[0];
    if (s && !MOUNTED.has(u.cls)) { const o = s.n++; go(S, u, s.x + (o ? (o % 2 ? 40 : -40) : 0), s.y - (o ? 34 : 0), Math.hypot(s.x - u.x, s.y - u.y) > 150, Math.PI / 2); continue; }
    if (lost) go(S, u, c.x + (u.id % 3 - 1) * 70, c.y + 20, true, Math.PI / 2); // the last stand
  }
}

