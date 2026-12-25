// Pertempuran 3D untuk battle/view.js: medan, kota, dan prajurit digambar dengan WebGL; panji, garis perintah, dan hujan digambar
// oleh Pen (pen.js) di atasnya dengan kode yang sama seperti versi 2.5D. Berkas ini hanya membaca simulasi.
import * as THREE from 'three';
import '../render3d/shadow.js';
import { Scene } from '../battle/scene.js';
import { buildStatics } from '../battle/terrainart.js';
import { inMarsh } from '../battle/terrain.js';
import { Crowd } from '../render3d/crowd.js';
import { Gore } from '../render3d/gore.js';
import { Pacer } from '../render3d/pacer.js';
import { Shots } from '../render3d/shots.js';
import { blotch, grain } from '../render3d/surface.js';
import { heightAt, mx, mz } from '../render3d/field.js';
import { audio } from '../audio.js';
import { Land, STAIN } from './land.js';
import { Pen, Screen } from './pen.js';
import { GpuClock } from '../render3d/gpuclock.js';
import { wear } from './fort.js';
import { LUSH, Things } from './things.js';
import { DUST, FIRE, FLASH, MUD, Puffs, SMOKE, SOOT } from './puffs.js';

export const FOV = 40;
const BUSY = 10.5, CRISP = 0.75, SOFT = 0.58, NEAR = 48, NEAR_MIN = 24; // milidetik kartu grafis per frame, ketajaman saat semua penghematan lain sudah dipakai, ketajaman terendah, jatah prajurit paling rinci
const SHOT = 5, LAND = 6, BURST = 7, STOMP = 8, BALL = 5, ROCKET = 6; // `Kind` dan `Shot` di Rust
const rand = (a, b) => a + Math.random() * (b - a), V = new THREE.Vector3(), M4 = new THREE.Matrix4();
const AIR = { // langit, matahari, cahaya langit, kekuatan matahari, kabut dekat, kabut jauh
  cerah: ['#b8c7cf', '#fff0d2', '#dfe9f5', 3.1, 130, 620], hujan: ['#8d979c', '#cfd8e0', '#c6d2da', 1.5, 60, 380], kabut: ['#c4c8c4', '#f2ead8', '#e2e6e4', 1.7, 18, 190], gurun: ['#d8c9a6', '#fff0cf', '#efe6d2', 3.4, 110, 560],
};

