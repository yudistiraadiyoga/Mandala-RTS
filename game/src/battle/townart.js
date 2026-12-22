// The besieged city in 2.5D, in the architecture of its owner: streets and squares painted on the ground,
// houses, landmark, walls, towers and gates as standing pieces sorted among the soldiers.
// Only drawing lives here; walls and gates that stop men come from battle/terrain.js.
import { makeRng, shade } from '../core/util.js';
import { K } from './projection.js';
import { Arch, house, landmark, wallX, wallY, rubble, tower, gate, tree } from '../ui/arch25d.js';

export const wallThick = lvl => 8 + lvl * 4;
export const wallHigh = lvl => 14 + lvl * 5;

export function paintTown(g, T, st, rng) {
  const t = T.town, cx = t.x + t.w / 2, cy = t.y + t.h / 2;
  if (T.moat) { // water around the walls, bridged at the outer gates
    const m = T.moat, w = m.width; g.lineJoin = 'miter'; for (const [l, c] of [[w + 8, '#8a8266'], [w, '#3f6a7c'], [w * 0.5, '#5b8a98']]) { g.strokeStyle = c; g.lineWidth = l; g.strokeRect(m.x + w / 2, m.y + w / 2, m.w - w, m.h - w); } g.lineJoin = 'round';
    for (const q of T.gates) { if (q.tier) continue; const S = q.side === 'S', x = S ? q.x - 28 : q.side === 'W' ? m.x - 4 : q.x + 8, y = S ? q.y + 8 : q.y - 28, bw = S ? 56 : w + 12, bh = S ? w + 12 : 56; g.fillStyle = '#7c5c34'; g.fillRect(x - 2, y, bw + 4, bh + 2); g.fillStyle = '#a5824f'; g.fillRect(x, y, bw, bh); g.strokeStyle = 'rgba(60,38,16,0.5)'; g.lineWidth = 1.2; g.beginPath(); for (let i = 5; i < (S ? bh : bw); i += 5) S ? (g.moveTo(x, y + i), g.lineTo(x + bw, y + i)) : (g.moveTo(x + i, y), g.lineTo(x + i, y + bh)); g.stroke(); }
  }
  g.fillStyle = 'rgba(70,56,30,0.25)'; g.fillRect(t.x - 14, t.y - 14, t.w + 28, t.h + 28);
  g.fillStyle = st.ground; g.fillRect(t.x, t.y, t.w, t.h);
  for (let i = 0; i < 700; i++) { g.fillStyle = rng() < 0.5 ? 'rgba(255,240,200,0.14)' : 'rgba(70,50,25,0.12)'; g.beginPath(); g.ellipse(t.x + rng() * t.w, t.y + rng() * t.h, 3 + rng() * 14, 2 + rng() * 6, 0, 0, 7); g.fill(); }
  const road = (x, y, w, h) => { g.fillStyle = shade(st.street, -0.25); g.fillRect(x - 1.5, y - 1.5, w + 3, h + 3); g.fillStyle = st.street; g.fillRect(x, y, w, h); };
  if (st.grid) { for (let i = 1; i < 6; i++) road(t.x + t.w * i / 6 - 5, t.y, 10, t.h); for (let i = 1; i < 4; i++) road(t.x, t.y + t.h * i / 4 - 5, t.w, 10); }
  if (T.inner) { const k = T.inner; g.fillStyle = 'rgba(255,248,224,0.16)'; g.fillRect(k.x, k.y, k.w, k.h); } // the upper terrace lies in brighter light
  road(cx - 15, t.y + 100, 30, t.h - 100); road(t.x, cy - 14, t.w, 28);
  road(cx - 95, t.y + 24, 190, 98); // the square before the landmark
  // beaten tracks from the outer gates to the field
  g.lineCap = 'round'; for (const q of T.gates) { if (q.tier) continue; const dx = q.side === 'W' ? -1 : q.side === 'E' ? 1 : 0, dy = q.side === 'S' ? 1 : 0; for (let i = 0; i < 5; i++) { g.strokeStyle = `rgba(190,165,115,${0.5 - i * 0.09})`; g.lineWidth = 40 - i * 4; g.beginPath(); g.moveTo(q.x + dx * i * 34, q.y + dy * i * 34); g.lineTo(q.x + dx * (i + 1) * 34, q.y + dy * (i + 1) * 34); g.stroke(); } }
}

export function townStatics(T, st) {
  const t = T.town, out = [], cx = t.x + t.w / 2, cy = t.y + t.h / 2, id = st.id + (st.islam ? 'i' : ''), rng = makeRng(T.seed + 77);
  const th = wallThick(t.level), h = wallHigh(t.level);
  // pic(): how a piece looks now; the scene asks again a few times per second and falls back to the first picture on null
  const pic = (key, box, draw) => ({ key: `${id}|${key}`, box, draw: g => draw(new Arch(g, K)) });
  const put = (x, y, key, box, draw, extra) => out.push({ x, y, ...pic(key, box, draw), r: 0, tall: h, ...extra });
  const worn = p => p.hp < p.max * 0.35 ? 1 : p.hp < p.max * 0.7 ? 0.45 : 0;
  // landmark: its picture is centred, it stands on the line of its front
  put(cx, t.y + 100, `keep${t.level >= 3 ? 1 : 0}`, [170, 150, 66, 124], A => { A.g.translate(0, -30 * K); landmark(A, st, t.level >= 3); }, { r: 54, tall: 70, wide: 1 });
  const done = T.houses;
  for (const q of T.houses) {
    const v = q.id % 6, w = q.w, d = q.h, box = [w + 34, d * K + 46, w / 2 + 10, d * K / 2 + 30 + d * K / 2];
    put(q.x, q.y + d / 2, `house|${w}|${d}|${v}`, box, A => { A.g.translate(0, -d / 2 * K); house(A, st, w, d, v); }, { r: Math.max(w, d) / 2 + 4, tall: 20, burn: true, pic: () => q.burnt ? pic(`house|${w}|${d}|${v}|burnt`, box, A => charred(A, () => { A.g.translate(0, -d / 2 * K * 0.72); A.g.scale(1, 0.72); house(A, st, w, d, v); }, box)) : null });
  }
  if (st.trees) for (let i = 0; i < 40; i++) { const x = t.x + 30 + rng() * (t.w - 60), y = t.y + 30 + rng() * (t.h - 50); if (Math.abs(x - cx) < 105 || Math.abs(y - cy) < 24 || done.some(o => Math.abs(o.x - x) < o.w / 2 + 6 && Math.abs(o.y - y) < o.h / 2 + 8)) continue; const v = i % 8; out.push({ x, y, key: `tree|palm|${v}`, box: [54, 56, 20, 46], draw: g => tree(new Arch(g, K), i % 3 ? 'palm' : 'palm', v), r: 14, tall: 24 }); }
  // walls in short stretches, so men stand correctly before and behind them
  const LEN = 20, s = 10 + t.level * 2, tall = h * 1.35;
  for (const p of T.parts) {
    if (p.kind === 'tower') { const box = [s * 5 + 30, tall + s * 4 + 44, s * 2 + 6, tall + s * 3 + 34], look = broken => pic(`tower|${t.level}|${broken ? 1 : 0}`, box, A => { A.g.translate(0, -s * K); tower(A, st, s, tall, broken); }); out.push({ x: p.x, y: p.y + s, ...look(false), r: 0, tall, part: p, cover: p.ny || p.y > cy ? [s + 4, (tall + s * 2) / K + 14] : null, pic: () => p.down ? look(true) : null }); continue; }
    if (p.kind === 'gate') { gateArt(p); continue; }
    const { x0, y0, x1, y1 } = p, len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(len / LEN)), l = len / n, lk = Math.round(l * 10) / 10, flat = y0 === y1;
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n, x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k, v = (i * 7 + p.id) % 3;
      const box = flat ? [l + h * 0.62 + 6, th * K + h * 1.5 + 16, l / 2 + 2, th * K + h + 8] : [th + h * 0.62 + 8, l * K + h * 1.5 + 16, th / 2 + 3, l * K + h + 8];
      const look = c => pic(`${flat ? 'wx' : 'wy'}|${lk}|${t.level}|${v}|${c}`, box, A => { if (flat) { A.g.translate(0, -th / 2 * K); wallX(A, st, lk + 0.6, th, h, c, v); } else { A.g.translate(0, -l / 2 * K); wallY(A, st, lk + 0.8, th, h, c, v); } });
      const gone = () => pic(`rub|${flat ? 1 : 0}|${lk}|${v}`, [l + 34, 46, l / 2 + 17, 32], A => { A.g.translate(0, -(flat ? th : l) / 2 * K); rubble(A, st, flat ? l : th + 6, flat ? th + 10 : l, v); });
      out.push({ x, y: y + (flat ? th : l) / 2, ...look(0), r: 0, tall: h, wall: true, part: p, cover: flat && p.ny > 0 ? [l / 2, h / K + 12] : null, pic: () => p.down ? gone() : worn(p) ? look(worn(p)) : null });
    }
  }
  if (T.fort === 'ordu') for (const q of T.gates) for (const e of [-1, 1]) { const S = q.side === 'S', o = e * (q.w / 2 + 4); put(q.x + (S ? o : 0), q.y + (S ? 0 : o) + s, `gt|${t.level}`, [s * 5 + 30, tall + s * 4 + 44, s * 2 + 6, tall + s * 3 + 34], A => { A.g.translate(0, -s * K); tower(A, st, s * 0.8, tall * 0.9); }, { r: 0, tall }); }
  // gates: an x-running gatehouse spans a southern passage; side gates are doors between two towers
  function gateArt(p) {
    if (p.ny) {
      const box = [p.w + 96, h * 2.4 + 60, p.w / 2 + 40, h * 1.7 + 54], look = o => pic(`gate|${p.w}|${t.level}|${o ? 1 : 0}`, box, A => { A.g.translate(0, -(th / 2 + 3) * K); gate(A, st, p.w, th, h, o); if (o) splinters(A, p.w, p.id); });
      out.push({ x: p.x, y: p.y + th / 2 + 3, ...look(false), r: 0, tall: h * 1.6, part: p, cover: [p.w / 2 + 30, h * 1.7 / K + 26], pic: () => p.down || p.open ? look(true) : null }); return;
    }
    for (const e of [-1, 1]) put(p.x, p.y + e * (p.w / 2 + 4) + s * 0.9, `gt|${t.level}`, [s * 5 + 30, tall + s * 4 + 44, s * 2 + 6, tall + s * 3 + 34], A => { A.g.translate(0, -s * 0.9 * K); tower(A, st, s * 0.9, tall * 1.05); }, { r: 0, tall });
    const box = [40, p.w * K + h + 30, 20, p.w * K + h + 10], door = o => pic(`gd|${p.w}|${o ? 1 : 0}`, box, A => { if (o) { A.g.translate(0, -p.w / 2 * K); splinters(A, 14, p.id, p.w); return; } A.box(0, -p.w / 2, 6, p.w, 0, h * 0.8, '#7a5230', '#5a3a1e'); A.box(0, -p.w / 2, 8, p.w, h * 0.35, 2.5, '#3c2a1a', '#2c1e12'); });
    out.push({ x: p.x, y: p.y + p.w / 2, ...door(false), r: 0, tall: h, part: p, pic: () => p.down || p.open ? door(true) : null });
  }
  return out;
}
const splinters = (A, w, seed, d = 16) => { const g = A.g; for (let i = 0; i < 12; i++) { const q = A.p((((i * 0.618 + seed * 0.13) % 1) - 0.5) * w * 0.9, (((i * 0.414) % 1) - 0.5) * d, 0), a = i * 1.7, l = 4 + i % 4 * 2; g.strokeStyle = i % 2 ? '#6b4524' : '#8d6236'; g.lineWidth = 2; g.beginPath(); g.moveTo(q[0] - Math.cos(a) * l, q[1] - Math.sin(a) * l * 0.5); g.lineTo(q[0] + Math.cos(a) * l, q[1] + Math.sin(a) * l * 0.5); g.stroke(); } };
function charred(A, draw, box) { const g = A.g; g.save(); draw(); g.restore(); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(26,19,15,0.78)'; g.fillRect(-box[2], -box[3], box[0], box[1]); g.globalCompositeOperation = 'source-over'; }

// ---------- siege engines; they face north (n) or sideways (e, w) ----------
export const ENGINES = {
  ram: { box: [70, 70, 35, 48], draw(A, side) { const w = side ? 44 : 20, d = side ? 20 : 44; A.shade(0, 0, w / 2, d / 2, 12); for (const x of [-1, 1]) for (const y of [-1, 1]) A.cyl(x * w * 0.38, y * d * 0.42, 3.2, 0, 3, '#4a3220'); A.box(side ? 6 : 0, side ? 0 : -8, side ? 52 : 6, side ? 6 : 52, 5, 5, '#6d4a28', '#54381d'); A.box(0, 0, w, d, 10, 2, '#7d5a34', '#5e4224'); A.roof(0, 0, w + 6, d + 6, 12, 10, side ? 0.9 : 0.1, ['#6a5238', '#8a6c4a']); } },
  tower: { box: [84, 104, 36, 82], draw(A) { A.shade(0, 0, 15, 13, 46); for (const x of [-12, 12]) for (const y of [-10, 10]) A.cyl(x, y, 3.6, 0, 4, '#3e2a1a'); A.box(0, 0, 30, 26, 4, 44, '#84603a', '#64472a'); for (let i = 1; i < 5; i++) A.box(0, 0, 31, 27, 4 + i * 9, 1.4, '#4c341e', '#3a2716'); A.dots(-9, 9, 13, 34, 3, 1.4, '#1e140c'); A.box(0, 0, 33, 29, 48, 4, '#9a7348', '#74532f'); } },
  ladder: { box: [60, 60, 30, 52], draw(A) { const g = A.g; for (const x of [-12, 12]) { const a = A.p(x, 6, 0), b = A.p(x + 2, -8, 32); for (const o of [-3.4, 3.4]) { g.strokeStyle = '#4e341c'; g.lineWidth = 2; g.beginPath(); g.moveTo(a[0] + o, a[1]); g.lineTo(b[0] + o, b[1]); g.stroke(); } g.strokeStyle = '#a57c4a'; g.lineWidth = 1.3; g.beginPath(); for (let i = 1; i < 10; i++) { const k = i / 10, X = a[0] + (b[0] - a[0]) * k, Y = a[1] + (b[1] - a[1]) * k; g.moveTo(X - 3.4, Y); g.lineTo(X + 3.4, Y); } g.stroke(); } } },
};
export const FLAME_BOX = [30, 44, 15, 38];
export function flame(g, v, f, n) {
  const a = f / n * Math.PI * 2; for (const [r, h, c] of [[8, 25, 'rgba(214,70,20,0.75)'], [6, 19, 'rgba(255,140,34,0.85)'], [3.4, 11, 'rgba(255,226,130,0.95)']]) for (const o of [-1, 0, 1]) { const x = o * 5.4 + Math.sin(a + o * 2 + v) * 1.4, H = h * (0.72 + 0.28 * Math.sin(a * (1 + (v & 1)) + o * 2.3 + v)) * (o ? 0.72 : 1), q = Math.sin(a + o + v * 2) * 3; g.fillStyle = c; g.beginPath(); g.moveTo(x - r * 0.55, 0); g.bezierCurveTo(x - r * 0.9, -H * 0.4, x + q * 0.2, -H * 0.6, x + q, -H); g.bezierCurveTo(x + q * 0.3 + r * 0.3, -H * 0.6, x + r * 0.9, -H * 0.35, x + r * 0.55, 0); g.closePath(); g.fill(); }
}
