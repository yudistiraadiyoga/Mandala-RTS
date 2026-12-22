// Builds game/src/data/map.js from Natural Earth land (world-atlas) + province seeds.
import fs from 'fs';
import * as topojson from 'topojson-client';
import { geoMercator, geoPath } from 'd3-geo';
import { Delaunay } from 'd3-delaunay';
import pc from 'polygon-clipping';
import { PROVINCES, BOUNDS, WORLD_W } from './provinces_src.mjs';

const topo = JSON.parse(fs.readFileSync('node_modules/world-atlas/land-50m.json', 'utf8'));
const land = topojson.feature(topo, topo.objects.land);

const { lonMin, lonMax, latMin, latMax } = BOUNDS;
const corners = { type: 'MultiPoint', coordinates: [[lonMin, latMin], [lonMax, latMin], [lonMax, latMax], [lonMin, latMax]] };
const projection = geoMercator().fitWidth(WORLD_W, corners);
const [[x0, y0], [x1, y1]] = geoPath(projection).bounds(corners);
const W = Math.round(x1 - x0), H = Math.round(y1 - y0);
projection.translate([projection.translate()[0] - x0, projection.translate()[1] - y0]);
projection.clipExtent([[0, 0], [W, H]]);
console.log('world', W, H);

// ---- capture projected land rings
const rings = []; let cur = null;
const ctx = {
  moveTo(x, y) { cur = [[x, y]]; rings.push(cur); },
  lineTo(x, y) { cur.push([x, y]); },
  closePath() {}, arc() {}, rect() {},
};
geoPath(projection, ctx)(land);

function ringArea(r) { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]); return a / 2; }
function dp(points, eps) {
  if (points.length < 4) return points;
  const keep = new Uint8Array(points.length); keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(); let maxD = 0, idx = -1;
    const [ax, ay] = points[a], [bx, by] = points[b]; const dx = bx - ax, dy = by - ay; const L = Math.hypot(dx, dy);
    for (let i = a + 1; i < b; i++) { const d = L < 1e-9 ? Math.hypot(points[i][0] - ax, points[i][1] - ay) : Math.abs(dy * points[i][0] - dx * points[i][1] + bx * ay - by * ax) / L; if (d > maxD) { maxD = d; idx = i; } }
    if (maxD > eps) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  return points.filter((_, i) => keep[i]);
}
let landRings = rings.map(r => {
  const c = r.slice(); if (c.length && (c[0][0] !== c[c.length - 1][0] || c[0][1] !== c[c.length - 1][1])) c.push(c[0]);
  return dp(c, 0.7);
}).filter(r => r.length >= 4 && Math.abs(ringArea(r)) > 6);
console.log('land rings', rings.length, '->', landRings.length);
// even-odd combine into a proper multipolygon
let landMP = [];
for (const r of landRings) landMP = pc.xor(landMP, [[r]]);
console.log('land polygons', landMP.length);

function pipRing(x, y, r) { let ins = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const xi = r[i][0], yi = r[i][1], xj = r[j][0], yj = r[j][1]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) ins = !ins; } return ins; }
function pipMP(x, y, mp) { let ins = false; for (const poly of mp) for (const r of poly) if (pipRing(x, y, r)) ins = !ins; return ins; }
const onLand = (x, y) => pipMP(x, y, landMP);
function mpArea(mp) { let a = 0; for (const poly of mp) { a += Math.abs(ringArea(poly[0])); for (let k = 1; k < poly.length; k++) a -= Math.abs(ringArea(poly[k])); } return a; }

// ---- provinces
const provs = PROVINCES.map(p => {
  const [id, name, lon, lat, terrain, res, owner, level, flags = ''] = p;
  const [x, y] = projection([lon, lat]);
  return { id, name, terrain, res, owner, level, capital: flags.includes('C'), wild: flags.includes('W'), sx: x, sy: y };
});
const ids = new Set(); for (const p of provs) { if (ids.has(p.id)) throw new Error('dup ' + p.id); ids.add(p.id); }
const delaunay = Delaunay.from(provs.map(p => [p.sx, p.sy]));
const vor = delaunay.voronoi([0, 0, W, H]);
const cells = provs.map((p, i) => vor.cellPolygon(i));

provs.forEach((p, i) => {
  const cell = cells[i];
  const inter = pc.intersection([cell], landMP);
  p.mp = inter;
  p.area = mpArea(inter);
  p.cellArea = Math.abs(ringArea(cell));
  if (p.area < 30) console.warn('!! tiny/empty province', p.id, p.area.toFixed(1));
});

