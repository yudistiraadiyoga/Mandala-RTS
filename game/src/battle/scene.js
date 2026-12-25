// Draws the battlefield in 2.5D: ground, soldiers and buildings sorted from back to front, missiles, smoke,
// weather and banners. battle/view.js owns the camera and the controls; this file only reads the simulation.
import { FACTIONS } from '../data/factions.js';
import { drawIcon, UI_ICONS } from '../ui/icons.js';
import { FORMATIONS } from '../data/combat.js';
import { drawStandard, drawEmblem, emblemOf, inkOn } from '../ui/heraldry.js';
import { clamp, rgba, shade } from '../core/util.js';
import { audio } from '../audio.js';
import * as TR from './terrain.js';
import { Ground, K, PAD } from './projection.js';
import { paintGround, buildStatics, GS } from './terrainart.js';
import { lookOf, lookSheet, lookCell, frameOf, dirOf, DIRS } from './sprites.js';
import { ENGINES, FLAME_BOX, flame } from './townart.js';
import { Arch } from '../ui/arch25d.js';
import { sprite, peekCell, peekSprite, cacheGen, resetSprites } from './sprite-cache.js';

const TAU = Math.PI * 2;
const FALL = 0.55;      // seconds a man takes to fall
const BAKE_MS = 5;      // time per frame for drawing sprites at a new zoom step; until then the old ones are scaled
const MAXN = 16384;
export const FLAG = { w: 26, h: 58 };
// Sprites are drawn at a few fixed scales, so the cache stays small.
export const quant = s => clamp(s < 1.5 ? Math.round(s * 8) / 8 : s < 2 ? Math.round(s * 4) / 4 : Math.round(s * 2) / 2, 0.25, 4);
const MARKS = {};
const PUFF = { dust: '#c2a773', smoke: '#e6e4dc', soot: '#4c443a', fire: '#ffb24a', flash: '#ffe9a8', mud: '#6d5a3c' };

export class Scene {
  constructor(view) {
    this.v = view; this.T = view.T; this.sim = view.sim;
    this.ground = new Ground(this.T);
    this.art = this.old = 0; this.dying = []; this.parts = []; this.lastCorpse = 0; this.fadeT = 0;
    this.wind = this.T.season === 'barat' ? 11 : -11; // the west monsoon blows eastward
    this.byId = new Map(this.sim.units.map(u => [u.id, u]));
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.prepare();
  }
  // The picture itself. battle3d/scene3d.js replaces this with a WebGL scene and keeps the marks and banners drawn here.
  prepare() {
    const p = paintGround(this.T, this.ground);
    this.canvas = p.canvas; this.mini = p.mini; this.gctx = p.canvas.getContext('2d');
    // half-size copy for the far view: cheaper to draw and free of shimmer
    const hc = this.half = document.createElement('canvas'); hc.width = p.canvas.width / 2; hc.height = p.canvas.height / 2; this.hctx = hc.getContext('2d'); this.hctx.imageSmoothingQuality = 'high'; this.hctx.drawImage(p.canvas, 0, 0, hc.width, hc.height);
    this.statics = buildStatics(this.T);
    for (const s of this.statics) { s.a = 1; s.gz = this.ground.h(s.x, s.y); }
    for (const s of this.statics) if (s.pic) s.first = { key: s.key, box: s.box, draw: s.draw };
    this.X = new Float32Array(MAXN); this.Y = new Float32Array(MAXN); this.A = new Float32Array(MAXN); this.B = new Uint16Array(MAXN);
    this.C = new Array(MAXN); this.order = new Uint16Array(MAXN); this.count = new Uint16Array(TR.BH + 130);
  }
  stepped() {} // after every simulation step
  dispose() { resetSprites(); } // the atlas belongs to one battle

