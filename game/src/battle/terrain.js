// Battlefield generation, terrain queries and path planning. Drawing lives in battle/terrainart.js.
import { makeRng } from '../core/util.js';
import { FORT_OF, LEVEL_HP, fortOf } from '../data/siege.js';

export const BW = 2000, BH = 1400;

// culture / religion: the city owner's tradition, for the look of the town; coastal: battle on a coast.
export function generateTerrain({ terrain = 'dataran', walls = 0, seed = 1, season = 'timur', culture = 'tiongkok', religion = null, coastal = false }) {
  const rng = makeRng(seed);
  const T = { type: terrain, walls, seed, season, culture: culture || 'tiongkok', religion, coastal: !!coastal, hills: [], forests: [], marsh: [], river: null, fords: [], wallSegs: [], gates: [], parts: [], town: null, rocks: [] };
  const nHills = { bukit: 6, gunung: 9, dataran: 2, sawah: 1, stepa: 3, gurun: 3, hutan: 3, rawa: 1 }[terrain] ?? 2;
  for (let i = 0; i < nHills; i++) T.hills.push({ x: rng.int(150, BW - 150), y: rng.int(250, BH - 250), r: rng.int(140, terrain === 'gunung' ? 320 : 260), h: 0.5 + rng() * 0.5 });
  const nForest = { hutan: 10, rawa: 4, bukit: 4, gunung: 3, dataran: 3, sawah: 2, stepa: 1, gurun: 0 }[terrain] ?? 2;
  for (let i = 0; i < nForest; i++) {
    const cx = rng.int(100, BW - 100), cy = rng.int(260, BH - 260); const blobs = [];
    const n = rng.int(4, 9);
    for (let k = 0; k < n; k++) blobs.push({ x: cx + rng.int(-130, 130), y: cy + rng.int(-90, 90), r: rng.int(50, 110) });
    T.forests.push(blobs);
  }
  // keep the deployment zones mostly clear
  T.forests = T.forests.map(f => f.filter(b => Math.abs(b.y - BH * 0.85) > 120 && Math.abs(b.y - BH * 0.15) > 100)).filter(f => f.length);
  if (terrain === 'sawah' || terrain === 'rawa') {
    const n = terrain === 'sawah' ? 14 : 8;
    for (let i = 0; i < n; i++) T.marsh.push({ x: rng.int(80, BW - 300), y: rng.int(300, BH - 420), w: rng.int(140, 280), h: rng.int(90, 170) });
  }
  if (terrain === 'gunung' || terrain === 'gurun') {
    for (let i = 0; i < 10; i++) T.rocks.push({ x: rng.int(100, BW - 100), y: rng.int(320, BH - 320), r: rng.int(12, 28) });
  }
  // river across the middle (not in sieges)
  const riverChance = { sawah: 0.7, rawa: 0.6, dataran: 0.45, hutan: 0.35, bukit: 0.3, stepa: 0.25, gunung: 0.2, gurun: 0.1 }[terrain] ?? 0.3;
  if (!walls && rng() < riverChance) {
    const pts = []; const baseY = BH * (0.42 + rng() * 0.16);
    for (let x = -50; x <= BW + 50; x += 100) pts.push([x, baseY + Math.sin(x / 260 + rng() * 0.6) * 70 + rng.int(-25, 25)]);
    T.river = { pts, w: 46 };
    const nF = rng.int(2, 3);
    for (let i = 0; i < nF; i++) {
      const fx = 250 + (BW - 500) * ((i + 0.5) / nF) + rng.int(-80, 80);
      T.fords.push({ x: fx, y: riverY(T, fx), w: 120 });
    }
  }
  if (walls > 0) {
    const tw = 760, th = 420, cx = BW / 2, cy = 470;
    T.town = { x: cx - tw / 2, y: cy - th / 2, w: tw, h: th, level: walls };
    const x0 = cx - tw / 2, x1 = cx + tw / 2, y0 = cy - th / 2, y1 = cy + th / 2;
    buildFort(T, walls, cx, cy, x0, y0, x1, y1);
    T.houses = [];
    for (let i = 0; i < 130; i++) {
      const hx = x0 + 40 + rng() * (tw - 80), hy = y0 + 40 + rng() * (th - 80);
      if (Math.abs(hx - cx) < 60 || Math.abs(hy - cy) < 50) continue;
      const ger = culture === 'stepa', r = rng.int(16, 24);
      T.houses.push(ger ? { x: hx, y: hy, w: r, h: r, a: 0 } : { x: hx, y: hy, w: rng.int(22, 46), h: rng.int(16, 30), a: rng() < 0.5 ? 0 : Math.PI / 2 });
    }
  }
  if (T.inner) T.houses = T.houses.filter(h => { const k = T.inner; return Math.min(Math.abs(h.x - k.x), Math.abs(h.x - k.x - k.w)) > 34 && Math.min(Math.abs(h.y - k.y), Math.abs(h.y - k.y - k.h)) > 30; });
  if (T.town) { // houses keep clear of streets, of the square before the landmark, of the walls and of each other
    const t = T.town, cx = BW / 2, cy = 470, edge = 8 + walls * 4, kept = [];
    for (const q of T.houses) {
      const turn = q.a > 0.1, w = Math.round((turn ? q.h : q.w) / 6) * 6, h = Math.round((turn ? q.w : q.h) / 6) * 6;
      if (Math.abs(q.x - cx) < w / 2 + 24 || Math.abs(q.y - cy) < h / 2 + 22 || (Math.abs(q.x - cx) < 100 + w / 2 && q.y < t.y + 126 + h / 2)) continue;
      if (q.x - w / 2 < t.x + edge || q.x + w / 2 > t.x + t.w - edge || q.y - h / 2 < t.y + edge || q.y + h / 2 > t.y + t.h - edge - 4) continue;
      if (!kept.some(o => Math.abs(o.x - q.x) < (o.w + w) / 2 + 5 && Math.abs(o.y - q.y) < (o.h + h) / 2 + 7)) kept.push({ id: kept.length, x: q.x, y: q.y, w, h });
    }
    T.houses = kept;
  }
  if (T.town) T.forests = T.forests.map(f => f.filter(b => !T.gates.some(g => Math.hypot(b.x - g.x, b.y - g.y) < b.r + 90))).filter(f => f.length); // roads to the gates are kept clear
  // cities stand on level ground (filtered afterwards, so the random sequence of older seeds is kept)
  if (T.town) T.hills = T.hills.filter(h => Math.max(Math.abs(h.x - BW / 2) - T.town.w / 2, Math.abs(h.y - 470) - T.town.h / 2) > h.r * 0.75);
  T.rain = season === 'barat' && ['sawah', 'rawa', 'hutan', 'bukit'].includes(terrain) ? rng() < 0.45 : rng() < 0.08;
  T.fog = !T.rain && rng() < 0.08;
  buildGrid(T);
  return T;
}

