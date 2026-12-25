// Adegan 3D pertempuran laut untuk battle/naval-view.js: kamera, cahaya, air, kapal, panah, peluru, asap, dan api. Hanya membaca NavalSim.
// Dunia memakai meter, tengah perairan di (0, 0); y aturan = z di sini.
import * as THREE from 'three';
import '../render3d/shadow.js';
import { SEA } from '../data/naval.js';
import { clamp } from '../core/util.js';
import { GpuClock } from '../render3d/gpuclock.js';
import { grain } from '../render3d/surface.js';
import { Pen, Screen } from './pen.js';
import { FIRE, FLASH, Puffs, SMOKE, SOOT, SPRAY } from './puffs.js';
import { Sea, wave } from './sea.js';
import { PLANT, Ships } from './ships.js';

const FOV = 40, HALF = Math.tan(FOV * Math.PI / 360), NEAR = 14, FAR = 760, SHOTS = 900, BUSY = 10.5, rand = (a, b) => a + Math.random() * (b - a), V = new THREE.Vector3(), D = new THREE.Vector3();
const AIR = { cerah: ['#b9ccd6', '#fff0d2', '#dfe9f5', 3.6, 420, 2300], hujan: ['#87959b', '#cfd8e0', '#c6d2da', 1.35, 160, 1100] };

