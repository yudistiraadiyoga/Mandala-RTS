// The painted battlefield: ground, relief, water and fields as one picture in the camera's projection,
// plus the list of standing things (trees, rocks) that are drawn between the soldiers. The town adds its own.
// Nothing here changes the simulation.
import { makeRng, clamp, shade } from '../core/util.js';
import { BW, BH, elevation, riverY, inRiver, insideTown } from './terrain.js';
import { K, PAD } from './projection.js';
import { Arch, archStyle, tree, rock } from '../ui/arch25d.js';
import { paintTown, townStatics } from './townart.js';

export const GS = 2; // canvas pixels per world unit
// ground, shaded and sunlit tones, and the colour of a grass blade; [wet monsoon, dry monsoon]
const PALETTE = {
  sawah: [['#84a856', '#5f8440', '#b2c877'], ['#a3aa5c', '#7c8743', '#cbc67f']],
  dataran: [['#93ab5b', '#6c8840', '#bccb7c'], ['#aeb067', '#87894a', '#d2ca8a']],
  rawa: [['#74935c', '#507048', '#9fb679'], ['#879666', '#63764c', '#b1b782']],
  bukit: [['#91a65c', '#697f42', '#bccb80'], ['#aaa766', '#807f48', '#cfc78a']],
  hutan: [['#74944e', '#4f7038', '#a2ba6c'], ['#8b974f', '#66743a', '#b7b872']],
  gurun: [['#d9c290', '#b8986a', '#efdfb4'], ['#dcc48e', '#ba9966', '#f1e0b2']],
  stepa: [['#b3b574', '#8b8e52', '#d5d398'], ['#c5b87a', '#9c8e55', '#e2d59e']],
  gunung: [['#a19e7e', '#77755b', '#c8c4a0'], ['#aca184', '#80775e', '#d0c6a6']],
};
const hex = (c, a) => { const n = parseInt(c.slice(1), 16); return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${a})`; };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// Returns the projected ground (origin of the world at pixel (0, PAD·GS)) and a small flat copy for the minimap.
export function paintGround(T, ground) {
  const { flat, g } = paintFlat(T, GS, K), mini = canvas(220, 154); mini.getContext('2d').drawImage(flat, 0, 0, 220, 154);
  return { canvas: lift(flat, g, ground), mini };
}
// The picture before it is raised. `plain`: for the 3D ground, which brings its own light, water and grass.
export function paintFlat(T, gs, k, plain = false) {
  const flat = canvas(BW * gs, Math.round(BH * k * gs)), g = flat.getContext('2d', { willReadFrequently: !plain });
  g.setTransform(gs, 0, 0, gs * k, 0, 0);
  const rng = makeRng(T.seed + 99), [base, dark, light] = (PALETTE[T.type] || PALETTE.dataran)[T.season === 'barat' ? 0 : 1];
  const sand = T.type === 'gurun', dry = sand || T.type === 'stepa';
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.fillStyle = base; g.fillRect(0, 0, BW, BH);
  mottle(g, rng, dark, light);
  // broad brush strokes, laid the way the slope runs
  for (let i = 0; i < 1500; i++) {
    const x = rng() * BW, y = rng() * BH, l = 14 + rng() * 34, a = (rng() - 0.5) * 0.5;
    g.strokeStyle = hex(rng() < 0.5 ? light : dark, 0.05 + rng() * 0.07); g.lineWidth = 4 + rng() * 9;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.5 - 4, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  if (!plain) relief(g, T);
  if (sand) dunes(g, rng, dark, light);
  for (const m of T.marsh) T.type === 'sawah' ? paddy(g, m, rng) : pool(g, m, rng);
  if (T.river) plain ? bed(g, T, rng) : river(g, T, rng);
  for (const f of T.forests) for (const b of f) { const s = g.createRadialGradient(b.x, b.y, b.r * 0.3, b.x, b.y, b.r); s.addColorStop(0, 'rgba(38,52,20,0.4)'); s.addColorStop(1, 'rgba(38,52,20,0)'); g.fillStyle = s; g.beginPath(); g.arc(b.x, b.y, b.r, 0, 7); g.fill(); }
  if (T.town) paintTown(g, T, archStyle(T.culture, T.religion), rng);
  if (!plain) tufts(g, T, rng, dark, light, sand, dry);
  return { flat, g, tones: [base, dark, light] };
}

function mottle(g, rng, dark, light) {
  const rgb = c => { const n = parseInt(c.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }, L = rgb(light), D = rgb(dark);
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  for (const [cw, ch, amp] of [[20, 14, 0.5], [64, 45, 0.26], [260, 182, 0.12]]) {
    const c = canvas(cw, ch), q = c.getContext('2d'), img = q.createImageData(cw, ch), d = img.data;
    for (let i = 0; i < cw * ch; i++) { const v = rng() - 0.5, p = v > 0 ? L : D; d[i * 4] = p[0]; d[i * 4 + 1] = p[1]; d[i * 4 + 2] = p[2]; d[i * 4 + 3] = Math.abs(v) * 2 * amp * 255; }
    q.putImageData(img, 0, 0); g.drawImage(c, 0, 0, BW, BH);
  }
}
// Sunlit north-western slopes, dark south-eastern ones, and a faint pale rim on the crests.
function relief(g, T) {
  if (!T.hills.length) return;
  const step = 5, cw = BW / step, ch = BH / step, c = canvas(cw, ch), q = c.getContext('2d'), img = q.createImageData(cw, ch), d = img.data;
  const e = new Float32Array((cw + 2) * (ch + 2));
  for (let j = 0; j < ch + 2; j++) for (let i = 0; i < cw + 2; i++) e[j * (cw + 2) + i] = elevation(T, i * step, j * step);
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
    const k = j * (cw + 2) + i, h = e[k]; if (h < 0.02) continue;
    const l = clamp(((e[k + 1] - h) * 1.1 + (e[k + cw + 2] - h) * 0.8) * 24, -0.52, 0.46) + (h > 0.55 ? (h - 0.55) * 0.12 : 0), p = (j * cw + i) * 4;
    if (l > 0) { d[p] = 255; d[p + 1] = 244; d[p + 2] = 196; } else { d[p] = 44; d[p + 1] = 40; d[p + 2] = 30; }
    d[p + 3] = Math.abs(l) * 255;
  }
  q.putImageData(img, 0, 0); g.drawImage(c, 0, 0, BW, BH);
  // short brush strokes run down the slopes, as on old campaign maps
  const rng = makeRng(T.seed + 5), at = (x, y) => elevation(T, x, y);
  for (let i = 0; i < 5200; i++) {
    const x = rng() * BW, y = rng() * BH, h = at(x, y); if (h < 0.08) continue;
    const dx = at(x + 4, y) - h, dy = at(x, y + 4) - h, m = Math.hypot(dx, dy); if (m < 0.006) continue;
    const l = 6 + Math.min(16, m * 700), ux = -dx / m, uy = -dy / m, lit = ux + uy < 0;
    g.strokeStyle = lit ? `rgba(255,246,206,${0.1 + m * 5})` : `rgba(44,40,22,${0.1 + m * 6})`; g.lineWidth = 1.2 + rng();
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + ux * l * 0.5 + uy * 1.5, y + uy * l * 0.5 - ux * 1.5, x + ux * l, y + uy * l); g.stroke();
  }
}
function dunes(g, rng, dark, light) {
  for (let i = 0; i < 90; i++) {
    const x = rng() * BW, y = rng() * BH, w = 60 + rng() * 130, b = 8 + rng() * 10;
    g.strokeStyle = hex(dark, 0.22); g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y - b * 2, x + w, y); g.stroke();
    g.strokeStyle = hex(light, 0.4); g.lineWidth = 2; g.beginPath(); g.moveTo(x, y - 3); g.quadraticCurveTo(x + w / 2, y - b * 2 - 3, x + w, y - 3); g.stroke();
  }
}
// Flooded rice terraces: earthen bunds, sky in the water, rows of young rice.
function paddy(g, m, rng) {
  const cols = Math.max(2, Math.round(m.w / 80)), rows = Math.max(2, Math.round(m.h / 50));
  g.fillStyle = '#7b6a3c'; g.fillRect(m.x - 4, m.y - 4, m.w + 8, m.h + 8); g.fillStyle = '#93894c'; g.fillRect(m.x - 4, m.y - 4, m.w + 8, 4);
  const cw = m.w / cols, ch = m.h / rows;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = m.x + c * cw + 2, y = m.y + r * ch + 2, w = cw - 4, h = ch - 4, ripe = rng();
    g.fillStyle = ripe < 0.45 ? '#7fa9a0' : ripe < 0.8 ? '#86ab62' : '#b9b45a'; g.fillRect(x, y, w, h);
    if (ripe < 0.45) { g.fillStyle = 'rgba(232,244,240,0.35)'; g.beginPath(); g.moveTo(x, y + h * 0.7); g.lineTo(x + w * 0.6, y); g.lineTo(x + w * 0.85, y); g.lineTo(x, y + h); g.fill(); }
    g.fillStyle = 'rgba(40,46,20,0.35)'; g.fillRect(x, y, w, 2.5); g.fillRect(x, y, 2, h);
    g.strokeStyle = ripe < 0.45 ? 'rgba(66,112,52,0.75)' : ripe < 0.8 ? 'rgba(52,96,36,0.6)' : 'rgba(130,110,40,0.6)'; g.lineWidth = 1.3; g.beginPath();
    for (let yy = y + 6; yy < y + h - 1; yy += 6) for (let xx = x + 4; xx < x + w - 2; xx += 4.4) { g.moveTo(xx, yy); g.lineTo(xx + 0.8, yy - 4); } g.stroke();
  }
}
function pool(g, m, rng) {
  const cx = m.x + m.w / 2, cy = m.y + m.h / 2;
  const blob = (k, col) => { g.fillStyle = col; g.beginPath(); for (let i = 0; i <= 14; i++) { const a = i / 14 * Math.PI * 2, r = k * (0.9 + 0.12 * Math.sin(a * 3 + m.x)); const x = cx + Math.cos(a) * m.w / 2 * r, y = cy + Math.sin(a) * m.h / 2 * r; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.fill(); };
  blob(1.12, 'rgba(74,84,46,0.55)'); blob(1, '#5f7d62'); blob(0.82, '#6d9082'); blob(0.45, 'rgba(180,206,196,0.35)');
  g.lineWidth = 1.4; for (let i = 0; i < m.w * m.h / 260; i++) { const a = rng() * 6.283, r = Math.sqrt(rng()), x = cx + Math.cos(a) * r * m.w / 2, y = cy + Math.sin(a) * r * m.h / 2; g.strokeStyle = rng() < 0.5 ? '#4d6b34' : '#92a052'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rng() - 0.5) * 3, y - 7 - rng() * 6); g.stroke(); }
}
// Sand, gravel and mud of the river bed, under the water of the 3D view.
function bed(g, T, rng) {
  const p = T.river.pts, w = T.river.w; g.lineJoin = 'round';
  for (const [lw, c] of [[w * 1.75, 'rgba(120,112,70,0.45)'], [w * 1.45, '#b8a673'], [w * 1.1, '#8d8058'], [w * 0.7, '#6b6a4c']]) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); }
  for (let i = 0; i < 1500; i++) { const x = rng() * BW, y = riverY(T, x) + (rng() - 0.5) * w * 1.4; g.fillStyle = rng() < 0.5 ? 'rgba(74,70,58,0.55)' : 'rgba(178,170,146,0.55)'; g.beginPath(); g.ellipse(x, y, 1 + rng() * 2.4, 0.8 + rng() * 1.8, 0, 0, 7); g.fill(); }
}
function river(g, T, rng) {
  const p = T.river.pts, w = T.river.w, run = (off, col, lw) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y + off) : g.moveTo(x, y + off)); g.stroke(); };
  run(0, 'rgba(60,66,30,0.4)', w + 26); run(0, '#b8a673', w + 14); run(-3, '#6f7a4a', w + 5); run(2, '#3d7396', w); run(6, '#4f8cab', w * 0.7); run(9, 'rgba(150,200,214,0.35)', w * 0.28);
  g.strokeStyle = 'rgba(226,242,246,0.5)'; g.lineWidth = 1.5;
  for (let i = 0; i < 190; i++) { const x = rng() * BW, y = riverY(T, x) + (rng() - 0.5) * w * 0.75, l = 8 + rng() * 22; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - 2, x + l, y + (riverY(T, Math.min(BW, x + l)) - riverY(T, x))); g.stroke(); }
  for (const f of T.fords) { // shallows: sand under clear water, stepping stones
    const y = riverY(T, f.x), hw = f.w / 2;
    const s = g.createRadialGradient(f.x, y, hw * 0.3, f.x, y, hw * 1.05); s.addColorStop(0, 'rgba(206,188,132,0.96)'); s.addColorStop(0.75, 'rgba(196,182,130,0.85)'); s.addColorStop(1, 'rgba(196,182,130,0)');
    g.fillStyle = s; g.beginPath(); g.ellipse(f.x, y, hw * 1.05, w * 0.85, 0, 0, 7); g.fill();
    g.strokeStyle = 'rgba(120,170,190,0.55)'; g.lineWidth = 2; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(f.x - hw * 0.7, y + i * 8); g.quadraticCurveTo(f.x, y + i * 8 - 5, f.x + hw * 0.7, y + i * 8); g.stroke(); }
    for (let i = 0; i < 16; i++) { const x = f.x + (rng() - 0.5) * f.w * 0.9, yy = y + (rng() - 0.5) * w * 1.1; g.fillStyle = '#6f6a5c'; g.beginPath(); g.ellipse(x + 0.8, yy + 1, 3.4, 3, 0, 0, 7); g.fill(); g.fillStyle = '#a49d8b'; g.beginPath(); g.ellipse(x, yy, 3, 2.6, 0, 0, 7); g.fill(); }
  }
}
function tufts(g, T, rng, dark, light, sand, dry) {
  const lo = hex(shade(dark, -0.05), 0.42), hi = hex(light, 0.6), n = sand ? 2600 : 9500;
  for (const [col, from, to] of [[lo, 0, n * 0.6], [hi, n * 0.6, n]]) {
    g.strokeStyle = col; g.lineWidth = 1; g.beginPath();
    for (let i = from; i < to; i++) {
      const x = rng() * BW, y = rng() * BH; if (insideTown(T, x, y) || (T.river && Math.abs(y - riverY(T, x)) < T.river.w / 2 + 8)) continue;
      if (sand) { g.moveTo(x, y); g.lineTo(x + 1.6, y); continue; }
      const h = 2.5 + rng() * (dry ? 7 : 5), lean = (rng() - 0.5) * 3, k = rng.int(1, 3); for (let s = 0; s < k; s++) { const o = (s - (k - 1) / 2) * 1.7; g.moveTo(x + o * 0.6, y); g.lineTo(x + o * 1.4 + lean, y - h * (0.65 + 0.35 * rng())); }
    }
    g.stroke();
  }
  if (sand) return;
  const petals = dry ? ['#e8d28a', '#c98f4a'] : ['#f2ecd2', '#e6c65a', '#d98a6a'];
  for (let i = 0; i < 420; i++) { const x = rng() * BW, y = rng() * BH; if (insideTown(T, x, y) || inRiver(T, x, y)) continue; g.fillStyle = petals[i % petals.length]; g.beginPath(); g.arc(x, y, 1.1, 0, 7); g.fill(); }
}

// Raises the flat picture by the height of the ground, row by row. Behind the northern edge the land fades out.
function lift(flat, fg, ground) {
  const W = flat.width, FH = flat.height, H = Math.round((BH * K + PAD) * GS), out = canvas(W, H), g = out.getContext('2d');
  const src = new Uint32Array(fg.getImageData(0, 0, W, FH).data.buffer), img = g.createImageData(W, H), dst = new Uint32Array(img.data.buffer);
  const CX = 20, cols = W / CX + 1, a = new Float32Array(cols), v0 = PAD * GS; // source row for every 20th column
  for (let v = 0; v < H; v++) {
    const sv = (v - v0) / GS; let any = false;
    for (let c = 0; c < cols; c++) { a[c] = ground.uy(c * CX / GS, sv) * K * GS; if (a[c] >= 0) any = true; }
    if (!any) continue;
    for (let c = 0; c < cols - 1; c++) {
      const s0 = a[c], ds = (a[c + 1] - s0) / CX;
      for (let i = 0; i < CX; i++) { const s = Math.round(s0 + ds * i); if (s >= 0) dst[v * W + c * CX + i] = src[(s < FH ? s : FH - 1) * W + c * CX + i]; }
    }
  }
  g.putImageData(img, 0, 0);
  // the edges of the field sink into shade
  g.globalCompositeOperation = 'source-atop';
  const edge = (x0, y0, x1, y1, a0) => { const s = g.createLinearGradient(x0, y0, x1, y1); s.addColorStop(0, `rgba(28,26,14,${a0})`); s.addColorStop(1, 'rgba(28,26,14,0)'); g.fillStyle = s; g.fillRect(0, 0, W, H); };
  edge(0, v0, 0, v0 + 220, 0.55); edge(0, H, 0, H - 200, 0.5); edge(0, 0, 220, 0, 0.5); edge(W, 0, W - 220, 0, 0.5);
  g.globalCompositeOperation = 'source-over';
  return out;
}

// ---------- standing things, sorted among the soldiers ----------
// { x, y, key, box, draw, r, tall } — y is the line on which it stands; r: how close men make it see-through.
const TREES = { nusantara: ['palm', 'leaf'], tenggara: ['palm', 'leaf'], tiongkok: ['leaf', 'pine'], korea: ['pine', 'leaf'], jepang: ['pine', 'leaf'], india: ['leaf', 'palm'], persia: ['bush', 'leaf'], stepa: ['bush', 'pine'], portugal: ['leaf', 'pine'] };
export function buildStatics(T) {
  const rng = makeRng(T.seed + 4242), out = [], kinds = T.type === 'gurun' ? ['bush', 'palm'] : T.type === 'gunung' ? ['pine', 'pine'] : T.type === 'rawa' ? ['palm', 'leaf'] : TREES[T.culture] || TREES.tiongkok;
  const put = (kind, x, y, v) => { if (x < 8 || y < 8 || x > BW - 8 || y > BH - 8 || inRiver(T, x, y)) return; out.push({ x, y, key: `tree|${kind}|${v}`, box: [54, 56, 20, 46], draw: g => tree(new Arch(g, K), kind, v), r: 15, tall: 24 }); };
  for (const f of T.forests) for (const b of f) for (let i = 0, n = Math.max(3, Math.round(b.r * b.r / 620)); i < n; i++) {
    const a = rng() * 6.283, d = Math.sqrt(rng()) * b.r * 0.95, x = b.x + Math.cos(a) * d, y = b.y + Math.sin(a) * d, k = rng(), v = rng.int(0, 7);
    if (T.town && x > T.town.x - 40 && x < T.town.x + T.town.w + 40 && y > T.town.y - 40 && y < T.town.y + T.town.h + 40) continue;
    put(k < 0.7 ? kinds[0] : k < 0.93 ? kinds[1] : 'bush', x, y, v);
  }
  // lone trees and bushes break up the open field; they stand clear of the deployment zones' centre
  for (let i = 0; i < 46; i++) { const x = rng() * BW, y = rng() * BH, k = rng(), v = rng.int(0, 7); if (insideTown(T, x, y) || (Math.abs(x - BW / 2) < 620 && k > 0.25)) continue; put(k < 0.55 ? 'bush' : kinds[k < 0.8 ? 0 : 1], x, y, v); }
  const tone = T.type === 'gurun' ? '#b08d62' : '#8a8377';
  T.rocks.forEach((r, i) => out.push({ x: r.x, y: r.y + r.r * 0.6, key: `rock|${r.r}|${i % 3}|${tone}`, box: [r.r * 3.4, r.r * 3, r.r * 1.4, r.r * 1.9], draw: g => { g.translate(0, -r.r * 0.6 * K); rock(new Arch(g, K), r.r, i, tone); }, r: 0, tall: r.r }));
  if (T.town) out.push(...townStatics(T, archStyle(T.culture, T.religion)));
  return out.sort((a, b) => a.y - b.y);
}

