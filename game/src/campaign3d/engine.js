// Jembatan ke peta kampanye Rust. Satu mesin untuk seluruh halaman: petanya tidak berubah selama permainan.
import init, { MapSource, RuleBook } from '../../wasm/mandala_sim.js';
import { MAP } from '../data/map.js';
import { RANGES, PLATEAUS, VOLCANOES, RIVERS, MOVE } from '../data/geo.js';
import { useRules, weights } from '../core/formulas.js';
import { project, setEngine, LANDS } from '../core/geo.js';

export const PROV_INDEX = Object.fromEntries(MAP.provinces.map((p, i) => [p.id, i]));

const line = pts => new Float32Array(pts.flatMap(project));
export const costs = () => new Float32Array([MOVE.perUnit, ...LANDS.map(k => MOVE.terrain[k]), MOVE.sea, MOVE.windWith, MOVE.windAgainst, MOVE.embark, MOVE.port, MOVE.ford, MOVE.mud, MOVE.snow, MOVE.stride]);

export function buildMap() {
  const src = new MapSource(MAP.w, MAP.h);
  for (const part of MAP.land) for (const r of part) src.land(new Float32Array(r));
  for (const p of MAP.provinces) {
    src.province(p.ax, p.ay, LANDS.indexOf(p.terrain), !!p.coastal, !!p.wild);
    for (const part of p.poly) for (const r of part) src.ring(new Float32Array(r));
  }
  for (const [km, half, ...pts] of RANGES) src.range(km, half, line(pts));
  for (const [lon, lat, rx, ry, km] of PLATEAUS) { const [x, y] = project([lon, lat]), [x2] = project([lon + rx, lat]), [, y2] = project([lon, lat - ry]); src.plateau(x, y, x2 - x, y2 - y, km); }
  for (const [lon, lat, km, r] of VOLCANOES) src.volcano(...project([lon, lat]), km, r);
  for (const [half, ...pts] of RIVERS) src.river(half, line(pts));
  for (const [a, b] of MAP.adj) if (!MAP.provinces[PROV_INDEX[a]].wild && !MAP.provinces[PROV_INDEX[b]].wild) src.link(PROV_INDEX[a], PROV_INDEX[b]);
  return src.build(costs());
}

// `source` hanya dipakai tes Node: isi berkas .wasm.
export async function loadMap(source) {
  const { memory } = await init(source && { module_or_path: source }), map = buildMap();
  setEngine(map); useRules(new RuleBook(weights())); return { memory, map };
}
