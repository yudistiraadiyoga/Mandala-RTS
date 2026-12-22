// Battlefield generation, terrain queries and pre-rendering.
import { makeRng, clamp } from '../core/util.js';

export const BW = 2000, BH = 1400;

const PALETTE = {
  sawah: { ground: '#8fae5a', dark: '#6f8f42' },
  dataran: { ground: '#a5b263', dark: '#869448' },
  rawa: { ground: '#7e9a62', dark: '#5f7d4c' },
  bukit: { ground: '#9eaa62', dark: '#7d8a4a' },
  hutan: { ground: '#7c9a52', dark: '#5c7a3c' },
  gurun: { ground: '#d6c08a', dark: '#bca36a' },
  stepa: { ground: '#bcb877', dark: '#a09c5c' },
  gunung: { ground: '#a39c7c', dark: '#857d60' },
};

export function generateTerrain({ terrain = 'dataran', walls = 0, seed = 1, season = 'timur' }) {
  const rng = makeRng(seed);
  const T = { type: terrain, walls, seed, season, hills: [], forests: [], marsh: [], river: null, fords: [], wallSegs: [], gates: [], town: null, rocks: [] };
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
    const gw = walls >= 3 ? 76 : 96;
    const x0 = cx - tw / 2, x1 = cx + tw / 2, y0 = cy - th / 2, y1 = cy + th / 2;
    T.gates = [{ x: cx, y: y1, w: gw, side: 'S' }, { x: x0, y: cy, w: gw, side: 'W' }, { x: x1, y: cy, w: gw, side: 'E' }];
    // wall segments with gaps at gates
    T.wallSegs = [
      [x0, y0, x1, y0], // north
      [x0, y1, cx - gw / 2, y1], [cx + gw / 2, y1, x1, y1], // south with gate
      [x0, y0, x0, cy - gw / 2], [x0, cy + gw / 2, x0, y1], // west
      [x1, y0, x1, cy - gw / 2], [x1, cy + gw / 2, x1, y1], // east
    ];
    T.houses = [];
    for (let i = 0; i < 60; i++) {
      const hx = x0 + 40 + rng() * (tw - 80), hy = y0 + 40 + rng() * (th - 80);
      if (Math.abs(hx - cx) < 60 || Math.abs(hy - cy) < 50) continue;
      T.houses.push({ x: hx, y: hy, w: rng.int(22, 46), h: rng.int(16, 30), a: rng() < 0.5 ? 0 : Math.PI / 2 });
    }
  }
  T.rain = season === 'barat' && ['sawah', 'rawa', 'hutan', 'bukit'].includes(terrain) ? rng() < 0.45 : rng() < 0.08;
  T.fog = !T.rain && rng() < 0.08;
  buildGrid(T);
  return T;
}

