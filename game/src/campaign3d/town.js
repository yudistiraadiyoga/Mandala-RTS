// Menyusun kota, bangunan ekonomi, dan kepungan dari potongan Blender. Tata letaknya tetap untuk tiap provinsi.
import { makeRng, hashStr } from '../core/util.js';
import { FACTIONS } from '../data/factions.js';
import { tint } from './pieces.js';

export const CITY_R = 7; // jari-jari kota terbesar bertembok
const plans = {}, GREY = tint('#777777');

// Tata letak: istana di tengah, rumah melingkar, tembok bersudut banyak dengan gerbang.
function plan(pid, level, walls) {
  const key = `${pid}|${level}|${walls}`; if (plans[key]) return plans[key];
  const rng = makeRng(hashStr(pid) + 17), out = [], R = 3.5 + level * 0.62, sides = 7 + level, turn = rng() * 6.28, taken = [[0, 0, 1.9 + level * 0.12]];
  out.push(['istana', 0, 0, turn, 0.62 + level * 0.1]);
  const at = (kind, r0, r1, room, size, tries = 24) => { for (let i = 0; i < tries; i++) { const a = rng() * 6.283, r = r0 + (r1 - r0) * Math.sqrt(rng()), x = Math.cos(a) * r, z = Math.sin(a) * r; if (taken.some(t => Math.hypot(t[0] - x, t[1] - z) < t[2] + room)) continue; taken.push([x, z, room]); out.push([kind, x, z, Math.round((a + turn) / 1.5708) * 1.5708 + (rng() - 0.5) * 0.4, size]); return; } };
  const inner = R - 0.75; for (let i = 0; i < 6 + level * 6; i++) at(rng() < 0.3 ? 'rumah2' : 'rumah', 1.8, inner, 0.52, 0.72 + rng() * 0.22);
  for (let i = 0; i < level * 3; i++) at('rumah', R + 0.6, R + 1.9, 0.5, 0.62 + rng() * 0.2);
  if (walls) {
    const h = [0, 0.75, 1.05, 1.4][walls], gate = Math.floor(rng() * sides);
    for (let i = 0; i < sides; i++) {
      const a = turn + i / sides * 6.283, b = turn + (i + 1) / sides * 6.283, x0 = Math.cos(a) * R, z0 = Math.sin(a) * R, x1 = Math.cos(b) * R, z1 = Math.sin(b) * R, len = Math.hypot(x1 - x0, z1 - z0), dir = Math.atan2(-(z1 - z0), x1 - x0), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, face = Math.atan2(mx, mz);
      if (walls > 1 || i % 2 === 0) out.push(['menara', x0, z0, face, 0.6 + walls * 0.13]);
      const open = i === gate || level > 3 && i === (gate + (sides >> 1)) % sides, n = 3; if (open) out.push(['gerbang', mx, mz, face, h * 0.95]);
      for (let k = 0; k < n; k++) { if (open && k === 1) continue; const f = (k + 0.5) / n; out.push(['dinding', x0 + (x1 - x0) * f, z0 + (z1 - z0) * f, dir, len / n * 1.04, h]); }
    }
  }
  return plans[key] = Object.assign(out, { R });
}

export const styleOf = (P, F) => F?.culture || P.culture || 'nusantara';
const HOLY = (rel, style) => rel === 'islam' && (style === 'nusantara' || style === 'tenggara') ? 'suci_masjid_nusantara' : `suci_${rel}`;

// `ground(x, y)` memberi tinggi layar. `k` memperbesar kota saat dilihat dari jauh.
export function drawCity(stock, ground, X, Z, k, P, pid, { capital, sieged, ink, far }) {
  const F = FACTIONS[P.owner], style = styleOf(P, F), col = F ? tint(F.color) : GREY, face = ink ? 0.5 : 0, y0 = ground(X, Z), walls = P.buildings.tembok || 0;
  for (const [kind, x, z, turn, size, high] of plan(pid, P.level, walls)) {
    if (far && kind === 'rumah') continue; const wx = X + x * k, wz = Z + z * k, y = Math.max(y0 - 1.2, Math.min(y0 + 1.2, ground(wx, wz)));
    if (kind === 'dinding') stock.put('dinding_' + style, wx, y - 0.1, wz, turn, size * k, col, face, high * k, 0.9 * k); else stock.put(`${kind}_${style}`, wx, y - 0.05, wz, turn, size * k * (kind === 'istana' && capital ? 1.25 : 1), col, face);
  }
  if (sieged) drawSiege(stock, ground, X, Z, k, sieged, plan(pid, P.level, walls).R);
}
// Kepungan: pagar runcing melingkar, tenda, dan alat kepung yang sudah jadi.
function drawSiege(stock, ground, X, Z, k, sg, R) {
  const col = tint(FACTIONS[sg.by]?.color || '#666666'), r = (R + 2.7) * k, n = 26;
  for (let i = 0; i < n; i++) { if (i % 9 === 4) continue; const a = i / n * 6.283, x = X + Math.cos(a) * r, z = Z + Math.sin(a) * r; stock.put('pagar', x, ground(x, z), z, -a - 1.5708, r * 6.283 / n, col, 0, k * 1.2, k * 1.2); }
  for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + 0.35, q = r + (1.3 + (i % 3) * 0.8) * k, x = X + Math.cos(a) * q, z = Z + Math.sin(a) * q; stock.put('tenda', x, ground(x, z), z, a * 3, 0.95 * k, col); }
  // Pelontar bertambah seiring eskalasi; menara kepung muncul setelah selesai dibuat.
  const engines = [...Array(Math.min(3, 1 + Math.floor(sg.meter))).fill('pelontar'), ...Array(sg.gear.tower || 0).fill('menara_kepung')];
  engines.forEach((shape, i) => { const a = 1.1 + i * 0.55, q = r - 0.9 * k, x = X + Math.cos(a) * q, z = Z + Math.sin(a) * q; stock.put(shape, x, ground(x, z), z, Math.atan2(X - x, Z - z), 0.95 * k, col); });
}
export function drawNode(stock, ground, n, k, P, ink, seaDir) {
  const F = FACTIONS[P.owner], col = F ? tint(F.color) : GREY, y = Math.max(0.12, ground(n.x, n.y)), size = k * (0.72 + 0.12 * Math.max(1, n.level)), turn = n.kind === 'pelabuhan' ? seaDir(n) : (hashStr(P.owner + n.kind + Math.round(n.x)) % 628) / 100;
  if (n.burnt) { stock.put('puing', n.x, y, n.y, turn, size * 1.1, col, ink ? 0.5 : 0); return; }
  stock.put(n.kind === 'ibadah' ? HOLY(P.religion || F?.religion || 'hindubuddha', styleOf(P, F)) : n.kind, n.x, y, n.y, turn, size, col, ink ? 0.5 : 0);
}
