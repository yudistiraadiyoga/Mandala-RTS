// The 2.5D camera projection of the battlefield. The simulation works on a flat plane (x, y);
// only the view knows about height. One place holds the constants, so clicks, shadows,
// soldiers and walls always agree:   screen x = x,   screen y = y·K − height.
import { BW, BH, elevation } from './terrain.js';

export const K = 0.62;      // how much the ground is foreshortened by the tilted camera
export const LIFT = 46;     // world units of height for a hill of elevation 1
export const PAD = 72;      // room above the northern edge for hills and towers
// The sun stands in the north-west: a point at height z throws its shadow this far to the south-east.
export const SUN = { x: 0.62, y: 0.42 };

const STEP = 10;
export class Ground {
  constructor(T) {
    const cw = this.cw = Math.ceil(BW / STEP) + 2, ch = this.ch = Math.ceil(BH / STEP) + 2;
    const h = this.grid = new Float32Array(cw * ch);
    this.flat = !T.hills.length && !T.terraces?.length;
    if (!this.flat) for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) h[j * cw + i] = elevation(T, i * STEP, j * STEP) * LIFT;
  }
  // Height of the ground in world units (bilinear on a 10-unit grid: cheap enough for every soldier).
  h(x, y) {
    if (this.flat) return 0;
    const cw = this.cw, fx = x < 0 ? 0 : x > BW ? BW / STEP : x / STEP, fy = y < 0 ? 0 : y > BH ? BH / STEP : y / STEP;
    const i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, k = j * cw + i, g = this.grid;
    return (g[k] * (1 - u) + g[k + 1] * u) * (1 - v) + (g[k + cw] * (1 - u) + g[k + cw + 1] * u) * v;
  }
  sy(x, y) { return y * K - this.h(x, y); }
  // World y of the ground point drawn at projected height v in column x (inverse of sy).
  uy(x, v) { let y = v / K; if (!this.flat) for (let i = 0; i < 12; i++) y = (v + this.h(x, y)) / K; return y; }
}