export class Scene3D extends Scene {
  // `kit`: hasil loadBattle3D(). Dipanggil oleh konstruktor Scene, setelah `v`, `T`, dan `sim` terisi.
  prepare() {
    const T = this.T, { bridge, kinds, pieces, fort } = this.v.kit, grid = bridge.grid; this.bridge = bridge;
    this.gl = document.createElement('canvas'); this.gl.className = 'battle-canvas';
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: this.gl, antialias: false, powerPreference: 'high-performance' });
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.12; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    const [sky, sunC, hemiC, power, near, far] = AIR[T.rain ? 'hujan' : T.fog ? 'kabut' : T.type === 'gurun' ? 'gurun' : 'cerah'];
    const s = this.world = new THREE.Scene(); s.background = new THREE.Color(sky); s.fog = new THREE.Fog(sky, near, far); this.haze = [near, far];
    const dome = this.dome = new THREE.HemisphereLight(hemiC, 0x6d5b3c, T.rain || T.fog ? 2.1 : 1.6); s.add(dome); const sun = this.sun = new THREE.DirectionalLight(sunC, power);
    this.sunAt = this.v.player === 0 ? new THREE.Vector3(-118, 128, 74) : new THREE.Vector3(118, 128, -74); // dari belakang bahu pemain, supaya barisannya terang
    sun.castShadow = true; sun.shadow.mapSize.set(1536, 1536); sun.shadow.bias = -0.0009; sun.shadow.normalBias = 0.04; s.add(sun, sun.target); this.span = 0;
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.3, 1400); this.pv = new THREE.Matrix4(); this.height = (x, z) => heightAt(grid, x, z);
    const blood = { map: { value: null }, power: { value: 0 } };
    this.land = new Land(T, grid, blood); this.mini = this.land.mini;
    this.statics = buildStatics(T); for (const q of this.statics) { q.a = 1; q.gz = 0; if (q.pic) q.first = { key: q.key, box: q.box, draw: q.draw }; }
    this.things = new Things(T, this.statics, pieces, this.height, this.v.colors, fort); this.houses = new Map(); let h = 0; for (const q of this.statics) if (q.burn) this.houses.set(T.houses[h++].id, q);
    this.gore = new Gore(r, kinds, blood, { lag: bridge.dt, height: this.height, field: STAIN }); this.level = null;
    this.crowd = new Crowd(bridge, kinds, { gore: this.gore.uniforms }); this.shots = new Shots(bridge); this.puffs = new Puffs(); this.puffs.material.uniforms.wind.value.set(this.T.season === 'barat' ? 1.5 : -1.5, 0.3);
    s.add(this.land, this.things, this.crowd, this.gore, this.shots, this.puffs);
    // Gambar 3D masuk ke `frame` dulu, lalu disalin ke layar bersama lapisan atas. Tanda isXRRenderTarget membuat Three.js menulis warna layar
    // yang sudah jadi (ACES dan sRGB) ke tekstur 8 bit biasa, jadi tidak perlu tekstur 16 bit yang berat.
    const frame = this.frame = new THREE.WebGLRenderTarget(4, 4, { colorSpace: THREE.SRGBColorSpace, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }); frame.isXRRenderTarget = true; r.info.autoReset = false;
    const c = (R, G, B, a) => [R / 255, G / 255, B / 255, a]; this.screen = new Screen({ all: T.rain ? c(44, 58, 84, 0.2) : T.season === 'barat' ? c(70, 110, 90, 0.05) : c(255, 196, 96, 0.07), top: T.fog ? c(232, 232, 226, 0.55) : c(226, 226, 210, 0.13), fade: T.fog ? [0.24, 1] : [0, 0.4] });
    this.screen.material.uniforms.gambar.value = frame.texture; this.pen = new Pen(r); this.top = new THREE.Scene(); this.top.add(this.screen, this.pen.mesh); this.flat = new THREE.Camera();
    this.clock = new GpuClock(r.getContext()); this.spent = []; this.clock.got = ms => this.spent.push(ms); this.sharp = 1; this.near = NEAR; this.pacer = new Pacer(n => bridge.sim.set_lod(14, 55, this.near, n)); this.heavy = 0; this.lastEffect = -1; this.townKey = ''; this.oil = 0;
  }
  resize(W, H, dpr) { this.W = W; this.H = H; const k = this.scale = Math.min(1.25, dpr); this.renderer.setPixelRatio(k); this.renderer.setSize(W, H, false); this.frame.setSize(Math.max(1, Math.round(W * k)), Math.max(1, Math.round(H * k))); this.screen.material.uniforms.layar.value.set(W, H); this.focus(this.sharp); this.camera.aspect = W / H; this.camera.updateProjectionMatrix(); }
  // Ketajaman gambar 3D: hanya sebagian tekstur yang diisi, jadi mengubahnya tidak membuat tekstur baru. Jatah prajurit paling rinci
  // (sisanya memakai LOD1, yang juga berwajah) dan kerapatan daun dekat habis dihemat lebih dulu, di CRISP. Di bawah itu hanya ketajaman yang turun.
  focus(k) {
    const f = this.frame, w = Math.max(1, Math.round(f.width * k)), h = Math.max(1, Math.round(f.height * k)), U = this.screen.material.uniforms; this.sharp = k; this.size = [w, h];
    const room = Math.max(0, k - CRISP) / (1 - CRISP), near = Math.round(NEAR_MIN + (NEAR - NEAR_MIN) * room); this.things.lush.value = LUSH * (0.6 + 0.4 * room); if (near !== this.near) { this.near = near; this.pacer.apply(this.pacer.quota); }
    f.viewport.set(0, 0, w, h); f.scissor.set(0, 0, w, h); f.scissorTest = true; U.bagian.value.set(w / f.width, h / f.height, 1 / f.width, 1 / f.height); U.tajam.value = k < 0.97 ? 0.10 + 0.35 * (1 - k) : 0;
  }
  // Model dan teksturnya dipakai lagi oleh laga berikutnya; dispose() hanya melepas salinannya di kartu grafis.
  dispose() {
    this.bridge.dispose(); this.land.dispose(); this.things.woods?.dispose(); this.frame.dispose(); this.pen.dispose(); this.screen.geometry.dispose(); this.screen.material.dispose(); const seen = new Set(), drop = o => { if (o?.dispose && !seen.has(o)) { seen.add(o); o.dispose(); } };
    this.world.traverse(o => { drop(o.geometry); for (const m of [o.material, o.customDepthMaterial].flat()) { if (!m) continue; for (const v of [...Object.values(m), ...Object.values(m.uniforms || {}).map(u => u?.value)]) if (v?.isTexture) drop(v); drop(m); } });
    for (const k of this.v.kit.kinds) for (const v of [...Object.values(k.skin), ...[k.motion, k.face].flatMap(x => x?.isTexture ? [x] : Object.values(x || {}))]) if (v?.isTexture) drop(v);
    drop(grain); drop(blotch); drop(this.v.kit.pieces.face); drop(this.v.kit.fort?.color); drop(this.v.kit.fort?.detail); this.renderer.dispose(); this.renderer.forceContextLoss();
  }
  stepped() { this.bridge.take(false); }

  // ---------- kejadian ----------
  sparks() {} muzzle() {} // digambar dari kejadian Rust, tepat di senjatanya
  debris(x, y) { const X = mx(x), Z = mz(y), g = this.height(X, Z); for (let i = 0; i < 12; i++) this.puffs.add1(i % 3 ? DUST : MUD, X + rand(-2, 2), g + rand(0.3, 4), Z + rand(-2, 2), { r: rand(0.8, 1.6), to: rand(3, 5.5), life: rand(1.8, 3.6), a: 0.7, v: [rand(-3, 3), rand(0, 3), rand(-3, 3)] }); }
  react(e) {
    const P = this.puffs, sx = Math.sin(e.dir), sz = Math.cos(e.dir);
    if (e.kind === SHOT) {
      const big = e.strength > 0.7, rocket = e.parts === ROCKET;
      if (!rocket) P.add1(FLASH, e.x + sx * 0.2, e.y, e.z + sz * 0.2, { r: big ? 0.6 : 0.16, to: big ? 1.3 : 0.3, life: 0.09, a: 1 });
      const n = big ? rocket ? 3 : 7 : 2; for (let i = 0; i < n; i++) P.add1(SMOKE, e.x + sx * i * (big ? 0.7 : 0.35), e.y, e.z + sz * i * (big ? 0.7 : 0.35), { r: big ? 0.7 : 0.22, to: big ? rand(3, 4.4) : rand(1.1, 1.9), life: big ? rand(3.5, 6) : rand(2, 3.6), a: big ? 0.75 : 0.5, v: [sx * rand(1, big ? 7 : 3), rand(0, 0.6), sz * rand(1, big ? 7 : 3)] });
    } else if (e.kind === BURST) {
      const ball = e.parts === BALL, fire = e.parts === ROCKET;
      if (!ball) P.add1(FLASH, e.x, e.y + 0.4, e.z, { r: 0.8, to: 2, life: 0.12, a: 1 });
      if (fire) for (let i = 0; i < 4; i++) P.add1(FIRE, e.x + rand(-0.5, 0.5), e.y + 0.3, e.z + rand(-0.5, 0.5), { r: 0.5, to: 1.3, life: rand(0.35, 0.8), a: 0.9 });
      for (let i = 0; i < 7; i++) P.add1(i % 2 ? DUST : MUD, e.x + rand(-0.4, 0.4), e.y + 0.2, e.z + rand(-0.4, 0.4), { r: 0.4, to: rand(1.4, 2.8), life: rand(1, 2.4), a: 0.75, v: [rand(-3, 3), rand(1, 6), rand(-3, 3)] });
      if (!ball) P.add1(SOOT, e.x, e.y + 1, e.z, { r: 1, to: 3.4, life: 3, a: 0.6 });
    } else if (e.kind === LAND) P.add1(DUST, e.x, e.y + 0.05, e.z, { r: 0.12, to: 0.5, life: 0.7, a: 0.5 });
    else if (e.kind === STOMP) for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; P.add1(DUST, e.x + Math.cos(a) * 0.6, e.y + 0.1, e.z + Math.sin(a) * 0.6, { r: 0.4, to: 1.7, life: 1.4, a: 0.55, v: [Math.cos(a) * 3, 0.4, Math.sin(a) * 3] }); }
  }

  update(dt, sdt) {
    const S = this.sim, P = this.puffs, T = this.T; if (S.phase === 'deploy') this.bridge.step(true);
    if (this.level !== audio.settings.gore) { const L = this.gore.setLevel(this.level = audio.settings.gore); this.bridge.sim.set_corpse_secs(L.corpse); }
    if (sdt > 0 && S.phase === 'battle') for (const u of S.units) { // debu di belakang kuda dan pasukan yang berlari
      if (u.state === 'gone' || u.speedNow < 14) continue; const soft = inMarsh(T, u.x, u.y) || T.rain, rate = (u.mount === 'horse' ? 26 : u.mount === 'ele' ? 14 : u.run || u.state !== 'ready' ? 7 : 2) * sdt * (soft ? 0.35 : 1); if (Math.random() > rate) continue;
      const l = rand(-0.5, 0.5) * u.w, c = Math.cos(u.a), s = Math.sin(u.a), x = mx(u.x - c * u.d * rand(0, 0.5) - s * l), z = mz(u.y - s * u.d * rand(0, 0.5) + c * l); P.add1(soft ? MUD : DUST, x, this.height(x, z) + 0.25, z, { r: 0.4, to: u.mount === 'foot' ? 1.4 : 2.6, life: rand(1.4, 2.8), a: soft ? 0.35 : u.mount === 'foot' ? 0.2 : 0.38, v: [c * 1.5, 0.3, s * 1.5] });
    }
    for (const e of S.effects) if (e.t > this.lastEffect) this.effect(e); if (S.effects.length) this.lastEffect = Math.max(this.lastEffect, ...S.effects.map(e => e.t));
    const on = S.siege?.on; if (on?.length && sdt > 0) { // api: beberapa sel per frame, bergiliran
      const n = Math.min(on.length, Math.ceil(on.length * sdt * 5)); for (let i = 0; i < n; i++) { const c = on[(this.oil = (this.oil + 1) % on.length)]; if (c.heat <= 0) continue; const x = mx(c.x) + rand(-1.4, 1.4), z = mz(c.y) + rand(-1.4, 1.4), y = this.height(x, z); P.add1(FIRE, x, y + rand(0.4, 3), z, { r: rand(0.8, 1.4), to: 0.4, life: rand(0.5, 1), a: 0.85 }); if (Math.random() < 0.35) P.add1(SOOT, x, y + 4, z, { r: 1.2, to: rand(4, 7), life: rand(4, 7), a: 0.5, v: [0, 2.4, 0] }); }
    }
    this.chores();
    this.land.time.value += dt; this.sdt = sdt;
  }
  // Pohon tembus pandang, daftar pohon jauh dan dekat, dan keadaan kota: satu putaran dibagi ke 15 frame, supaya tidak ada frame yang berat.
  chores() {
    const k = this.chore = ((this.chore ?? -1) + 1) % 15, part = Math.ceil(this.statics.length / 13);
    if (k < 13) this.fade(k * part, (k + 1) * part); else if (k === 13) this.things.plant(this.camera.position); else this.syncTown();
  }
  effect(e) {
    const P = this.puffs, x = mx(e.x), z = mz(e.y), y = this.height(x, z);
    if (e.kind === 'dust') for (let i = 0; i < 5; i++) P.add1(DUST, x + rand(-3, 3), y + 0.4, z + rand(-3, 3), { r: 0.8, to: rand(2, 3.4), life: rand(1.2, 2.4), a: 0.45 });
    else if (e.kind === 'oil') for (let i = 0; i < 9; i++) P.add1(i < 6 ? FIRE : SOOT, x + rand(-1.8, 1.8), y + rand(0.2, i < 6 ? 1.2 : 3), z + rand(-1.8, 1.8), { r: 0.8, to: i < 6 ? 0.5 : 4, life: i < 6 ? rand(0.5, 1.3) : 4, a: 0.8 });
    else if (e.kind === 'blast' && e.r >= 30) for (let i = 0; i < 10; i++) P.add1(i % 2 ? DUST : SOOT, x + rand(-3, 3), y + rand(0.5, 4), z + rand(-3, 3), { r: 1.4, to: rand(4, 7), life: rand(2.5, 5), a: 0.65, v: [rand(-2, 2), rand(0, 2), rand(-2, 2)] });
  }
  syncTown() {
    const T = this.T; if (!T.town) return; let key = ''; for (const p of T.parts) key += p.down ? 'x' : p.open ? 'o' : (p.stair ? p.stair[0] : '') + wear(p); this.things.fort.sync(this.camera.position, key); key = ''; for (const h of T.houses) key += h.burnt ? 'b' : this.houses.get(h.id)?.to < 0.9 ? 's' : '.';
    if (key !== this.townKey) { this.townKey = key; this.things.build(this.houses); }
  }

  // ---------- satu frame ----------
  render() {
    const v = this.v, S = this.sim, al = v.al, ctx = this.pen, cam = this.camera, r = this.renderer, t = performance.now(); r.info.reset();
    for (const u of S.units) { u.rx = u.px + (u.x - u.px) * al; u.ry = u.py + (u.y - u.py) * al; let d = (u.a - u.pa) % 6.28318; if (d > Math.PI) d -= 6.28318; if (d < -Math.PI) d += 6.28318; u.ra = u.pa + d * al; }
    v.placeCamera(cam, this.calm ? 0 : v.shake); this.light(); this.quality(t);
    const F = v.focus; this.things.seen.value.set(F.x, F.y + 1, F.z, 0.32 * Math.max(0, Math.min(1, (100 - v.dist()) / 30))); // atap di depan titik yang dilihat jadi tembus pandang
    this.pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    const moved = this.bridge.frame(al, this.pv.elements, cam.position); this.crowd.update(moved); this.shots.update(moved);
    this.gore.update(this.bridge.events, this.sdt, cam.position); for (const e of this.gore.heard) if (e.kind >= SHOT) this.react(e); this.trails();
    this.things.fort?.carry(S.units); this.towerShots(); this.puffs.tick(this.sdt, this.world.fog);
    this.clock.begin(); this.things.woods?.shoot(r, cam, [this.dome, this.sun]); r.setRenderTarget(this.frame); r.render(this.world, cam); r.setRenderTarget(null); this.stats = r.info.render;
    // lapisan atas
    ctx.begin(v.W * v.dpr, v.H * v.dpr, this.scale / v.dpr); this.sc = v.scaleAt() * v.dpr;
    this.groundMarks(ctx); this.weather(ctx); ctx.setTransform(1, 0, 0, 1, 0, 0); if (S.siege) this.points(ctx);
    const list = S.units.filter(u => u.state !== 'gone').map(u => [this.depth(u.rx, u.ry), u]).sort((a, b) => b[0] - a[0]); for (const [d, u] of list) if (d > 0) this.banner(ctx, u);
    ctx.end(); r.render(this.top, this.flat); this.clock.end();
  }
  tint() {} // dikerjakan Screen
  // Bayangan dan kabut menyesuaikan jarak pandang.
  light() {
    const v = this.v, d = v.dist(), half = Math.min(120, Math.max(16, d * 0.62)), sun = this.sun, step = half * 2 / 1536, f = v.focus;
    if (Math.abs(half - this.span) > this.span * 0.12) { this.span = half; Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 420 }); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.normalBias = 0.02 + half * 0.0012; }
    const ahead = this.span * 0.45, x = f.x - Math.sin(v.yaw) * ahead, z = f.z - Math.cos(v.yaw) * ahead; sun.target.position.set(Math.round(x / step) * step, f.y, Math.round(z / step) * step); sun.position.copy(sun.target.position).add(this.sunAt);
    this.world.fog.near = this.haze[0] + d * 0.6; this.world.fog.far = this.haze[1] + d * 1.6; this.land.grass.update(f, d, this.land.time.value, this.T.rain || this.T.fog ? 0.75 : 1.15, this.world.fog);
  }
  // Komputer yang kewalahan: pacer mengurangi prajurit rinci bila frame terlambat, dan ketajaman mengikuti waktu kartu grafis. Satu frame
  // 60 FPS = 16,7 ms, tetapi kartu itu juga harus menggambar panel dan jendela lain, jadi sasarannya BUSY.
  quality(t) {
    const gap = t - (this.lastT || t), L = this.spent; this.lastT = t; this.pacer.tick(t); if (gap > 250) { L.length = 0; return; }
    if (!this.clock.works) { this.heavy = this.heavy * 0.98 + (gap > 21 ? 0.02 : 0); if (this.heavy > 0.4 && this.sharp > SOFT) { this.heavy = 0; this.focus(Math.max(SOFT, this.sharp - 0.08)); } return; }
    if (L.length < 5) return; const ms = L.splice(0).sort((a, b) => a - b)[2];
    if (ms > BUSY && this.sharp > SOFT) this.focus(Math.max(SOFT, this.sharp * Math.max(0.88, 1 - 0.7 * (ms - BUSY * 0.92) / ms))); else if (ms < BUSY * 0.72 && this.sharp < 1) this.focus(Math.min(1, this.sharp + 0.03));
  }
  // Asap di belakang roket yang sedang terbang.
  trails() { const n = this.bridge.shotCount[ROCKET], a = this.bridge.shotMatrix[ROCKET]; if (!n || !(this.sdt > 0)) return; for (let i = 0; i < Math.min(n, 60); i++) if (Math.random() < 0.3) { const o = i * 16; this.puffs.add1(SMOKE, a[o + 12] - a[o + 8] * 1.4, a[o + 13] - a[o + 9] * 1.4, a[o + 14] - a[o + 10] * 1.4, { r: 0.14, to: 0.8, life: 1.5, a: 0.5 }); } }
  towerShots() {
    const now = this.v.rt, list = []; for (const p of this.sim.projectiles) { if (!p.tower || now < p.t0 || now > p.t1) continue; const x0 = mx(p.x0), z0 = mz(p.y0), x1 = mx(p.x1), z1 = mz(p.y1); p.m ||= { from: [x0, this.height(x0, z0) + 6.6, z0], to: [x1, this.height(x1, z1), z1], arc: Math.hypot(x1 - x0, z1 - z0) * 0.06 }; p.m.k = (now - p.t0) / (p.t1 - p.t0); list.push(p.m); }
    this.shots.tower(list);
  }

  // ---------- proyeksi untuk lapisan atas ----------
  depth(x, y) { const X = mx(x), Z = mz(y); return V.set(X, this.height(X, Z), Z).applyMatrix4(M4.copy(this.camera.matrixWorldInverse)).z * -1; }
  // Titik di layar dalam piksel kanvas; null bila di belakang kamera.
  spot(x, y, up = 0) {
    const X = mx(x), Z = mz(y), e = this.pv.elements, Y = this.height(X, Z) + up, w = e[3] * X + e[7] * Y + e[11] * Z + e[15]; if (w < 0.4) return null;
    const d = this.v.dpr; return [((e[0] * X + e[4] * Y + e[8] * Z + e[12]) / w * 0.5 + 0.5) * this.v.W * d, (0.5 - (e[1] * X + e[5] * Y + e[9] * Z + e[13]) / w * 0.5) * this.v.H * d];
  }
  at(x, y) { return this.spot(x, y) || [-9999, -9999]; }
  to(ctx, x, y, move) { const p = this.spot(x, y); if (!p) { this.gap = true; return; } move || this.gap ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1]); this.gap = false; }
  flagAt(u) { const p = this.spot(u.rx ?? u.x, u.ry ?? u.y, u.mount === 'ele' ? 4.6 : u.mount === 'horse' ? 3.1 : 2.4), d = this.v.dpr; return p ? [p[0] / d, p[1] / d] : [-9999, -9999]; }
  // Lingkaran di tanah: titik pusat kota.
  ring(ctx, x, y, r, a = 1) { const n = Math.max(6, Math.ceil(48 * a)); for (let i = 0; i <= n; i++) { const k = -Math.PI / 2 + i / n * a * 6.283; this.to(ctx, x + Math.cos(k) * r, y + Math.sin(k) * r, i === 0); } }
}