export class Sea3D {
  constructor(view) {
    const S = view.sim, kit = view.kit, [sky, sunC, hemiC, power, near, far] = AIR[S.rain ? 'hujan' : 'cerah']; this.v = view; this.sim = S; this.t = 0; this.haze = [near, far]; this.kit = kit;
    const gl = this.canvas = document.createElement('canvas'); gl.className = 'battle-canvas'; this.canvases = [gl]; const r = this.renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: false, powerPreference: 'high-performance' }); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.12; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false;
    const w = this.world = new THREE.Scene(); w.background = new THREE.Color(sky); w.fog = new THREE.Fog(sky, near, far); w.add(new THREE.HemisphereLight(hemiC, 0x3b5a5c, S.rain ? 2.9 : 2.5)); const sun = this.sun = new THREE.DirectionalLight(sunC, power); this.sunAt = view.player ? new THREE.Vector3(150, 118, -48) : new THREE.Vector3(-150, 118, 48);
    sun.castShadow = true; sun.shadow.mapSize.set(1536, 1536); sun.shadow.bias = -0.0009; sun.shadow.normalBias = 0.06; w.add(sun, sun.target); this.span = 0; this.camera = new THREE.PerspectiveCamera(FOV, 1, 1, 3200);
    this.sea = new Sea(S.rain, sky, this.sunAt); this.waktu = { value: 0 }; this.ships = new Ships(S, kit.ships, view.colors, kit.pieces, { waktu: this.waktu, pola: { value: grain } }); this.puffs = new Puffs(); this.puffs.material.uniforms.wind.value.set(Math.cos(S.wind.a) * 5, Math.sin(S.wind.a) * 5); this.arrows = this.quiver(); w.add(this.sea, this.ships, this.arrows, this.puffs); this.late = [];
    const f = this.frame = new THREE.WebGLRenderTarget(4, 4, { colorSpace: THREE.SRGBColorSpace, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }); f.isXRRenderTarget = true; this.screen = new Screen({ all: S.rain ? [0.17, 0.23, 0.33, 0.14] : [1, 0.77, 0.38, 0.05], top: [0.88, 0.88, 0.82, 0.08], fade: [0, 0.4] }); this.screen.material.uniforms.gambar.value = f.texture; this.pen = new Pen(r); this.top = new THREE.Scene(); this.top.add(this.screen, this.pen.mesh); this.flat = new THREE.Camera(); this.clock = new GpuClock(r.getContext()); this.spent = []; this.clock.got = ms => this.spent.push(ms); this.sharp = 1;
    this.yaw = this.yawT = view.player ? Math.PI : 0; this.tilt = 0; this.cam = { x: SEA.w / 2, y: SEA.h / 2, d: 230 }; this.to = { ...this.cam }; this.vel = { x: 0, y: 0 }; this.focus = new THREE.Vector3(); this.place();
  }
  // ---------- kamera ----------
  resize(W, H, dpr) { Object.assign(this, { W, H, dpr }); const k = this.k = Math.min(1.25, dpr); this.renderer.setPixelRatio(k); this.renderer.setSize(W, H, false); this.frame.setSize(Math.max(1, Math.round(W * k)), Math.max(1, Math.round(H * k))); this.screen.material.uniforms.layar.value.set(W * k, H * k); this.camera.aspect = W / H; this.camera.updateProjectionMatrix(); this.sharpen(this.sharp); }
  sharpen(k) { const f = this.frame, w = Math.max(1, Math.round(f.width * k)), h = Math.max(1, Math.round(f.height * k)), U = this.screen.material.uniforms; this.sharp = k; f.viewport.set(0, 0, w, h); f.scissor.set(0, 0, w, h); f.scissorTest = true; U.bagian.value.set(w / f.width, h / f.height, 1 / f.width, 1 / f.height); U.tajam.value = k < 0.97 ? 0.1 + 0.35 * (1 - k) : 0; }
  scale() { return this.H / (2 * HALF * this.cam.d); } turn() { return this.yaw; }
  clampTo() { const c = this.to; c.x = clamp(c.x, 0, SEA.w); c.y = clamp(c.y, 0, SEA.h); c.d = clamp(c.d, NEAR, FAR); }
  lookAt(x, y, now) { this.to.x = x; this.to.y = y; this.clampTo(); if (now) { Object.assign(this.cam, this.to); this.place(); } }
  zoom(sx, sy, f) { const c = this.to, d = clamp(c.d / f, NEAR, FAR), k = 1 - d / c.d; if (k > 0) { const [x, y] = this.toWorld(sx, sy); c.x += (x - c.x) * k; c.y += (y - c.y) * k; } c.d = d; this.clampTo(); }
  grab() { this.held = [this.yawT, this.tilt]; } drag(dx, dy) { this.yaw = this.yawT = this.held[0] - dx * 0.005; this.tilt = clamp(this.held[1] + dy * 0.003, -0.5, 0.9); }
  pitch() { return clamp(0.17 + 0.72 * (Math.log(this.cam.d / NEAR) / Math.log(FAR / NEAR)) ** 0.9 + this.tilt, 0.05, 1.45); }
  place() { const c = this.cam, p = this.pitch(), F = this.focus.set(c.x - PLANT.x, 0, c.y - PLANT.z), h = Math.cos(p) * c.d, cam = this.camera, lift = Math.min(6, c.d * 0.12), j = this.v.shake * c.d * 0.0007; cam.position.set(F.x + Math.sin(this.yaw) * h + rand(-j, j), Math.max(3, lift + Math.sin(p) * c.d) + rand(-j, j), F.z + Math.cos(this.yaw) * h); cam.lookAt(F.x, lift, F.z); const near = clamp(c.d * 0.02, 0.4, 5); if (Math.abs(cam.near - near) > near * 0.2) { cam.near = near; cam.updateProjectionMatrix(); } cam.updateMatrixWorld(); }
  toWorld(sx, sy) { const cam = this.camera; D.set(sx / this.W * 2 - 1, 1 - sy / this.H * 2, 0.5).unproject(cam).sub(cam.position).normalize(); const t = D.y < -0.004 ? -cam.position.y / D.y : 3000; return [clamp(cam.position.x + D.x * t + PLANT.x, -200, SEA.w + 200), clamp(cam.position.z + D.z * t + PLANT.z, -200, SEA.h + 200)]; }
  toScreen(x, y, h = 0) { V.set(x - PLANT.x, h, y - PLANT.z).project(this.camera); return [(V.x + 1) / 2 * this.W, (1 - V.y) / 2 * this.H, V.z < 1 ? 1 : -1]; }
  // Kapal yang kena tetikus di bagian yang tinggi (lambung, layar), bukan di garis airnya.
  shipOn(sx, sy, side) { let best = null, near = 1e9; for (const s of this.sim.ships) { if (!this.sim.alive(s) || side !== null && s.side !== side) continue; const a = this.toScreen(s.rx, s.ry, 0), b = this.toScreen(s.rx, s.ry, s.ship.high + 9), w = s.ship.len * 0.32 * this.scale(); if (a[2] > 0 && sy < a[1] && sy > b[1] && Math.abs(sx - a[0]) < w && Math.abs(sx - a[0]) < near) { near = Math.abs(sx - a[0]); best = s; } } return best; }
  sight() { const m = this.H * 0.14; return [[0, m], [this.W, m], [this.W, this.H], [0, this.H]].map(p => this.toWorld(...p).map((v, i) => clamp(v, 0, i ? SEA.h : SEA.w))); }
  hear(x, y) { const e = this.camera.position, X = x - PLANT.x - e.x, Z = y - PLANT.z - e.z, d = Math.hypot(X, Z, e.y); return { vol: clamp(1.1 - d / 760, 0, 1) ** 1.4, pan: clamp((X * Math.cos(this.yaw) - Z * Math.sin(this.yaw)) / (d + 1) * 0.9, -0.9, 0.9), near: d < 220 }; }

  // ---------- panah dan peluru ----------
  // Satu kotak panjang per proyektil; lintasannya dihitung di GPU dari titik awal, titik akhir, dan waktunya.
  quiver() {
    const g = new THREE.InstancedBufferGeometry(), b = new THREE.BoxGeometry(1, 1, 1); g.setIndex(b.index); g.setAttribute('position', b.attributes.position); const attrs = this.arr = ['dari', 'ke', 'rupa'].map(n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(SHOTS * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }); attrs[0].array.fill(-99); this.arrAt = 0;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { now: { value: 0 } }, vertexShader: /* glsl */`
      attribute vec4 dari, ke, rupa; uniform float now; varying vec3 vC; vec3 jalan(float k) { vec3 p = mix(dari.xyz, ke.xyz, k); p.y += rupa.x * 4.0 * k * (1.0 - k); return p; }
      void main() { float k = (now - dari.w) / ke.w; if (k < 0.0 || k > 1.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; } vec3 a = jalan(k), d = normalize(jalan(k + 0.01) - a), s = normalize(cross(d, vec3(0.0, 1.0, 0.01))), u = cross(s, d); float tebal = max(rupa.z, distance(a, cameraPosition) * 0.0011);
        vC = rupa.w > 1.5 ? vec3(0.03) : rupa.w > 0.5 ? vec3(2.6, 1.2, 0.3) : vec3(0.42, 0.33, 0.22); gl_Position = projectionMatrix * viewMatrix * vec4(a + d * position.z * rupa.y + s * position.x * tebal + u * position.y * tebal, 1.0); }`, fragmentShader: `varying vec3 vC; void main() { gl_FragColor = vec4(vC, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` })); m.frustumCulled = false; m.matrixAutoUpdate = false; return m;
  }
  shot(a, b, secs, wait, arc, long, wide, kind) { const o = this.arrAt * 4, [F, T, R] = this.arr; F.array.set([a.x, a.y, a.z, this.puffs.now + wait], o); T.array.set([b.x, b.y, b.z, secs], o); R.array.set([arc, long, wide, kind], o); for (const q of this.arr) { q.addUpdateRange(o, 4); q.needsUpdate = true; } this.arrAt = (this.arrAt + 1) % SHOTS; }
  after(wait, f) { this.late.push([this.puffs.now + wait, f]); }
  splash(x, z, k = 1) { const y = wave(x, z, this.t), P = this.puffs; for (let i = 0; i < 6; i++) P.add1(SPRAY, x + rand(-0.6, 0.6), y, z + rand(-0.6, 0.6), { r: 0.5 * k, to: rand(1, 2) * k, life: rand(0.9, 1.7), a: 0.75, v: [rand(-3, 3), rand(9, 17) * k ** 0.5, rand(-3, 3)] }); }
  event(e, f, t) {
    const P = this.puffs, K = this.ships, a = new THREE.Vector3(), b = new THREE.Vector3(), high = s => s.ship.high;
    if (e.t === 'volley') {
      const gun = e.cls === 'gun', rocket = e.cls === 'rocket', n = Math.min(34, 5 + Math.round(e.n * 0.4)), d = Math.hypot(t.x - f.x, t.y - f.y); for (let i = 0; i < n; i++) {
        K.point(f, rand(-0.6, 0.6) * f.rad, high(f) + 1.4, rand(-0.7, 0.7) * f.half, a); const miss = Math.random() < 0.4; K.point(t, rand(-1, 1) * (miss ? t.rad * 2.4 : t.rad * 0.8), miss ? 0 : high(t) + 0.4, rand(-1, 1) * t.half, b); const w = rand(0, 0.45); this.shot(a, b, e.secs, w, gun ? 0.3 : d * rand(0.14, 0.2), gun ? 1.2 : rocket ? 1.4 : 0.95, gun ? 0.02 : 0.03, e.fire || rocket ? 1 : 0);
        if (gun && i < 12) { P.add1(FLASH, a.x, a.y, a.z, { r: 0.2, to: 0.5, life: 0.09, a: 1, wait: w }); P.add1(SMOKE, a.x, a.y, a.z, { r: 0.4, to: rand(1.6, 2.8), life: rand(2, 4), a: 0.42, wait: w }); } if (rocket && i % 3 === 0) P.add1(SMOKE, a.x, a.y, a.z, { r: 0.4, to: 2.4, life: 3, a: 0.4, wait: w }); if ((e.fire || rocket) && !miss && i % 4 === 0) { const q = b.clone(); this.after(w + e.secs, () => P.add1(FIRE, q.x, q.y, q.z, { r: 0.4, to: 0.2, life: 1, a: 0.9 })); }
      }
    } else if (e.t === 'gun') {
      for (let i = 0; i < e.n; i++) {
        const port = e.port, z = port ? (i / Math.max(1, e.n - 1) - 0.5) * f.half * 1.3 : f.half * 0.9, side = -port, w = rand(0, 0.7); K.point(f, side * f.rad * 0.96, high(f) + 0.7, z, a); const o = a.clone(), q = V.set(side, 0, port ? 0 : 1).transformDirection(K.pose.get(f).m).clone(), hit = i < e.hits; if (hit) K.point(t, rand(-0.6, 0.6) * t.rad, high(t) * rand(0.3, 1), rand(-0.7, 0.7) * t.half, b); else { b.set(t.rx - PLANT.x + rand(-24, 24), 0, t.ry - PLANT.z + rand(-24, 24)); }
        this.after(w, () => { P.add1(FLASH, o.x + q.x, o.y, o.z + q.z, { r: 0.8, to: 1.9, life: 0.11, a: 1 }); for (let j = 0; j < 7; j++) P.add1(SMOKE, o.x + q.x * (0.8 + j), o.y, o.z + q.z * (0.8 + j), { r: 0.8, to: rand(3, 5.5), life: rand(3.5, 7), a: 0.55, v: [q.x * rand(4, 9), rand(0, 1), q.z * rand(4, 9)] }); }); this.shot(o, b, e.secs, w, 1.2, 0.36, 0.17, 2);
        const h = b.clone(); this.after(w + e.secs, () => { if (hit) for (let j = 0; j < 5; j++) P.add1(j % 2 ? SOOT : 0, h.x, h.y, h.z, { r: 0.4, to: rand(1.4, 2.6), life: rand(0.8, 2), a: 0.6, v: [rand(-4, 4), rand(1, 6), rand(-4, 4)] }); else this.splash(h.x, h.z); });
      }
    } else if (e.t === 'ram') { const x = e.x - PLANT.x, z = e.y - PLANT.z; for (let i = 0; i < 4; i++) this.splash(x + rand(-3, 3), z + rand(-3, 3), 1 + e.power); for (let i = 0; i < 8; i++) P.add1(0, x, rand(0.5, 3), z, { r: 0.4, to: rand(1.4, 3), life: rand(1, 2.4), a: 0.6, v: [rand(-6, 6), rand(1, 7), rand(-6, 6)] }); }
    else if (e.t === 'sink') for (let i = 0; i < 14; i++) this.after(rand(0, 12), () => this.splash(e.x - PLANT.x + rand(-13, 13), e.y - PLANT.z + rand(-13, 13), rand(0.6, 1.2)));
  }
  update(dt, sdt) {
    const c = this.cam, o = this.to, k = this.v.keys, [ix, iy] = this.v.wish(), q = 1 - Math.exp(-dt * 9), f = 1 - Math.exp(-dt * 11), sp = c.d * 0.95, s0 = Math.sin(this.yaw), c0 = Math.cos(this.yaw); this.vel.x += (ix * sp - this.vel.x) * q; this.vel.y += (iy * sp - this.vel.y) * q; this.yawT += ((k.has('q') ? 1 : 0) - (k.has('e') ? 1 : 0)) * dt * 1.6; this.yaw += (this.yawT - this.yaw) * f;
    o.x += (this.vel.x * c0 + this.vel.y * s0) * dt; o.y += (this.vel.y * c0 - this.vel.x * s0) * dt; this.clampTo(); c.x += (o.x - c.x) * f; c.y += (o.y - c.y) * f; c.d *= (o.d / c.d) ** f; const run = this.v.paused ? 0 : dt * Math.min(1.6, this.v.speed); this.t += run; this.waktu.value += dt; this.dt = dt; this.sdt = sdt;
    for (const s of this.sim.ships) if (s.fire > 0.06 && s.state !== 'gone' && !(s.state === 'sunk' && s.sinkT > 16)) { const n = sdt * (5 + s.fire * 26); if (Math.random() > n) continue; const a = this.ships.point(s, rand(-0.7, 0.7) * s.rad, s.ship.high + rand(0.3, 1.4), rand(-0.85, 0.85) * s.half); this.puffs.add1(FIRE, a.x, a.y, a.z, { r: 0.8 + s.fire * 1.6, to: 0.4, life: rand(0.6, 1.4), a: 0.9 }); if (Math.random() < 0.55) this.puffs.add1(SOOT, a.x, a.y + 2, a.z, { r: 1.2, to: rand(5, 10) * (0.5 + s.fire), life: rand(4, 8), a: 0.5, v: [0, 3, 0] }); }
  }
  render() {
    const v = this.v, cam = this.camera, r = this.renderer, d = this.cam.d, F = this.focus, now = performance.now(); r.info.reset(); this.place(); this.world.fog.near = this.haze[0] + d * 0.5; this.world.fog.far = this.haze[1] + d;
    const half = clamp(d * 0.62, 34, 260), sun = this.sun, step = half * 2 / 1536; if (Math.abs(half - this.span) > this.span * 0.12) { this.span = half; Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 640 }); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.normalBias = 0.05 + half * 0.0009; }
    const ahead = this.span * 0.35, x = F.x - Math.sin(this.yaw) * ahead, z = F.z - Math.cos(this.yaw) * ahead; sun.target.position.set(Math.round(x / step) * step, 0, Math.round(z / step) * step); sun.position.copy(sun.target.position).addScaledVector(this.sunAt, 1.5); sun.target.updateMatrixWorld();
    this.ships.update(this.dt || 0, this.sdt || 0, this.t, cam.position); this.sea.update(this.t, F, 2600, this.world.fog, this.sim.ships, PLANT); this.puffs.tick(this.sdt || 0, this.world.fog); this.arrows.material.uniforms.now.value = this.puffs.now; if (this.late.length) { const due = this.late.filter(q => q[0] <= this.puffs.now); if (due.length) { this.late = this.late.filter(q => q[0] > this.puffs.now); for (const q of due) q[1](); } }
    this.quality(now); this.clock.begin(); r.setRenderTarget(this.frame); r.render(this.world, cam); r.setRenderTarget(null); this.stats = { segitiga: r.info.render.triangles, panggilan: r.info.render.calls }; const g = this.pen, dpr = v.dpr; g.begin(v.W * dpr, v.H * dpr, this.k / dpr); v.overlay(g, (X, Y, h) => { const p = this.toScreen(X, Y, h); return [p[0] * dpr, p[1] * dpr, p[2]]; }); g.end(); r.render(this.top, this.flat); this.clock.end();
  }
  // Ketajaman turun bila kartu grafis kewalahan dan naik lagi bila longgar.
  quality(t) { const gap = t - (this.lastT || t), L = this.spent; this.lastT = t; if (gap > 250) { L.length = 0; return; } if (!this.clock.works) { this.heavy = (this.heavy || 0) * 0.98 + (gap > 21 ? 0.02 : 0); if (this.heavy > 0.5 && this.sharp > 0.6) { this.sharpen(this.sharp - 0.08); this.heavy = 0; } return; } if (L.length < 8) return; const ms = [...L].sort((a, b) => a - b)[4]; L.length = 0; if (ms > BUSY && this.sharp > 0.58) this.sharpen(Math.max(0.58, this.sharp - 0.06)); else if (ms < BUSY * 0.72 && this.sharp < 1) this.sharpen(Math.min(1, this.sharp + 0.04)); }
  dispose() { this.sea.dispose(); this.frame.dispose(); this.pen.dispose(); this.screen.geometry.dispose(); this.screen.material.dispose(); this.world.traverse(o => { o.geometry?.dispose(); for (const m of [o.material].flat()) m?.dispose(); }); const { color, detail } = this.kit.ships; for (const x of [grain, color, detail, this.kit.pieces.face]) x.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss(); }
}
