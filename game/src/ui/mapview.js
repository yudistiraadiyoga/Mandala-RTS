// Campaign map rendering and input.
import { safeColors } from './prefs.js';
import { cityStyle, citySprite, cityFoot } from './citysprites.js';
import { relief, reliefSprite, reliefBox } from './mapart.js';
import { drawStandard, drawEmblem, emblemOf, inkOn } from './heraldry.js';
import { MAP } from '../data/map.js';
import { PROV, PROV_IDS, NB, SEA, WORLD_W, WORLD_H } from '../core/world.js';
import { FACTIONS, RELIGIONS } from '../data/factions.js';
import { RESOURCES, TERRAIN } from '../data/buildings.js';
import * as R from '../core/rules.js';
import * as M from '../core/military.js';
import * as D from '../core/diplomacy.js';
import { hooks as moveHooks } from '../core/military.js';
import { visible, agentSeen } from '../core/agents.js';
import { governorOf } from '../core/politics.js';
import { T } from '../i18n/index.js';
import { CLASSES } from '../data/population.js';
import { AGENTS } from '../data/agents.js';
import { iconPath } from './icons.js';
import { REGIONS, PROV_REGION, regionName } from '../data/regions.js';
import { clamp, pointInPoly, rgba, shade, makeRng } from '../core/util.js';

// The map lies tilted before the viewer: north–south distances are foreshortened by MK, cities and relief stand upright.
export const MK = 0.8;
const RES_ICON = { kuda: '🐎', gajah: '🐘', besi: '⛏', sendawa: '🧪', jati: '🌳', sutra: '🧵', porselen: '🏺', teh: '🍵', rempah: '🌿', lada: '🌶', kain: '🧶', emas: '🪙', berlian: '💎' };
// Colour scales of the map modes; the legend beside the mode buttons uses the same ones.
const RAMPS = {
  ketertiban: [[220, 70, 60], [214, 170, 60], [70, 190, 90]],
  loyalitas: [[205, 45, 40], [226, 176, 70], [50, 150, 170]],
  populasi: [[238, 220, 160], [222, 130, 62], [122, 28, 62]],
  aman: [[205, 100, 10], [236, 224, 190], [30, 110, 205]], // orange to blue, for players who cannot tell red from green
};
const SAFE_RAMPS = { ketertiban: 'aman', loyalitas: 'aman' };
const ramp = (k, t, a = 0.72) => { if (safeColors() && SAFE_RAMPS[k]) k = SAFE_RAMPS[k]; t = clamp(t, 0, 1) * 2; const i = Math.min(1, Math.floor(t)), f = t - i, A = RAMPS[k][i], B = RAMPS[k][i + 1]; return `rgba(${A.map((v, j) => Math.round(v + (B[j] - v) * f)).join(',')},${a})`; };
export function legendOf(mode) {
  if (RAMPS[mode]) return { gradient: [0, 0.5, 1].map(t => ramp(mode, t, 1)), ends: mode === 'populasi' ? [T('Jarang'), T('Padat')] : [T('Rendah'), T('Tinggi')] };
  if (mode === 'mandala') return { chips: R.RING_NAMES.map((n, i) => [ringFill()[i], n]) };
  if (mode === 'diplomasi') return { chips: [['perang', T('Perang')], ['sekutu', T('Sekutu')], ['vassal', T('Vassal')], ['dagang', T('Dagang')]].map(([k, n]) => [diploFill()[k], n]) };
  if (mode === 'kepercayaan') return { chips: Object.entries(REL_COLORS).map(([k, c]) => [c, RELIGIONS[k].name]) };
  return null;
}
const RING_FILL = ['rgba(70,170,80,0.65)', 'rgba(220,190,60,0.65)', 'rgba(210,80,50,0.65)'];
const DIPLO_FILL = { perang: 'rgba(210,60,45,0.62)', sekutu: 'rgba(70,120,210,0.6)', vassal: 'rgba(150,90,200,0.6)', penguasa: 'rgba(110,60,160,0.6)', dagang: 'rgba(90,170,110,0.55)' };
const RING_SAFE = ['rgba(30,110,205,0.65)', 'rgba(236,224,190,0.65)', 'rgba(205,100,10,0.68)'], ringFill = () => safeColors() ? RING_SAFE : RING_FILL;
const DIPLO_SAFE = { ...DIPLO_FILL, perang: 'rgba(214,94,0,0.7)', sekutu: 'rgba(0,90,190,0.65)', dagang: 'rgba(110,200,235,0.6)' }, diploFill = () => safeColors() ? DIPLO_SAFE : DIPLO_FILL;
const REL_COLORS = { hindubuddha: '#d08a3a', islam: '#3f9a5a', theravada: '#e0b030', mahayana: '#c0504a', shinto: '#d870a0', stepa: '#6a7ab8', kristen: '#e8e2cf' };

