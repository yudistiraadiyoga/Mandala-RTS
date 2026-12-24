// The fight for a fortified city: walls and gates that break, storming parties, towers, hot oil, points to capture and fire.
// S.siege = { gear, stage, points, towers, fire, hold, … } exists only when the battlefield has a town. Pure simulation code.
import { T, L } from '../i18n/index.js';
import { ASSAULT as A, FORTS } from '../data/siege.js';
import { makeRng, clamp } from '../core/util.js';
import * as TR from './terrain.js';
import * as CM from './combat-math.js';
import { amokStart } from './morale.js';

const DT = 0.05, C = TR.CELL;
const foot = u => u.mount === 'foot';
export const partName = p => p.kind === 'gate' ? T('Gerbang') : p.kind === 'tower' ? T('Menara pertahanan') : T('Ruas tembok');
const segD = (p, x, y) => { const dx = p.x1 - p.x0, dy = p.y1 - p.y0, k = clamp(((x - p.x0) * dx + (y - p.y0) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(x - p.x0 - k * dx, y - p.y0 - k * dy); };
// distance from the outline of a unit to a part
const reachOf = (u, p) => segD(p, u.x, u.y) - (Math.abs(Math.cos(u.a) * p.nx + Math.sin(u.a) * p.ny) > 0.7 ? u.d : Math.min(u.w, u.d + 30)) / 2;

export function initSiege(S, cfg = {}) {
  const tr = S.T, rng = makeRng((tr.seed || 1) * 31 + 7), stage = cfg?.stage || 0, gear = { ...(cfg?.gear || {}) }, F = FORTS[tr.fort], t = tr.town;
  const Q = S.siege = { F, stage, gear, hungry: !!cfg?.hungry, streets: A.streets[t.level] || 0, shotsPer: Math.round(A.towerShots * (0.6 + 0.4 * t.level)), points: [], hold: 0, limit: A.hold, tick: 0, oil: 0, breaches: 0, burnt: 0, houses: 0, wind: tr.season === 'barat' ? 1 : -1, sapT: gear.sap ? 3 : 0 };
  // capture points: every gate, and the square before the landmark
  for (const g of tr.gates) Q.points.push({ kind: 'gate', x: g.x - (g.side === 'W' ? -26 : g.side === 'E' ? 26 : 0), y: g.y - (g.side === 'S' ? 26 : 0), r: 62, own: 1, prog: 0, need: A.takeGate, part: tr.parts.find(p => p.kind === 'gate' && p.x === g.x && p.y === g.y) || null, tier: g.tier });
  for (const p of tr.parts) if (p.kind === 'tower') Q.points.push({ kind: 'tower', x: p.x, y: p.y, r: 48, own: 1, prog: 0, need: A.takeTower, part: p, tier: p.tier, reload: rng() * A.towerReload });
  Q.centre = { kind: 'centre', x: t.x + t.w / 2, y: t.y + 118, r: 84, own: 1, prog: 0, need: A.takeCentre, part: null, tier: 9 }; Q.points.push(Q.centre);
  // what the siege has already done to the city
  const shuffle = list => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  if (stage >= 2) for (const p of shuffle(tr.parts.filter(p => p.kind === 'wall' && p.tier === 0 && p.ny >= 0)).slice(0, stage)) { p.down = true; p.hp = 0; Q.breaches++; }
  if (stage >= 2) for (const p of tr.parts) if (!p.down && p.tier === 0) p.hp *= 0.75;
  if (cfg?.open) { const g = tr.parts.filter(p => p.kind === 'gate' && p.tier === 0 && !p.down).sort((a, b) => b.y - a.y)[0]; if (g) g.open = true; } // a spy has left it unbarred
  if (stage >= 3) shuffle(tr.parts.filter(p => p.kind === 'tower')).forEach((p, i) => { if (i % 2 === 0) { p.down = true; p.hp = 0; } });
  // fire: one cell in every place something can burn; heat > 0 while it burns
  Q.fuel = new Map();
  tr.houses?.forEach(h => { Q.houses++; for (let x = h.x - h.w / 2; x < h.x + h.w / 2 + C; x += C) for (let y = h.y - h.h / 2; y < h.y + h.h / 2 + C; y += C) addFuel(Q, x, y, A.burnSecs, h); });
  if (F.burn >= 0.8) for (const p of tr.parts) if (p.kind === 'wall') { const n = Math.ceil(Math.hypot(p.x1 - p.x0, p.y1 - p.y0) / C); for (let i = 0; i <= n; i++) addFuel(Q, p.x0 + (p.x1 - p.x0) * i / n, p.y0 + (p.y1 - p.y0) * i / n, A.burnSecs * 0.7, null, p); }
  if (stage >= 3 && tr.houses?.length) for (const h of shuffle(tr.houses).slice(0, 4)) ignite(S, h.x, h.y);
  TR.refreshWalls(tr);
  // siege engines go to the strongest foot units of the besiegers
  const crew = S.units.filter(u => u.side === 0 && foot(u) && !u.isGen && !u.def.range).sort((a, b) => b.men * b.def.hp - a.men * a.def.hp || a.id - b.id);
  for (const k of ['ram', 'tower', 'ladder']) for (let i = 0; i < (gear[k] || 0) && crew.length; i++) crew.shift().gear = k;
  if (Q.hungry) for (const u of S.units) if (u.side === 1) { u.fatigue = Math.max(u.fatigue, A.hungry.fatigue); u.mor -= A.hungry.mor; }
}
const key = (x, y) => Math.floor(x / C) + Math.floor(y / C) * 1000;
function addFuel(Q, x, y, fuel, house, part) { const k = key(x, y); if (!Q.fuel.has(k)) Q.fuel.set(k, { k, x: (Math.floor(x / C) + 0.5) * C, y: (Math.floor(y / C) + 0.5) * C, fuel, heat: 0, house, part }); }

// ---------- orders ----------
// What this unit does with a part of the fort when told to attack it.
export function siegeTask(S, u, p) {
  if (!S.siege || u.side !== 0 || p.down) return null;
  if (u.def.cls === 'art' || u.def.cls === 'rocket') return 'bombard';
  if (p.kind === 'tower') return null;
  if (p.kind === 'wall' && !p.double && foot(u) && (u.gear === 'ladder' || u.gear === 'tower' || p.stair || S.siege.F.climb)) return 'climb';
  return p.open || (p.kind === 'wall' && S.T.moat) ? null : 'breach'; // nobody reaches a wall across its moat without ladders or cannon
}
export function orderPart(S, u, p, run) {
  if (S.phase !== 'battle' || u.state !== 'ready' || !u.men) return false;
  const task = siegeTask(S, u, p); if (!task) return false;
  u.order = { type: task, part: p, slot: 0 }; u.path = []; u.repathT = 0; u.destA = null; u.kite = 0; u.back = null; if (run !== undefined) u.run = run;
  if (task === 'breach' || task === 'climb') { // several units share one gate: side by side along the wall
    const mates = S.units.filter(o => o !== u && o.side === 0 && o.state === 'ready' && o.order?.part === p).length; u.order.slot = mates ? (mates % 2 ? 1 : -1) * Math.ceil(mates / 2) * 34 : 0;
  }
  return true;
}
// Someone was sent against an enemy behind the walls: the nearest part that can be reached from here.
export function wayIn(S, u, tx, ty) {
  let best = null, bs = 1e9;
  for (const p of S.T.parts) {
    if (p.kind === 'tower' || p.down || p.open) continue; const task = siegeTask(S, u, p); if (!task || task === 'bombard') continue;
    const ox = p.x + p.nx * (S.T.moat && p.kind === 'wall' ? 62 : 26), oy = p.y + p.ny * (S.T.moat && p.kind === 'wall' ? 62 : 26); if (!TR.connected(S.T, u.x, u.y, ox, oy)) continue;
    const s = Math.hypot(u.x - ox, u.y - oy) + Math.hypot(tx - p.x, ty - p.y) * 0.6 + (p.kind === 'wall' && task === 'breach' ? 900 : 0) + (1 - p.hp / p.max) * -120; if (s < bs) { bs = s; best = p; }
  }
  return best;
}

// ---------- movement of storming parties; true while the unit is taken care of ----------
export function siegeMove(S, u) {
  const Q = S.siege, tr = S.T;
  if (u.climb) return climb(S, u);
  const o = u.order, p = o.part; if (p.down || (p.open && o.type !== 'bombard')) { const then = o.then; u.order = null; u.path = []; if (then && S.active(then)) S.orderAttack(u, then); return false; }
  if (o.type === 'bombard') { const d = Math.hypot(p.x - u.x, p.y - u.y), R = S.rangeOf(u); if (d > R * 0.96) { if (!u.path.length || (u.repathT -= DT) <= 0) { u.repathT = 1.5; u.path = TR.planPath(tr, u.x, u.y, p.x + p.nx * 40, p.y + p.ny * 40); } } else { if (u.path.length) u.path = []; u.destA = Math.atan2(p.y - u.y, p.x - u.x); } return false; }
  const a = Math.atan2(-p.ny, -p.nx), gap = (tr.moat && p.kind === 'wall' ? tr.moat.width + 16 : 13) + u.d / 2, len = Math.max(0, Math.hypot(p.x1 - p.x0, p.y1 - p.y0) / 2 - 12), l = clamp(o.slot, -len - 30, len + 30);
  const gx = p.x + p.nx * gap - p.ny * l, gy = p.y + p.ny * gap + p.nx * l, d = Math.hypot(gx - u.x, gy - u.y);
  if (p.kind === 'gate' && u.files * u.sx > p.w + 40) S.refile(u, (p.w + 30) / u.sx);
  if (d > 16 && !(o.at && d < 45)) { o.at = false; if ((!u.path.length && u.speedNow < 2) || (u.repathT -= DT) <= 0) { u.repathT = 0.8; u.path = TR.planPath(tr, u.x, u.y, gx, gy); } return false; }
  o.at = true; u.path = []; u.destA = a; if (Math.abs(ang(u.a, a)) > 0.5) return false;
  if (o.type === 'climb') {
    const own = u.gear === 'tower' ? A.towerSecs : u.gear === 'ladder' ? A.ladderSecs : p.stair === 'tower' ? A.towerSecs * 1.3 : p.stair ? A.ladderSecs * 1.1 : Q.F.climb, bare = !u.gear && !p.stair, gin = 15 + u.d / 2;
    u.climb = { part: p, t: 0, secs: own * (0.7 + u.ranks * 0.12), x0: u.x, y0: u.y, x1: p.x - p.nx * gin - p.ny * clamp(l, -20, 20), y1: p.y - p.ny * gin + p.nx * clamp(l, -20, 20), bare }; u.form = u.form === 'wall' ? 'line' : u.form;
    S.say(bare ? T('{0} memanjat dinding!', u.name) : T('{0} menaiki tembok!', u.name), u.side); if (u.gear) { p.stair = u.gear; u.gear = null; } S.ev({ t: 'climb', x: p.x, y: p.y });
  }
  return false;
}
const ang = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
function climb(S, u) {
  const c = u.climb, busy = u.engaged.some(e => e.state === 'ready') ? 0.45 : 1; c.t += DT * busy * (1 - 0.35 * u.fatigue); u.path = []; u.speedNow = 0;
  const k = Math.min(1, c.t / c.secs); u.x = c.x0 + (c.x1 - c.x0) * k; u.y = c.y0 + (c.y1 - c.y0) * k; u.a += clamp(ang(u.a, Math.atan2(-c.part.ny, -c.part.nx)), -0.05, 0.05);
  u.fatigue = Math.min(1, u.fatigue + (c.bare ? 0.017 : 0.007) * DT);
  if (c.bare && S.rng() < u.startMen * A.fall / c.secs * DT) S.strike(u, 60, 0.5, 0.6, 0, null, true); // a fall from the wall
  if (k >= 1) { u.climb = null; u.order = null; u.inTown = TR.insideTown(S.T, u.x, u.y); }
  return true;
}

// ---------- every step ----------
export function updateSiege(S) {
  const Q = S.siege; Q.tick++;
  if (Q.sapT > 0 && (Q.sapT -= DT) <= 0) { const list = S.T.parts.filter(p => p.kind === 'wall' && !p.down && p.tier === 0 && p.ny >= 0).sort((a, b) => b.ny - a.ny || Math.abs(a.x - S.T.town.x - S.T.town.w / 2) - Math.abs(b.x - S.T.town.x - S.T.town.w / 2)); for (let i = 0; i < Q.gear.sap && list.length; i++) breakPart(S, list.splice(Math.min(1, list.length - 1), 1)[0], T('Terowongan meruntuhkan ruas tembok!')); }
  for (const u of S.units) if (u.side === 0 && u.state === 'ready' && u.order?.part && !u.panicT) {
    if (u.order.type === 'breach' && u.order.at && !u.engaged.length) hack(S, u, u.order.part);
    else if (u.order.type === 'bombard' && !u.path.length && !u.engaged.length) bombard(S, u, u.order.part);
  }
  if (Q.tick % 5 === 0) { capture(S, DT * 5); shootTowers(S, DT * 5); oil(S, DT * 5); }
  if (Q.tick % 10 === 0) burn(S, A.fireEvery);
}
export function hurtPart(S, p, dmg) { if (p.down) return; p.hp -= dmg; p.hitT = S.time; if (p.hp <= 0) breakPart(S, p); }
function breakPart(S, p, why) {
  p.hp = 0; p.down = true; TR.refreshWalls(S.T); if (p.kind !== 'tower') S.siege.breaches++;
  S.say(why || (p.kind === 'gate' ? T('Gerbang jebol!') : p.kind === 'tower' ? T('Menara pertahanan runtuh!') : T('Tembok runtuh!'))); S.ev({ t: 'breach', kind: p.kind, x: p.x, y: p.y, id: p.id });
  S.effects.push({ kind: 'blast', x: p.x, y: p.y, t: S.time, r: 30 }, { kind: 'dust', x: p.x, y: p.y, t: S.time, r: 46 });
  for (const u of S.units) { if (u.side === 1 && u.state === 'ready') u.shock += 4; if (u.path.length && !u.climb) u.repathT = 0; }
}
function hack(S, u, p) {
  const part = u.men / Math.max(1, u.startMen), soft = p.kind === 'gate' || S.siege.F.burn >= 0.8; let v = Math.min(u.men, u.files * 1.2) * (soft ? A.hack : A.hackStone);
  if (u.gear === 'ram') v += A.ram * (p.kind === 'gate' ? 1 : 0.35) * Math.max(0.4, part); if (u.mount === 'ele') v = u.men * A.ele * (p.kind === 'gate' ? 1 : soft ? 0.7 : 0.25);
  v *= (1 + (S.sides[0].fx.siegeDmg || 0)) / (1 + (S.sides[1].fx.wallHp || 0)) * CM.fatigueOf(u.fatigue).atk; u.fatigue = Math.min(1, u.fatigue + 0.005 * DT);
  if (S.siege.tick % 24 === u.id % 24) S.ev({ t: 'ram', x: p.x, y: p.y, heavy: u.gear === 'ram' || u.mount === 'ele' });
  hurtPart(S, p, v * DT);
}
function bombard(S, u, p) {
  if (u.ammo <= 0 || Math.abs(ang(u.a, Math.atan2(p.y - u.y, p.x - u.x))) > 0.9 || (u.reload -= DT) > 0) return;
  const def = u.def, art = def.cls === 'art', n = art ? Math.ceil(u.men / (def.crewPer || 8)) : Math.round(def.shots * u.men / Math.max(1, u.maxMen)), dist = Math.hypot(p.x - u.x, p.y - u.y);
  u.reload = def.reload * CM.fatigueOf(u.fatigue).rel * (0.9 + S.rng() * 0.2); if (def.rainFail && S.rain && S.rng() < def.rainFail) return; u.ammo--;
  const flight = dist / (art ? 520 : 300), hit = clamp(1.15 - dist / 900, 0.45, 1) * (def.arc === 'flat' ? 1 : 0.8);
  S.siege.shots ||= []; S.siege.shots.push({ at: S.time + flight, p, dmg: n * hit * (art ? A.shotWall.art : A.shotWall.rocket) * u.dmgMul * (def.rdmg || 1) / (1 + (S.sides[1].fx.wallHp || 0)), fire: !art || def.arc !== 'flat' });
  for (let i = 0; i < Math.min(24, n); i++) { const k = S.rng(), t0 = S.time + S.rng() * (art ? 0.3 : 1.2), sx = u.x + (S.rng() - 0.5) * u.w, x1 = p.x0 + (p.x1 - p.x0) * k; S.projectiles.push({ x0: sx, y0: u.y, x1, y1: p.y0 + (p.y1 - p.y0) * k, t0, t1: t0 + flight, kind: art ? 'ball' : 'rocket', h: def.arc === 'flat' ? 0 : dist * 0.15 }); }
  S.ev({ t: 'volley', cls: def.cls, x: u.x, y: u.y, side: u.side, flight, by: u.id, wall: [p.x, p.y] }); if (def.fire) S.effects.push({ kind: 'smoke', x: u.x + Math.cos(u.a) * u.d / 2, y: u.y + Math.sin(u.a) * u.d / 2, t: S.time, r: 22, w: u.w });
}
export function resolveShots(S) {
  const Q = S.siege; if (!Q.shots?.length) return;
  Q.shots = Q.shots.filter(s => { if (s.at > S.time) return true; S.ev({ t: 'impact', cls: 'art', x: s.p.x, y: s.p.y, side: 1 }); S.effects.push({ kind: 'blast', x: s.p.x, y: s.p.y, t: S.time, r: 16 }); hurtPart(S, s.p, s.dmg); if (s.fire) spark(S, s.p.x - s.p.nx * 40, s.p.y - s.p.ny * 40, 0.5); return false; });
}

// ---------- points ----------
const near = (u, q) => { const c = Math.abs(Math.cos(u.a)), s = Math.abs(Math.sin(u.a)), hx = (u.d * c + u.w * s) / 2, hy = (u.d * s + u.w * c) / 2; return Math.hypot(Math.max(0, Math.abs(u.x - q.x) - hx), Math.max(0, Math.abs(u.y - q.y) - hy)) < q.r - 18; };
function capture(S, dt) {
  const Q = S.siege, us = S.units.filter(u => u.state === 'ready' && u.mount !== 'gun' && u.panicT <= 0);
  for (const q of Q.points) {
    if (q.part?.down && q.kind === 'tower') continue;
    let a = false, d = false; for (const u of us) if (!(u.side === 0 && !u.inTown && !u.climb) && near(u, q)) { if (u.side === 0) a = true; else d = true; }
    q.fight = a && d; if (a === d) continue; const by = a ? 0 : 1;
    if (q.own === by) { q.prog = Math.max(0, q.prog - dt); continue; }
    q.prog += dt; if (q.prog < q.need) continue; q.own = by; q.prog = 0; S.ev({ t: 'point', kind: q.kind, x: q.x, y: q.y, own: by });
    if (q.kind === 'gate' && q.part && !q.part.down) { q.part.open = by === 0; TR.refreshWalls(S.T); }
    if (q.kind !== 'tower') S.say(q.kind === 'gate' ? (by ? T('Gerbang direbut kembali oleh pembela.') : T('Gerbang direbut penyerang!')) : by ? T('Pusat kota direbut kembali.') : T('Pusat kota direbut! Pertahankan selama {0} detik.', A.hold));
  }
  const c = Q.centre; if (c.own === 0) { if (!c.fight) Q.hold += dt; if (Q.hold >= A.hold && !S.over) { S.say(T('Kota jatuh!')); S.finish(0); } } else Q.hold = Math.max(0, Q.hold - dt * 2);
}
function shootTowers(S, dt) {
  const Q = S.siege, ord = S.sides[1].fx;
  for (const q of Q.points) {
    if (q.kind !== 'tower' || q.own !== 1 || q.part.down || (q.reload -= dt) > 0) continue;
    let t = null, bd = A.towerRange ** 2; for (const u of S.units) if (u.side === 0 && u.state === 'ready' && !u.engaged.some(e => e.side === 1)) { const d = (u.x - q.x) ** 2 + (u.y - q.y) ** 2; if (d < bd) { bd = d; t = u; } }
    if (!t) { q.reload = 0.5; continue; } q.reload = A.towerReload * (0.85 + S.rng() * 0.3) * (S.rain ? 1.15 : 1);
    const p = A.towerHit * (t.gear ? A.gear[t.gear].cover : 1) * (1 - (t.def.shield || 0) * 0.6) * (t.form === 'loose' ? 0.7 : 1) * (1 + (ord.acc || 0)), arm = S.armorOf(t);
    for (let i = 0; i < Q.shotsPer; i++) if (S.rng() < p) S.strike(t, A.towerDmg, A.towerAp, A.towerLeth, arm, null, false);
    for (let i = 0; i < 6; i++) S.projectiles.push({ x0: q.x, y0: q.y, x1: t.x + (S.rng() - 0.5) * t.w * 0.7, y1: t.y + (S.rng() - 0.5) * t.d, t0: S.time + S.rng() * 0.3, t1: S.time + 0.3 + Math.sqrt(bd) / 380, kind: 'arrow', h: 18, tower: true });
    S.ev({ t: 'volley', cls: 'archer', x: q.x, y: q.y, side: 1, flight: 0.5 });
  }
}
// Hot oil over the gates while their gatehouses are still in the hands of the defenders.
function oil(S, dt) {
  const Q = S.siege; if (!Q.F.gates) return;
  for (const q of Q.points) {
    if (q.kind !== 'gate' || q.own !== 1 || !q.part) continue; q.oil = Math.max(0, (q.oil ?? 4) - dt); if (q.oil > 0) continue;
    const p = q.part, u = S.units.find(u => u.side === 0 && u.state !== 'gone' && !u.inTown && reachOf(u, p) < A.oilReach && (u.x - p.x) * p.nx + (u.y - p.y) * p.ny > -5); if (!u) continue;
    q.oil = A.oilEvery * (Q.stage >= 3 ? 2 : 1); const n = Math.round(A.oilMen * (u.gear === 'ram' ? A.gear.ram.cover : 1) * (u.mount === 'ele' ? A.oilEle : 1)); for (let i = 0; i < n; i++) S.strike(u, A.oilDmg, 0.5, A.oilLeth, S.armorOf(u), null, true);
    u.shock += A.oilShock; if (u.mount === 'ele' && S.rng() < 0.3) amokStart(S, u); S.effects.push({ kind: 'oil', x: p.x + p.nx * 14, y: p.y + p.ny * 14, t: S.time, r: 24 }); S.ev({ t: 'oil', x: p.x, y: p.y });
  }
}

// ---------- fire ----------
export function ignite(S, x, y) { const c = S.siege?.fuel.get(key(x, y)); if (!c || c.heat > 0 || c.fuel <= 0) return false; c.heat = 1; return true; }
// Something burning came down near (x, y): it may set fire to what stands there.
export function spark(S, x, y, p) { const Q = S.siege; if (!Q || S.rng() > p * (S.rain ? A.rainSpread * 2 : 1)) return; for (let i = 0; i < 5; i++) if (ignite(S, x + (S.rng() - 0.5) * 70, y + (S.rng() - 0.5) * 60)) { S.ev({ t: 'fire', x, y }); return; } }
function burn(S, dt) {
  const Q = S.siege, on = []; for (const c of Q.fuel.values()) if (c.heat > 0) on.push(c); Q.on = on; Q.burning = on.length; if (!on.length) return;
  for (const c of on) {
    c.fuel -= dt * (S.rain ? 0.6 : 1); if (S.rain && S.rng() < 0.02) { c.heat = 0; continue; }
    if (c.part && !c.part.down) hurtPart(S, c.part, c.part.max * A.fireWall * dt); // burning timber weakens a wall, it seldom brings one down alone
    if (c.fuel <= 0) { c.heat = 0; if (c.house && !c.house.burnt) { c.house.burnt = true; Q.burnt++; S.ev({ t: 'burnt', id: c.house.id, x: c.house.x, y: c.house.y }); } continue; }
    for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) { if (!dx && !dy) continue; const q = Q.fuel.get(c.k + dx + dy * 1000); if (!q || q.heat > 0 || q.fuel <= 0) continue; const far = Math.hypot(dx, dy), w = 1 + 0.8 * Q.wind * dx / far; if (S.rng() < A.spread * w / (far * far) * (S.rain ? A.rainSpread : 1)) q.heat = 1; }
  }
  for (const u of S.units) { if (u.state === 'gone') continue; let n = 0; const r = Math.max(u.w, u.d) / 2 + 6; for (const c of on) { const dx = c.x - u.x, dy = c.y - u.y; if (dx * dx + dy * dy > r * r) continue; const f = Math.abs(dx * Math.cos(u.a) + dy * Math.sin(u.a)), l = Math.abs(dy * Math.cos(u.a) - dx * Math.sin(u.a)); if (f < u.d / 2 + 6 && l < u.w / 2 + 6) n++; } u.fire = n; for (let i = 0; i < n; i++) if (S.rng() < 0.25) S.strike(u, A.fireDmg, 0.6, 0.1, 0, null, false); if (n && u.mount === 'ele' && S.rng() < 0.08 && u.panicT <= 0) amokStart(S, u); }
}
export const burntShare = S => S.siege ? S.siege.burnt / Math.max(1, S.siege.houses) : 0;
// What the siege does to a unit's morale, merged into moraleReasons().
export function siegeMorale(S, u, w) {
  const Q = S.siege; if (u.fire) w.fire = -A.fireMor; if (u.side !== 1) return;
  const g = Q.points.filter(q => q.kind === 'gate' && q.own === 0).length; if (g) w.gateLost = -Math.min(2, g) * A.lostGate; if (Q.centre.own === 0) w.centreLost = -A.lostCentre; if (!u.fire && Q.burning > 12) w.fire = -Math.min(A.fireMor / 2, Q.burning / 12);
}
export const gearSpeed = u => u.gear ? A.gear[u.gear].spd : 1;
export const gearCover = u => u.gear ? A.gear[u.gear].cover : 1;
