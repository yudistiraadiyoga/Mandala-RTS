// Peta kampanye 3D. Antarmukanya sama dengan MapView 2.5D (ui/mapview.js), jadi ui/campaign.js bisa memakai salah satunya.
import * as THREE from 'three';
import '../render3d/shadow.js';
import { MapView } from '../ui/mapview.js';
import { drawEmblem, emblemOf, inkOn } from '../ui/heraldry.js';
import { iconPath } from '../ui/icons.js';
import { AGENTS } from '../data/agents.js';
import { FACTIONS } from '../data/factions.js';
import { FLEET } from '../data/naval.js';
import { MAP } from '../data/map.js';
import { ZOC, MOVE } from '../data/geo.js';
import { PROV, PROV_IDS, WORLD_W, WORLD_H } from '../core/world.js';
import * as R from '../core/rules.js';
import * as G from '../core/geo.js';
import { maxMoves } from '../core/state.js';
import { visible, agentSeen } from '../core/agents.js';
import { hooks as moveHooks } from '../core/military.js';
import { clamp, hashStr } from '../core/util.js';
import { Land, TALL } from './land.js';
import { sunDir } from './ground.js';
import { Forest } from './trees.js';
import { Stock, FACE_ROW, tint } from './pieces.js';
import { Weather, Smoke, Birds, Marks } from './air.js';
import { drawCity, drawNode, styleOf } from './town.js';
import { Lanes } from './lanes.js';

const FOV = 36, NEAREST = 38, FARTHEST = 2700, SHIP = { nusantara: 'jong', tenggara: 'jong', tiongkok: 'jung', korea: 'jung', jepang: 'jung', india: 'dau', persia: 'dau', stepa: 'dau', portugal: 'karavel' };
const GOLD = [1, 0.72, 0.25], RED = [0.9, 0.12, 0.06], PALE = [0.95, 0.9, 0.7];
const linear = hex => { const c = tint(hex); return [c.r ** 2.2, c.g ** 2.2, c.b ** 2.2]; };
const V = new THREE.Vector3();