  // ---------- particles ----------
  add(p) { if (this.parts.length < 700) this.parts.push(p); }
  sparks(x, y, n) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = 30 + Math.random() * 60; this.add({ k: 'spark', x: x + (Math.random() - 0.5) * 20, y: y + (Math.random() - 0.5) * 10, z: 7, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6, vz: 30, life: 0.25 + Math.random() * 0.2, age: 0 }); } }
  debris(x, y) { for (let i = 0; i < 16; i++) { const a = Math.random() * TAU, v = 20 + Math.random() * 50; this.add({ k: 'dirt', x, y, z: 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 40 + Math.random() * 60, life: 0.7 + Math.random() * 0.4, age: 0, r: 1.2 + Math.random() * 1.8 }); } for (let i = 0; i < 3; i++) this.puff('mud', x, y, 4, 9, 1.3); }
  puff(col, x, y, z, r, life, vx = 0, vy = 0) { this.add({ k: 'puff', col, x: x + (Math.random() - 0.5) * r, y: y + (Math.random() - 0.5) * r * 0.6, z, vx: vx + this.wind * 0.5, vy, vz: 5, life, age: 0, r }); }
  muzzle(e) {
    const u = this.sim.units.find(x => x.side === e.side && Math.abs(x.x - e.x) < 1 && Math.abs(x.y - e.y) < 1); if (!u) return;
    const fx = Math.cos(u.a), fy = Math.sin(u.a), art = e.cls === 'art', sold = u.soldiers.filter(s => s.alive), n = art ? (u.guns || 1) : Math.min(16, sold.length);
    for (let i = 0; i < n; i++) {
      let x, y; if (art) [x, y] = this.sim.slot(u, i); else { const s = sold[Math.floor(Math.random() * sold.length)]; x = s.x; y = s.y; }
      const l = art ? 15 : 7;
      this.add({ k: 'puff', col: 'flash', x: x + fx * l, y: y + fy * l, z: art ? 7 : 8, vx: 0, vy: 0, vz: 0, life: 0.12 + Math.random() * 0.08, age: -Math.random() * 0.15, r: art ? 11 : 4 });
    }
  }
  update(dt, sdt) {
    const S = this.sim;
    if (sdt > 0 && S.phase === 'battle') { // dust behind horsemen and running men, spray in wet ground
      for (const u of S.units) {
        if (u.state === 'gone' || u.speedNow < 22) continue;
        const wet = TR.inMarsh(this.T, u.x, u.y), rate = (u.mount === 'horse' ? 22 : u.mount === 'ele' ? 12 : u.run ? 6 : 0) * sdt * (this.T.rain ? 0.3 : 1);
        if (Math.random() > rate) continue;
        const l = (Math.random() - 0.5) * u.w, c = Math.cos(u.a), s = Math.sin(u.a);
        this.puff(wet || this.T.rain ? 'mud' : 'dust', u.x - c * u.d / 2 - s * l, u.y - s * u.d / 2 + c * l, 2, u.mount === 'ele' ? 15 : 10, 1.7, -c * 8, -s * 8);
      }
    }
    let n = 0;
    for (const p of this.parts) {
      p.age += sdt; if (p.age >= p.life) continue;
      this.parts[n++] = p; if (p.age < 0) continue;
      p.x += p.vx * sdt; p.y += p.vy * sdt; p.z += p.vz * sdt; p.vx *= 1 - 2 * sdt; p.vy *= 1 - 2 * sdt;
      if (p.k !== 'puff') { p.vz -= 160 * sdt; if (p.z < 0) { p.z = 0; p.vx = p.vy = p.vz = 0; } }
    }
    this.parts.length = n;
    if ((this.fadeT -= dt) < 0) { this.fadeT = 0.2; this.fade(); if (S.siege) this.syncTown(); }
    if (S.siege?.on && sdt > 0) for (const c of S.siege.on) if (c.heat > 0 && Math.random() < sdt * 0.5) this.puff(Math.random() < 0.6 ? 'soot' : 'smoke', c.x, c.y, 22, 9, 2.6, this.wind);
    for (const s of this.statics) if (s.to !== undefined && s.a !== s.to) s.a = Math.abs(s.a - s.to) < 0.04 ? s.to : s.a + (s.to - s.a) * Math.min(1, dt * 7);
  }
  // Walls crack, gates splinter, houses burn down; ladders and siege towers stay where they were raised.
  syncTown() {
    for (const s of this.statics) { if (!s.pic) continue; const p = s.pic() || s.first; if (p.key !== s.key) { s.key = p.key; s.box = p.box; s.draw = p.draw; s.c = null; } }
    for (const p of this.T.parts) if (p.stair && !p.drawn) { p.drawn = true; const e = ENGINES[p.stair], x = p.x + p.nx * 16, y = p.y + p.ny * 18 + 3; this.statics.push({ x, y, key: 'eng|' + p.stair, box: e.box, draw: g => e.draw(new Arch(g, K)), r: 0, a: 1, gz: this.ground.h(x, y), part: p, stair: true }); }
    for (const s of this.statics) if (s.stair) s.hide = s.part.down;
  }
  // Trees and houses turn see-through while men stand among or behind them.
  // Looks at statics[from..to) only, so that a caller can spread one round over several frames.
  fade(from = 0, to = this.statics.length) {
    const units = this.sim.units.filter(u => u.state !== 'gone').map(u => ({ u, c: Math.cos(u.a), n: Math.sin(u.a) }));
    for (let i = from; i < Math.min(to, this.statics.length); i++) {
      const s = this.statics[i];
      if (s.cover) { // walls and gatehouses: only for men right behind them (north), as deep as the picture reaches
        const [w, deep] = s.cover; s.to = 1;
        for (const o of units) { const u = o.u, c = Math.abs(o.c), n = Math.abs(o.n), hx = (u.d * c + u.w * n) / 2, hy = (u.d * n + u.w * c) / 2; if (Math.abs(u.x - s.x) < hx + w && u.y - hy < s.y - 4 && u.y + hy > s.y - deep) { s.to = 0.62; break; } }
        continue;
      }
      if (!s.r) continue; s.to = 1;
      const y = s.y - s.r * 0.8;
      for (const { u, c, n } of units) {
        const dx = s.x - u.x, dy = y - u.y, R = s.r + 8; if (Math.abs(dx) > 260 || Math.abs(dy) > 260) continue;
        if (Math.abs(dx * c + dy * n) < u.d / 2 + R && Math.abs(dy * c - dx * n) < u.w / 2 + R) { s.to = 0.42; break; }
      }
    }
  }

  // ---------- sprites at the current zoom step ----------
  zoomStep(S) {
    const q = quant(S), c = this.v.cam, t = this.v.camT;
    if (!this.art) this.art = this.old = q;
    else if (q !== this.art && (Math.abs(t.z - c.z) < c.z * 0.02 || S / this.art > 1.7 || S / this.art < 0.55)) { this.old = this.art; this.art = q; }
    this.t0 = performance.now(); this.late = false;
  }
  busy() { return this.late || (this.late = performance.now() - this.t0 > BAKE_MS); }
  man(L, i) {
    if (L.sa !== this.art) { L.so = L.sa === this.old ? L.sh : null; L.sa = this.art; L.sh = lookSheet(L, this.art); }
    let c = peekCell(L.sh, i); if (c) return c;
    if (L.so && this.busy() && (c = peekCell(L.so, i))) return c;
    return lookCell(L.sh, L, (i / DIRS) | 0, i % DIRS);
  }
  thing(s) {
    const g = cacheGen();
    if (s.c && s.cs === this.art && s.cg === g) return s.c;
    if (s.c && s.cg === g && !peekSprite(s.key, this.art) && this.busy()) return s.c;
    s.cs = this.art; s.cg = g; return s.c = sprite(s.key, this.art, s.box, s.draw);
  }
  put(cell, X, Y, y, a) { const n = this.n; if (n >= MAXN) return; this.C[n] = cell; this.X[n] = X; this.Y[n] = Y; this.A[n] = a; this.B[n] = y < 0 ? 0 : y > TR.BH + 120 ? TR.BH + 120 : y; this.n = n + 1; }

  // ---------- one frame ----------
  render() {
    const v = this.v, ctx = v.ctx, S = this.sim, dpr = v.dpr, al = v.al, sc = v.cam.z * dpr, WD = v.W * dpr, HD = v.H * dpr, G = this.ground;
    for (const u of S.units) { u.rx = u.px + (u.x - u.px) * al; u.ry = u.py + (u.y - u.py) * al; u.ra = u.pa + angd(u.pa, u.a) * al; }
    const sh = this.calm ? 0 : v.shake * dpr, ox = WD / 2 - v.cam.x * sc + (Math.random() - 0.5) * sh, oy = HD / 2 - v.cam.y * K * sc + (Math.random() - 0.5) * sh;
    this.ox = ox; this.oy = oy; this.sc = sc;
    this.zoomStep(sc);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
    ctx.fillStyle = '#23241a'; ctx.fillRect(0, 0, WD, HD);
    this.stampCorpses();
    // the visible part of the ground
    { const far = sc <= 1.01, src = far ? this.half : this.canvas, q = far ? GS / 2 : GS, one = Math.abs(sc - q) < 1e-6; ctx.imageSmoothingEnabled = !one;
      const x0 = Math.max(0, Math.floor(-ox / sc * q)), y0 = Math.max(0, Math.floor((-oy / sc + PAD) * q)), x1 = Math.min(src.width, Math.ceil((WD - ox) / sc * q)), y1 = Math.min(src.height, Math.ceil(((HD - oy) / sc + PAD) * q));
      let X = x0 / q * sc + ox, Y = (y0 / q - PAD) * sc + oy; if (one) { X = Math.round(X); Y = Math.round(Y); }
      if (x1 > x0 && y1 > y0) ctx.drawImage(src, x0, y0, x1 - x0, y1 - y0, X, Y, (x1 - x0) / q * sc, (y1 - y0) / q * sc); ctx.imageSmoothingEnabled = true; }
    this.groundMarks(ctx);
    // collect everything that stands upright, then draw it from north to south
    this.n = 0; const M = 70 * sc;
    for (const s of this.statics) { const X = s.x * sc + ox, Y = (s.y * K - s.gz) * sc + oy; if (X < -M * 1.4 || X > WD + M * 1.4 || Y < -20 || Y > HD + M * 1.6 || s.hide) continue; this.put(this.thing(s), X, Y, s.y, s.a); }
    for (const c of this.dying) { const e = 1 - (1 - clamp((v.rt - c.born) / FALL, 0, 1)) ** 2, x = c.x + (c.vx || 0) * 0.08 * e, y = c.y + (c.vy || 0) * 0.08 * e; this.put(this.man(c.L, (e < 0.6 ? 8 : 9) * DIRS + c.dir), x * sc + ox, G.sy(x, y) * sc + oy, y, 1); }
    const list = this.list = S.units.filter(u => u.state !== 'gone').sort((a, b) => a.ry - b.ry);
    for (const u of list) { const r = Math.max(u.w, u.d) / 2 + 60, X = u.rx * sc + ox, Y = G.sy(u.rx, u.ry) * sc + oy, m = r * sc; if (X > -m && X < WD + m && Y > -m && Y < HD + m) this.collect(u, sc, ox, oy, WD, HD, al); }
    if (S.siege?.on) { // flames, eight pictures each, among the houses they consume
      const fr = this.calm ? 0 : Math.floor(performance.now() / 90);
      for (const c of S.siege.on) { if (c.heat <= 0) continue; const X = c.x * sc + ox, Y = G.sy(c.x, c.y) * sc + oy; if (X < -M || X > WD + M || Y < -M || Y > HD + M) continue; const v = c.k % 4, f = (fr + c.k) % 8; this.put(sprite(`flame|${v}|${f}`, this.art, FLAME_BOX, g => flame(g, v, f, 8)), X, Y, c.y + 9, 0.92); }
    }
    this.flush(ctx, sc);
    this.missiles(ctx); this.effects(ctx); this.weather(ctx);
    if (S.siege) this.points(ctx);
    for (const u of list) this.banner(ctx, u);
  }
  collect(u, sc, ox, oy, WD, HD, al) {
    const G = this.ground, col = this.v.colors[u.side], looks = u._looks || (u._looks = this.looks(u, col)), M = 40 * sc, a = u.state === 'ready' ? 1 : 0.82;
    const guard = u.state === 'ready' && (u.engaged.length > 0 || (u.def.range && u.reload < 1.2 && u.speedNow < 4 && u.rangedTarget));
    if (u.mount === 'gun') { const dir = dirOf(u.ra), n = u.guns || 1, dx = u.rx - u.x, dy = u.ry - u.y; for (let g = 0; g < n; g++) { let [x, y] = this.sim.slot(u, g); x += dx; y += dy; this.put(this.man(looks[3], dir), x * sc + ox, G.sy(x, y) * sc + oy, y, a); } }
    if (u.gear && u.state === 'ready') { const e = ENGINES[u.gear], c = Math.cos(u.ra), s = Math.sin(u.ra), side = Math.abs(c) > 0.7, x = u.rx + c * (u.d / 2 + 8), y = u.ry + s * (u.d / 2 + 8) + 8; this.put(sprite(`eng|${u.gear}|${side ? 1 : 0}`, this.art, e.box, g => e.draw(new Arch(g, K), side)), x * sc + ox, G.sy(x, y) * sc + oy, y, 1); }
    if (u.isGen && !(u._cmd && u._cmd.alive)) u._cmd = u.soldiers.find(s => s.alive);
    const list = u.soldiers;
    for (let i = 0; i < list.length; i++) {
      const s = list[i]; if (!s.alive) continue;
      const x = s.px + (s.x - s.px) * al, y = s.py + (s.y - s.py) * al, X = x * sc + ox, Y = G.sy(x, y) * sc + oy;
      if (X < -M || X > WD + M || Y < -M || Y > HD + M) continue;
      const L = u.isGen ? (s === u._cmd ? looks[2] : i % 6 === 3 ? looks[1] : looks[0]) : i % 40 === 20 ? looks[1] : looks[0];
      this.put(this.man(L, frameOf(Math.hypot(s.vx, s.vy), s, guard) * DIRS + dirOf(s.h)), X, Y, y, a);
    }
  }
  looks(u, col) {
    const L = lookOf(u, col);
    if (u.mount === 'gun') { const crew = { ...L, mount: 'foot', cls: 'crew', arms: 'crew', shield: null, machine: null }; return [crew, crew, crew, L]; }
    return [L, u.mount === 'ele' ? L : { ...L, role: 1 }, { ...L, role: 2 }];
  }
  // counting sort by the ground line, then one image copy per figure
  flush(ctx, sc) {
    const n = this.n, B = this.B, cnt = this.count, ord = this.order, C = this.C, X = this.X, Y = this.Y, A = this.A;
    cnt.fill(0); for (let i = 0; i < n; i++) cnt[B[i] + 1]++; for (let i = 1; i < cnt.length; i++) cnt[i] += cnt[i - 1]; for (let i = 0; i < n; i++) ord[cnt[B[i]]++] = i;
    let ga = 1, smooth = true; ctx.imageSmoothingEnabled = true;
    for (let k = 0; k < n; k++) {
      const i = ord[k], c = C[i], r = sc / c.scale; if (A[i] !== ga) ctx.globalAlpha = ga = A[i];
      if ((r !== 1) !== smooth) ctx.imageSmoothingEnabled = smooth = r !== 1;
      if (r === 1) ctx.drawImage(c.c, c.x, c.y, c.w, c.h, Math.round(X[i]) - c.ox, Math.round(Y[i]) - c.oy, c.w, c.h);
      else ctx.drawImage(c.c, c.x, c.y, c.w, c.h, X[i] - c.ox * r, Y[i] - c.oy * r, c.w * r, c.h * r);
    }
    ctx.globalAlpha = 1; ctx.imageSmoothingEnabled = true; for (let i = 0; i < n; i++) C[i] = null;
  }
  stampCorpses() {
    const cs = this.sim.corpses, rt = this.v.rt;
    for (; this.lastCorpse < cs.length; this.lastCorpse++) {
      const c = cs[this.lastCorpse], u = this.byId.get(c.unit), looks = u._looks || (u._looks = this.looks(u, this.v.colors[u.side]));
      this.dying.push({ ...c, born: rt, L: looks[0], dir: dirOf(c.a || 0) });
      const gore = audio.settings.gore; for (let k = gore === 'off' ? 3 : gore === 'penuh' ? -4 : 0; k < 3; k++) this.add({ k: 'blood', x: c.x, y: c.y, z: 7, vx: (Math.random() - 0.5) * 30 + (c.vx || 0) * 0.3, vy: (Math.random() - 0.5) * 20, vz: 20, life: 0.45, age: 0 });
    }
    let n = 0; const g = this.gctx;
    for (const c of this.dying) {
      if (rt - c.born < FALL) { this.dying[n++] = c; continue; }
      const x = c.x + (c.vx || 0) * 0.08, y = c.y + (c.vy || 0) * 0.08, X = x * GS, Y = (this.ground.sy(x, y) + PAD) * GS, k = lookCell(lookSheet(c.L, GS), c.L, 9, c.dir), big = c.mount === 'ele' ? 2.6 : c.mount === 'horse' ? 1.6 : 1;
      if (audio.settings.gore !== 'off') { const r = audio.settings.gore === 'penuh' ? big * 1.4 : big; g.fillStyle = 'rgba(88,20,12,0.3)'; g.beginPath(); g.ellipse(X, Y, 9 * r, 5 * r, 0, 0, TAU); g.fill(); }
      g.globalAlpha = 0.9; g.drawImage(k.c, k.x, k.y, k.w, k.h, Math.round(X) - k.ox, Math.round(Y) - k.oy, k.w, k.h); g.globalAlpha = 1;
      const bx = Math.max(0, (Math.round(X) - 80) & ~1), by = Math.max(0, (Math.round(Y) - 80) & ~1); // the same patch in the far copy
      this.hctx.drawImage(this.canvas, bx, by, 160, 160, bx / 2, by / 2, 80, 80);
    }
    this.dying.length = n;
  }

  // ---------- marks painted on the ground ----------
  ring(ctx, x, y, r, a = 1) { const [X, Y] = this.at(x, y), R = r * this.sc; ctx.ellipse(X, Y, R, R * K, 0, -Math.PI / 2, -Math.PI / 2 + TAU * a); }
  at(x, y) { return [x * this.sc + this.ox, this.ground.sy(x, y) * this.sc + this.oy]; }
  to(ctx, x, y, move) { const X = x * this.sc + this.ox, Y = this.ground.sy(x, y) * this.sc + this.oy; move ? ctx.moveTo(X, Y) : ctx.lineTo(X, Y); }
  way(ctx, x0, y0, x1, y1, move = true) { const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 60)); if (move) this.to(ctx, x0, y0, true); for (let i = 1; i <= n; i++) this.to(ctx, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n); }
  obb(ctx, x, y, a, w, d, corners) {
    const c = Math.cos(a), s = Math.sin(a), p = (r, f) => [x + f * c - r * s, y + f * s + r * c], W = w / 2, D = d / 2;
    if (!corners) { const q = [p(-W, D), p(W, D), p(W, -D), p(-W, -D)]; q.forEach((e, i) => { const n = q[(i + 1) % 4]; this.way(ctx, e[0], e[1], n[0], n[1], i === 0); }); return; }
    const cw = Math.min(W * 0.66, 14), cd = Math.min(D * 0.66, 10);
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { this.to(ctx, ...p(i * (W - cw), j * D), true); this.to(ctx, ...p(i * W, j * D)); this.to(ctx, ...p(i * W, j * (D - cd))); }
  }
  groundMarks(ctx) {
    const v = this.v, S = this.sim, px = v.dpr;
    if (S.phase === 'deploy') {
      const z = S.deployZone(v.player); ctx.beginPath(); this.way(ctx, z.x0, z.y0, z.x1, z.y0); this.way(ctx, z.x1, z.y0, z.x1, z.y1, false); this.way(ctx, z.x1, z.y1, z.x0, z.y1, false); this.way(ctx, z.x0, z.y1, z.x0, z.y0, false);
      ctx.fillStyle = 'rgba(232,198,104,0.1)'; ctx.fill(); ctx.setLineDash([14 * px, 10 * px]); ctx.strokeStyle = `rgba(240,208,116,${this.calm ? 0.8 : 0.65 + 0.25 * Math.sin(performance.now() / 400)})`; ctx.lineWidth = 2 * px; ctx.stroke(); ctx.setLineDash([]);
    }
    const mine = S.units.filter(u => u.state !== 'gone' && u.side === v.player), sel = mine.filter(u => u.selected);
    if (v.cam.z > 0.5) { ctx.strokeStyle = rgba(shade(v.colors[v.player], 0.35), 0.5); ctx.lineWidth = px; ctx.beginPath(); for (const u of mine) if (!u.selected) this.obb(ctx, u.rx, u.ry, u.ra, u.w + 6, u.d + 6, true); ctx.stroke(); }
    if (sel.length) {
      ctx.beginPath(); for (const u of sel) this.obb(ctx, u.rx, u.ry, u.ra, u.w + 12, u.d + 12, false); ctx.fillStyle = 'rgba(255,232,140,0.13)'; ctx.fill(); ctx.strokeStyle = 'rgba(30,22,6,0.55)'; ctx.lineWidth = 4 * px; ctx.stroke(); ctx.strokeStyle = 'rgba(255,232,140,0.95)'; ctx.lineWidth = 1.8 * px; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,232,140,0.65)'; ctx.lineWidth = 1.6 * px; ctx.setLineDash([7 * px, 6 * px]); ctx.beginPath(); for (const u of sel) { let x = u.rx, y = u.ry; for (const p of u.path) { this.way(ctx, x, y, p[0], p[1]); [x, y] = p; } } ctx.stroke(); ctx.setLineDash([]);
      ctx.lineWidth = 1.3 * px; ctx.beginPath(); for (const u of sel) if (u.path.length) { const f = u.path[u.path.length - 1]; this.obb(ctx, f[0], f[1], u.destA ?? u.a, u.w, u.d, false); } ctx.stroke();
      ctx.strokeStyle = 'rgba(232,80,56,0.8)'; ctx.lineWidth = 2 * px; ctx.beginPath(); for (const u of sel) if (u.order?.type === 'attack' && S.alive(u.order.target)) { const t = u.order.target; this.way(ctx, u.rx, u.ry, t.rx ?? t.x, t.ry ?? t.y); } ctx.stroke();
    }
    if (v.marks) { const tn = performance.now(); v.marks = v.marks.filter(m => tn - m.t < 650); for (const m of v.marks) { const k = (tn - m.t) / 650, [X, Y] = this.at(m.x, m.y); ctx.strokeStyle = m.color; ctx.globalAlpha = 1 - k; ctx.lineWidth = 2 * px; for (const r of [0, 0.35]) { const e = (8 + clamp(k - r, 0, 1) * 26) * px; ctx.beginPath(); ctx.ellipse(X, Y, e, e * K, 0, 0, TAU); ctx.stroke(); } ctx.globalAlpha = 1; } }
    const Q = S.siege;
    if (Q) { // the ring around the city centre fills while it is being taken, then while it is held
      const q = Q.centre, p = Q.hold > 0 && q.own === 0 ? Q.hold / Q.limit : q.prog / q.need, ring = (a, w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w * px; ctx.beginPath(); this.ring(ctx, q.x, q.y, q.r, a); ctx.stroke(); };
      ring(1, 3, 'rgba(20,16,10,0.4)'); ring(1, 1.4, rgba(shade(v.colors[q.own], 0.3), 0.8)); if (p > 0) ring(clamp(p, 0, 1), 4, rgba(v.colors[q.own === 0 && Q.hold > 0 && !q.prog ? 0 : 1 - q.own], 0.95));
      const aim = v.hoverPart; if (aim && !aim.down) { ctx.strokeStyle = 'rgba(255,110,70,0.9)'; ctx.lineWidth = 3.4 * px; ctx.beginPath(); if (aim.kind === 'tower') { const [x, y] = this.at(aim.x, aim.y); ctx.ellipse(x, y, 24 * this.sc, 24 * K * this.sc, 0, 0, TAU); } else this.way(ctx, aim.x0 + aim.nx * 14, aim.y0 + aim.ny * 16, aim.x1 + aim.nx * 14, aim.y1 + aim.ny * 16); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(232,80,56,0.8)'; ctx.lineWidth = 2 * px; ctx.beginPath(); for (const u of sel) if (u.order?.part) this.way(ctx, u.rx, u.ry, u.order.part.x, u.order.part.y); ctx.stroke();
    }
    const d = v.mouse.down;
    if (d && d.line) {
      const mx = v.mouse.wx, my = v.mouse.wy, L = Math.hypot(mx - d.wx, my - d.wy) || 1, fx = (my - d.wy) / L, fy = -(mx - d.wx) / L, cx = (d.wx + mx) / 2, cy = (d.wy + my) / 2;
      ctx.strokeStyle = 'rgba(255,232,140,0.9)'; ctx.lineWidth = 3 * px; ctx.beginPath(); this.way(ctx, d.wx, d.wy, mx, my); this.way(ctx, cx, cy, cx + fx * 40, cy + fy * 40); this.way(ctx, cx + fx * 28 - fy * 10, cy + fy * 28 + fx * 10, cx + fx * 40, cy + fy * 40); this.way(ctx, cx + fx * 40, cy + fy * 40, cx + fx * 28 + fy * 10, cy + fy * 28 - fx * 10, false); ctx.stroke();
    }
  }

  // ---------- missiles, smoke and fire ----------
  missiles(ctx) {
    const now = this.v.rt, G = this.ground, sc = this.sc, ox = this.ox, oy = this.oy, px = Math.max(this.v.dpr, sc);
    const P = [[], [], []], sh = [];
    for (const p of this.sim.projectiles) {
      if (now < p.t0 || now > p.t1) continue;
      if (p.g0 === undefined) { p.g0 = G.h(p.x0, p.y0) + 8; p.g1 = G.h(p.x1, p.y1) + 5; }
      const k = (now - p.t0) / (p.t1 - p.t0), b = Math.max(0, k - (p.kind === 'arrow' ? 9 : 14) / Math.max(40, Math.hypot(p.x1 - p.x0, p.y1 - p.y0)));
      const pos = q => { const x = p.x0 + (p.x1 - p.x0) * q, y = p.y0 + (p.y1 - p.y0) * q; return [x * sc + ox, (y * K - p.g0 - (p.g1 - p.g0) * q - Math.sin(q * Math.PI) * p.h) * sc + oy, y]; };
      const a = pos(k), e = pos(b); if (a[0] < -20 || a[0] > this.v.W * this.v.dpr + 20) continue;
      if (p.kind === 'arrow') { P[0].push(e[0], e[1], a[0], a[1]); if (sc > 0.8) sh.push(a[0], (a[2] * K - p.g0) * sc + oy); }
      else if (p.kind === 'bullet') P[1].push(e[0], e[1], a[0], a[1]);
      else if (p.kind === 'rocket') { P[2].push(e[0], e[1], a[0], a[1]); if (Math.random() < 0.3) { const q = p.x0 + (p.x1 - p.x0) * k; this.add({ k: 'puff', col: 'smoke', x: q, y: a[2], z: p.g0 + Math.sin(k * Math.PI) * p.h, vx: 0, vy: 0, vz: 3, life: 1.1, age: 0, r: 4 }); } }
      else { const gy = (a[2] * K - p.g0 + 6) * sc + oy; ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(a[0], gy, 3.4 * sc, 2 * sc, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#1c1a18'; ctx.beginPath(); ctx.arc(a[0], a[1], 2.8 * sc, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.arc(a[0] - sc, a[1] - sc, 0.8 * sc, 0, TAU); ctx.fill(); }
    }
    if (sh.length) { ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.beginPath(); for (let i = 0; i < sh.length; i += 2) ctx.rect(sh[i] - px, sh[i + 1], 2.4 * px, px * 0.8); ctx.fill(); }
    const lines = (q, col, w) => { if (!q.length) return; ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); for (let i = 0; i < q.length; i += 4) { ctx.moveTo(q[i], q[i + 1]); ctx.lineTo(q[i + 2], q[i + 3]); } ctx.stroke(); };
    lines(P[0], 'rgba(38,28,18,0.92)', Math.max(1, 0.8 * sc)); lines(P[1], 'rgba(255,238,176,0.9)', Math.max(1, sc)); lines(P[2], 'rgba(255,150,40,0.95)', 1.8 * sc);
  }
  // Who holds the gates, the towers and the centre: a pennant over each, with a ring while it changes hands.
  points(ctx) {
    const v = this.v, Q = this.sim.siege, d = v.dpr;
    for (const q of Q.points) {
      if (q.kind === 'tower' && ((q.own === 1 && !q.prog) || q.part.down)) continue;
      const lift = q.kind === 'centre' ? 0 : q.kind === 'gate' && q.part && !q.part.down ? 52 : 34, [X, Y] = this.at(q.x, q.y), x = Math.round(X / d), y = Math.round(Y / d - lift * v.cam.z); if (x < -30 || y < -30 || x > v.W + 30 || y > v.H + 40) continue;
      const big = q.kind === 'centre' ? 1.5 : q.kind === 'gate' ? 1.1 : 0.8, c = v.colors[q.own];
      ctx.strokeStyle = 'rgba(16,14,10,0.9)'; ctx.lineWidth = 3 * big; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 26 * big); ctx.stroke(); ctx.strokeStyle = '#d8b04a'; ctx.lineWidth = 1.4 * big; ctx.stroke();
      ctx.fillStyle = c; ctx.strokeStyle = 'rgba(16,14,10,0.9)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + 1, y - 26 * big); ctx.lineTo(x + 17 * big, y - 21 * big); ctx.lineTo(x + 1, y - 15 * big); ctx.closePath(); ctx.fill(); ctx.stroke();
      if (q.prog > 0) { ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(12,12,18,0.75)'; ctx.beginPath(); ctx.arc(x, y - 34 * big, 7, 0, TAU); ctx.stroke(); ctx.lineWidth = 2.6; ctx.strokeStyle = v.colors[1 - q.own]; ctx.beginPath(); ctx.arc(x, y - 34 * big, 7, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(q.prog / q.need, 0, 1)); ctx.stroke(); }
    }
  }
  smokeAt(ctx, col, x, y, z, r, a) {
    if (a <= 0.01) return; const X = x * this.sc + this.ox, Y = (this.ground.sy(x, y) - z) * this.sc + this.oy, R = r * this.sc; if (X < -R || Y < -R || X > this.v.W * this.v.dpr + R || Y > this.v.H * this.v.dpr + R) return;
    const c = sprite('puff|' + col, 1, [64, 64, 32, 32], g => {
      for (const [dx, dy, q] of [[0, 0, 30], [-10, 5, 18], [11, 3, 19], [2, -10, 18]]) { const s = g.createRadialGradient(dx, dy, 0, dx, dy, q); s.addColorStop(0, rgba(PUFF[col], 0.55)); s.addColorStop(0.55, rgba(PUFF[col], 0.28)); s.addColorStop(1, rgba(PUFF[col], 0)); g.fillStyle = s; g.fillRect(dx - q, dy - q, q * 2, q * 2); }
    });
    ctx.globalAlpha = Math.min(1, a); ctx.drawImage(c.c, c.x, c.y, c.w, c.h, X - R, Y - R * 0.85, R * 2, R * 1.7);
  }
  effects(ctx) {
    const now = this.v.rt, dots = { blood: [], dirt: [] }, sp = [];
    for (const e of this.sim.effects) {
      const t = now - e.t; if (t < 0) continue; const w = this.wind * t * 0.9;
      if (e.kind === 'smoke') { const n = 5; for (let i = 0; i < n; i++) this.smokeAt(ctx, 'smoke', e.x + w + (i - n / 2 + 0.5) * (e.w || 30) / n, e.y + Math.sin(i * 2.4) * 5, 6 + t * 5, e.r * (0.7 + t * 0.35), 0.95 - t * 0.19); }
      else if (e.kind === 'dust') this.smokeAt(ctx, 'dust', e.x + w, e.y, 4 + t * 4, e.r * (1 + t), 0.75 - t * 0.55);
      else if (e.kind === 'oil') { this.smokeAt(ctx, 'soot', e.x, e.y, 4 + t * 10, e.r * (0.8 + t * 0.6), 0.9 - t * 0.4); this.smokeAt(ctx, 'fire', e.x, e.y, 2, e.r * 0.8, 1.1 - t * 1.4); this.smokeAt(ctx, 'smoke', e.x + w, e.y, 12 + t * 16, e.r * (0.7 + t), 0.7 - t * 0.35); }
      else if (e.kind === 'blast') { this.smokeAt(ctx, 'soot', e.x + w, e.y, 8 + t * 14, e.r * (0.9 + t * 1.6), 0.95 - t * 0.7); this.smokeAt(ctx, 'fire', e.x, e.y, 6, e.r * (0.7 + t * 1.6), 1.5 - t * 4); }
    }
    for (const p of this.parts) {
      if (p.age < 0) continue; const k = p.age / p.life;
      if (p.k === 'puff') this.smokeAt(ctx, p.col, p.x, p.y, p.z, p.r * (0.7 + k * 1.3), (p.col === 'flash' ? 1.4 : 0.7) * (1 - k));
      else { const X = p.x * this.sc + this.ox, Y = (this.ground.sy(p.x, p.y) - p.z) * this.sc + this.oy; if (p.k === 'spark') sp.push(X, Y, X - p.vx * 0.04 * this.sc, Y - (p.vy * K - p.vz) * 0.04 * this.sc); else dots[p.k].push(X, Y, (p.r || 1.2) * (1 - k * 0.6) * this.sc); }
    }
    ctx.globalAlpha = 1;
    for (const [k, col] of [['blood', 'rgba(128,22,14,0.85)'], ['dirt', 'rgba(78,58,36,0.95)']]) { const q = dots[k]; if (!q.length) continue; ctx.fillStyle = col; ctx.beginPath(); for (let i = 0; i < q.length; i += 3) ctx.rect(q[i], q[i + 1], q[i + 2], q[i + 2]); ctx.fill(); }
    if (sp.length) { ctx.strokeStyle = 'rgba(255,232,160,0.85)'; ctx.lineWidth = Math.max(1, 0.8 * this.sc); ctx.beginPath(); for (let i = 0; i < sp.length; i += 4) { ctx.moveTo(sp[i], sp[i + 1]); ctx.lineTo(sp[i + 2], sp[i + 3]); } ctx.stroke(); }
  }
  // Season light, haze and vignette over the whole picture. The 3D battle does the same in a shader (battle3d/pen.js).
  tint(ctx) {
    const v = this.v, W = v.W, H = v.H, T = this.T, key = W + 'x' + H + 'x' + v.dpr; if (this.gradeKey !== key) { // season light, haze and vignette in one veil, painted once per window size
      this.gradeKey = key; const q = 1 / v.dpr, c = this.veil = document.createElement('canvas'); c.width = Math.ceil(W / q); c.height = Math.ceil(H / q); const g = c.getContext('2d'), w = c.width, h = c.height;
      g.fillStyle = T.rain ? 'rgba(44,58,84,0.2)' : T.season === 'barat' ? 'rgba(70,110,90,0.05)' : 'rgba(255,196,96,0.07)'; g.fillRect(0, 0, w, h);
      const s = g.createLinearGradient(0, 0, 0, h * 0.4); s.addColorStop(0, T.fog ? 'rgba(232,232,226,0.55)' : 'rgba(226,226,210,0.13)'); s.addColorStop(1, T.fog ? 'rgba(232,232,226,0.24)' : 'rgba(226,226,210,0)'); g.fillStyle = s; g.fillRect(0, 0, w, T.fog ? h : h * 0.4);
      const r = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.5, w / 2, h / 2, Math.max(w, h) * 0.72); r.addColorStop(0, 'rgba(14,12,18,0)'); r.addColorStop(1, 'rgba(14,12,18,0.42)'); g.fillStyle = r; g.fillRect(0, 0, w, h);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(this.veil, 0, 0);
  }
  weather(ctx) {
    const v = this.v, W = v.W, H = v.H, T = this.T, tt = performance.now() / 1000; this.tint(ctx); ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
    if (T.rain) { const d = this.wind * 0.55, f = this.calm ? 0 : tt; ctx.strokeStyle = 'rgba(208,220,238,0.3)'; ctx.lineWidth = 1; ctx.beginPath(); for (let i = 0; i < 190; i++) { const x = ((i * 137.5 + f * d * 60) % (W + 100) + W + 100) % (W + 100) - 50, y = ((i * 71.3 + f * 900 + i * i) % (H + 60)) - 30; ctx.moveTo(x, y); ctx.lineTo(x - d, y - 17); } ctx.stroke(); }
    const d = v.mouse.down; if (d && d.box) { ctx.fillStyle = 'rgba(255,232,140,0.1)'; ctx.strokeStyle = 'rgba(255,232,140,0.9)'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.rect(d.sx, d.sy, v.mouse.x - d.sx, v.mouse.y - d.sy); ctx.fill(); ctx.stroke(); }
  }

  // ---------- banners ----------
  // Screen position (CSS pixels) of the foot of a unit's standard: planted in the middle of its ranks.
  flagAt(u) { const x = u.rx ?? u.x, y = u.ry ?? u.y, [X, Y] = this.at(x, y), d = this.v.dpr; return [X / d, Y / d - 9 * this.v.cam.z]; }
  banner(ctx, u) {
    const v = this.v, [sx, sy] = this.flagAt(u); if (sx < -50 || sy < -20 || sx > v.W + 50 || sy > v.H + 80) return;
    const mine = u.side === v.player, f = this.sim.sides[u.side].faction, cul = FACTIONS[f]?.culture || (f === 'rebels' ? 'rebels' : u.def.culture), cls = u.isGen ? 'gen' : u.cls, N = 8;
    const fr = this.calm ? 0 : Math.floor((performance.now() / 1000 * (u.speedNow > 20 ? 1.6 : 0.9) + u.id * 0.37) * N) % N, big = u.isGen ? 1.22 : 1, rim = u.selected ? '#ffe9a0' : mine ? '#12151f' : '#3a0f0b';
    const c = sprite(`flag|${cul}|${v.colors[u.side]}|${f}|${cls}|${rim}|${fr}`, v.dpr, [58 * big, 74 * big, 20 * big, 66 * big], g => {
      g.scale(big, big); g.translate(0, -34); const wave = k => Math.sin(fr / N * TAU - k * 3) * 1.6 * k;
      const s = drawStandard(g, cul, v.colors[u.side], rim, wave, 34); drawEmblem(g, emblemOf(f), s.ex, s.ey, 5, inkOn(v.colors[u.side]));
      g.fillStyle = rim; g.beginPath(); g.arc(0, 16, 9.4, 0, TAU); g.fill(); g.fillStyle = mine ? '#2b3550' : '#6e2018'; g.beginPath(); g.arc(0, 16, 8, 0, TAU); g.fill(); drawIcon(g, cls, 0, 16, 12.5, '#fff7e0');
    });
    ctx.drawImage(c.c, c.x, c.y, c.w, c.h, Math.round(sx - c.ox / v.dpr), Math.round(sy - c.oy / v.dpr), c.w / v.dpr, c.h / v.dpr);
    // strength and morale at the foot
    const st = u.state, mf = st !== 'ready' ? 0 : clamp(u.morale / 60, 0, 1), x0 = Math.round(sx) - 12, by = Math.round(sy) - 7;
    ctx.fillStyle = 'rgba(10,12,20,0.88)'; ctx.fillRect(x0 - 1, by - 1, 26, 8);
    ctx.fillStyle = '#ece4cf'; ctx.fillRect(x0, by, 24 * u.men / Math.max(1, u.startMen), 2.6);
    ctx.fillStyle = st !== 'ready' ? '#e0402c' : mf > 0.5 ? '#79c86a' : mf > 0.25 ? '#e8c04a' : '#e0702a'; ctx.fillRect(x0, by + 3.4, 24 * (st !== 'ready' ? 1 : Math.max(0.08, mf)), 2.6);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (st !== 'ready') { ctx.fillStyle = '#ff5a3c'; ctx.font = '700 15px "Alegreya Sans", sans-serif'; ctx.fillText('!', sx - 13, sy - 28); }
    else if (u.engaged.length) { ctx.strokeStyle = '#ffb45a'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(sx - 17, sy - 23); ctx.lineTo(sx - 11, sy - 29); ctx.moveTo(sx - 17, sy - 29); ctx.lineTo(sx - 11, sy - 23); ctx.stroke(); }
    if (st === 'ready' && u.form !== 'line') { // the formation, next to the flag
      const ic = FORMATIONS[u.form].icon, p = MARKS[ic] ??= new Path2D(UI_ICONS[ic].d); ctx.save(); ctx.translate(sx + 11, sy - 34); ctx.scale(0.5, 0.5); ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(10,12,20,0.85)'; ctx.lineWidth = 6; ctx.stroke(p); ctx.strokeStyle = u.formT > 0 ? '#9aa0ae' : '#ffe9a0'; ctx.lineWidth = 2.6; ctx.stroke(p); ctx.restore();
    }
    if (st === 'ready' && u.fatigue > 0.72) { ctx.fillStyle = '#8fc7ff'; ctx.beginPath(); ctx.moveTo(sx + 17, sy - 13); ctx.quadraticCurveTo(sx + 22, sy - 6, sx + 17, sy - 5); ctx.quadraticCurveTo(sx + 12, sy - 6, sx + 17, sy - 13); ctx.fill(); }
    if (st === 'ready' && !u.engaged.length && u.run && mine) { ctx.fillStyle = '#ffe9a0'; ctx.font = '700 13px sans-serif'; ctx.fillText('»', sx + 14, sy - 18); }
  }
}
export function angd(a, b) { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }
