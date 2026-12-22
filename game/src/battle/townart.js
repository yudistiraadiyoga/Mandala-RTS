// The besieged city in 2.5D, in the architecture of its owner: streets and squares painted on the ground,
// houses, landmark, walls, towers and gates as standing pieces sorted among the soldiers.
// Only drawing lives here; walls and gates that stop men come from battle/terrain.js.
import { makeRng, shade } from '../core/util.js';
import { K } from './projection.js';
import { Arch, house, landmark, wallX, wallY, tower, gate, tree } from '../ui/arch25d.js';

export const wallThick = lvl => 8 + lvl * 4;
export const wallHigh = lvl => 14 + lvl * 5;

export function paintTown(g, T, st, rng) {
  const t = T.town, cx = t.x + t.w / 2, cy = t.y + t.h / 2;
  if (st.moat && t.level >= 2) { // the moat of a Japanese castle, crossed at the gates
    g.lineJoin = 'miter'; for (const [w, c] of [[30, '#8a8266'], [23, '#3f6a7c'], [12, '#5b8a98']]) { g.strokeStyle = c; g.lineWidth = w; g.strokeRect(t.x - 34, t.y - 34, t.w + 68, t.h + 68); } g.lineJoin = 'round';
    g.fillStyle = '#9a7a4e'; for (const q of T.gates) q.side === 'S' ? g.fillRect(q.x - 26, q.y + 16, 52, 38) : g.fillRect(q.x + (q.side === 'W' ? -54 : 16), q.y - 26, 38, 52);
  }
  g.fillStyle = 'rgba(70,56,30,0.25)'; g.fillRect(t.x - 14, t.y - 14, t.w + 28, t.h + 28);
  g.fillStyle = st.ground; g.fillRect(t.x, t.y, t.w, t.h);
  for (let i = 0; i < 700; i++) { g.fillStyle = rng() < 0.5 ? 'rgba(255,240,200,0.14)' : 'rgba(70,50,25,0.12)'; g.beginPath(); g.ellipse(t.x + rng() * t.w, t.y + rng() * t.h, 3 + rng() * 14, 2 + rng() * 6, 0, 0, 7); g.fill(); }
  const road = (x, y, w, h) => { g.fillStyle = shade(st.street, -0.25); g.fillRect(x - 1.5, y - 1.5, w + 3, h + 3); g.fillStyle = st.street; g.fillRect(x, y, w, h); };
  if (st.grid) { for (let i = 1; i < 6; i++) road(t.x + t.w * i / 6 - 5, t.y, 10, t.h); for (let i = 1; i < 4; i++) road(t.x, t.y + t.h * i / 4 - 5, t.w, 10); }
  road(cx - 15, t.y + 100, 30, t.h - 100); road(t.x, cy - 14, t.w, 28);
  road(cx - 95, t.y + 24, 190, 98); // the square before the landmark
  // beaten tracks from the gates to the field
  g.lineCap = 'round'; for (const q of T.gates) { const dx = q.side === 'W' ? -1 : q.side === 'E' ? 1 : 0, dy = q.side === 'S' ? 1 : 0; for (let i = 0; i < 5; i++) { g.strokeStyle = `rgba(190,165,115,${0.5 - i * 0.09})`; g.lineWidth = 40 - i * 4; g.beginPath(); g.moveTo(q.x + dx * i * 34, q.y + dy * i * 34); g.lineTo(q.x + dx * (i + 1) * 34, q.y + dy * (i + 1) * 34); g.stroke(); } }
}

