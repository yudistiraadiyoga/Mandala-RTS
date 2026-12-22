// Formations of single units and doctrines of whole armies. The numbers are in data/combat.js.
// Pure simulation code: no DOM, no randomness.
import { FORMATIONS, MODES, DOCTRINES } from '../data/combat.js';
import { RANGED, MOUNTED } from '../data/units.js';
import * as TR from './terrain.js';
import { clamp } from '../core/util.js';

// ---------- one unit ----------
export const canForm = (u, f) => !!FORMATIONS[f] && FORMATIONS[f].for(u.def) && (f !== 'square' || u.men >= 24);
export const canMode = (u, m) => !!MODES[m] && MODES[m].for(u.def);
const NONE = FORMATIONS.line;
// The formation counts only once the men have taken their places.
export const formOf = u => (u.formT > 0 ? NONE : FORMATIONS[u.form] || NONE);
export function setForm(sim, u, f) {
  if (!canForm(u, f) || u.form === f || u.state !== 'ready') return false;
  u.form = f; u.formT = sim.phase === 'deploy' ? 0 : FORMATIONS[f].secs;
  const F = FORMATIONS[f], [bx, by] = u.base, wide = u.wantFiles * u.sx; u.sx = bx * (F.sp || 1); u.sy = by * (F.sp || 1);
  if (F.still) { u.path = []; u.order = null; u.run = false; } if (F.run === false) u.run = false;
  sim.setFiles(u, wide / u.sx); shapeUnit(u); if (sim.phase === 'deploy') sim.snapSoldiers(u);
  return true;
}
// Places of the men that are not a plain grid: forward and sideways offsets per slot, and the outline used for contacts.
export function shapeUnit(u) {
  u.shape = null;
  if (u.form === 'wedge') { // the middle rides ahead, the files fall back towards both ends
    const n = u.slotMap.length || u.men, F = u.files, hf = (F - 1) / 2, hr = (u.ranks - 1) / 2, k = u.sy / u.sx * 0.45, S = u.shape = new Float32Array(n * 2), mid = hf * u.sx * k / 2;
    for (let j = 0; j < n; j++) { const r = (j / F) | 0, ox = (j - r * F - hf) * u.sx; S[j * 2] = mid - Math.abs(ox) * k - (r - hr) * u.sy; S[j * 2 + 1] = ox; }
  } else if (u.form === 'square') { // three ranks deep around an empty middle
    const n = u.slotMap.length || u.men, S = u.shape = new Float32Array(n * 2); let side = 4; const cap = m => { let t = 0; for (let k = 0; k < 3 && m - 2 * k > 0; k++) t += Math.max(1, 4 * (m - 2 * k - 1)); return t; };
    while (cap(side) < n) side++;
    let j = 0; const h = (side - 1) / 2;
    for (let k = 0; k < 3 && j < n; k++) { const m = side - 2 * k, q = h - k; for (let i = 0; i < 4 * (m - 1) && j < n; i++) { const e = Math.floor(i / (m - 1)), t = i % (m - 1) - q; const [f, s] = e === 0 ? [q, t] : e === 1 ? [-t, q] : e === 2 ? [-q, -t] : [t, -q]; S[j * 2] = f * u.sy; S[j * 2 + 1] = s * u.sx; j++; } }
    u.w = side * u.sx; u.d = side * u.sy;
  }
}

