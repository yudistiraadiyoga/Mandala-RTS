// Pre-rendered political map art for the menu and faction screens.
import { MAP } from '../data/map.js';
import { WORLD_W, WORLD_H } from '../core/world.js';
import { FACTIONS } from '../data/factions.js';
import { rgba, shade, makeRng } from '../core/util.js';

const cache = {};
function ringsPath(poly, target = new Path2D()) {
  for (const part of poly) for (const ring of part) { target.moveTo(ring[0], ring[1]); for (let i = 2; i < ring.length; i += 2) target.lineTo(ring[i], ring[i + 1]); target.closePath(); }
  return target;
}
function paths() {
  if (cache.paths) return cache.paths;
  const land = new Path2D(); ringsPath(MAP.land, land);
  const prov = {}; for (const p of MAP.provinces) prov[p.id] = ringsPath(p.poly);
  return (cache.paths = { land, prov });
}

// Political map at the starting date. focus: faction id to highlight (others dimmed).
export function politicalMap(scale = 0.5, focus = null) {
  const key = `${scale}:${focus}`;
  if (cache[key]) return cache[key];
  const { land, prov } = paths();
  const c = document.createElement('canvas'); c.width = Math.ceil(WORLD_W * scale); c.height = Math.ceil(WORLD_H * scale);
  const g = c.getContext('2d');
  const sea = g.createLinearGradient(0, 0, 0, c.height); sea.addColorStop(0, '#203a54'); sea.addColorStop(1, '#16293f');
  g.fillStyle = sea; g.fillRect(0, 0, c.width, c.height);
  const rng = makeRng(7);
  g.strokeStyle = 'rgba(190,215,230,0.06)'; g.lineWidth = 1;
  for (let i = 0; i < 900; i++) { const x = rng() * c.width, y = rng() * c.height, w = 6 + rng() * 14; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y - 3, x + w, y); g.stroke(); }
  g.scale(scale, scale);
  g.lineJoin = 'round';
  g.strokeStyle = 'rgba(150,195,205,0.18)'; g.lineWidth = 22; g.stroke(land);
  g.fillStyle = '#d8c79f'; g.fill(land, 'evenodd');
  for (const p of MAP.provinces) {
    if (p.wild) { g.fillStyle = 'rgba(120,108,84,0.45)'; g.fill(prov[p.id], 'evenodd'); continue; }
    const col = FACTIONS[p.owner]?.color || '#888888';
    const on = !focus || p.owner === focus;
    g.fillStyle = on ? rgba(col, focus ? 0.85 : 0.6) : 'rgba(60,62,72,0.32)';
    g.fill(prov[p.id], 'evenodd');
  }
  g.lineWidth = 2.4;
  for (const p of MAP.provinces) {
    if (p.wild) continue;
    const on = !focus || p.owner === focus;
    g.strokeStyle = on ? shade(FACTIONS[p.owner]?.color || '#666666', -0.45) : 'rgba(40,40,46,0.35)';
    g.stroke(prov[p.id]);
  }
  g.strokeStyle = 'rgba(20,24,36,0.35)'; g.lineWidth = 0.8;
  for (const p of MAP.provinces) g.stroke(prov[p.id]);
  if (focus) {
    g.save(); g.shadowColor = '#f1d595'; g.shadowBlur = 18; g.strokeStyle = 'rgba(241,213,149,0.85)'; g.lineWidth = 3;
    for (const p of MAP.provinces) if (p.owner === focus) g.stroke(prov[p.id]);
    g.restore();
  }
  for (const p of MAP.provinces) {
    if (!p.capital) continue;
    const on = !focus || p.owner === focus;
    g.fillStyle = 'rgba(14,20,38,0.85)'; g.beginPath(); g.arc(p.ax, p.ay, 9, 0, 7); g.fill();
    g.fillStyle = on ? '#f1d595' : '#8a8577'; g.beginPath(); g.arc(p.ax, p.ay, 6, 0, 7); g.fill();
  }
  cache[key] = c;
  return c;
}

// Bounding box of a faction's starting provinces (world units).
export function factionBounds(fid) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const p of MAP.provinces) if (p.owner === fid) { x0 = Math.min(x0, p.ax); y0 = Math.min(y0, p.ay); x1 = Math.max(x1, p.ax); y1 = Math.max(y1, p.ay); }
  if (x0 > x1) return { x: WORLD_W / 2, y: WORLD_H / 2, w: WORLD_W, h: WORLD_H };
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
}
export function capitalName(fid) { return MAP.provinces.find(p => p.owner === fid && p.capital)?.name || ''; }
export function provinceCount(fid) { return MAP.provinces.filter(p => p.owner === fid).length; }

// The mandala ornament: concentric rings, lotus petals and a square of four gates.
export function mandalaSVG() {
  const petals = (n, r0, r1, w) => Array.from({ length: n }, (_, i) => {
    const a = i / n * 360;
    return `<path d="M100 ${100 - r0} C ${100 + w} ${100 - (r0 + r1) / 2}, ${100 + w * 0.6} ${100 - r1}, 100 ${100 - r1} C ${100 - w * 0.6} ${100 - r1}, ${100 - w} ${100 - (r0 + r1) / 2}, 100 ${100 - r0} Z" transform="rotate(${a} 100 100)"/>`;
  }).join('');
  const gate = 'M62 62 H86 V56 H114 V62 H138 V86 H144 V114 H138 V138 H114 V144 H86 V138 H62 V114 H56 V86 H62 Z';
  return `<svg viewBox="0 0 200 200" fill="none" stroke="currentColor" stroke-width=".7" aria-hidden="true">
    <circle cx="100" cy="100" r="98"/><circle cx="100" cy="100" r="94" stroke-dasharray="1.5 3"/><circle cx="100" cy="100" r="88"/>
    ${petals(32, 70, 88, 6)}<circle cx="100" cy="100" r="70"/>${petals(16, 50, 68, 9)}
    <path d="${gate}"/><path d="${gate}" transform="rotate(45 100 100) scale(.92) translate(8.7 8.7)" opacity=".6"/>
    <circle cx="100" cy="100" r="36"/>${petals(8, 12, 34, 8)}<circle cx="100" cy="100" r="9"/>
  </svg>`;
}