// The fort of the town's culture as destructible parts: { kind: wall | gate | tower, x0, y0, x1, y1, x, y, nx, ny (outward), hp, max, tier,
// down (destroyed), open (a captured gate) }. T.wallSegs holds what still stands; battle/siege.js damages the parts.
function buildFort(T, level, cx, cy, x0, y0, x1, y1) {
  const F = fortOf(T.culture), hp = LEVEL_HP[level] || 1, gw = level >= 3 ? 76 : 96; T.fort = FORT_OF[T.culture] || 'batu';
  const part = (kind, a, b, c, d, nx, ny, tier, max, extra) => T.parts.push({ id: T.parts.length, kind, x0: a, y0: b, x1: c, y1: d, x: (a + c) / 2, y: (b + d) / 2, nx, ny, tier, hp: max, max, down: false, open: false, ...extra });
  const run = (a, b, c, d, nx, ny, tier) => { const n = Math.max(1, Math.round(Math.hypot(c - a, d - b) / 95)); for (let i = 0; i < n; i++) part('wall', a + (c - a) * i / n, b + (d - b) * i / n, a + (c - a) * (i + 1) / n, b + (d - b) * (i + 1) / n, nx, ny, tier, F.wall * hp); };
  const gate = (x, y, side, nx, ny, tier) => { const h = gw / 2, v = side !== 'S'; T.gates.push({ x, y, w: gw, side, tier }); if (F.gates) part('gate', v ? x : x - h, v ? y - h : y, v ? x : x + h, v ? y + h : y, nx, ny, tier, F.gate * hp, { side, w: gw }); };
  const h = gw / 2;
  run(x0, y0, x1, y0, 0, -1, 0); run(x0, y1, cx - h, y1, 0, 1, 0); run(cx + h, y1, x1, y1, 0, 1, 0);
  run(x0, y0, x0, cy - h, -1, 0, 0); run(x0, cy + h, x0, y1, -1, 0, 0); run(x1, y0, x1, cy - h, 1, 0, 0); run(x1, cy + h, x1, y1, 1, 0, 0);
  gate(cx, y1, 'S', 0, 1, 0); gate(x0, cy, 'W', -1, 0, 0); gate(x1, cy, 'E', 1, 0, 0);
  const spots = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]; if (level >= 2) for (const k of [0.25, 0.75]) spots.push([x0 + (x1 - x0) * k, y1], [x0 + (x1 - x0) * k, y0]);
  if (F.tiers[level - 1] > 1) { // the upper terrace; its gates do not face the outer ones
    const a = x0 + 130, b = y0 + 14, c = x1 - 130, d = y1 - 150, gx = a + 130, gy = b + (d - b) * 0.62; T.inner = { x: a, y: b, w: c - a, h: d - b };
    run(a, b, c, b, 0, -1, 1); run(a, d, gx - h, d, 0, 1, 1); run(gx + h, d, c, d, 0, 1, 1); run(a, b, a, d, -1, 0, 1); run(c, b, c, gy - h, 1, 0, 1); run(c, gy + h, c, d, 1, 0, 1);
    for (const p of T.parts) if (p.tier === 0 && p.kind === 'wall' && p.ny < 0 && p.x1 > a - 40 && p.x0 < c + 40) p.double = true; // two walls stand back to back here: nobody climbs over both
    gate(gx, d, 'S', 0, 1, 1); gate(c, gy, 'E', 1, 0, 1); spots.push([a, d, 1], [c, d, 1]);
  }
  if (F.tower) for (const [x, y, t = 0] of spots) part('tower', x, y, x, y, 0, 0, t, F.tower * hp);
  if (F.moat) T.moat = { x: x0 - F.moat - 14, y: y0 - F.moat - 14, w: x1 - x0 + 2 * F.moat + 28, h: y1 - y0 + 2 * F.moat + 28, width: F.moat };
  T.terraces = T.fort === 'teras' ? [{ ...T.town, e: 0.2 }, ...(T.inner ? [{ ...T.inner, e: 0.25 }] : [])] : [];
  refreshWalls(T);
}
export function refreshWalls(T) { T.wallSegs = T.parts.filter(p => p.kind !== 'tower' && !p.down && !p.open).map(p => [p.x0, p.y0, p.x1, p.y1]); T.grid = null; }
export const inMoat = (T, x, y) => { // water around the walls, bridged at the gates and filled in where the wall has fallen
  const m = T.moat; if (!m || x < m.x || y < m.y || x > m.x + m.w || y > m.y + m.h) return false;
  if (Math.min(x - m.x, y - m.y, m.x + m.w - x, m.y + m.h - y) > m.width) return false;
  for (const g of T.gates) if (g.side === 'S' ? Math.abs(x - g.x) < 30 && y > g.y : Math.abs(y - g.y) < 30 && (g.side === 'W' ? x < g.x : x > g.x)) return false;
  for (const p of T.parts) if (p.down && p.kind === 'wall' && (p.ny ? Math.abs(x - p.x) < 40 && (y - p.y) * p.ny > 0 && Math.abs(y - p.y) < 70 : Math.abs(y - p.y) < 40 && (x - p.x) * p.nx > 0 && Math.abs(x - p.x) < 70)) return false;
  return true;
};

