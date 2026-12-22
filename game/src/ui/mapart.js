// Relief of the campaign map: hills, ridges, woods, paddies and dunes standing on the tilted map,
// by the terrain of each province. Placed once with a fixed seed, painted once per symbol.
import { MAP } from '../data/map.js';
import { PROV } from '../core/world.js';
import { FACTIONS } from '../data/factions.js';
import { makeRng, pointInPoly } from '../core/util.js';
import { Arch, tree } from './arch25d.js';

// [symbol, share]; the density is per terrain (symbols per 10,000 square map units)
const KINDS = { gunung: [['peak', 0.62], ['hill', 0.2], ['pines', 0.18]], bukit: [['hill', 0.6], ['grove', 0.4]], hutan: [['grove', 0.8], ['hill', 0.2]], rawa: [['reeds', 0.6], ['palms', 0.4]], sawah: [['paddy', 0.62], ['palms', 0.38]], dataran: [['field', 0.55], ['grove', 0.45]], stepa: [['grass', 0.75], ['hill', 0.25]], gurun: [['dune', 0.85], ['peak', 0.15]] };
const DENSITY = { gunung: 4.2, bukit: 3.4, hutan: 5.5, rawa: 3.6, sawah: 3.6, dataran: 2.4, stepa: 2.6, gurun: 2.8 };
const BOX = { peak: [64, 54, 28, 44], hill: [56, 34, 25, 25], default: [48, 42, 21, 32] };
export const reliefBox = k => BOX[k] || BOX.default;
const COOL = new Set(['tiongkok', 'korea', 'jepang', 'stepa']);
let list = null; const cache = new Map();

export function relief() {
  if (list) return list; list = [];
  const rng = makeRng(1405);
  for (const p of MAP.provinces) {
    const P = PROV[p.id], terr = p.wild ? P.terrain || 'gunung' : P.terrain, kinds = KINDS[terr] || KINDS.dataran, xs = [], ys = [];
    for (const part of p.poly) for (const r of part) for (let i = 0; i < r.length; i += 2) { xs.push(r[i]); ys.push(r[i + 1]); }
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), n = Math.min(60, Math.round((P.area || (x1 - x0) * (y1 - y0) * 0.5) / 10000 * (DENSITY[terr] || 4) * 4)), mine = [];
    for (let t = 0; t < n * 7 && mine.length < n; t++) {
      const x = x0 + rng() * (x1 - x0), y = y0 + rng() * (y1 - y0); if (!pointInPoly(x, y, p.poly) || !pointInPoly(x - 11, y, p.poly) || !pointInPoly(x + 11, y, p.poly)) continue;
      if (Math.abs(x - P.ax) < 40 && y > P.ay - 24 && y < P.ay + 34) continue; if (mine.some(o => Math.abs(o.x - x) < 17 && Math.abs(o.y - y) < 12)) continue;
      let k = rng(), kind = kinds[0][0]; for (const [q, share] of kinds) { if (k < share) { kind = q; break; } k -= share; }
      if (kind === 'palms' && COOL.has(FACTIONS[P.owner]?.culture)) kind = 'grove'; // no palms in China, Korea, Japan and the north
      mine.push({ x, y, kind, v: rng.int(0, 2), s: 0.42 + rng() * 0.16 });
    }
    list.push(...mine);
  }
  return list.sort((a, b) => a.y - b.y);
}

