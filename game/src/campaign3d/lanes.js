// Kapal dagang di jalur rempah: beberapa rute laut antara pelabuhan, dihitung sekali dengan pencari jalan yang sama dengan pasukan.
import { MAP } from '../data/map.js';
import { MOVE } from '../data/geo.js';
import { PROV } from '../core/world.js';
import { tint } from './pieces.js';

const COUNT = 16, ROUTE = 46, COLORS = ['#b33a2b', '#d9b11e', '#1d6b45', '#1f5d8c', '#7a3b96', '#e0d6b8'].map(tint);
export class Lanes {
  constructor(map) {
    this.routes = []; const n = MAP.provinces.length, open = new Uint8Array(n).fill(1), road = new Float32Array(n).fill(9);
    const pairs = MAP.sea.filter(([a, b]) => !PROV[a].wild && !PROV[b].wild).map(([a, b]) => [a, b, Math.hypot(PROV[a].ax - PROV[b].ax, PROV[a].ay - PROV[b].ay)]).filter(p => p[2] > 90).sort((a, b) => b[2] - a[2]), used = {};
    for (const [a, b] of pairs) {
      if (this.routes.length >= COUNT) break; if ((used[a] || 0) > 1 || (used[b] || 0) > 1) continue;
      map.explore(PROV[a].ax, PROV[a].ay, MOVE.far, 0.5, 2, open, road, new Float32Array(), new Float32Array([PROV[b].ax, PROV[b].ay])); const t = map.trail(PROV[b].ax, PROV[b].ay, 10), run = []; let best = [];
      for (let i = 0; i < t.length; i += 3) { if (map.at_sea(t[i], t[i + 1])) { run.push([t[i], t[i + 1]]); if (run.length > best.length) best = [...run]; } else run.length = 0; }
      if (best.length < 14) continue; used[a] = (used[a] || 0) + 1; used[b] = (used[b] || 0) + 1; const pts = best.slice(2, -2); let len = 0; const at = pts.map((p, i) => { if (i) len += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); return len; });
      // Haluskan belokan grid.
      for (let k = 0; k < 4; k++) for (let i = 1; i + 1 < pts.length; i++) pts[i] = [(pts[i - 1][0] + pts[i][0] * 2 + pts[i + 1][0]) / 4, (pts[i - 1][1] + pts[i][1] * 2 + pts[i + 1][1]) / 4];
      const south = PROV[a].ay > MAP.h * 0.55; this.routes.push({ pts, at, len, ship: PROV[a].ax < 1250 ? 'dau' : south ? 'jong' : 'jung' });
    }
  }
  draw(stock, time, dist, seen) {
    const size = Math.min(3, Math.max(0.5, dist / 260)); this.routes.forEach((r, k) => {
      const ships = Math.max(1, Math.round(r.len / ROUTE / 4)); for (let i = 0; i < ships; i++) {
        const loop = r.len * 2, u = (time * 2.6 + (i / ships) * loop + k * 37) % loop, back = u > r.len, s = back ? loop - u : u; let j = 1; while (j < r.at.length - 1 && r.at[j] < s) j++;
        const f = (s - r.at[j - 1]) / Math.max(0.01, r.at[j] - r.at[j - 1]), a = r.pts[j - 1], b = r.pts[j], x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f; if (!seen(x, y)) continue;
        stock.put('kapal_' + r.ship, x, Math.sin(time * 1.3 + i + k) * 0.08, y, Math.atan2(b[0] - a[0], b[1] - a[1]) + (back ? Math.PI : 0), size, COLORS[(k + i) % COLORS.length]);
      }
    });
  }
}