export function riverY(T, x) {
  const p = T.river.pts;
  for (let i = 0; i < p.length - 1; i++) if (x >= p[i][0] && x <= p[i + 1][0]) { const t = (x - p[i][0]) / (p[i + 1][0] - p[i][0]); return p[i][1] + (p[i + 1][1] - p[i][1]) * t; }
  return p[0][1];
}
export function elevation(T, x, y) {
  let e = 0;
  for (const h of T.hills) { const d2 = ((x - h.x) ** 2 + (y - h.y) ** 2) / (h.r * h.r); if (d2 < 4) e += h.h * Math.exp(-d2 * 1.6); }
  if (T.terraces) for (const t of T.terraces) e += t.e * Math.max(0, Math.min(1, 1 + Math.min(x - t.x, y - t.y, t.x + t.w - x, t.y + t.h - y) / 14)); // each terrace is a step
  return Math.min(1.2, e);
}
export function inForest(T, x, y) {
  for (const f of T.forests) for (const b of f) if ((x - b.x) ** 2 + (y - b.y) ** 2 < b.r * b.r) return true;
  return false;
}
export function inMarsh(T, x, y) {
  for (const m of T.marsh) if (x > m.x && x < m.x + m.w && y > m.y && y < m.y + m.h) return true;
  return false;
}
export function inRiver(T, x, y) {
  if (!T.river) return false;
  if (Math.abs(y - riverY(T, x)) > T.river.w / 2) return false;
  for (const f of T.fords) if (Math.abs(x - f.x) < f.w / 2) return false;
  return true;
}
export function insideTown(T, x, y) { const t = T.town; return !!t && x > t.x && x < t.x + t.w && y > t.y && y < t.y + t.h; }

