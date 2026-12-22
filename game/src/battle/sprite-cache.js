// Offscreen sprite atlas. Every picture (a soldier pose, a tree, a stretch of wall) is drawn once with vector
// shapes, packed into shared pages, and afterwards only copied with drawImage.
// Copies come from few large images, which lets the GPU draw thousands of men in one go.
const PAGE = 2048;
const MAX_PAGES = 12; // 2048 × 2048 × 4 bytes × 12 = 201 MB, the budget in docs/design/art-direction-25d.md

let pages = [], cur = null, gen = 0, cells = new Map(), sheets = new Map();

function newPage() {
  if (pages.length >= MAX_PAGES) resetSprites();
  const c = document.createElement('canvas'); c.width = c.height = PAGE;
  cur = { c, g: c.getContext('2d'), shelves: [], y: 0 };
  pages.push(cur);
}
function alloc(w, h) {
  if (w > PAGE || h > PAGE) { const c = document.createElement('canvas'); c.width = w; c.height = h; return { c, g: c.getContext('2d'), x: 0, y: 0 }; }
  const hh = Math.ceil(h / 8) * 8;
  if (!cur) newPage();
  for (let tries = 0; tries < 2; tries++) {
    for (const s of cur.shelves) if (s.h >= hh && s.h <= hh * 1.3 + 8 && s.x + w <= PAGE) { const x = s.x; s.x += w; return { c: cur.c, g: cur.g, x, y: s.y }; }
    if (cur.y + hh <= PAGE) { const s = { y: cur.y, h: hh, x: w }; cur.shelves.push(s); cur.y += hh; return { c: cur.c, g: cur.g, x: 0, y: s.y }; }
    newPage();
  }
  throw new Error('sprite atlas: no room'); // unreachable: a fresh page always fits a cell of at most PAGE
}
// box: [width, height, originX, originY] in world units; draw(g) paints around the origin.
function bake(box, scale, draw) {
  const w = Math.ceil(box[0] * scale) + 2, h = Math.ceil(box[1] * scale) + 2;
  const p = alloc(w, h), g = p.g;
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  g.beginPath(); g.rect(p.x, p.y, w, h); g.clip();
  const ox = Math.round(box[2] * scale) + 1, oy = Math.round(box[3] * scale) + 1;
  g.setTransform(scale, 0, 0, scale, p.x + ox, p.y + oy);
  g.lineCap = 'round'; g.lineJoin = 'round';
  draw(g); g.restore();
  return { c: p.c, x: p.x, y: p.y, w, h, ox, oy, scale };
}
// One picture under a string key.
export function sprite(key, scale, box, draw) {
  const k = key + '@' + scale;
  let s = cells.get(k);
  if (!s) { s = bake(box, scale, draw); cells.set(k, s); }
  return s;
}
// A sheet holds all poses of one look; its cells are looked up by number, without building strings.
export function sheet(key, scale, n) {
  const k = key + '@' + scale;
  let s = sheets.get(k);
  if (!s) { s = { gen, scale, cells: new Array(n) }; sheets.set(k, s); }
  return s;
}
export function sheetCell(s, i, box, draw) {
  if (s.gen !== gen) { s.gen = gen; s.cells.fill(undefined); }
  return s.cells[i] || (s.cells[i] = bake(box, s.scale, draw));
}
// The cell if it is already drawn, without drawing it.
export function peekCell(s, i) { return s.gen === gen ? s.cells[i] : undefined; }
export function peekSprite(key, scale) { return cells.get(key + '@' + scale); }
export const cacheGen = () => gen;
export function resetSprites() { pages = []; cur = null; gen++; cells = new Map(); sheets = new Map(); }
export function spriteStats() { return { pages: pages.length, mb: pages.length * PAGE * PAGE * 4 / 1048576, cells: cells.size, sheets: sheets.size }; }