// anchor: seed if on its own land, else best interior point of largest part
function bestInterior(poly) {
  const r = poly[0]; let minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9;
  for (const [x, y] of r) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); miny = Math.min(miny, y); maxy = Math.max(maxy, y); }
  let best = null, bestScore = -1;
  const step = Math.max(1, Math.min(maxx - minx, maxy - miny) / 24);
  for (let x = minx; x <= maxx; x += step) for (let y = miny; y <= maxy; y += step) {
    if (!pipMP(x, y, [poly])) continue;
    // distance to boundary
    let d = 1e9; for (const ring of poly) for (let k = 0, j = ring.length - 1; k < ring.length; j = k++) {
      const [ax, ay] = ring[j], [bx, by] = ring[k]; const dx = bx - ax, dy = by - ay; const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
      d = Math.min(d, Math.hypot(x - ax - t * dx, y - ay - t * dy));
    }
    if (d > bestScore) { bestScore = d; best = [x, y]; }
  }
  return best || r[0];
}
for (const p of provs) {
  if (!p.mp.length) { p.ax = p.sx; p.ay = p.sy; continue; }
  let largest = p.mp[0]; for (const poly of p.mp) if (Math.abs(ringArea(poly[0])) > Math.abs(ringArea(largest[0]))) largest = poly;
  if (pipMP(p.sx, p.sy, p.mp)) {
    // nudge seed inward if very close to the coast
    p.ax = p.sx; p.ay = p.sy;
  } else {
    [p.ax, p.ay] = bestInterior(largest);
    console.log('  anchor moved', p.id);
  }
  p.coastal = !p.wild && (p.cellArea - p.area) > p.cellArea * 0.02;
}

// ---- adjacency (land) using shared voronoi edges that lie on land
const key = (a, b) => a < b ? a + '|' + b : b + '|' + a;
const landAdj = new Set();
for (let i = 0; i < provs.length; i++) {
  for (const j of delaunay.neighbors(i)) {
    if (j <= i) continue;
    const ci = cells[i], cj = cells[j];
    const common = [];
    for (const a of ci) for (const b of cj) if (Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6) { if (!common.some(c => c[0] === a[0] && c[1] === a[1])) common.push(a); }
    if (common.length < 2) continue;
    const [A, B] = common; let landHits = 0; const N = 24;
    for (let k = 1; k < N; k++) { const t = k / N; if (onLand(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t)) landHits++; }
    if (landHits >= 2) landAdj.add(key(provs[i].id, provs[j].id));
  }
}
// ---- sea links
const seaLinks = new Set();
const coastal = provs.filter(p => p.coastal);
for (let a = 0; a < coastal.length; a++) for (let b = a + 1; b < coastal.length; b++) {
  const P = coastal[a], Q = coastal[b];
  if (landAdj.has(key(P.id, Q.id))) continue;
  const d = Math.hypot(P.ax - Q.ax, P.ay - Q.ay); if (d > 340) continue;
  let landHits = 0; const N = 30;
  for (let k = 1; k < N; k++) { const t = k / N; if (onLand(P.ax + (Q.ax - P.ax) * t, P.ay + (Q.ay - P.ay) * t)) landHits++; }
  if (landHits / (N - 1) > 0.4) continue;
  seaLinks.add(key(P.id, Q.id));
}
// keep sea graph sparse: drop a link if a 2-hop sea path exists that is not much longer
const seaList = [...seaLinks].map(k => k.split('|'));
const byId = Object.fromEntries(provs.map(p => [p.id, p]));
const dist = (a, b) => Math.hypot(byId[a].ax - byId[b].ax, byId[a].ay - byId[b].ay);
const seaN = {}; for (const [a, b] of seaList) { (seaN[a] ||= new Set()).add(b); (seaN[b] ||= new Set()).add(a); }
const finalSea = [];
for (const [a, b] of seaList) {
  const dab = dist(a, b); let redundant = false;
  for (const c of seaN[a]) if (c !== b && (seaN[c]?.has(b) || landAdj.has(key(c, b))) && dist(a, c) + dist(c, b) < dab * 1.12) { redundant = true; break; }
  if (!redundant) finalSea.push([a, b]);
}
console.log('land adj', landAdj.size, 'sea links', seaLinks.size, '->', finalSea.length);

// ---- output
const r1 = v => Math.round(v * 10) / 10;
const flat = ring => ring.flatMap(([x, y]) => [r1(x), r1(y)]);
const out = {
  w: W, h: H,
  land: landMP.map(poly => poly.map(flat)),
  provinces: provs.map(p => ({
    id: p.id, name: p.name, terrain: p.terrain, res: p.res, owner: p.owner, level: p.level, capital: p.capital, wild: p.wild,
    ax: r1(p.ax), ay: r1(p.ay), coastal: p.coastal, area: Math.round(p.area),
    poly: p.mp.map(poly => poly.map(r => flat(dp(r, 0.5)))),
  })),
  adj: [...landAdj].map(k => k.split('|')),
  sea: finalSea,
  lonlat: { lonMin, lonMax, latMin, latMax },
};
// connectivity report
const nbr = {}; for (const [a, b] of [...out.adj, ...out.sea]) { (nbr[a] ||= []).push(b); (nbr[b] ||= []).push(a); }
for (const p of provs) if (!p.wild && !(nbr[p.id] || []).filter(n => !byId[n].wild).length) console.warn('!! isolated', p.id);
fs.mkdirSync('../game/src/data', { recursive: true });
fs.writeFileSync('../game/src/data/map.js', 'export const MAP = ' + JSON.stringify(out) + ';\n');
fs.writeFileSync('/tmp/adj_report.json', JSON.stringify({ adj: out.adj, sea: out.sea }, null, 0));
console.log('written', (fs.statSync('../game/src/data/map.js').size / 1024).toFixed(0), 'KB');