export class MapView3D {
  constructor(canvas, game, { map, memory, pieces }) {
    this.canvas = canvas; this.game = game; this.api = { map, memory }; this.mode = 'politik';
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.15;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false; r.info.autoReset = true;
    this.scene = new THREE.Scene(); this.scene.matrixAutoUpdate = false; this.camera = new THREE.PerspectiveCamera(FOV, 1, 2, 6000); this.haze = new THREE.Color(); this.scene.background = this.haze; this.scene.fog = new THREE.Fog(this.haze, 500, 3000);
    this.hemi = new THREE.HemisphereLight(0xdfe9f5, 0x8a7a58, 1.7); this.sun = new THREE.DirectionalLight(0xfff0d2, 3); this.sun.castShadow = true; this.sun.shadow.mapSize.set(1536, 1536); this.sun.shadow.bias = -0.0012; this.sun.shadow.normalBias = 0.35; this.scene.add(this.hemi, this.sun, this.sun.target);
    this.lanes = new Lanes(map); // rute rempah dihitung lebih dulu, karena memakai pencari jalan yang sama
    this.land = new Land(this.api, r); const U = this.U = this.land.U; this.scene.add(this.land);
    const clear = PROV_IDS.map(p => [PROV[p].ax, PROV[p].ay, 8.5]), at = map.sites(); for (let i = 0; i < at.length; i += 2) if (!Number.isNaN(at[i])) clear.push([at[i], at[i + 1], 3.4]);
    this.forest = new Forest(this.api, pieces.shapes, { waktu: U.waktu, musim: U.musim, basah: U.basah, kabut: U.kabut, ukuran: U.ukuran, mata: U.mata }, clear); this.scene.add(this.forest);
    this.towns = new Stock(pieces, { waktu: U.waktu }); this.units = new Stock(pieces, { waktu: U.waktu }); this.weather = new Weather(U); this.smoke = new Smoke(U); this.birds = new Birds(U); this.marks = new Marks(U);
    this.scene.add(this.towns, this.units, this.marks.rings, this.marks.path, this.smoke.mesh, this.birds.mesh, this.weather.mesh);
    this.over = document.createElement('canvas'); this.over.className = 'map-canvas map-over'; canvas.after(this.over); this.ctx = this.over.getContext('2d');
    const b = map.bridges(); this.bridges = []; for (let i = 0; i < b.length; i += 5) this.bridges.push(b.subarray ? [...b.subarray(i, i + 5)] : b.slice(i, i + 5));
    this.cam = { x: WORLD_W * 0.62, y: WORLD_H * 0.62, z: 0.8 }; this.camT = { ...this.cam }; this.camV = { x: 0, y: 0 }; this.yaw = this.yawT = 0; this.painting = true;
    this.disp = {}; this.waiters = []; this.recordMoves = false; this.fogNow = null; this.quality = 1; this.slow = 0;
    const queue = (u, path) => { const d = this.dispOf(u); for (const p of path) d.queue.push(p); };
    moveHooks.move = (u, from, to, path) => queue(u, path || [[PROV[to].ax, PROV[to].ay]]); G.hooks.retreat = queue;
    this.hover = null; this.hoverArmy = null; this.hoverAgent = null; this.hoverNode = null; this.mouse = { x: 0, y: 0 }; this.drag = null; this.keys = new Set(); this.frustum = new THREE.Frustum(); this.pv = new THREE.Matrix4(); this.spots = [];
    this.ground = (x, y) => Math.max(0, map.height_at(x, y)) * TALL; this.season(1); this.bind(); this.resize();
  }
  // ---------- masukan ----------
  bind() {
    const c = this.canvas; this.off = []; const on = (t, k, f, o) => { t.addEventListener(k, f, o); this.off.push(() => t.removeEventListener(k, f, o)); };
    on(c, 'contextmenu', e => e.preventDefault());
    on(c, 'mousedown', e => { if (e.button === 1) e.preventDefault(); this.drag = { b: e.button, x: e.offsetX, y: e.offsetY, moved: false, yaw: this.yawT, at: this.pick(e.offsetX, e.offsetY, 0) }; });
    on(window, 'mousemove', e => {
      const r = c.getBoundingClientRect(); this.mouse.x = e.clientX - r.left; this.mouse.y = e.clientY - r.top; this.inside = e.target === c; const d = this.drag;
      if (d && d.b !== 2) {
        if (Math.hypot(this.mouse.x - d.x, this.mouse.y - d.y) > 4) d.moved = true;
        if (d.moved && d.b === 1) this.yawT = clamp(d.yaw + (this.mouse.x - d.x) * 0.004, -0.9, 0.9);
        else if (d.moved && d.at) { const p = this.pick(this.mouse.x, this.mouse.y, 0); if (p) { const dx = d.at.x - p.x, dy = d.at.y - p.y; this.cam.x += dx; this.cam.y += dy; this.camT.x = this.cam.x; this.camT.y = this.cam.y; this.clampCam(this.camT); this.clampCam(); this.placeCamera(); } }
      }
      if (e.target === c && !document.querySelector('.modal-back')) this.updateHover(); else if (this.hover || this.hoverArmy) { this.hover = this.hoverArmy = this.hoverAgent = this.hoverNode = null; this.game.onHover?.(null, null, this.mouse); }
    });
    on(window, 'mouseup', e => {
      const d = this.drag; this.drag = null; if (!d || d.moved || e.target !== c) return; this.updateHover(); const g = this.game;
      if (d.b === 0) { if (this.hoverArmy) g.selectArmy(this.hoverArmy.id); else if (this.hoverAgent) g.selectAgent(this.hoverAgent.id); else if (this.hover && !(this.hoverCity || this.hoverNode) && (g.selArmy || g.selAgent)) g.clearSelection(); else if (this.hover) g.selectProvince(this.hover); else g.clearSelection(); }
      else if (d.b === 2) g.rightClickPoint(this.target());
    });
    on(c, 'wheel', e => { e.preventDefault(); this.zoomAt(e.offsetX, e.offsetY, Math.pow(1.0015, -e.deltaY)); }, { passive: false });
    on(c, 'mouseleave', () => { this.inside = false; }); on(window, 'blur', () => { this.keys.clear(); this.inside = false; });
    on(c, 'dblclick', () => { const p = this.pick(this.mouse.x, this.mouse.y); if (p) { this.camT.x = p.x; this.camT.y = p.y; this.camT.z = Math.max(this.camT.z, 1.6); } });
    on(window, 'keydown', e => { if (document.querySelector('.modal-back') || e.target.tagName === 'INPUT') return; this.keys.add(e.key.toLowerCase()); }); on(window, 'keyup', e => this.keys.delete(e.key.toLowerCase())); on(window, 'resize', () => this.resize());
  }
  destroy() { this.off.forEach(f => f()); this.over.remove(); this.renderer.dispose(); this.renderer.forceContextLoss(); }
  resize() {
    this.W = this.canvas.clientWidth || window.innerWidth; this.H = this.canvas.clientHeight || window.innerHeight; this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.renderer.setPixelRatio(Math.min(1.25, this.dpr) * this.quality); this.renderer.setSize(this.W, this.H, false); this.camera.aspect = this.W / this.H; this.camera.updateProjectionMatrix();
    this.over.width = this.W * this.dpr; this.over.height = this.H * this.dpr;
  }
  // ---------- kamera ----------
  dist(c = this.cam) { return 260 / c.z; }
  placeCamera() {
    const d = this.dist(), t = clamp(Math.log(d / NEAREST) / Math.log(1100 / NEAREST), 0, 1), pitch = 0.42 + 0.72 * t * t * (3 - 2 * t), c = this.camera, flat = Math.cos(pitch) * d, y = this.focusY ??= this.ground(this.cam.x, this.cam.y);
    c.position.set(this.cam.x + Math.sin(this.yaw) * flat, y + Math.sin(pitch) * d, this.cam.y + Math.cos(this.yaw) * flat);
    const under = this.ground(c.position.x, c.position.z) + 4; if (c.position.y < under) c.position.y = under;
    c.near = Math.max(1, d * 0.06); c.far = d * 5 + 900; c.updateProjectionMatrix(); c.lookAt(this.cam.x, y + d * 0.03, this.cam.y); c.updateMatrixWorld(); this.scene.fog.near = d * 1.5 + 120; this.scene.fog.far = d * 4.2 + 1100;
  }
  zoomAt(sx, sy, f) { const z = clamp(this.camT.z * f, 260 / FARTHEST, 260 / NEAREST), p = this.pick(sx, sy, 0), k = 1 - this.camT.z / z; this.camT.z = z; if (p) { this.camT.x += (p.x - this.camT.x) * k; this.camT.y += (p.y - this.camT.y) * k; } this.clampCam(this.camT); }
  clampCam(c = this.cam) { const m = Math.min(500, 40 + this.dist(c) * 0.3); c.x = clamp(c.x, m, WORLD_W - m); c.y = clamp(c.y, m, WORLD_H - m * 0.6); }
  centerOn(pid, zoom, instant = false) { const p = PROV[pid]; this.lookAt(p.ax, p.ay, zoom, instant); }
  lookAt(x, y, zoom, instant) { this.camT.x = x; this.camT.y = y; if (zoom) this.camT.z = zoom; this.clampCam(this.camT); if (instant) Object.assign(this.cam, this.camT); }
  updateCamera(dt) {
    let ix = 0, iy = 0; const k = this.keys; if (k.has('w') || k.has('arrowup')) iy--; if (k.has('s') || k.has('arrowdown')) iy++; if (k.has('a') || k.has('arrowleft')) ix--; if (k.has('d') || k.has('arrowright')) ix++;
    if (this.inside && !this.drag && document.hasFocus()) { const m = 12; if (this.mouse.x < m) ix--; else if (this.mouse.x > this.W - m) ix++; if (this.mouse.y < m) iy--; else if (this.mouse.y > this.H - m) iy++; }
    const sp = this.dist() * 1.1, e = 1 - Math.exp(-dt * 9), cs = Math.cos(this.yaw), sn = Math.sin(this.yaw); this.camV.x += ((ix * cs + iy * sn) * sp - this.camV.x) * e; this.camV.y += ((iy * cs - ix * sn) * sp - this.camV.y) * e;
    this.camT.x += this.camV.x * dt; this.camT.y += this.camV.y * dt; this.clampCam(this.camT); const f = 1 - Math.exp(-dt * 8), c = this.cam; c.z *= Math.pow(this.camT.z / c.z, f); c.x += (this.camT.x - c.x) * f; c.y += (this.camT.y - c.y) * f; this.yaw += (this.yawT - this.yaw) * f; this.clampCam();
    const g = this.ground(c.x, c.y); this.focusY = (this.focusY ?? g) + (g - (this.focusY ?? g)) * f; this.placeCamera();
  }
  // Titik di tanah di bawah layar (sx, sy). flat: 0 memakai bidang datar setinggi titik pandang, untuk menggeser peta.
  pick(sx, sy, flat) {
    const o = this.camera.position; V.set(sx / this.W * 2 - 1, 1 - sy / this.H * 2, 0.5).unproject(this.camera).sub(o).normalize(); if (V.y > -0.02) return null; const base = flat === 0 ? this.focusY || 0 : 0, dx = V.x, dy = V.y, dz = V.z;
    let t = (base - o.y) / dy; if (flat === 0) return { x: o.x + dx * t, y: o.z + dz * t };
    // Turun bertahap dari ketinggian gunung tertinggi, lalu dipertajam.
    let a = Math.max(0, (48 - o.y) / dy), b = t; for (let i = 0; i < 60; i++) { const m = a + (t - a) / (60 - i); if (o.y + dy * m <= this.ground(o.x + dx * m, o.z + dz * m)) { b = m; break; } a = m; }
    for (let i = 0; i < 8; i++) { const m = (a + b) / 2; if (o.y + dy * m <= this.ground(o.x + dx * m, o.z + dz * m)) b = m; else a = m; } return { x: o.x + dx * b, y: o.z + dz * b };
  }
  screen(x, h, y) { V.set(x, h, y).applyMatrix4(this.camera.matrixWorldInverse); if (V.z > -1) return null; V.applyMatrix4(this.camera.projectionMatrix); return [(V.x + 1) / 2 * this.W, (1 - V.y) / 2 * this.H]; }
  updateHover() {
    const { x, y } = this.mouse, near = this.spots.filter(q => Math.abs(q.x - x) < q.w && y > q.top && y < q.bottom).sort((a, b) => b.bottom - a.bottom), top = k => near.find(q => q[k])?.[k] || null;
    this.hoverArmy = top('army'); this.hoverAgent = this.hoverArmy ? null : top('agent'); const p = this.hoverPoint = this.pick(x, y), i = p ? this.api.map.province_at(p.x, p.y) : -1; this.hover = i >= 0 ? MAP.provinces[i].id : null;
    this.hoverCity = this.hoverNode = null;
    if (p && !this.hoverArmy && !this.hoverAgent) { const k = this.grow; for (const c of this.shownCities || []) if (Math.hypot(PROV[c].ax - p.x, PROV[c].ay - p.y) < 7.5 * k) { this.hoverCity = this.hover = c; break; } if (!this.hoverCity) this.hoverNode = (this.shownNodes || []).find(n => Math.hypot(n.x - p.x, n.y - p.y) < 3.6 * k) || null; if (this.hoverNode) this.hover = this.hoverNode.pid; }
    this.game.onHover?.(this.hover, this.hoverArmy, this.mouse, this.hoverAgent, this.hoverNode);
  }
  target() { return { army: this.hoverArmy, agent: this.hoverAgent, city: this.hoverCity, node: this.hoverNode, pid: this.hover, ...this.hoverPoint }; }
  // ---------- pasukan berjalan ----------
  dispOf(u) { return this.disp[u.id] ||= { x: u.x, y: u.y, queue: [], moving: false, turn: (hashStr(u.id) % 100) / 100 * 1.2 - 0.6 }; }
  animateArmies(dt) {
    const s = this.game.state; let busy = false; for (const id in this.disp) if (!s.armies[id] && !s.agents[id]) delete this.disp[id];
    for (const u of [...Object.values(s.armies), ...Object.values(s.agents)]) {
      const d = this.dispOf(u); if (this.recordMoves) continue; if (!d.queue.length && Math.hypot(d.x - u.x, d.y - u.y) > 0.5) { if (Math.hypot(d.x - u.x, d.y - u.y) > 40) { d.x = u.x; d.y = u.y; } else d.queue.push([u.x, u.y]); }
      let left = (d.queue.length > 14 ? 190 : 105) * (this.fast ? 2.4 : 1) * dt; d.moving = d.queue.length > 0; if (!d.moving) continue; busy = true;
      while (left > 0 && d.queue.length) { const [tx, ty] = d.queue[0], dx = tx - d.x, dy = ty - d.y, L = Math.hypot(dx, dy); if (L > 0.05) { const want = Math.atan2(dx, dy), diff = Math.atan2(Math.sin(want - d.turn), Math.cos(want - d.turn)); d.turn += diff * Math.min(1, dt * 10); } if (L <= left) { d.x = tx; d.y = ty; d.queue.shift(); left -= L; } else { d.x += dx / L * left; d.y += dy / L * left; left = 0; } }
    }
    if (!busy) for (const w of this.waiters.splice(0)) w(); this.marching = busy;
  }
  waitMoves() { return new Promise(r => { if (!this.marching) { r(); return; } this.waiters.push(r); }); }
  playRecorded() { this.recordMoves = false; }
  // ---------- lapisan peta ----------
  provinceFill(pid) { return MapView.prototype.provinceFill.call(this, pid); }
  // Warna wilayah hanya dihitung ulang setelah aturan atau mode berubah.
  paint() {
    const s = this.game.state, key = `${s.rev || 0}|${s.turn}|${this.mode}|${this.game.stamp || 0}`; if (key === this.painted) return; this.painted = key; const { map, memory } = this.api, n = MAP.provinces.length, own = new Uint8Array(n), col = new Uint8Array(n * 3), ids = this.owners ||= {}; let next = Object.keys(ids).length;
    MAP.provinces.forEach((p, i) => { if (p.wild) return; const o = s.provinces[p.id].owner || '-'; own[i] = ids[o] ??= ++next; const m = this.mode === 'politik' ? null : /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(this.provinceFill(p.id)), c = tint(FACTIONS[o]?.color || '#777777'); col.set(m ? [+m[1], +m[2], +m[3]] : [c.r * 255, c.g * 255, c.b * 255], i * 3); });
    map.paint_realm(own, col); const { w, h, mw, mh } = this.land.size; this.land.pull('wilayah', map.realm_ptr(), w * h * 4);
    // Kabut: yang pernah dilihat, lalu yang terlihat sekarang.
    G.remember(s); const eyes = visible(s, s.player), K = s.known; map.fog_begin(Uint8Array.from(MAP.provinces, p => p.wild ? 0 : eyes.has(p.id) ? 2 : K.prov[p.id] ? 1 : 0));
    for (const k in K.at) { const [x, y] = k.split('|'); map.fog_circle(x * 24, y * 24, K.at[k], false); } for (const [x, y, r] of G.sights(s, s.player)) map.fog_circle(x, y, r, true); map.fog_end();
    const want = this.fogWant = new Uint8Array(new Uint8Array(memory.buffer, map.fog_ptr(), mw * mh)), tex = this.U.kabut.value; if (!this.fogNow) { this.fogNow = tex.image.data; this.fogNow.set(want); tex.needsUpdate = true; this.fogWant = null; }
    this.reachOf = null; this.townKey = '';
  }
  // Kabut membuka perlahan, seperti tinta yang mengering.
  openFog(dt) { if (!this.fogWant) return; const a = this.fogNow, b = this.fogWant, step = Math.max(1, Math.round(dt * 260)); let left = false; for (let i = 0; i < a.length; i++) { const d = b[i] - a[i]; if (d) { a[i] += d > step ? step : d < -step ? -step : d; left = true; } } this.U.kabut.value.needsUpdate = true; if (!left) this.fogWant = null; }
  season(k) {
    const west = (this.game.state?.turn ?? 0) % 2 === 1 ? 1 : 0, U = this.U, go = (u, v) => { u.value += (v - u.value) * k; }; go(U.musim, west); go(U.basah, west); go(U.panen, 1 - west); U.angin.value.x += ((west ? 1 : -1) - U.angin.value.x) * k; U.angin.value.y = 0.25;
    const w = U.musim.value; this.sun.color.setRGB(1, 0.88 + 0.04 * w, 0.70 + 0.17 * w); this.sun.intensity = 3.3 - 0.95 * w; this.hemi.intensity = 1.55 + 0.4 * w; this.haze.setRGB(0.62 - 0.10 * w, 0.68 - 0.07 * w, 0.68 - 0.02 * w);
  }
  // Jangkauan gerak dan jalur ke titik yang ditunjuk, untuk pasukan atau agen terpilih.
  showReach() {
    const s = this.game.state, u = s.armies[this.game.selArmy] || s.agents[this.game.selAgent], mine = u && u.faction === s.player && !this.game.busy, key = mine ? `${u.id}|${u.x}|${u.y}|${u.moves}|${s.turn}` : null, { map } = this.api;
    if (key !== this.reachOf) { this.reachOf = key; if (key) { const ap = G.apOf(u); G.explore(s, u, MOVE.far, !s.armies[u.id]); map.paint_reach(ap); this.ap = ap; this.land.pull('jangkau', map.reach_ptr(), this.land.size.mw * this.land.size.mh); } }
    const H = this.U.hidupJangkau, on = key && this.ap > 0 ? 1 : 0; H.value += (on - H.value) * 0.18; if (H.value < 0.01) H.value = 0;
    const p = key && !this.dispOf(u).moving && this.inside && !this.drag ? this.hoverArmy && this.hoverArmy !== u ? this.hoverArmy : this.hoverNode || (this.hoverCity ? { x: PROV[this.hoverCity].ax, y: PROV[this.hoverCity].ay } : this.hoverPoint) : null; let pts = []; this.plan = null;
    if (p) { const t = map.trail(p.x, p.y, 7), foe = this.hoverArmy && R.atWar(s, s.player, this.hoverArmy.faction); if (t.length) { pts.push([u.x, u.y, foe ? RED : GOLD]); for (let i = 0; i < t.length; i += 3) pts.push([t[i], t[i + 1], t[i + 2] > this.ap ? [0.35, 0.3, 0.25] : foe ? RED : GOLD]); this.plan = { cost: t[t.length - 1], turns: Math.max(1, Math.ceil(t[t.length - 1] / Math.max(1, s.armies[u.id] ? maxMoves(u) * G.AP : 300))) }; } }
    this.marks.trace(pts, clamp(this.dist() / 170, 0.8, 5));
  }
  // ---------- gambar ----------
  drawTowns() {
    const s = this.game.state, eye = this.camera.position, d = this.dist(), key = `${this.painted}|${this.cam.x.toFixed(1)}|${this.cam.y.toFixed(1)}|${this.cam.z.toFixed(3)}|${this.yaw.toFixed(2)}`; if (key === this.townKey) return; this.townKey = key;
    const S = this.towns, k = this.grow, ground = this.ground, K = s.known, box = new THREE.Sphere(new THREE.Vector3(), 14 * k); S.begin(); this.shownCities = []; this.shownNodes = []; this.fires = []; const caps = this.caps = new Set(Object.values(s.factions).filter(f => f.alive && f.capital).map(f => f.capital));
    for (const pid of PROV_IDS) {
      const p = PROV[pid], P = s.provinces[pid], seen = !!K.prov[pid], y = ground(p.ax, p.ay); box.center.set(p.ax, y, p.ay); const near = Math.hypot(eye.x - p.ax, eye.y - y, eye.z - p.ay);
      if (near < d * 3 + 500 && this.frustum.intersectsSphere(box)) {
        const sg = R.siegeOf(s, pid); this.shownCities.push(pid); drawCity(S, ground, p.ax, p.ay, k, P, pid, { capital: caps.has(pid), sieged: sg, ink: !seen, far: near > 900 });
        if (sg && sg.meter >= 1) this.fires.push([p.ax, y + 1.5 * k, p.ay, 3.2 * k, sg.meter]); else if (seen && near < 420) this.fires.push([p.ax + 1.5 * k, y + 1.2 * k, p.ay, 1.1 * k, 0]);
      }
      if (d > 1300) continue; for (const n of G.nodesOf(s, pid)) { box.center.set(n.x, y, n.y); if (Math.hypot(eye.x - n.x, eye.z - n.y) > d * 2.4 + 260 || !this.frustum.intersectsSphere(box)) continue; if (!seen) continue; n.pid = pid; this.shownNodes.push(n); drawNode(S, ground, n, Math.min(k, 1.9), P, false, this.seaDir); if (n.left) this.fires.push([n.x, ground(n.x, n.y) + 0.6, n.y, 2.4 * k, n.burnt ? 3 : 1.4]); }
    }
    if (d < 1000) for (const [x, y, dx, dy, len] of this.bridges) if (Math.hypot(eye.x - x, eye.z - y) < 900) S.put('jembatan', x, Math.max(0.15, ground(x + dx * len * 0.55, y + dy * len * 0.55)) + 0.05, y, Math.atan2(dx, dy), 1.5, tint('#777777'), 0, 1.5, len + 1.5);
    S.end();
  }
  seaDir = n => { let best = 0, top = -1; for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; let c = 0; for (const r of [2, 4, 7, 11]) if (this.api.map.at_sea(n.x + Math.sin(a) * r, n.y + Math.cos(a) * r)) c++; if (c > top) { top = c; best = a; } } return best; };
  drawUnits(t) {
    const s = this.game.state, U = this.units, me = s.player, ground = this.ground, size = this.figure, d = this.dist(); this.spots = []; U.begin(); this.marks.begin();
    const sel = s.armies[this.game.selArmy] || s.agents[this.game.selAgent], box = new THREE.Sphere(new THREE.Vector3(), size * 5), show = (u, x, y) => { box.center.set(x, 2, y); return this.frustum.intersectsSphere(box); };
    for (const a of Object.values(s.armies)) {
      const v = this.dispOf(a); if (!G.armySeen(s, me, a) && !v.moving) continue; if (v.moving && a.faction !== me && !G.seesPoint(s, me, v.x, v.y)) continue; if (!show(a, v.x, v.y)) continue;
      const cul = a.faction === 'rebels' ? styleOf(s.provinces[a.prov], null) : R.armyCulture(a), F = FACTIONS[a.faction], col = tint(F.color), sea = this.api.map.at_sea(v.x, v.y), y = sea ? Math.sin(t * 1.4 + v.x) * 0.12 : ground(v.x, v.y), go = v.moving ? 64 : 0, row = FACE_ROW[cul] || 0, own = hashStr(a.id) % 4; let top;
      if (sea) { const n = clamp(Math.ceil(a.units.length / 7), 1, 3); for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * size * 2.6, back = Math.abs(i - (n - 1) / 2) * size * 1.6; U.put('kapal_' + (SHIP[cul] || 'jung'), v.x + Math.cos(v.turn) * o - Math.sin(v.turn) * back, y - 0.1 * size, v.y - Math.sin(v.turn) * o - Math.cos(v.turn) * back, v.turn, size * 0.72, col); } top = size * 3.6; }
      else {
        const far = d > 420 ? '_jauh' : ''; U.put(`jenderal_${cul}${far}`, v.x, y, v.y, v.turn, size, col, row + own + go); top = size * (cul === 'tenggara' || cul === 'india' ? 5.6 : 4.4);
        const men = clamp(Math.ceil(a.units.length / 4), 1, d > 900 ? 2 : 6); for (let i = 0; i < men; i++) { const o = (i % 3 - (Math.min(3, men) - 1) / 2) * size * 1.05, back = size * (2.1 + Math.floor(i / 3) * 1.1), x = v.x + Math.cos(v.turn) * o - Math.sin(v.turn) * back, z = v.y - Math.sin(v.turn) * o - Math.cos(v.turn) * back; U.put('pasukan_' + cul, x, ground(x, z), z, v.turn, size * 0.95, col, row + (own + i) % 4 + go); }
      }
      this.spot({ army: a }, v.x, y, v.y, top, size * 1.5); if (sel === a) this.marks.ring(v.x, v.y, size * 2.5, size * 0.35, GOLD, 1); else if (this.hoverArmy === a) this.marks.ring(v.x, v.y, size * 2.5, size * 0.22, PALE, 0);
    }
    for (const a of Object.values(s.agents)) {
      const v = this.dispOf(a); if (!agentSeen(s, me, a) || !show(a, v.x, v.y)) continue; const cul = FACTIONS[a.faction].culture, sea = this.api.map.at_sea(v.x, v.y), y = sea ? 0 : ground(v.x, v.y);
      if (sea) U.put('kapal_' + (SHIP[cul] || 'jung'), v.x, y, v.y, v.turn, size * 0.45, tint(FACTIONS[a.faction].color)); else U.put(`agen_${a.kind}_${cul}`, v.x, y, v.y, v.turn, size * 1.15, tint(FACTIONS[a.faction].color), (FACE_ROW[cul] || 0) + hashStr(a.id) % 4 + (v.moving ? 64 : 0));
      this.spot({ agent: a }, v.x, y, v.y, size * 2.3, size * 0.8); if (sel === a) this.marks.ring(v.x, v.y, size * 1.3, size * 0.25, GOLD, 1); else if (this.hoverAgent === a) this.marks.ring(v.x, v.y, size * 1.3, size * 0.18, PALE, 0);
    }
    if (d < 1100) this.lanes.draw(U, t, d, (x, y) => this.fogAt(x, y) > 150, this.frustum);
    // Cincin Zone of Control: musuh saat pasukan terpilih, dan milik sendiri di sekitar yang ditunjuk.
    if (sel && s.armies[sel.id] && sel.faction === me && d < 1100) for (const z of G.zones(s, me)) if (z.city ? s.known.prov[z.city] : G.armySeen(s, me, s.armies[z.army])) this.marks.ring(z.x, z.y, z.r, 0, RED, 2);
    const h = this.hoverArmy; if (h && !this.dispOf(h).moving) this.marks.ring(h.x, h.y, h.sea ? FLEET.zoc : ZOC.army, 0, linear(FACTIONS[h.faction].color), 2); if (this.hoverCity) this.marks.ring(PROV[this.hoverCity].ax, PROV[this.hoverCity].ay, ZOC.city, 0, linear(FACTIONS[s.provinces[this.hoverCity].owner]?.color || '#888888'), 2);
    if (this.hoverNode) this.marks.ring(this.hoverNode.x, this.hoverNode.y, 3.6 * this.grow, 0.5, R.atWar(s, me, s.provinces[this.hoverNode.pid].owner) ? RED : PALE, 0); const goal = sel?.goal; if (goal) { const g = goal.city ? { x: PROV[goal.city].ax, y: PROV[goal.city].ay } : goal.foe ? s.armies[goal.foe] : goal.node ? G.nodesOf(s, goal.node[0]).find(n => n.kind === goal.node[1]) : goal; if (g) this.marks.ring(g.x, g.y, size * 1.2, size * 0.3, GOLD, 1); }
    U.end(); this.marks.end();
  }
  fogAt(x, y) { const { mw, mh } = this.land.size, c = clamp(Math.floor(x / 5), 0, mw - 1), r = clamp(Math.floor(y / 5), 0, mh - 1); return this.fogNow ? this.fogNow[r * mw + c] : 255; }
  spot(o, x, h, y, tall, half) { const a = this.screen(x, h, y), b = this.screen(x, h + tall, y); if (!a || !b) return; const w = Math.max(12, half * this.H / (2 * Math.tan(FOV * Math.PI / 360) * this.dist())); this.spots.push({ ...o, x: a[0], bottom: a[1] + 8, top: b[1] - 6, w, tip: b }); }
  render(dt) {
    this.pace(dt); this.updateCamera(dt); this.animateArmies(dt); this.paint(); this.openFog(dt); this.season(1 - Math.exp(-dt * 0.8));
    const d = this.dist(), c = this.camera, t = this.U.waktu.value; this.grow = clamp(d / 330, 1, 2.4); this.figure = clamp(d / 105, 0.95, 8.5) * (d > 900 ? 900 / d + (1 - 900 / d) * 0.8 : 1); this.frustum.setFromProjectionMatrix(this.pv.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
    this.U.dekat.value = 1 - clamp((d - 450) / 500, 0, 1); this.U.warnaPeta.value = this.mode === 'politik' ? 0.55 * clamp((d - 700) / 900, 0, 1) : 0.62;
    this.land.update(c, dt); this.land.ground.update(this.cam.x, this.cam.y - d * 0.08, d * 0.75 * 2 * Math.tan(FOV * Math.PI / 360) / (this.H * this.renderer.getPixelRatio()), this.U, this.forest, this.painting ? 60 : 3); this.painting = false; this.forest.update(c, this.frustum, d > 640 ? 0 : (d * 1.5 + 190) * (this.quality < 1 ? 0.8 : 1)); this.showReach(); this.drawTowns(); this.drawUnits(t);
    const P = V.set(this.cam.x, this.focusY, this.cam.y).clone(), i = this.api.map.province_at(P.x, P.z), north = 1 - P.z / WORLD_H, w = this.U.musim.value, land = i >= 0 ? MAP.provinces[i].terrain : 'laut', dry = land === 'gurun' || land === 'stepa', cold = north > 0.55 || this.focusY > 14 * TALL; this.weather.update(P, d, w * (cold || dry ? 0 : 1), w * (cold ? 0.9 : 0)); this.birds.update(P, d);
    this.smoke.begin(); for (const [x, y, z, size, heat] of this.fires || []) { if (!heat) { this.smoke.puff(x, y, z, size, 0, 3, 0.28, 0.12); continue; } this.smoke.puff(x, y, z, size * 1.3, 1, 9, 0.75, 0.13); if (heat >= 2) this.smoke.puff(x, y - 0.4, z, size * 0.75, 2, 7, 0.9, 0.7); } this.smoke.end();
    // Bayangan mengikuti titik pandang; jauh di atas peta bayangan tidak terlihat lagi.
    const S = this.sun, reach = clamp(d * 0.85, 60, 620); S.castShadow = d < 520 && this.quality === 1; S.target.position.copy(P); S.position.copy(sunDir).multiplyScalar(reach * 1.56).add(P); S.updateMatrixWorld(); S.target.updateMatrixWorld(); if (S.castShadow) { const q = S.shadow.camera; q.left = q.bottom = -reach; q.right = q.top = reach; q.near = 1; q.far = reach * 3.4; q.updateProjectionMatrix(); this.renderer.shadowMap.needsUpdate = true; }
    this.renderer.render(this.scene, c); this.labels(); if (!this.drag && this.inside && performance.now() - (this.hoverT || 0) > 140 && (this.marching || Math.abs(this.camV.x) + Math.abs(this.camV.y) > 1 || Math.abs(this.cam.z - this.camT.z) > 0.002)) { this.hoverT = performance.now(); this.updateHover(); }
  }
  // Bila komputer kewalahan beberapa detik, resolusi dan bayangan diturunkan sekali jalan.
  pace(dt) { this.age = (this.age || 0) + 1; if (this.fixed || this.age < 240 || dt > 0.09 || document.hidden) return; this.slow = dt > 0.0215 ? this.slow + dt : Math.max(0, this.slow - dt * 2); if (this.slow > 2.5 && this.quality > 0.7) { this.quality = this.quality === 1 ? 0.85 : 0.7; this.slow = 0; this.resize(); } }
  // ---------- tulisan dan tanda ----------
  labels() {
    const s = this.game.state, g = this.ctx, d = this.dist(), me = s.player; g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.clearRect(0, 0, this.W, this.H); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    const write = (text, x, y, font, fill) => { g.font = font; g.lineWidth = 3.4; g.strokeStyle = 'rgba(14,20,38,0.82)'; g.fillStyle = fill; g.strokeText(text, x, y); g.fillText(text, x, y); };
    if (d > 620) {
      const by = {}; for (const pid of PROV_IDS) { const o = s.provinces[pid].owner; if (!o || o === 'rebels' || !s.known.prov[pid]) continue; const q = by[o] ||= { x: 0, y: 0, w: 0, n: 0 }, a = Math.sqrt(PROV[pid].area); q.x += PROV[pid].ax * a; q.y += PROV[pid].ay * a; q.w += a; q.n++; }
      for (const o in by) { const q = by[o], x = q.x / q.w, y = q.y / q.w, p = this.screen(x, this.ground(x, y), y); if (p) write(FACTIONS[o].name, p[0], p[1], `700 ${clamp(10 + Math.sqrt(q.n) * 4, 12, 30) * clamp(1500 / d, 0.75, 1.15)}px 'Alegreya SC', Georgia, serif`, '#fbf1d6'); }
    } else for (const pid of this.shownCities || []) {
      const p = PROV[pid], P = s.provinces[pid], a = this.screen(p.ax, this.ground(p.ax, p.ay), p.ay + 8.2 * this.grow); if (!a) continue; const cap = this.caps.has(pid), size = clamp(3600 / d, 10.5, 18) + (cap ? 1.5 : 0), w = P.owner && FACTIONS[P.owner];
      write(p.name, a[0], a[1] + size * 0.5, `${cap ? 700 : 500} ${size}px 'Alegreya SC', Georgia, serif`, s.known.prov[pid] ? cap ? '#f6dc9c' : '#f3ead2' : '#cdbb98'); if (w) { const half = g.measureText(p.name).width / 2; g.fillStyle = w.color; g.strokeStyle = '#131a2e'; g.lineWidth = 1.4; g.beginPath(); g.arc(a[0] - half - 9, a[1] + size * 0.5, 4.2, 0, 7); g.fill(); g.stroke(); if (P.build && P.owner === me) write('⚒', a[0] + half + 11, a[1] + size * 0.45, '13px sans-serif', '#ffe39a'); }
      const sg = R.siegeOf(s, pid); if (sg) { const b = this.screen(p.ax, this.ground(p.ax, p.ay) + 6 * this.grow, p.ay); if (b) MapView.prototype.siegeMark.call(this, g, b[0] + 12, b[1], 12, sg); }
    }
    for (const n of d < 420 ? this.shownNodes || [] : []) if (n === this.hoverNode || n.left) { const a = this.screen(n.x, this.ground(n.x, n.y) + 4.2 * this.grow, n.y); if (a && n.left) write(`✖ ${n.left}`, a[0], a[1], "700 13px 'Alegreya Sans', sans-serif", '#ff9a6a'); }
    for (const q of this.spots) q.army ? this.armyTag(g, q, s, me, d) : this.agentTag(g, q, s, me);
  }
  armyTag(g, q, s, me, d) {
    const a = q.army, F = FACTIONS[a.faction], sel = this.game.selArmy === a.id, x = q.tip[0], y = q.tip[1] - 9, small = d > 1000 ? 0.8 : 1, men = a.units.reduce((n, u) => n + u.men, 0); g.save(); g.translate(x, y); g.scale(small, small);
    g.fillStyle = 'rgba(16,20,36,0.9)'; g.strokeStyle = sel ? '#fff2b0' : a.faction === me ? '#d4ad5b' : R.atWar(s, me, a.faction) ? '#d8482f' : '#59606f'; g.lineWidth = sel ? 2.4 : 1.4; g.beginPath(); g.roundRect(-24, -10, 48, 20, 5); g.fill(); g.stroke(); g.fillStyle = F.color; g.beginPath(); g.arc(-15, 0, 7.6, 0, 7); g.fill(); drawEmblem(g, emblemOf(a.faction), -15, 0, 4.8, inkOn(F.color));
    g.fillStyle = '#fff8e6'; g.font = "700 12px 'Alegreya Sans', sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(a.faction === 'rebels' ? '!' : a.units.length, 6, -2); g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(-4, 5, 24, 2.6); g.fillStyle = '#ece4cf'; g.fillRect(-4, 5, 24 * clamp(men / 2400, 0.06, 1), 2.6);
    if (a.faction === me && a.moves > 0) { g.fillStyle = '#6cc092'; g.strokeStyle = '#0e1426'; g.beginPath(); g.arc(22, -9, 4, 0, 7); g.fill(); g.stroke(); } const st = Math.floor(a.general?.stars || 0); if (st) { g.fillStyle = '#f1d595'; g.font = '9px sans-serif'; g.fillText('★'.repeat(Math.min(5, st)), 0, -16); } g.restore();
  }
  agentTag(g, q, s, me) {
    const a = q.agent, col = FACTIONS[a.faction]?.color || '#666', mine = a.faction === me; g.save(); g.translate(q.tip[0], q.tip[1] - 8); g.fillStyle = col; g.strokeStyle = this.game.selAgent === a.id ? '#fff2b0' : mine ? '#d4ad5b' : '#131a2e'; g.lineWidth = 1.8; g.beginPath(); g.arc(0, 0, 9, 0, 7); g.fill(); g.stroke(); g.scale(0.52, 0.52); g.translate(-12, -12); g.strokeStyle = inkOn(col); g.lineWidth = 2.2; g.lineCap = 'round'; g.stroke(iconPath(AGENTS[a.kind].icon)); g.restore();
  }
}
