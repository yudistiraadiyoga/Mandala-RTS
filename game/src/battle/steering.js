// How blocks of men move: wheeling at the speed of the outer file, about-face, side steps on short moves,
// keeping clear of friends, and narrowing the front at gates, fords and between rocks.
// Pure simulation code: no DOM, no randomness.
import { gearSpeed } from './siege.js';
import * as TR from './terrain.js';
import { clamp } from '../core/util.js';
import { fatigueOf } from './combat-math.js';
import { FORMATIONS } from '../data/combat.js';

const TAU = Math.PI * 2;
export const angDiff = (a, b) => { let d = b - a; if (d >= TAU || d <= -TAU) d %= TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
export const TURN_RATE = { foot: 2.2, horse: 2.8, ele: 1.5, gun: 0.9 };
export const ACCEL = { foot: 28, horse: 40, ele: 18, gun: 12 };
const ABOUT = { foot: 0.7, horse: 0.45 }; // seconds to turn every man about where he stands

// A line wheels only as fast as its outermost man can run.
export const turnRate = u => Math.min(TURN_RATE[u.mount], 0.3 + 1.7 * u.def.spd / Math.max(8, u.w / 2));
export function turnTo(u, want, dt, k = 1) {
  const d = angDiff(u.a, want), r = turnRate(u) * k * dt; u.a += clamp(d, -r, r); return d;
}
// Every man turns on the spot: the rear rank becomes the front, nobody has to run around the block.
export function aboutFace(sim, u) {
  if (u.mount === 'gun' || u.mount === 'ele') return false;
  const F = u.files, R = Math.max(1, Math.ceil(u.slotMap.length / F)), map = new Array(R * F).fill(null);
  for (const s of u.soldiers) if (s.alive) { s.slot = R * F - 1 - s.slot; map[s.slot] = s; }
  u.slotMap = map; u.a = angDiff(0, u.a + Math.PI); u.reflowT = 0.5; u.aboutT = ABOUT[u.mount] || 0.6;
  return true;
}

// Free width across the direction of travel at a point, up to max.
export function clearWidth(T, x, y, dx, dy, max, own) {
  if (TR.isBlocked(T, x, y, own)) return max; // the path itself keeps clear of obstacles; a grazed corner is no corridor
  let l = 0, r = 0; const h = max / 2 + 10;
  while (l < h && !TR.isBlocked(T, x - dy * (l + 6), y + dx * (l + 6), own)) l += 6;
  while (r < h && !TR.isBlocked(T, x + dy * (r + 6), y - dx * (r + 6), own)) r += 6;
  return Math.min(max, l + r);
}
function corridor(sim, u, dirx, diry, dt) {
  if (u.mount === 'gun' || (u.lookT = (u.lookT || 0) - dt) > 0) return; u.lookT = 0.35;
  const T = sim.T; if (!T.river && !T.wallSegs.length && !T.rocks.length) return;
  const full = (u.wantFiles || u.files) * u.sx; let min = full;
  for (const k of [-u.d * 0.6, 0, 26, 56, 90]) { const w = clearWidth(T, u.x + dirx * k, u.y + diry * k, dirx, diry, full, u.side === 1); if (w < min) min = w; }
  if (min < full - u.sx) { const f = Math.max(u.mount === 'ele' ? 1 : 3, Math.floor((min - 4) / u.sx)); if (Math.abs(f - u.files) > 1 || f < u.files) sim.refile(u, f); u.openT = 0; }
  else if (u.files < (u.wantFiles || u.files) && (u.openT = (u.openT || 0) + 0.35) > 0.7) sim.refile(u, u.wantFiles);
}
// Sideways push that carries a marching block past friends instead of through them (units per second).
function sidestep(sim, u, dx, dy) {
  let push = 0; const reach = u.d / 2 + 55;
  for (const o of sim.units) {
    if (o === u || o.side !== u.side || o.state !== 'ready' || o.engaged.length) continue;
    const ox = o.x - u.x, oy = o.y - u.y, along = ox * dx + oy * dy; if (along < -10 || along > reach + o.d / 2) continue;
    const c = Math.abs(Math.cos(o.a) * dx + Math.sin(o.a) * dy), half = (o.w * c + o.d * (1 - c)) / 2; // breadth of the friend across our way
    const lat = -ox * dy + oy * dx, room = u.w / 2 + half + 4 - Math.abs(lat); if (room <= 0) continue;
    if (o.path.length && Math.cos(o.a - u.a) > 0.7 && o.speedNow >= u.speedNow - 2) continue; // marching the same way, no closing in
    const side = Math.abs(lat) < 2 ? (u.id < o.id ? 1 : -1) : -Math.sign(lat); push += side * Math.min(1, room / 30);
  }
  return clamp(push, -1, 1);
}

// One step along u.path. Returns after setting x, y, a, speedNow.
export function advance(sim, u, dt) {
  const T = sim.T, def = u.def;
  if (u.aboutT > 0) { u.aboutT -= dt; u.speedNow = 0; return; }
  const [wx, wy] = u.path[0], last = u.path.length === 1, dx = wx - u.x, dy = wy - u.y, dist = Math.hypot(dx, dy);
  // a corner is cut only when the next leg is open from here; otherwise it is walked to the end
  if (dist < (last ? 5 : 3) || (!last && dist < 16 && TR.lineFree(T, u.x, u.y, u.path[1][0], u.path[1][1], u.side === 1))) { u.path.shift(); if (!u.path.length && u.order?.type === 'move') u.order = null; return; }
  const want = Math.atan2(dy, dx), da = angDiff(u.a, want), ux = dx / dist, uy = dy / dist;
  const fin = u.path[u.path.length - 1], left = last ? dist : dist + Math.hypot(fin[0] - wx, fin[1] - wy);
  // short moves are made in step without turning the front: to the side, or backwards
  const shuffle = u.order?.type === 'move' && !u.run && u.mount !== 'ele' && u.mount !== 'gun' && left < 34 + u.d && Math.abs(da) > 0.5;
  let dir = want, slow = 1;
  if (shuffle || (last && dist < 16)) slow = 0.55;
  else {
    if (Math.abs(da) > 2.15 && !u.engaged.length && aboutFace(sim, u)) return;
    turnTo(u, want, dt, u.cls === 'harcher' ? 1.6 : 1);
    const e = angDiff(u.a, want); dir = u.a + clamp(e, -0.7, 0.7); // the block may drift obliquely while it wheels
    slow = Math.abs(e) > 1.1 ? 0.22 : 1 - Math.abs(e) * 0.55;
  }
  let spd = (u.run ? def.spd : def.spd * 0.55) * fatigueOf(u.fatigue).spd * (FORMATIONS[u.form]?.spd || 1) * gearSpeed(u) * TR.speedMul(T, u.x, u.y, u.mount) * slow; const acc = ACCEL[u.mount];
  if (u.order?.type !== 'attack') spd = Math.min(spd, Math.max(10, Math.sqrt(3 * acc * left))); // ease in to the final position
  u.speedNow += clamp(spd - u.speedNow, -acc * 2.5 * dt, acc * dt);
  const step = Math.min(dist, Math.max(4, u.speedNow) * dt), cx = Math.cos(dir), cy = Math.sin(dir);
  corridor(sim, u, ux, uy, dt);
  let nx = u.x + cx * step, ny = u.y + cy * step;
  if (dist > 30 && u.order?.type !== 'attack' && u.files === (u.wantFiles || u.files)) { const s = sidestep(sim, u, cx, cy) * Math.min(step, 14 * dt); nx -= cy * s; ny += cx * s; }
  if (sim.blocked(u.x, u.y, nx, ny, u)) { // drifting into a wall: go straight for the waypoint, then slide along
    nx = u.x + ux * step; ny = u.y + uy * step;
    if (sim.blocked(u.x, u.y, nx, ny, u)) { if ((u.slide = (u.slide || 0) + 1) % 12 === 0) { u.path = TR.planPath(T, u.x, u.y, fin[0], fin[1], u.side === 1); return; } // rubbing along an obstacle: the way was cut too short
      if (!sim.blocked(u.x, u.y, nx, u.y, u)) ny = u.y; else if (!sim.blocked(u.x, u.y, u.x, ny, u)) nx = u.x; }
  }
  if (sim.blocked(u.x, u.y, nx, ny, u)) {
    u.stuck = (u.stuck || 0) + 1; u.path = TR.planPath(T, u.x, u.y, fin[0], fin[1], u.side === 1);
    if (u.stuck > 40) { u.path = []; u.stuck = 0; } u.speedNow = 0; return;
  }
  u.stuck = 0; u.x = nx; u.y = ny;
}