// ---------- the army ----------
// Splits an army into centre and wings, seen along the line from its own middle to the enemy.
export function roles(sim, side) {
  const my = sim.units.filter(u => u.side === side && u.state === 'ready'), en = sim.units.filter(u => u.side !== side && u.state === 'ready'); if (!my.length || !en.length) return null;
  const mid = l => { let x = 0, y = 0, m = 0; for (const u of l) { x += u.x * u.men; y += u.y * u.men; m += u.men; } return [x / m, y / m]; }, [mx, my_] = mid(my), [ex, ey] = mid(en), L = Math.hypot(ex - mx, ey - my_) || 1, fx = (ex - mx) / L, fy = (ey - my_) / L;
  const at = my.map(u => ({ u, f: (u.x - mx) * fx + (u.y - my_) * fy, l: -(u.x - mx) * fy + (u.y - my_) * fx })), span = Math.max(1, ...at.map(o => Math.abs(o.l) + o.u.w / 2));
  for (const o of at) o.wing = Math.abs(o.l) > span * 0.42 && !o.u.isGen ? Math.sign(o.l) : 0;
  const enemyLine = en.filter(e => !RANGED.has(e.cls) && !MOUNTED.has(e.cls)), line = (enemyLine.length ? enemyLine : en).map(u => (u.x - mx) * fx + (u.y - my_) * fy).sort((a, b) => a - b);
  return { at, span, fx, fy, mx, my: my_, enemyAt: line[line.length >> 1] };
}
const isShot = u => RANGED.has(u.cls) && !MOUNTED.has(u.cls), isFoot = u => u.cls === 'spear' || u.cls === 'sword';
const mean = (l, k) => l.reduce((t, o) => t + o[k], 0) / Math.max(1, l.length);
const NEEDS = {
  wings: R => R.at.some(o => o.wing > 0) && R.at.some(o => o.wing < 0),
  wingsAhead: R => { const c = mean(R.at.filter(o => !o.wing && isFoot(o.u)), 'f'); return [1, -1].every(s => { const w = R.at.filter(o => o.wing === s); return w.length && Math.max(...w.map(o => o.f)) > c + 12; }); },
  centre: R => R.at.filter(o => !o.wing && isFoot(o.u)).length >= 2,
  wingsWide: R => R.span > 380 && R.at.some(o => o.wing > 0) && R.at.some(o => o.wing < 0),
  centreStrong: R => R.at.filter(o => !o.wing).reduce((t, o) => t + o.u.men, 0) >= R.at.reduce((t, o) => t + o.u.men, 0) / 3,
  general: R => { const g = R.at.find(o => o.u.isGen); return !!g && Math.abs(g.l) < R.span * 0.35; },
  riders: R => R.at.filter(o => o.u.mount === 'horse' && !o.u.isGen).length >= 3,
  ridersBehind: R => R.at.filter(o => o.u.mount === 'horse' && o.f > R.enemyAt + 20).length >= 2,
  shooters: R => R.at.filter(o => isShot(o.u)).length >= 2,
  screened: R => { const sh = R.at.filter(o => isShot(o.u) && o.u.def.arc === 'high'); return sh.length > 0 && sh.filter(o => R.at.some(m => isFoot(m.u) && m.f > o.f + 4 && m.f < o.f + 120 && Math.abs(m.l - o.l) < (m.u.w + o.u.w) / 2)).length >= sh.length * 0.6; },
  closed: R => { const f = R.at.filter(o => isFoot(o.u)).sort((a, b) => a.l - b.l); let gaps = 0; for (let i = 1; i < f.length; i++) if (f[i].l - f[i - 1].l - (f[i].u.w + f[i - 1].u.w) / 2 > 45) gaps++; return f.length >= 2 && gaps <= f.length / 4; },
  spears: R => R.at.some(o => o.u.cls === 'spear'),
  together: R => { const f = R.at.filter(o => isFoot(o.u)); if (f.length < 2) return false; const m = mean(f, 'f'); return f.filter(o => Math.abs(o.f - m) < 90).length >= f.length * 0.7; },
  assault: (R, sim) => { const f = R.at.filter(o => isFoot(o.u)); return f.length >= 2 && f.filter(o => (o.u.order?.type === 'attack' && o.u.speedNow > 5) || o.u.engaged.length || o.u.assaultT > sim.time - 12).length >= f.length / 2; },
};
export const doctrineOf = (sim, side) => DOCTRINES[sim.sides[side].doctrine];
// Judged every second and a half; the bonus grows and fades slowly, so a line that wavers for a moment keeps most of it.
export function updateDoctrine(sim, side, dt) {
  const sd = sim.sides[side], D = DOCTRINES[sd.doctrine]; if (!D) return;
  if ((sd.docWait = (sd.docWait || 0) - dt) <= 0) {
    sd.docWait = 1.5; const R = roles(sim, side); if (!R) return;
    for (const o of R.at) if (isFoot(o.u) && o.u.order?.type === 'attack' && o.u.speedNow > 5) o.u.assaultT = sim.time;
    sd.docNeeds = D.needs.map(k => !!NEEDS[k](R, sim)); const all = sd.docNeeds.every(Boolean), part = sd.docNeeds.filter(Boolean).length / D.needs.length;
    sd.docGoal = all ? 1 : part >= 0.6 ? 0.35 : 0;
    for (const u of sim.units) if (u.side === side) u.doc = null;
    for (const { u, wing } of R.at) { // sum of the groups this unit belongs to
      const d = { atk: 0, def: 0, chg: 0, mor: 0, reload: 1 }, add = b => { if (b) for (const k in b) if (k === 'reload') d.reload *= b[k]; else d[k] += b[k]; }, B = D.bonus;
      add(B.all); add(wing ? B.wings : B.centre); if (isFoot(u)) add(B.foot); if (u.mount === 'horse') add(B.mounted); if (u.def.range) add(B.shoot); u.doc = d;
    }
  }
  const g = sd.docGoal || 0; sd.docPower = clamp((sd.docPower || 0) + Math.sign(g - (sd.docPower || 0)) * Math.min(Math.abs(g - (sd.docPower || 0)), dt * 0.2), 0, 1);
}
// Bonus of the doctrine for one unit: docBonus(sim, u, 'atk').
export function docBonus(sim, u, k) { return u.doc ? u.doc[k] * (sim.sides[u.side].docPower || 0) : 0; }
export function docReload(sim, u) { return u.doc ? 1 + (u.doc.reload - 1) * (sim.sides[u.side].docPower || 0) : 1; }