export class MapView {
  constructor(canvas, game) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.game = game;
    this.cam = { x: WORLD_W * 0.62, y: WORLD_H * 0.62, z: 0.5 };
    this.camT = { ...this.cam }; this.camV = { x: 0, y: 0 };
    this.disp = {}; this.recordMoves = false; this.waiters = [];
    moveHooks.move = (army, from, to) => { const d = this.dispOf(army); d.queue.push([PROV[to].ax, PROV[to].ay]); };
    this.mode = 'politik';
    this.paths = {};
    for (const p of MAP.provinces) {
      const path = new Path2D();
      for (const part of p.poly) for (const ring of part) { path.moveTo(ring[0], ring[1]); for (let i = 2; i < ring.length; i += 2) path.lineTo(ring[i], ring[i + 1]); path.closePath(); }
      this.paths[p.id] = path;
    }
    this.landPath = new Path2D();
    for (const part of MAP.land) for (const ring of part) { this.landPath.moveTo(ring[0], ring[1]); for (let i = 2; i < ring.length; i += 2) this.landPath.lineTo(ring[i], ring[i + 1]); this.landPath.closePath(); }
    this.buildBase();
    this.hover = null; this.hoverArmy = null; this.mouse = { x: 0, y: 0 }; this.drag = null; this.keys = new Set();
    this.bind();
    this.resize();
  }
  buildBase() {
    const sc = 0.5;
    const c = document.createElement('canvas'); c.width = Math.ceil(WORLD_W * sc); c.height = Math.ceil(WORLD_H * sc);
    const g = c.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 0, c.height);
    grd.addColorStop(0, '#24405a'); grd.addColorStop(0.6, '#1f3a54'); grd.addColorStop(1, '#1a3049');
    g.fillStyle = grd; g.fillRect(0, 0, c.width, c.height);
    const rng = makeRng(42);
    g.strokeStyle = 'rgba(190,215,230,0.07)'; g.lineWidth = 1;
    for (let i = 0; i < 1400; i++) { const x = rng() * c.width, y = rng() * c.height, w = 6 + rng() * 14; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y - 3, x + w, y); g.stroke(); }
    g.scale(sc, sc);
    // coastal glow
    g.strokeStyle = 'rgba(120,170,190,0.16)'; g.lineWidth = 40; g.lineJoin = 'round'; g.stroke(this.landPath);
    g.strokeStyle = 'rgba(150,195,205,0.22)'; g.lineWidth = 18; g.stroke(this.landPath);
    g.strokeStyle = 'rgba(200,225,220,0.35)'; g.lineWidth = 6; g.stroke(this.landPath);
    // the land has an edge: a cliff facing south and its shadow on the sea
    g.save(); g.translate(9, 13); g.fillStyle = 'rgba(8,18,30,0.4)'; g.fill(this.landPath, 'evenodd'); g.restore();
    for (let i = 8; i > 0; i--) { g.save(); g.translate(0, i); g.fillStyle = i > 5 ? '#4f3f28' : i > 2 ? '#7a6340' : '#a48a5c'; g.fill(this.landPath, 'evenodd'); g.restore(); }
    g.fillStyle = '#d8c79f'; g.fill(this.landPath, 'evenodd');
    // parchment mottling on land
    g.save(); g.clip(this.landPath, 'evenodd');
    for (let i = 0; i < 2500; i++) { const x = rng() * WORLD_W, y = rng() * WORLD_H, r = 10 + rng() * 60; g.fillStyle = rng() < 0.5 ? 'rgba(120,90,40,0.05)' : 'rgba(255,250,230,0.06)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    g.restore();
    this.base = c; this.baseScale = sc;
    // hatch pattern for wilderness
    const h = document.createElement('canvas'); h.width = h.height = 10; const hg = h.getContext('2d');
    hg.strokeStyle = 'rgba(90,75,50,0.35)'; hg.lineWidth = 1.2; hg.beginPath(); hg.moveTo(0, 10); hg.lineTo(10, 0); hg.stroke();
    this.hatch = this.ctx.createPattern(h, 'repeat');
  }
  bind() {
    const c = this.canvas;
    c.addEventListener('contextmenu', e => e.preventDefault());
    c.addEventListener('mousedown', e => { this.drag = { b: e.button, x: e.offsetX, y: e.offsetY, cx: this.cam.x, cy: this.cam.y, moved: false }; });
    this.onMove = e => {
      const r = c.getBoundingClientRect(); this.mouse.x = e.clientX - r.left; this.mouse.y = e.clientY - r.top;
      this.inside = e.target === c;
      const d = this.drag;
      if (d && (d.b === 0 || d.b === 1)) {
        if (Math.hypot(this.mouse.x - d.x, this.mouse.y - d.y) > 4) d.moved = true;
        if (d.moved) { this.cam.x = this.camT.x = d.cx - (this.mouse.x - d.x) / this.cam.z; this.cam.y = this.camT.y = d.cy - (this.mouse.y - d.y) / (this.cam.z * MK); this.clampCam(this.camT); this.clampCam(); }
      }
      if (e.target === c && !document.querySelector('.modal-back')) this.updateHover(); else if (this.hover || this.hoverArmy) { this.hover = null; this.hoverArmy = null; this.game.onHover?.(null, null, this.mouse); }
    };
    window.addEventListener('mousemove', this.onMove);
    this.onUp = e => {
      const d = this.drag; this.drag = null; if (!d || e.target !== c && !d.moved) return;
      if (d.moved) return;
      this.updateHover();
      if (d.b === 0) {
        if (this.hoverArmy) this.game.selectArmy(this.hoverArmy.id);
        else if (this.hoverAgent) this.game.selectAgent(this.hoverAgent.id);
        else if (this.hover) this.game.selectProvince(this.hover);
        else this.game.clearSelection();
      } else if (d.b === 2) {
        if (this.hover) this.game.rightClickProvince(this.hover);
      }
    };
    window.addEventListener('mouseup', this.onUp);
    c.addEventListener('wheel', e => { e.preventDefault(); this.zoomAt(e.offsetX, e.offsetY, Math.pow(1.0015, -e.deltaY)); }, { passive: false });
    c.addEventListener('mouseleave', () => { this.inside = false; });
    window.addEventListener('blur', () => { this.keys.clear(); this.inside = false; });
    c.addEventListener('dblclick', () => { if (this.hover) this.centerOn(this.hover); });
    this.onKey = e => { if (document.querySelector('.modal-back') || e.target.tagName === 'INPUT') return; this.keys.add(e.key.toLowerCase()); };
    this.onKeyUp = e => this.keys.delete(e.key.toLowerCase());
    window.addEventListener('keydown', this.onKey); window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', () => this.resize());
  }
  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1); this.dpr = dpr;
    this.W = this.canvas.clientWidth || window.innerWidth; this.H = this.canvas.clientHeight || window.innerHeight;
    this.canvas.width = this.W * dpr; this.canvas.height = this.H * dpr;
  }
  toWorld(sx, sy) { return [(sx - this.W / 2) / this.cam.z + this.cam.x, (sy - this.H / 2) / (this.cam.z * MK) + this.cam.y]; }
  toScreen(wx, wy) { return [(wx - this.cam.x) * this.cam.z + this.W / 2, (wy - this.cam.y) * this.cam.z * MK + this.H / 2]; }
  zoomAt(sx, sy, f) {
    const [wx, wy] = this.toWorld(sx, sy);
    const z = clamp(this.camT.z * f, Math.max(0.2, Math.max(this.W / WORLD_W, this.H / (WORLD_H * MK)) * 0.95), 3);
    this.camT.z = z; this.camT.x = wx - (sx - this.W / 2) / z; this.camT.y = wy - (sy - this.H / 2) / (z * MK);
    this.clampCam(this.camT);
  }
  clampCam(c = this.cam) {
    const hw = this.W / 2 / c.z, hh = this.H / 2 / (c.z * MK);
    const z = c.z;
    c.x = clamp(c.x, Math.min(WORLD_W / 2, hw - 60 / z), Math.max(WORLD_W / 2, WORLD_W - hw + 400 / z));
    c.y = clamp(c.y, Math.min(WORLD_H / 2, hh - 70 / z), Math.max(WORLD_H / 2, WORLD_H - hh + 150 / z));
  }
  // Glide to a province; instant when the game first opens.
  centerOn(pid, zoom, instant = false) {
    const p = PROV[pid]; this.camT.x = p.ax; this.camT.y = p.ay; if (zoom) this.camT.z = zoom; this.clampCam(this.camT);
    if (instant) Object.assign(this.cam, this.camT);
  }
  updateCamera(dt) {
    let ix = 0, iy = 0; const k = this.keys;
    if (k.has('w') || k.has('arrowup')) iy -= 1;
    if (k.has('s') || k.has('arrowdown')) iy += 1;
    if (k.has('a') || k.has('arrowleft')) ix -= 1;
    if (k.has('d') || k.has('arrowright')) ix += 1;
    if (this.inside && !this.drag && document.hasFocus()) {
      const m = 12;
      if (this.mouse.x < m) ix -= 1; else if (this.mouse.x > this.W - m) ix += 1;
      if (this.mouse.y < m) iy -= 1; else if (this.mouse.y > this.H - m) iy += 1;
    }
    const sp = 900 / this.cam.z, e = 1 - Math.exp(-dt * 9);
    this.camV.x += (ix * sp - this.camV.x) * e; this.camV.y += (iy * sp - this.camV.y) * e;
    this.camT.x += this.camV.x * dt; this.camT.y += this.camV.y * dt; this.clampCam(this.camT);
    const f = 1 - Math.exp(-dt * 8);
    const c = this.cam; c.z += (this.camT.z - c.z) * f; c.x += (this.camT.x - c.x) * f; c.y += (this.camT.y - c.y) * f;
    this.clampCam();
  }
  // ---- army marches ----
  dispOf(a) {
    let d = this.disp[a.id];
    if (!d) { const p = PROV[a.prov]; d = this.disp[a.id] = { x: p.ax, y: p.ay, queue: [], moving: false }; }
    return d;
  }
  animateArmies(dt) {
    const s = this.game.state; let busy = false;
    for (const id in this.disp) if (!s.armies[id]) delete this.disp[id];
    for (const a of Object.values(s.armies)) {
      const d = this.dispOf(a);
      if (this.recordMoves) continue;
      const P = PROV[a.prov];
      if (!d.queue.length && Math.hypot(d.x - P.ax, d.y - P.ay) > 1) {
        if (Math.hypot(d.x - P.ax, d.y - P.ay) > 900) { d.x = P.ax; d.y = P.ay; } else d.queue.push([P.ax, P.ay]);
      }
      if (!d.queue.length) { d.moving = false; continue; }
      busy = true; d.moving = true;
      const [tx, ty] = d.queue[0];
      const dx = tx - d.x, dy = ty - d.y, L = Math.hypot(dx, dy);
      const spd = (d.queue.length > 1 ? 520 : 380) * (this.fast ? 2.2 : 1);
      const step = Math.min(L, Math.max(spd * dt, L * dt * 6 * (d.queue.length > 1 ? 0 : 1)));
      if (L < 1 || step >= L) { d.x = tx; d.y = ty; d.queue.shift(); }
      else { d.x += dx / L * step; d.y += dy / L * step; d.dir = Math.sign(dx) || d.dir || 1; }
    }
    if (!busy && this.waiters.length) for (const w of this.waiters.splice(0)) w();
    this.marching = busy;
  }
  waitMoves() { return new Promise(r => { if (!this.marching) { r(); return; } this.waiters.push(r); }); }
  playRecorded() { this.recordMoves = false; }
  provinceAt(wx, wy) {
    for (const p of MAP.provinces) if (pointInPoly(wx, wy, p.poly)) return p.id;
    return null;
  }
  armyTokens() {
    // screen-space token positions (stacked per province, following animated marches)
    const s = this.game.state; const out = [];
    const byProv = {};
    const eyes = visible(s, s.player);
    for (const a of Object.values(s.armies)) if (eyes.has(a.prov)) (byProv[a.prov] ||= []).push(a);
    for (const pid in byProv) {
      const list = byProv[pid].sort((a, b) => (a.faction === s.player ? -1 : 1) - (b.faction === s.player ? -1 : 1));
      list.forEach((a, i) => {
        const d = this.dispOf(a);
        const [sx, sy] = this.toScreen(d.x, d.y);
        const off = d.moving ? 0 : i * 26;
        out.push({ a, x: sx + 24 + off, y: sy - 34, moving: d.moving });
      });
    }
    return out;
  }
  // Agents stand to the left of the city, a round token each.
  agentTokens() {
    const s = this.game.state, by = {}, out = []; for (const a of Object.values(s.agents)) if (agentSeen(s, s.player, a)) (by[a.prov] ||= []).push(a);
    for (const pid in by) { const [x, y] = this.toScreen(PROV[pid].ax, PROV[pid].ay); by[pid].sort((a, b) => (b.faction === s.player) - (a.faction === s.player)).forEach((a, i) => out.push({ a, x: x - 26 - i * 17, y: y - 20 })); }
    return out;
  }
  drawAgent(ctx, t, on, hover) {
    const { a, x, y } = t, col = FACTIONS[a.faction]?.color || '#666', mine = a.faction === this.game.state.player;
    ctx.save(); ctx.translate(x, y); ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(0, 12, 8, 2.6, 0, 0, 7); ctx.fill();
    ctx.fillStyle = col; ctx.strokeStyle = on ? '#fff2b0' : hover ? '#f1d595' : mine ? '#d4ad5b' : '#131a2e'; ctx.lineWidth = on ? 2.6 : 1.8; ctx.beginPath(); ctx.arc(0, 0, 10.5, 0, 7); ctx.fill(); ctx.stroke();
    ctx.scale(0.62, 0.62); ctx.translate(-12, -12); ctx.strokeStyle = inkOn(col); ctx.lineWidth = 2; ctx.lineCap = ctx.lineJoin = 'round'; ctx.stroke(iconPath(AGENTS[a.kind].icon)); ctx.restore();
    if (mine && a.moves > 0) { ctx.fillStyle = '#6cc092'; ctx.strokeStyle = '#0e1426'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(x + 8, y - 8, 3.2, 0, 7); ctx.fill(); ctx.stroke(); }
  }
  updateHoverThrottled() { const t = performance.now(); if (t - (this.lastHoverT || 0) > 120 && (this.camV.x || this.camV.y || Math.abs(this.cam.z - this.camT.z) > 0.001)) { this.lastHoverT = t; this.updateHover(); } }
  updateHover() {
    const [wx, wy] = this.toWorld(this.mouse.x, this.mouse.y);
    this.hoverArmy = null;
    for (const t of this.armyTokens()) if (this.mouse.x > t.x - 13 && this.mouse.x < t.x + 22 && this.mouse.y > t.y - 30 && this.mouse.y < t.y + 26) this.hoverArmy = t.a;
    this.hoverAgent = null; if (!this.hoverArmy) for (const t of this.agentTokens()) if (Math.hypot(this.mouse.x - t.x, this.mouse.y - t.y) < 12) this.hoverAgent = t.a;
    this.hover = this.provinceAt(wx, wy);
    this.game.onHover?.(this.hover, this.hoverArmy, this.mouse, this.hoverAgent);
  }

  provinceFill(pid) {
    const s = this.game.state; const P = s.provinces[pid]; const S = PROV[pid];
    if (S.wild) return null;
    const me = s.player; const o = P.owner;
    switch (this.mode) {
      case 'mandala': {
        if (o !== me) return 'rgba(120,110,90,0.25)';
        return ringFill()[R.mandalaRing(s, me, pid)];
      }
      case 'ketertiban': {
        if (o !== me) return 'rgba(120,110,90,0.25)';
        const v = R.provinceOrder(s, pid).total; return ramp('ketertiban', (v + 10) / 20);
      }
      case 'loyalitas': {
        if (o !== me) return 'rgba(120,110,90,0.25)';
        const g = governorOf(s, pid); if (!g) return ramp('loyalitas', 1); return ramp('loyalitas', g.loyal / 100);
      }
      case 'populasi': {
        return ramp('populasi', (CLASSES.reduce((n, k) => n + P.pop[k], 0) - 300) / 1300, 0.8);
      }
      case 'sumber': return rgba(TERRAIN[S.terrain].color, 0.75);
      case 'kepercayaan': return rgba(REL_COLORS[P.religion] || '#888888', 0.62);
      case 'wilayah': return rgba(REGIONS[PROV_REGION[pid]]?.color || '#888888', 0.66);
      case 'diplomasi': {
        if (o === me) return 'rgba(230,190,70,0.7)';
        const st = D.status(s, me, o);
        const fill = diploFill(); if (fill[st]) return fill[st];
        if (R.trading(s, me, o)) return fill.dagang;
        return 'rgba(140,130,110,0.35)';
      }
      default: {
        const col = FACTIONS[o]?.color || '#777777';
        return rgba(col, o === me ? 0.62 : 0.5);
      }
    }
  }

  render(dt) {
    this.updateCamera(dt); this.animateArmies(dt);
    if (this.drag === null && this.inside) this.updateHoverThrottled();
    const ctx = this.ctx, s = this.game.state, z = this.cam.z, dpr = this.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#1a3049'; ctx.fillRect(0, 0, this.W, this.H);
    ctx.setTransform(z * dpr, 0, 0, z * MK * dpr, (this.W / 2 - this.cam.x * z) * dpr, (this.H / 2 - this.cam.y * z * MK) * dpr);
    ctx.drawImage(this.base, 0, 0, WORLD_W, WORLD_H);
    const sel = this.game.selArmy ? s.armies[this.game.selArmy] : null;
    const reach = (sel && sel.faction === s.player) || s.agents[this.game.selAgent] ? this.game.reach : null;
    // provinces
    for (const p of MAP.provinces) {
      const path = this.paths[p.id];
      if (p.wild) { ctx.fillStyle = 'rgba(150,135,105,0.35)'; ctx.fill(path, 'evenodd'); ctx.fillStyle = this.hatch; ctx.fill(path, 'evenodd'); continue; }
      ctx.fillStyle = this.provinceFill(p.id); ctx.fill(path, 'evenodd');
    }
    // fog: lands nobody of ours looks into
    const eyes = visible(s, s.player); ctx.fillStyle = 'rgba(12,18,34,0.3)'; for (const pid of PROV_IDS) if (!eyes.has(pid)) ctx.fill(this.paths[pid], 'evenodd');
    // borders: owner-colored thick, then thin province lines
    ctx.lineJoin = 'round';
    for (const p of MAP.provinces) {
      if (p.wild) continue;
      const o = s.provinces[p.id].owner;
      ctx.strokeStyle = shade(FACTIONS[o]?.color || '#666666', -0.35); ctx.lineWidth = 2.2 / Math.max(0.5, z);
      ctx.stroke(this.paths[p.id]);
    }
    ctx.strokeStyle = 'rgba(40,30,15,0.55)'; ctx.lineWidth = 0.7 / Math.max(0.5, z);
    for (const p of MAP.provinces) ctx.stroke(this.paths[p.id]);
    // reachable highlights
    if (reach) {
      for (const pid in reach) {
        const r = reach[pid];
        ctx.fillStyle = r.hostile ? 'rgba(220,60,40,0.25)' : 'rgba(255,240,160,0.28)';
        ctx.fill(this.paths[pid], 'evenodd');
        if (r.hostile) { ctx.strokeStyle = 'rgba(230,60,40,0.9)'; ctx.lineWidth = 2 / z; ctx.setLineDash([6 / z, 4 / z]); ctx.stroke(this.paths[pid]); ctx.setLineDash([]); }
      }
    }
    // selection
    const selP = this.game.selProv;
    if (selP) { ctx.strokeStyle = '#fff2b0'; ctx.lineWidth = 3 / z; ctx.stroke(this.paths[selP]); }
    if (this.hover && this.hover !== selP) { ctx.strokeStyle = 'rgba(255,245,200,0.7)'; ctx.lineWidth = 1.8 / z; ctx.stroke(this.paths[this.hover]); }
    // sea lanes when an army is selected or zoomed in
    if (sel || z > 0.9) {
      ctx.strokeStyle = 'rgba(230,245,255,0.35)'; ctx.lineWidth = 1.4 / z; ctx.setLineDash([5 / z, 6 / z]);
      ctx.beginPath(); for (const [a, b] of MAP.sea) { if (PROV[a].wild || PROV[b].wild) continue; ctx.moveTo(PROV[a].ax, PROV[a].ay); ctx.lineTo(PROV[b].ax, PROV[b].ay); } ctx.stroke(); ctx.setLineDash([]);
    }
    // movement preview path
    if (reach && this.hover && reach[this.hover]) {
      const r = reach[this.hover]; const pts = r.route.map(pid => [PROV[pid].ax, PROV[pid].ay]);
      ctx.strokeStyle = r.hostile ? '#ff6a4a' : r.sea ? '#bfe6ff' : '#fff2a0'; ctx.lineWidth = 3.2 / z; ctx.lineCap = 'round';
      if (r.sea) ctx.setLineDash([8 / z, 6 / z]);
      ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); ctx.setLineDash([]);
      const [ex, ey] = pts[pts.length - 1]; ctx.beginPath(); ctx.arc(ex, ey, 6 / z, 0, 7); ctx.fillStyle = ctx.strokeStyle; ctx.fill();
    }
    // cities and relief stand upright, drawn from north to south
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const capitals = new Set(Object.values(s.factions).filter(f => f.alive && f.capital).map(f => f.capital));
    const k = clamp(z, 0.45, 1.5), things = this.things ||= [...relief(), ...PROV_IDS.map(pid => ({ pid, x: PROV[pid].ax, y: PROV[pid].ay }))].sort((a, b) => a.y - b.y);
    const [vx0, vy0] = this.toWorld(-90, -60), [vx1, vy1] = this.toWorld(this.W + 90, this.H + 110), far = z < 0.42;
    for (const q of things) {
      if (q.x < vx0 || q.x > vx1 || q.y < vy0 || q.y > vy1) continue;
      const sx = (q.x - this.cam.x) * z + this.W / 2, sy = (q.y - this.cam.y) * z * MK + this.H / 2;
      if (!q.pid) { if (far && q.v) continue; const b = reliefBox(q.kind), f = q.s * Math.max(z, 0.5) * 1.05; ctx.globalAlpha = 0.82; ctx.drawImage(reliefSprite(q.kind, q.v), sx - b[2] * f, sy - b[3] * f, b[0] * f, b[1] * f); ctx.globalAlpha = 1; continue; }
      const P = s.provinces[q.pid], F = FACTIONS[P.owner], isCap = capitals.has(q.pid);
      const spr = citySprite(cityStyle(F?.culture || P.culture, F?.culture ? F.religion : P.religion), P.level, P.buildings.tembok || 0, isCap, F?.color || '#777777');
      const f = 0.3 * k * (isCap ? 1.12 : 1);
      if (isCap) { ctx.fillStyle = 'rgba(241,213,149,0.28)'; ctx.beginPath(); ctx.ellipse(sx, sy, spr.w * f * 0.44, spr.w * f * 0.27, 0, 0, 7); ctx.fill(); }
      ctx.drawImage(spr.c, sx - spr.gx * f, sy - spr.gy * f, spr.w * f, spr.h * f);
      const sg = R.siegeOf(s, q.pid); if (sg) this.siegeMark(ctx, sx, sy, spr.w * f * 0.5, sg);
    }
    // ---- screen space overlays ----
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // faction names when zoomed out
    if (z < 0.5) {
      const groups = {};
      for (const pid of PROV_IDS) { const o = s.provinces[pid].owner; if (!o || o === 'rebels') continue; const g = (groups[o] ||= { x: 0, y: 0, w: 0, n: 0 }); const a = Math.sqrt(PROV[pid].area); g.x += PROV[pid].ax * a; g.y += PROV[pid].ay * a; g.w += a; g.n++; }
      for (const o in groups) {
        const g = groups[o]; if (g.n < 2 && !FACTIONS[o].playable) continue;
        const [sx, sy] = this.toScreen(g.x / g.w, g.y / g.w);
        const size = clamp(9 + Math.sqrt(g.n) * 4.2, 10, 30) * clamp(z * 2.2, 0.75, 1.2);
        ctx.font = `700 ${size}px 'Alegreya SC', Georgia, serif`;
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(14,20,38,0.8)'; ctx.fillStyle = '#fbf1d6';
        const name = FACTIONS[o].name;
        ctx.strokeText(name, sx, sy); ctx.fillText(name, sx, sy);
      }
    } else {
      for (const pid of PROV_IDS) {
        const p = PROV[pid]; const [sx, sy] = this.toScreen(p.ax, p.ay);
        if (sx < -80 || sy < -30 || sx > this.W + 80 || sy > this.H + 30) continue;
        const isCap = Object.values(s.factions).some(f => f.alive && f.capital === pid);
        const size = clamp(z * 14, 10, 17) + (isCap ? 1.5 : 0), low = cityFoot(s.provinces[pid].level) * 0.3 * clamp(z, 0.45, 1.5) + size * 0.62; // below the city's front wall
        ctx.font = `${isCap ? '700' : '500'} ${size}px 'Alegreya SC', Georgia, serif`;
        ctx.lineWidth = 3.2; ctx.strokeStyle = 'rgba(14,20,38,0.82)'; ctx.fillStyle = isCap ? '#f6dc9c' : '#f3ead2';
        ctx.strokeText(p.name, sx, sy + low); ctx.fillText(p.name, sx, sy + low);
        if (z > 0.75 && p.res) { ctx.font = `${clamp(z * 12, 11, 16)}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`; ctx.fillText(RES_ICON[p.res] || '', sx - cityFoot(s.provinces[pid].level) * 0.5 * clamp(z, 0.45, 1.5) - 6, sy); }
        if (s.provinces[pid].build && s.provinces[pid].owner === s.player && z > 0.6) { ctx.font = '12px sans-serif'; ctx.fillStyle = '#ffe39a'; ctx.fillText('⚒', sx + 14, sy - 2); }
      }
    }
    for (const t of this.agentTokens()) this.drawAgent(ctx, t, this.game.selAgent === t.a.id, this.hoverAgent?.id === t.a.id);
    // armies
    for (const t of this.armyTokens()) this.drawToken(ctx, t.a, t.x, t.y, sel && sel.id === t.a.id, this.hoverArmy && this.hoverArmy.id === t.a.id, t.moving);
  }
  // A ring of stakes in the besieger's colour, food left as an arc, smoke once the city burns, and pips for the stage.
  siegeMark(ctx, x, y, r, sg) {
    const bx = -r * 0.95, by = -r * 0.5, col = FACTIONS[sg.by]?.color || '#888', st = Math.min(3, Math.floor(sg.meter + 1e-6)), k = clamp(sg.food / sg.maxFood, 0, 1);
    ctx.save(); ctx.translate(x, y + r * 0.12); ctx.strokeStyle = 'rgba(20,14,8,0.85)'; ctx.lineWidth = 4; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.ellipse(0, 0, r + 5, (r + 5) * 0.6, 0, 0, 7); ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = 2.4; ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(14,18,32,0.9)'; ctx.strokeStyle = st >= 2 ? '#ff8a4a' : '#ecd9a0'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(bx, by, 9, 0, 7); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = k > 0.34 ? '#9fd88c' : '#ff6a4a'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(bx, by, 6.4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); ctx.stroke();
    for (let i = 0; i < 3; i++) { ctx.fillStyle = i < st ? '#ff8a4a' : 'rgba(236,217,160,0.35)'; ctx.beginPath(); ctx.arc(bx + (i - 1) * 6, by + 13, 2, 0, 7); ctx.fill(); }
    ctx.restore();
  }
  drawToken(ctx, a, x, y, selected, hover, moving) {
    const s = this.game.state; const F = FACTIONS[a.faction];
    const col = F?.color || '#666';
    const cul = a.faction === 'rebels' ? 'rebels' : R.armyCulture(a);
    const t = performance.now() / 1000;
    const bob = moving ? Math.sin(t * 14) * 1.5 : 0;
    const wave = k => Math.sin(t * 3 + k * 3 + a.id.length) * 1.2 * k;
    ctx.save(); ctx.translate(x, y + bob);
    // shadow and pole
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(0, 25 - bob, 9, 3, 0, 0, 7); ctx.fill();
    const { top, ex, ey } = drawStandard(ctx, cul, col, selected ? '#f1d595' : hover ? '#c9b27a' : '#131a2e', wave, 25 - bob, selected);
    ctx.shadowBlur = 0;
    drawEmblem(ctx, emblemOf(a.faction), ex, ey, 5.2, inkOn(col));
    // unit count badge and strength bar
    const n = a.faction === 'rebels' ? '!' : String(a.units.length);
    ctx.fillStyle = '#131a2e'; ctx.beginPath(); ctx.arc(-6, 14, 7, 0, 7); ctx.fill(); ctx.strokeStyle = '#d4ad5b'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = '#fff8e6'; ctx.font = "700 10px 'Alegreya Sans', sans-serif"; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(n, -6, 14.5);
    const men = a.units.reduce((t2, u) => t2 + u.men, 0);
    ctx.fillStyle = 'rgba(10,14,26,0.85)'; ctx.fillRect(2, 19, 18, 4);
    ctx.fillStyle = '#ece4cf'; ctx.fillRect(2.5, 19.5, 17 * clamp(men / 2400, 0.06, 1), 3);
    if (a.faction === s.player && a.moves > 0) { ctx.fillStyle = '#6cc092'; ctx.strokeStyle = '#0e1426'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(-6, top - 2, 3.6, 0, 7); ctx.fill(); ctx.stroke(); }
    const st = Math.floor(a.general?.stars || 0);
    if (st) { ctx.fillStyle = '#f1d595'; ctx.font = '9px sans-serif'; ctx.fillText('★'.repeat(Math.min(5, st)), 8, top - 9); }
    if (a.general?.fig) { ctx.fillStyle = '#f1d595'; ctx.strokeStyle = '#131a2e'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-6, top + 6); ctx.lineTo(-2.5, top + 9.5); ctx.lineTo(-6, top + 13); ctx.lineTo(-9.5, top + 9.5); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    ctx.restore();
  }
}

export { RES_ICON, REL_COLORS, RELIGIONS, RESOURCES, NB, SEA };
