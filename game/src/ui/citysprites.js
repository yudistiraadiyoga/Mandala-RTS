// Cities on the campaign map in 2.5D: landmark, houses, walls and gate in the owner's architecture (ui/arch25d.js),
// growing with the city level (1–5) and walled by its wall level (0–3). Painted once per look and cached.
import { archStyle, Arch, house, landmark, wallX, wallY, tower, gate, tree } from './arch25d.js';
import { makeRng, shade } from '../core/util.js';

const W = 340, H = 250, OX = 160, OY = 158; // sprite units; (OX, OY) lies on the city's map point
const SC = 1.25, K = 0.62;
const cache = new Map();

export function cityStyle(culture, religion) { return `${culture}|${religion || ''}`; }

// Returns { c, w, h, gy } in sprite units; draw it with its ground line gy on the city's map point.
export function citySprite(style, level, walls, capital, color) {
  const k = `${style}|${level}|${walls}|${capital ? 1 : 0}|${color}`;
  let s = cache.get(k); if (s) return s;
  if (cache.size > 220) cache.clear();
  const c = document.createElement('canvas'); c.width = W * SC; c.height = H * SC;
  const g = c.getContext('2d'); g.scale(SC, SC); g.translate(OX, OY);
  draw(g, archStyle(...style.split('|')), level, walls, capital, color, style);
  s = { c, w: W, h: H, gx: OX, gy: OY }; cache.set(k, s); return s;
}

// how far the picture of a city of this level reaches below its map point, in sprite units
export const cityFoot = level => ((46 + level * 15) * 0.74 + 16) * K;

function draw(g, st, level, walls, capital, color, seed) {
  const A = new Arch(g, K, 1.1), rng = makeRng([...seed].reduce((t, c) => (t * 31 + c.charCodeAt(0)) | 0, 7) >>> 0), at = (x, y, s, fn) => { g.save(); g.translate(x, y * K); g.scale(s, s); fn(A); g.restore(); };
  const R = 46 + level * 15, D = R * 0.74, wh = 14 + walls * 5, wt = 9 + walls * 2;
  // trodden ground, in the shadow of its own edge
  g.fillStyle = 'rgba(24,18,10,0.3)'; g.beginPath(); g.ellipse(6, 7, R + 20, (D + 18) * K, 0, 0, 7); g.fill();
  g.fillStyle = shade(st.ground, -0.18); g.beginPath(); g.ellipse(0, 2, R + 17, (D + 16) * K, 0, 0, 7); g.fill(); g.fillStyle = st.ground; g.beginPath(); g.ellipse(0, 0, R + 15, (D + 14) * K, 0, 0, 7); g.fill();
  g.fillStyle = st.street; g.beginPath(); g.moveTo(-9, 0); g.lineTo(9, 0); g.lineTo(15, (D + 14) * K); g.lineTo(-15, (D + 14) * K); g.fill();
  if (walls) { wall(at, st, 0, -D, R * 2, wt, wh); for (const s of [-1, 1]) at(s * R, -D, 1, a => tower(a, st, 7 + walls * 1.5, wh * 1.35)); }
  // landmark at the back, houses in rows before and beside it
  const ls = 0.5 + level * 0.085, things = [{ y: -D * 0.18, fn: () => at(0, -D * 0.42, ls, a => landmark(a, st, level >= 4)) }], lw = 56 * ls + 9, hs = [];
  for (let i = 0, tries = 0; i < 1 + level * 3 && tries < 160; tries++) {
    const x = (rng() * 2 - 1) * (R - 15), y = (rng() * 2 - 1) * (D - 11), w = rng.int(20, 27), d = rng.int(15, 19);
    if (Math.abs(x) < 11 + w / 2 && y > 0) continue; if (Math.abs(x) < lw + w / 2 - 4 && y < D * 0.12) continue;
    if (!walls && (x / R) ** 2 + (y / D) ** 2 > 0.95) continue; if (hs.some(o => Math.abs(o.x - x) < 23 && Math.abs(o.y - y) < 17)) continue;
    hs.push({ x, y }); const v = i; things.push({ y: y + d / 2, fn: () => at(x, y, 1, a => house(a, st, w, d, v)) }); i++;
  }
  if (st.trees || !walls) for (let i = 0; i < 4; i++) { const s = i % 2 ? 1 : -1, y = (rng() * 1.6 - 0.8) * D, x = s * (R + 6 + rng() * 9); things.push({ y, fn: () => at(x, y, 0.85, a => tree(a, st.trees ? 'palm' : st.id === 'stepa' || st.id === 'persia' ? 'bush' : 'pine', i)) }); }
  things.sort((a, b) => a.y - b.y).forEach(t => t.fn());
  if (walls) {
    for (const s of [-1, 1]) at(s * R, 0, 1, a => wallY(a, st, D * 2, wt, wh));
    const gw = 24; for (const s of [-1, 1]) wall(at, st, s * (R + gw / 2) / 2, D, R - gw / 2, wt, wh);
    for (const s of [-1, 1]) at(s * R, D, 1, a => tower(a, st, 7 + walls * 1.5, wh * 1.35));
    at(0, D, 0.62, a => gate(a, st, gw / 0.62, wt / 0.62, wh / 0.66, false));
  }
  // the owner's pennant; a gilded one with two streamers over a capital
  const px = -R * 0.62, py = -D * 0.7 * K, ph = 62 + level * 7;
  g.strokeStyle = '#1d150e'; g.lineWidth = 3; g.beginPath(); g.moveTo(px, py); g.lineTo(px, py - ph); g.stroke();
  const flag = (y, w, h) => { g.beginPath(); g.moveTo(px, y); g.quadraticCurveTo(px + w * 0.5, y - 5, px + w, y + 3); g.lineTo(px + w * 0.78, y + h * 0.5); g.lineTo(px + w, y + h + 3); g.quadraticCurveTo(px + w * 0.5, y + h - 5, px, y + h); g.closePath(); g.fillStyle = color; g.fill(); g.strokeStyle = '#1d150e'; g.lineWidth = 1.8; g.stroke(); };
  flag(py - ph + 2, capital ? 40 : 29, capital ? 24 : 18); if (capital) { g.fillStyle = '#f0c65c'; g.strokeStyle = '#1d150e'; g.lineWidth = 1.2; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 3.6 : 8.5; g.lineTo(px + Math.cos(a) * r, py - ph - 6 + Math.sin(a) * r); } g.closePath(); g.fill(); g.stroke(); }
}
function wall(at, st, x, y, w, t, h) { at(x, y, 1, a => wallX(a, st, w, t, h)); }