// Deployment that already has the shape of the doctrine: pushes the units placed by autoDeploy() forward, back and apart.
export function deployDoctrine(sim, side) {
  const key = sim.sides[side].doctrine; if (!DOCTRINES[key] || (side === 1 && sim.T.town)) return;
  const us = sim.units.filter(u => u.side === side && !u.src.rear), z = sim.deployZone(side), fwd = side === 0 ? -1 : 1, foot = us.filter(isFoot).sort((a, b) => a.x - b.x), shot = us.filter(u => isShot(u) && u.mount === 'foot').sort((a, b) => a.x - b.x), cav = us.filter(u => u.mount === 'horse' && !u.isGen).sort((a, b) => a.x - b.x), cx = (z.x0 + z.x1) / 2;
  const move = (u, dx, dy) => { u.x = clamp(u.x + dx, z.x0 + u.w / 2, z.x1 - u.w / 2); u.y = clamp(u.y + dy * fwd, z.y0 + u.d / 2, z.y1 - u.d / 2); };
  const wing = (list, out, ahead) => { const n = Math.max(1, Math.round(list.length * 0.25)); if (list.length < 4) return; for (const u of list.slice(0, n)) move(u, -out, ahead); for (const u of list.slice(-n)) move(u, out, ahead); };
  if (key === 'supit') { wing(foot, 50, 60); for (const u of cav) move(u, Math.sign(u.x - cx) * 60, 75); }
  else if (key === 'garuda') { wing(foot, 130, 10); for (const u of cav) move(u, Math.sign(u.x - cx) * 150, 15); }
  else if (key === 'tulughma') for (const u of cav) move(u, Math.sign(u.x - cx || 1) * 170, 30);
  else if (key === 'busur' || key === 'samurai') for (const u of shot) if (u.def.arc === 'high') move(u, 0, -88); // behind the shields instead of before them
  for (const u of us) { while (TR.isBlocked(sim.T, u.x, u.y) && u.y > z.y0 + 20 && u.y < z.y1 - 20) u.y -= fwd * 10; u.inTown = TR.insideTown(sim.T, u.x, u.y); sim.snapSoldiers(u); }
}