export function reliefSprite(kind, v) {
  const key = kind + v; let c = cache.get(key); if (c) return c;
  const [w, h, ox, oy] = reliefBox(kind), SC = 2.5; c = document.createElement('canvas'); c.width = w * SC; c.height = h * SC;
  const g = c.getContext('2d'); g.scale(SC, SC); g.translate(ox, oy); g.lineJoin = g.lineCap = 'round'; paint(g, kind, v); cache.set(key, c); return c;
}
function paint(g, kind, v) {
  const at = (x, y, s, f) => { g.save(); g.translate(x, y); g.scale(s, s); f(new Arch(g)); g.restore(); };
  const mound = (x, w, h, lit, dark, ink) => { // a rounded or pointed rise with its south-eastern face in shade
    g.fillStyle = 'rgba(24,20,10,0.22)'; g.beginPath(); g.moveTo(x - w * 0.2, 2); g.lineTo(x + w * 0.62 + h * 0.4, 5); g.lineTo(x + w / 2, -1); g.fill();
    g.beginPath(); g.moveTo(x - w / 2, 0); g.quadraticCurveTo(x - w * 0.24, -h * 0.5, x, -h); g.quadraticCurveTo(x + w * 0.2, -h * 0.55, x + w / 2, 0); g.quadraticCurveTo(x, 4, x - w / 2, 0); g.fillStyle = lit; g.fill(); g.strokeStyle = ink; g.lineWidth = 1; g.stroke();
    g.beginPath(); g.moveTo(x, -h); g.quadraticCurveTo(x + w * 0.2, -h * 0.55, x + w / 2, 0); g.quadraticCurveTo(x + w * 0.2, 3, x + w * 0.06, 2); g.lineTo(x + w * 0.1, -h * 0.35); g.lineTo(x - w * 0.02, -h * 0.55); g.closePath(); g.fillStyle = dark; g.fill();
  };
  const ink = 'rgba(48,36,22,0.7)';
  switch (kind) {
    case 'peak': mound(-13, 28, 22 + v * 3, '#b5a98a', '#7e725a', ink); mound(8, 38, 34 - v * 3, '#c2b697', '#83775e', ink); { const h = 34 - v * 3; g.fillStyle = '#f6f2e6'; g.beginPath(); g.moveTo(8, -h); g.lineTo(3.2, -h * 0.72); g.lineTo(6, -h * 0.76); g.lineTo(8, -h * 0.66); g.lineTo(10, -h * 0.75); g.lineTo(12.4, -h * 0.7); g.closePath(); g.fill(); } break;
    case 'hill': mound(-9, 28, 13 + v * 2, '#a8ab6e', '#767a48', ink); mound(8, 32, 17 - v, '#b3b578', '#7f834e', ink); break;
    case 'pines': for (const [x, y] of [[-10, -6], [2, -8], [-5, 0], [8, -1]]) at(x, y, 0.62, a => tree(a, 'pine', v)); break;
    case 'grove': for (const [x, y] of [[-10, -7], [3, -8], [-4, 0], [9, -1]]) at(x, y, 0.62, a => tree(a, 'leaf', v + (x > 0 ? 1 : 0))); break;
    case 'palms': for (const [x, y] of [[-8, -5], [6, -3], [-1, 1]]) at(x, y, 0.72, a => tree(a, 'palm', v)); break;
    case 'reeds': g.fillStyle = 'rgba(70,120,120,0.5)'; g.beginPath(); g.ellipse(0, 0, 18, 6, 0, 0, 7); g.fill(); g.lineWidth = 1.2; for (let i = 0; i < 13; i++) { const x = -14 + i * 2.3, y = ((i * 7 + v) % 5) - 2; g.strokeStyle = i % 2 ? '#51703a' : '#7f8f4a'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (i % 3) - 1, y - 8 - (i % 4)); g.stroke(); } break;
    case 'paddy': for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { const x = -17 + c * 11 + r * 1.5, y = -10 + r * 5; g.fillStyle = '#6f6234'; g.beginPath(); g.ellipse(x + 5, y + 2.6, 6.2, 2.9, 0, 0, 7); g.fill(); g.fillStyle = (r + c + v) % 3 ? ((r + c) % 2 ? '#86ab62' : '#a9b45c') : '#7fb0aa'; g.beginPath(); g.ellipse(x + 5, y + 2, 5.6, 2.4, 0, 0, 7); g.fill(); } break;
    case 'field': for (let i = 0; i < 3; i++) { g.fillStyle = ['#c9b45e', '#a5ad5a', '#d4c070'][(i + v) % 3]; g.beginPath(); g.moveTo(-16 + i * 11, -7); g.lineTo(-6 + i * 11, -7); g.lineTo(-4 + i * 11, 1); g.lineTo(-16 + i * 11, 1); g.closePath(); g.fill(); g.strokeStyle = 'rgba(90,70,30,0.5)'; g.lineWidth = 0.7; g.stroke(); g.beginPath(); for (let k = 1; k < 4; k++) { g.moveTo(-16 + i * 11, -7 + k * 2); g.lineTo(-5 + i * 11, -7 + k * 2); } g.stroke(); } break;
    case 'grass': g.lineWidth = 1.2; for (let i = 0; i < 12; i++) { const x = -15 + (i * 7 + v * 5) % 31, y = -((i * 5) % 9); g.strokeStyle = i % 2 ? '#8c8a48' : '#bfb468'; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 1.5, y - 5); g.moveTo(x, y); g.lineTo(x + 1.5, y - 6); g.stroke(); } break;
    case 'dune': for (let i = 0; i < 3; i++) { const x = -16 + i * 6, y = -9 + i * 5; g.fillStyle = '#e4cd98'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 9, y - 8, x + 21, y); g.closePath(); g.fill(); g.fillStyle = '#b8955c'; g.beginPath(); g.moveTo(x + 9, y - 4.2); g.quadraticCurveTo(x + 15, y - 4, x + 21, y); g.lineTo(x + 9, y); g.closePath(); g.fill(); } break;
  }
}
