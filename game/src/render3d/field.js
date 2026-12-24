// Medan laga dalam meter. Aturan memakai satuan dunia (2000 × 1400, y ke selatan); panggung 3D memakai meter dengan titik tengah medan di (0, 0).
// Tidak ada Three.js di sini, jadi bisa dipakai tes Node.
import { BW, BH, elevation, inMoat, riverY } from '../battle/terrain.js';
import { LIFT } from '../battle/projection.js';

export const UNIT = 6; // satuan dunia per meter
export const FIELD_W = BW / UNIT, FIELD_D = BH / UNIT, WALL_HIGH = 5.2;
export const mx = x => (x - BW / 2) / UNIT, mz = y => (y - BH / 2) / UNIT;
export const wx = x => x * UNIT + BW / 2, wy = z => z * UNIT + BH / 2;
export const yawOf = a => Math.PI / 2 - a; // arah aturan (0 = timur) ke arah panggung (0 = +z)
export const RIVER = { deep: 1.1, ford: 0.32, level: -0.28 }; // meter

const EDGE = 40, STEP = 8; // tanah diteruskan sedikit di luar medan supaya tepinya tidak terlihat terpotong
export function fieldGrid(T) {
  const cols = Math.round((BW + EDGE * 2) / STEP) + 1, rows = Math.round((BH + EDGE * 2) / STEP) + 1, h = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = i * STEP - EDGE, y = j * STEP - EDGE; let e = elevation(T, x, y) * LIFT / UNIT;
    if (T.river) {
      const d = Math.abs(y - riverY(T, Math.max(-50, Math.min(BW + 50, x)))) / (T.river.w / 2);
      if (d < 1.5) {
        let ford = 0; for (const f of T.fords) ford = Math.max(ford, 1 - Math.max(0, Math.abs(x - f.x) - f.w / 2) / 24);
        const k = Math.min(1, (1.5 - d) / 0.8); e = e * (1 - k) - k * k * (3 - 2 * k) * (RIVER.deep + (RIVER.ford - RIVER.deep) * Math.max(0, ford));
      }
    }
    if (T.moat && inMoat(T, x, y)) { const m = T.moat, d = Math.min(x - m.x, y - m.y, m.x + m.w - x, m.y + m.h - y); e -= RIVER.deep * Math.min(1, Math.max(0, Math.min(d, m.width - d)) / 6); }
    h[j * cols + i] = e;
  }
  return { cols, rows, cell: STEP / UNIT, x0: mx(-EDGE), z0: mz(-EDGE), h };
}

// Tinggi tanah di titik mana pun; rumusnya sama dengan `Ground::height` di crates/mandala-sim/src/theatre/ground.rs.
export function heightAt(g, x, z) {
  const fx = Math.min(g.cols - 1.001, Math.max(0, (x - g.x0) / g.cell)), fz = Math.min(g.rows - 1.001, Math.max(0, (z - g.z0) / g.cell));
  const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * g.cols + i, h = g.h;
  return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + g.cols] * (1 - u) + h[k + g.cols + 1] * u) * v;
}