export function speedMul(T, x, y, mount) {
  let m = 1;
  if (inForest(T, x, y)) m *= mount === 'horse' ? 0.6 : mount === 'ele' ? 0.8 : 0.75;
  if (inMarsh(T, x, y)) m *= mount === 'horse' ? 0.5 : 0.65;
  if (T.river && Math.abs(y - riverY(T, x)) < T.river.w / 2 + 6) m *= 0.6; // fording
  if (T.type === 'gurun') m *= 0.92;
  return m;
}

// ---- obstacles & path planning (coarse grid + A*) ----
export const CELL = 20;
export const GC = Math.ceil(BW / CELL); // cells in a row
const GR = Math.ceil(BH / CELL);
function segDist(px, py, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0; const t = Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - x0 - t * dx, py - y0 - t * dy);
}
export function buildGrid(T) {
  // 0 free, 1 blocked, 2 slow, 3 closed gate (opens for the defenders). The land itself never changes; walls and moat are laid over it anew.
  let base = T.landGrid;
  if (!base) {
    base = T.landGrid = new Uint8Array(GC * GR);
    for (let r = 0; r < GR; r++) for (let c = 0; c < GC; c++) { const x = c * CELL + CELL / 2, y = r * CELL + CELL / 2; base[r * GC + c] = inRiver(T, x, y) || T.rocks.some(k => Math.hypot(x - k.x, y - k.y) < k.r + 4) ? 1 : inForest(T, x, y) || inMarsh(T, x, y) ? 2 : 0; }
  }
  const g = base.slice(), over = (x0, y0, x1, y1, f) => { for (let r = Math.max(0, Math.floor(y0 / CELL)); r <= Math.min(GR - 1, Math.floor(y1 / CELL)); r++) for (let c = Math.max(0, Math.floor(x0 / CELL)); c <= Math.min(GC - 1, Math.floor(x1 / CELL)); c++) f(r * GC + c, c * CELL + CELL / 2, r * CELL + CELL / 2); };
  if (T.moat) { const m = T.moat; over(m.x, m.y, m.x + m.w, m.y + m.h, (i, x, y) => { if (inMoat(T, x, y)) g[i] = 1; }); }
  for (const p of T.parts) if (p.kind !== 'tower' && !p.down && !p.open) over(Math.min(p.x0, p.x1) - CELL, Math.min(p.y0, p.y1) - CELL, Math.max(p.x0, p.x1) + CELL, Math.max(p.y0, p.y1) + CELL, (i, x, y) => { if (segDist(x, y, p.x0, p.y0, p.x1, p.y1) < CELL * 0.55 && g[i] !== 1) g[i] = p.kind === 'gate' ? 3 : 1; });
  T.grid = g;
  // connected ground for those without a key to the gates
  const area = T.area = new Uint8Array(GC * GR); let n = 0;
  if (T.parts.length) for (let i = 0; i < area.length; i++) { if (area[i] || g[i] === 1 || g[i] === 3 || n >= 254) continue; n++; const st = [i]; area[i] = n; while (st.length) { const j = st.pop(), c = j % GC; for (const k of [c ? j - 1 : -1, c < GC - 1 ? j + 1 : -1, j - GC, j + GC]) if (k >= 0 && k < area.length && !area[k] && g[k] !== 1 && g[k] !== 3) { area[k] = n; st.push(k); } } }
  return g;
}
const cellOf = (x, y) => [Math.max(0, Math.min(GC - 1, Math.floor(x / CELL))), Math.max(0, Math.min(GR - 1, Math.floor(y / CELL)))];
const shut = (v, own) => v === 1 || (v === 3 && !own);
const areaAt = (T, x, y) => { if (!T.grid) buildGrid(T); let [c, r] = cellOf(x, y); if (!T.area[r * GC + c]) [c, r] = nearestFree(T, c, r); return T.area[r * GC + c]; };
// Can someone without a key to the gates walk from a to b? Always true on open fields.
export const connected = (T, ax, ay, bx, by) => !T.parts.length || areaAt(T, ax, ay) === areaAt(T, bx, by);
// own: the unit belongs to the defenders, for whom closed gates open
export function isBlocked(T, x, y, own) {
  if (!T.grid) buildGrid(T);
  if (!(x >= 0 && y >= 0 && x < BW && y < BH)) return true;
  const v = T.grid[((y / CELL) | 0) * GC + ((x / CELL) | 0)]; return v === 1 || (v === 3 && !own); // cellOf() without its array: asked several times per soldier per step
}
export function lineFree(T, x0, y0, x1, y1, own) {
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), n = Math.ceil(L / 4), startBlocked = isBlocked(T, x0, y0, own), g = T.grid || buildGrid(T);
  for (let i = 1; i <= n; i++) { // isBlocked() written out: this loop runs a million times when a whole army gets its orders
    const t = i / n, x = x0 + dx * t, y = y0 + dy * t, v = x < 0 || y < 0 || x >= BW || y >= BH ? 1 : g[((y / CELL) | 0) * GC + ((x / CELL) | 0)];
    if ((v === 1 || (v === 3 && !own)) && !(startBlocked && t * L < 30)) return false;
  }
  return true;
}
function nearestFree(T, c, r, own) {
  for (let rad = 1; rad < 20; rad++) for (let dr = -rad; dr <= rad; dr++) for (let dc = -rad; dc <= rad; dc++) {
    const cc = c + dc, rr = r + dr; if (cc < 0 || rr < 0 || cc >= GC || rr >= GR) continue;
    if (!shut(T.grid[rr * GC + cc], own)) return [cc, rr];
  }
  return [c, r];
}
// Scratch for planPath(): it never calls itself, so one set is enough and nothing is left for the garbage collector.
const heapF = new Float64Array(GC * GR * 9), heapI = new Int32Array(GC * GR * 9), gCost = new Float32Array(GC * GR), gFrom = new Int32Array(GC * GR), gDone = new Uint8Array(GC * GR);
export function planPath(T, ax, ay, bx, by, own) {
  if (!T.grid) buildGrid(T);
  bx = Math.max(5, Math.min(BW - 5, bx)); by = Math.max(5, Math.min(BH - 5, by));
  if (lineFree(T, ax, ay, bx, by, own)) return [[bx, by]];
  let [sc, sr] = cellOf(ax, ay); let [gc, gr] = cellOf(bx, by);
  if (shut(T.grid[gr * GC + gc], own)) { [gc, gr] = nearestFree(T, gc, gr, own); bx = gc * CELL + CELL / 2; by = gr * CELL + CELL / 2; }
  const gs = gCost.fill(1e9), came = gFrom.fill(-1), closed = gDone.fill(0);
  const start = sr * GC + sc; let goal = gr * GC + gc, near = start, nd = 1e9;
  gs[start] = 0;
  const F = heapF, I = heapI; let size = 1; F[0] = Math.hypot(gc - sc, gr - sr); I[0] = start; // a binary heap in two flat arrays
  const push = (f, i) => { let k = size++; while (k > 0) { const p = (k - 1) >> 1; if (F[p] <= f) break; F[k] = F[p]; I[k] = I[p]; k = p; } F[k] = f; I[k] = i; };
  const pop = () => {
    const top = I[0]; size--; if (!size) return top; const f = F[size], i = I[size]; let k = 0;
    for (;;) { const l = 2 * k + 1, r = l + 1; let m = k, best = f; if (l < size && F[l] < best) { m = l; best = F[l]; } if (r < size && F[r] < best) { m = r; best = F[r]; } if (m === k) break; F[k] = best; I[k] = I[m]; k = m; }
    F[k] = f; I[k] = i; return top;
  };
  let found = false, iter = 0;
  while (size && iter++ < 12000) {
    const i = pop(); if (closed[i]) continue; closed[i] = 1;
    if (i === goal) { found = true; break; }
    const c = i % GC, r = (i - c) / GC, h = Math.hypot(gc - c, gr - r); if (h < nd) { nd = h; near = i; }
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue; const cc = c + dc, rr = r + dr; if (cc < 0 || rr < 0 || cc >= GC || rr >= GR) continue;
      const j = rr * GC + cc; const v = T.grid[j]; if (shut(v, own) && j !== goal) continue;
      if (dr && dc && (shut(T.grid[r * GC + cc], own) || shut(T.grid[rr * GC + c], own))) continue;
      const step = (dr && dc ? 1.414 : 1) * (v === 2 ? 1.6 : 1);
      const ng = gs[i] + step; if (ng < gs[j]) { gs[j] = ng; came[j] = i; push(ng + Math.hypot(gc - cc, gr - rr), j); }
    }
  }
  if (!found) { if (near === start) return [[ax, ay]]; goal = near; bx = goal % GC * CELL + CELL / 2; by = Math.floor(goal / GC) * CELL + CELL / 2; } // no way through: as near as one can get
  const cells = []; for (let i = goal; i !== -1 && i !== start; i = came[i]) cells.push(i);
  cells.reverse();
  const pts = cells.map(i => [(i % GC) * CELL + CELL / 2, Math.floor(i / GC) * CELL + CELL / 2]);
  pts[pts.length - 1] = [bx, by];
  // string pulling
  const out = []; let cx = ax, cy = ay, k = 0;
  while (k < pts.length) {
    let far = k;
    for (let m = pts.length - 1; m > k; m--) if (lineFree(T, cx, cy, pts[m][0], pts[m][1], own)) { far = m; break; }
    out.push(pts[far]); [cx, cy] = pts[far]; k = far + 1;
  }
  return out;
}