export function townStatics(T, st) {
  const t = T.town, out = [], cx = t.x + t.w / 2, cy = t.y + t.h / 2, id = st.id + (st.islam ? 'i' : ''), rng = makeRng(T.seed + 77);
  const th = wallThick(t.level), h = wallHigh(t.level);
  const put = (x, y, key, box, draw, extra) => out.push({ x, y, key: `${id}|${key}`, box, draw: g => draw(new Arch(g, K)), r: 0, tall: h, ...extra });
  // landmark: its picture is centred, it stands on the line of its front
  put(cx, t.y + 100, `keep${t.level >= 3 ? 1 : 0}`, [170, 150, 66, 124], A => { A.g.translate(0, -30 * K); landmark(A, st, t.level >= 3); }, { r: 54, tall: 70, wide: 1 });
  // houses keep clear of streets, of the square and of each other
  const done = [];
  T.houses.forEach((q, i) => {
    const turn = q.a > 0.1, w = Math.round((turn ? q.h : q.w) / 6) * 6, d = Math.round((turn ? q.w : q.h) / 6) * 6;
    if (Math.abs(q.x - cx) < w / 2 + 24 || Math.abs(q.y - cy) < d / 2 + 22 || (Math.abs(q.x - cx) < 100 + w / 2 && q.y < t.y + 126 + d / 2)) return;
    if (q.x - w / 2 < t.x + th || q.x + w / 2 > t.x + t.w - th || q.y - d / 2 < t.y + th || q.y + d / 2 > t.y + t.h - th - 4) return;
    if (done.some(o => Math.abs(o.x - q.x) < (o.w + w) / 2 + 5 && Math.abs(o.y - q.y) < (o.d + d) / 2 + 7)) return;
    done.push({ x: q.x, y: q.y, w, d }); const v = i % 6;
    put(q.x, q.y + d / 2, `house|${w}|${d}|${v}`, [w + 34, d * K + 46, w / 2 + 10, d * K / 2 + 30 + d * K / 2], A => { A.g.translate(0, -d / 2 * K); house(A, st, w, d, v); }, { r: Math.max(w, d) / 2 + 4, tall: 20, burn: true });
  });
  if (st.trees) for (let i = 0; i < 40; i++) { const x = t.x + 30 + rng() * (t.w - 60), y = t.y + 30 + rng() * (t.h - 50); if (Math.abs(x - cx) < 105 || Math.abs(y - cy) < 24 || done.some(o => Math.abs(o.x - x) < o.w / 2 + 6 && Math.abs(o.y - y) < o.d / 2 + 8)) continue; const v = i % 8; out.push({ x, y, key: `tree|palm|${v}`, box: [54, 56, 20, 46], draw: g => tree(new Arch(g, K), i % 3 ? 'palm' : 'palm', v), r: 14, tall: 24 }); }
  // walls in short stretches, so men stand correctly before and behind them
  const LEN = 20;
  for (const [x0, y0, x1, y1] of T.wallSegs) {
    const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(len / LEN)), l = len / n, lk = Math.round(l * 10) / 10;
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n, x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k, v = (i * 7) % 3;
      if (y0 === y1) put(x, y + th / 2, `wx|${lk}|${t.level}|${v}`, [l + h * 0.62 + 6, th * K + h * 1.5 + 16, l / 2 + 2, th * K + h + 8], A => { A.g.translate(0, -th / 2 * K); wallX(A, st, lk + 0.6, th, h, 0, v); }, { wall: true, cover: y > cy ? [l / 2, h / K + 12] : null });
      else put(x, y + l / 2, `wy|${lk}|${t.level}|${v}`, [th + h * 0.62 + 8, l * K + h * 1.5 + 16, th / 2 + 3, l * K + h + 8], A => { A.g.translate(0, -l / 2 * K); wallY(A, st, lk + 0.8, th, h, 0, v); }, { wall: true });
    }
  }
  const s = 10 + t.level * 2, tall = h * 1.35, spots = [[t.x, t.y], [t.x + t.w, t.y], [t.x, t.y + t.h], [t.x + t.w, t.y + t.h]];
  if (t.level >= 2) for (let i = 1; i < 4; i++) if (i !== 2) spots.push([t.x + t.w * i / 4, t.y + t.h], [t.x + t.w * i / 4, t.y]);
  for (const [x, y] of spots) put(x, y + s, `tower|${t.level}`, [s * 5 + 30, tall + s * 4 + 44, s * 2 + 6, tall + s * 3 + 34], A => { A.g.translate(0, -s * K); tower(A, st, s, tall); }, { r: 0, tall, cover: y > cy ? [s + 4, (tall + s * 2) / K + 14] : null });
  // gates: an x-running gatehouse spans the southern passage; the side gates are flanked by two towers
  for (const q of T.gates) {
    if (q.side === 'S') put(q.x, q.y + th / 2 + 3, `gate|${q.w}|${t.level}`, [q.w + 96, h * 2.4 + 60, q.w / 2 + 40, h * 1.7 + 54], A => { A.g.translate(0, -(th / 2 + 3) * K); gate(A, st, q.w, th, h, true); }, { r: 0, tall: h * 1.6, gate: q, cover: [q.w / 2 + 30, h * 1.7 / K + 26] });
    else for (const e of [-1, 1]) put(q.x, q.y + e * (q.w / 2 + 4) + s * 0.9, `gt|${t.level}`, [s * 5 + 30, tall + s * 4 + 44, s * 2 + 6, tall + s * 3 + 34], A => { A.g.translate(0, -s * 0.9 * K); tower(A, st, s * 0.9, tall * 1.05); }, { r: 0, tall });
  }
  return out;
}