export function riverY(T, x) {
  const p = T.river.pts;
  for (let i = 0; i < p.length - 1; i++) if (x >= p[i][0] && x <= p[i + 1][0]) { const t = (x - p[i][0]) / (p[i + 1][0] - p[i][0]); return p[i][1] + (p[i + 1][1] - p[i][1]) * t; }
  return p[0][1];
}
export function elevation(T, x, y) {
  let e = 0;
  for (const h of T.hills) { const d2 = ((x - h.x) ** 2 + (y - h.y) ** 2) / (h.r * h.r); if (d2 < 4) e += h.h * Math.exp(-d2 * 1.6); }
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
const GC = Math.ceil(BW / CELL), GR = Math.ceil(BH / CELL);
function segDist(px, py, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0; const t = Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - x0 - t * dx, py - y0 - t * dy);
}
export function buildGrid(T) {
  const g = new Uint8Array(GC * GR); // 0 free, 1 blocked, 2 slow
  for (let r = 0; r < GR; r++) for (let c = 0; c < GC; c++) {
    const x = c * CELL + CELL / 2, y = r * CELL + CELL / 2;
    let v = 0;
    if (inRiver(T, x, y)) v = 1;
    for (const w of T.wallSegs) if (segDist(x, y, w[0], w[1], w[2], w[3]) < CELL * 0.55) v = 1;
    for (const k of T.rocks) if (Math.hypot(x - k.x, y - k.y) < k.r + 4) v = 1;
    if (!v && (inForest(T, x, y) || inMarsh(T, x, y))) v = 2;
    g[r * GC + c] = v;
  }
  T.grid = g;
  return g;
}
const cellOf = (x, y) => [Math.max(0, Math.min(GC - 1, Math.floor(x / CELL))), Math.max(0, Math.min(GR - 1, Math.floor(y / CELL)))];
export function isBlocked(T, x, y) {
  if (!T.grid) buildGrid(T);
  if (x < 0 || y < 0 || x >= BW || y >= BH) return true;
  const [c, r] = cellOf(x, y); return T.grid[r * GC + c] === 1;
}
export function lineFree(T, x0, y0, x1, y1) {
  const L = Math.hypot(x1 - x0, y1 - y0); const n = Math.ceil(L / 4);
  const startBlocked = isBlocked(T, x0, y0);
  for (let i = 1; i <= n; i++) {
    const t = i / n; const b = isBlocked(T, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
    if (b && !(startBlocked && t * L < 30)) return false;
  }
  return true;
}
export function blockedSegment(T, ax, ay, bx, by) { return lineFree(T, ax, ay, bx, by) ? null : 'blocked'; }
function nearestFree(T, c, r) {
  for (let rad = 1; rad < 20; rad++) for (let dr = -rad; dr <= rad; dr++) for (let dc = -rad; dc <= rad; dc++) {
    const cc = c + dc, rr = r + dr; if (cc < 0 || rr < 0 || cc >= GC || rr >= GR) continue;
    if (T.grid[rr * GC + cc] !== 1) return [cc, rr];
  }
  return [c, r];
}
export function planPath(T, ax, ay, bx, by) {
  if (!T.grid) buildGrid(T);
  bx = Math.max(5, Math.min(BW - 5, bx)); by = Math.max(5, Math.min(BH - 5, by));
  if (lineFree(T, ax, ay, bx, by)) return [[bx, by]];
  let [sc, sr] = cellOf(ax, ay); let [gc, gr] = cellOf(bx, by);
  if (T.grid[gr * GC + gc] === 1) { [gc, gr] = nearestFree(T, gc, gr); bx = gc * CELL + CELL / 2; by = gr * CELL + CELL / 2; }
  const N = GC * GR; const gs = new Float32Array(N).fill(1e9); const came = new Int32Array(N).fill(-1); const closed = new Uint8Array(N);
  const start = sr * GC + sc, goal = gr * GC + gc;
  gs[start] = 0;
  const heap = [[Math.hypot(gc - sc, gr - sr), start]];
  const push = (f, i) => { heap.push([f, i]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0]; const last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
  let found = false, iter = 0;
  while (heap.length && iter++ < 12000) {
    const [, i] = pop(); if (closed[i]) continue; closed[i] = 1;
    if (i === goal) { found = true; break; }
    const c = i % GC, r = (i - c) / GC;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue; const cc = c + dc, rr = r + dr; if (cc < 0 || rr < 0 || cc >= GC || rr >= GR) continue;
      const j = rr * GC + cc; const v = T.grid[j]; if (v === 1 && j !== goal) continue;
      if (dr && dc && (T.grid[r * GC + cc] === 1 || T.grid[rr * GC + c] === 1)) continue;
      const step = (dr && dc ? 1.414 : 1) * (v === 2 ? 1.6 : 1);
      const ng = gs[i] + step; if (ng < gs[j]) { gs[j] = ng; came[j] = i; push(ng + Math.hypot(gc - cc, gr - rr), j); }
    }
  }
  if (!found) return [[bx, by]];
  const cells = []; for (let i = goal; i !== -1 && i !== start; i = came[i]) cells.push(i);
  cells.reverse();
  const pts = cells.map(i => [(i % GC) * CELL + CELL / 2, Math.floor(i / GC) * CELL + CELL / 2]);
  pts[pts.length - 1] = [bx, by];
  // string pulling
  const out = []; let cx = ax, cy = ay, k = 0;
  while (k < pts.length) {
    let far = k;
    for (let m = pts.length - 1; m > k; m--) if (lineFree(T, cx, cy, pts[m][0], pts[m][1])) { far = m; break; }
    out.push(pts[far]); [cx, cy] = pts[far]; k = far + 1;
  }
  return out;
}

// ---- rendering ----
export function renderTerrain(T, canvas) {
  const ctx = canvas.getContext('2d');
  const pal = PALETTE[T.type] || PALETTE.dataran;
  const rng = makeRng(T.seed + 99);
  ctx.fillStyle = pal.ground; ctx.fillRect(0, 0, BW, BH);
  // soft cloudy variation from upscaled noise (no hard blobs)
  const noise = (cw, ch, amp, light, dark) => {
    const c = document.createElement('canvas'); c.width = cw; c.height = ch;
    const g = c.getContext('2d'); const img = g.createImageData(cw, ch);
    for (let i = 0; i < cw * ch; i++) {
      const v = rng() - 0.5, col = v > 0 ? light : dark;
      img.data[i * 4] = col[0]; img.data[i * 4 + 1] = col[1]; img.data[i * 4 + 2] = col[2]; img.data[i * 4 + 3] = Math.abs(v) * 2 * amp * 255;
    }
    g.putImageData(img, 0, 0); return c;
  };
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  const dry = T.type === 'gurun' || T.type === 'stepa';
  ctx.drawImage(noise(26, 18, 0.16, [255, 245, 200], [40, 50, 20]), 0, 0, BW, BH);
  ctx.drawImage(noise(110, 77, 0.09, [255, 250, 210], [30, 45, 15]), 0, 0, BW, BH);
  ctx.drawImage(noise(420, 294, 0.06, [255, 255, 220], [20, 30, 10]), 0, 0, BW, BH);
  // grass tufts or sand speckles
  ctx.lineCap = 'round';
  for (let i = 0; i < 9000; i++) {
    const x = rng() * BW, y = rng() * BH;
    if (dry && T.type === 'gurun') { ctx.fillStyle = rng() < 0.5 ? 'rgba(120,90,50,0.16)' : 'rgba(255,245,210,0.18)'; ctx.fillRect(x, y, 1.6, 1.6); continue; }
    const a = -Math.PI / 2 + (rng() - 0.5) * 0.9, l = 2 + rng() * 3;
    ctx.strokeStyle = rng() < 0.62 ? (dry ? 'rgba(110,95,40,0.22)' : 'rgba(35,60,18,0.22)') : (dry ? 'rgba(250,235,170,0.2)' : 'rgba(230,240,170,0.18)');
    ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
  }
  // hills: smooth light/shadow from a coarse slope map
  {
    const step = 10, cw = Math.ceil(BW / step), ch = Math.ceil(BH / step);
    const c = document.createElement('canvas'); c.width = cw; c.height = ch;
    const g = c.getContext('2d'); const img = g.createImageData(cw, ch);
    for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
      const x = i * step, y = j * step;
      const e = elevation(T, x, y); if (e < 0.03) continue;
      const dx = elevation(T, x + step, y) - e, dy = elevation(T, x, y + step) - e;
      const light = clamp(-(dx + dy) * 9, -0.28, 0.28), k = (j * cw + i) * 4;
      if (light > 0) { img.data[k] = 255; img.data[k + 1] = 248; img.data[k + 2] = 210; } else { img.data[k] = 40; img.data[k + 1] = 34; img.data[k + 2] = 10; }
      img.data[k + 3] = Math.abs(light) * 255;
    }
    g.putImageData(img, 0, 0);
    ctx.drawImage(c, 0, 0, BW, BH);
  }
  // contour lines
  ctx.strokeStyle = 'rgba(70,55,20,0.22)'; ctx.lineWidth = 1;
  for (let y = 0; y < BH; y += 6) for (let x = 0; x < BW; x += 6) {
    const e = elevation(T, x, y);
    for (const lv of [0.25, 0.5, 0.75, 1.0]) if (Math.abs(e - lv) < 0.012) { ctx.fillStyle = 'rgba(70,55,20,0.28)'; ctx.fillRect(x, y, 2, 2); }
  }
  // marsh / paddy fields
  for (const m of T.marsh) {
    ctx.fillStyle = T.type === 'sawah' ? 'rgba(120,170,150,0.55)' : 'rgba(90,120,100,0.55)';
    ctx.fillRect(m.x, m.y, m.w, m.h);
    ctx.strokeStyle = 'rgba(70,90,40,0.7)'; ctx.lineWidth = 2; ctx.strokeRect(m.x, m.y, m.w, m.h);
    ctx.strokeStyle = 'rgba(160,200,120,0.5)'; ctx.lineWidth = 1;
    for (let yy = m.y + 8; yy < m.y + m.h; yy += 9) { ctx.beginPath(); ctx.moveTo(m.x + 3, yy); ctx.lineTo(m.x + m.w - 3, yy); ctx.stroke(); }
  }
  // river
  if (T.river) {
    const p = T.river.pts;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = '#6b8a64'; ctx.lineWidth = T.river.w + 14; ctx.beginPath(); p.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
    ctx.strokeStyle = '#4f86a8'; ctx.lineWidth = T.river.w; ctx.beginPath(); p.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
    ctx.strokeStyle = 'rgba(200,230,255,0.25)'; ctx.lineWidth = 2;
    for (let k = -1; k <= 1; k += 2) { ctx.beginPath(); p.forEach(([x, y], i) => i ? ctx.lineTo(x, y + k * 9) : ctx.moveTo(x, y + k * 9)); ctx.stroke(); }
    for (const f of T.fords) {
      const fy = riverY(T, f.x);
      ctx.fillStyle = 'rgba(190,175,120,0.75)';
      ctx.beginPath(); ctx.ellipse(f.x, fy, f.w / 2, T.river.w / 2 + 6, 0, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(120,160,190,0.35)';
      ctx.beginPath(); ctx.ellipse(f.x, fy, f.w / 2 - 12, T.river.w / 2 - 6, 0, 0, 7); ctx.fill();
    }
  }
  // rocks
  for (const r of T.rocks) { ctx.fillStyle = '#7d766a'; ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.arc(r.x - r.r * 0.3, r.y - r.r * 0.3, r.r * 0.5, 0, 7); ctx.fill(); }
  // forests
  for (const f of T.forests) {
    for (const b of f) { ctx.fillStyle = 'rgba(40,70,30,0.22)'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.fill(); }
    for (const b of f) {
      const n = Math.floor(b.r * b.r / 260);
      for (let i = 0; i < n; i++) {
        const a = rng() * 6.283, rr = Math.sqrt(rng()) * b.r * 0.95;
        const x = b.x + Math.cos(a) * rr, y = b.y + Math.sin(a) * rr, s = 7 + rng() * 8;
        ctx.fillStyle = 'rgba(20,35,15,0.35)'; ctx.beginPath(); ctx.arc(x + 3, y + 3, s, 0, 7); ctx.fill();
        ctx.fillStyle = rng() < 0.5 ? '#3f6a32' : '#4e7a3a'; ctx.beginPath(); ctx.arc(x, y, s, 0, 7); ctx.fill();
        ctx.fillStyle = 'rgba(160,200,110,0.25)'; ctx.beginPath(); ctx.arc(x - s * 0.3, y - s * 0.3, s * 0.45, 0, 7); ctx.fill();
      }
    }
  }
  // town
  if (T.town) {
    const t = T.town;
    ctx.fillStyle = 'rgba(160,140,100,0.55)'; ctx.fillRect(t.x, t.y, t.w, t.h);
    ctx.strokeStyle = 'rgba(120,100,70,0.5)'; ctx.lineWidth = 16;
    ctx.beginPath(); ctx.moveTo(t.x + t.w / 2, t.y); ctx.lineTo(t.x + t.w / 2, t.y + t.h); ctx.moveTo(t.x, t.y + t.h / 2); ctx.lineTo(t.x + t.w, t.y + t.h / 2); ctx.stroke();
    for (const h of T.houses) {
      ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(h.a);
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(-h.w / 2 + 3, -h.h / 2 + 3, h.w, h.h);
      ctx.fillStyle = '#8b5a3c'; ctx.fillRect(-h.w / 2, -h.h / 2, h.w, h.h);
      ctx.fillStyle = '#a86e48'; ctx.fillRect(-h.w / 2, -h.h / 2, h.w, h.h / 2);
      ctx.restore();
    }
    // central keep
    ctx.fillStyle = '#9b8c72'; ctx.fillRect(t.x + t.w / 2 - 50, t.y + 30, 100, 70);
    ctx.fillStyle = '#7a3b2b'; ctx.fillRect(t.x + t.w / 2 - 56, t.y + 26, 112, 22);
    const wallW = 8 + t.level * 4;
    ctx.lineCap = 'square';
    for (const w of T.wallSegs) {
      ctx.strokeStyle = '#4e463a'; ctx.lineWidth = wallW + 4; ctx.beginPath(); ctx.moveTo(w[0], w[1]); ctx.lineTo(w[2], w[3]); ctx.stroke();
      ctx.strokeStyle = t.level === 1 ? '#8a6a42' : '#b3a688'; ctx.lineWidth = wallW; ctx.beginPath(); ctx.moveTo(w[0], w[1]); ctx.lineTo(w[2], w[3]); ctx.stroke();
    }
    // towers
    if (t.level >= 2) {
      const tw = [[t.x, t.y], [t.x + t.w, t.y], [t.x, t.y + t.h], [t.x + t.w, t.y + t.h]];
      for (const g of T.gates) { const off = g.w / 2 + 12; if (g.side === 'S') tw.push([g.x - off, g.y], [g.x + off, g.y]); else tw.push([g.x, g.y - off], [g.x, g.y + off]); }
      for (const [x, y] of tw) { ctx.fillStyle = '#4e463a'; ctx.fillRect(x - 14, y - 14, 28, 28); ctx.fillStyle = '#c2b596'; ctx.fillRect(x - 11, y - 11, 22, 22); }
    }
  }
  // map edge vignette
  const g = ctx.createRadialGradient(BW / 2, BH / 2, BH * 0.45, BW / 2, BH / 2, BW * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(30,20,5,0.35)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, BW, BH);
}
