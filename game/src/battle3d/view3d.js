// Kamera dan tetikus untuk pertempuran 3D. Perintah, papan unit, dan suara tetap milik battle/view.js.
// `cam.x, cam.y` = titik di tanah yang dilihat, `cam.z` = piksel layar per satuan dunia di titik itu, sama artinya dengan versi 2.5D.
import * as THREE from 'three';
import { BattleView } from '../battle/view.js';
import { BH, BW } from '../battle/terrain.js';
import { clamp } from '../core/util.js';
import { UNIT, mx, mz, wx, wy } from '../render3d/field.js';
import { T } from '../i18n/index.js';
import { FOV, Scene3D } from './scene3d.js';

const NEAR = 5, FAR = 300, HALF = Math.tan(FOV * Math.PI / 360), TAU = Math.PI * 2, EYE = 1.3; // meter
const P = new THREE.Vector3(), D = new THREE.Vector3();

export class BattleView3D extends BattleView {
  makeScene() {
    this.yaw = this.yawT = this.player === 0 ? 0 : Math.PI; this.tilt = 0; this.focus = new THREE.Vector3(); this.eye = new THREE.Vector3(0, 50, 0);
    return new Scene3D(this);
  }
  helpText() { return super.helpText().replace(/<br><b>[^<]*<\/b> zoom.*?<br>/, () => `<br>${T('<b>Roda</b> dekat atau jauh · <b>WASD</b> atau tepi layar: geser<br><b>Q</b> / <b>E</b> atau tarik tombol tengah: putar kamera')}<br>`); }
  build() { super.build(); this.wrap.prepend(this.scene.gl); this.cam.z = this.camT.z = this.zoomOf(70); }
  // Kanvas 2D hanya menangkap tetikus: isinya digambar oleh Pen di kanvas WebGL.
  resize() { super.resize(); this.canvas.width = this.canvas.height = 1; this.canvas.style.opacity = 0; this.scene.resize(this.W, this.H, this.dpr); }

  // ---------- kamera ----------
  zoomOf(d) { return this.H / (2 * HALF * UNIT * d); }
  dist() { return this.zoomOf(1) / this.cam.z; }
  minZoom() { return this.zoomOf(FAR); }
  scaleAt() { return this.cam.z; }
  // Dari dekat kamera hampir mendatar, dari jauh melihat ke bawah.
  pitch() { const k = Math.log(this.dist() / NEAR) / Math.log(FAR / NEAR); return clamp(0.2 + 0.78 * k ** 0.9 + this.tilt, 0.06, 1.45); }
  clampCam(c = this.cam) { c.x = clamp(c.x, 0, BW); c.y = clamp(c.y, 0, BH); }
  zoomAt(sx, sy, f) {
    const c = this.camT, z = clamp(c.z * f, this.minZoom(), this.zoomOf(NEAR)), k = 1 - c.z / z; if (z === c.z) return; // titik di bawah kursor tetap di tempatnya
    if (k > 0) { const [x, y] = this.toWorld(sx, sy); c.x += (x - c.x) * k; c.y += (y - c.y) * k; }
    c.z = z; this.clampCam(c);
  }
  focusArmy(instant) { super.focusArmy(instant); if (instant) this.settle(); }
  settle() { const X = mx(this.cam.x), Z = mz(this.cam.y); this.focus.set(X, this.scene.height(X, Z), Z); }
  dragCam(d) { d.yaw ??= this.yawT; d.tilt ??= this.tilt; this.yaw = this.yawT = d.yaw - (this.mouse.x - d.sx) * 0.005; this.tilt = clamp(d.tilt + (this.mouse.y - d.sy) * 0.003, -0.6, 0.9); }
  updateCamera(dt) {
    const c = this.cam, t = this.camT, k = this.keys, [ix, iy] = this.wish(), turn = (k.has('q') ? 1 : 0) - (k.has('e') ? 1 : 0), speed = 760 / c.z, ease = 1 - Math.exp(-dt * 9), f = 1 - Math.exp(-dt * 11);
    this.camV.x += (ix * speed - this.camV.x) * ease; this.camV.y += (iy * speed - this.camV.y) * ease;
    this.yawT += turn * dt * 1.6; this.yaw += (this.yawT - this.yaw) * f; const s = Math.sin(this.yaw), q = Math.cos(this.yaw);
    t.x += (this.camV.x * q + this.camV.y * s) * dt; t.y += (this.camV.y * q - this.camV.x * s) * dt; this.clampCam(t);
    c.z *= (t.z / c.z) ** f; c.x += (t.x - c.x) * f; c.y += (t.y - c.y) * f; this.shake *= Math.exp(-dt * 7);
    const X = mx(c.x), Z = mz(c.y); this.focus.set(X, this.focus.y + (this.scene.height(X, Z) - this.focus.y) * f, Z);
  }
  placeCamera(cam, shake) {
    const d = this.dist(), p = this.pitch(), h = Math.cos(p) * d, e = this.eye, F = this.focus, lift = Math.min(1.1, d * 0.12); // dari dekat, arahkan ke dada
    e.set(F.x + Math.sin(this.yaw) * h, F.y + lift + Math.sin(p) * d, F.z + Math.cos(this.yaw) * h); e.y = Math.max(e.y, this.scene.height(e.x, e.z) + EYE);
    cam.position.copy(e); cam.up.set(0, 1, 0); cam.lookAt(F.x, F.y + lift, F.z);
    if (shake > 0.05) { const k = shake * d * 0.0016; cam.position.x += (Math.random() - 0.5) * k; cam.position.y += (Math.random() - 0.5) * k; }
    const near = clamp(d * 0.02, 0.15, 1.5); if (Math.abs(cam.near - near) > near * 0.2) { cam.near = near; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  }

  // ---------- menunjuk ----------
  // Titik di medan yang dikenai sinar dari layar; `up` = setinggi berapa meter di atas tanah.
  pick(sx, sy, up = 0) {
    const cam = this.scene.camera; D.set(sx / this.W * 2 - 1, 1 - sy / this.H * 2, 0.5).unproject(cam).sub(cam.position).normalize(); P.copy(cam.position);
    let t = 0, last = 0; const over = s => P.y + D.y * s - up - this.scene.height(P.x + D.x * s, P.z + D.z * s);
    for (let i = 0; i < 160 && t < 900; i++) { const h = over(t); if (h <= 0) { let a = last, b = t; for (let j = 0; j < 12; j++) { const m = (a + b) / 2; if (over(m) > 0) a = m; else b = m; } t = b; break; } last = t; t += clamp(h * 0.6, 0.4, 14); }
    return [clamp(wx(P.x + D.x * t), 0, BW), clamp(wy(P.z + D.z * t), 0, BH)];
  }
  toWorld(sx, sy) { return this.pick(sx, sy); }
  toScreen(x, y) { const [X, Y] = this.scene.at(x, y); return [X / this.dpr, Y / this.dpr]; }
  unitAt(x, y, side = null) { return this.unitOn(x, y, side) || this.unitOn(...this.pick(this.mouse.x, this.mouse.y, 1.3), side) || this.flagOf(x, y, side); }
  partAt() {
    if (!this.sim.siege) return null; let best = null, near = 15;
    for (const up of [0, 1.7, 3.4, 5]) { const [x, y] = this.pick(this.mouse.x, this.mouse.y, up); for (const p of this.T.parts) { if (p.down) continue; const dx = p.x1 - p.x0, dy = p.y1 - p.y0, l = dx * dx + dy * dy, k = l ? clamp(((x - p.x0) * dx + (y - p.y0) * dy) / l, 0, 1) : 0, d = Math.hypot(x - p.x0 - k * dx, y - p.y0 - k * dy) - (p.kind === 'wall' ? 0 : 8); if (d < near) { near = d; best = p; } } }
    return best;
  }
  sight() { const m = this.H * 0.12; return [[0, m], [this.W, m], [this.W, this.H], [0, this.H]].map(([x, y]) => this.pick(x, y)); }
  posAudio(x, y) {
    const X = mx(x) - this.eye.x, Z = mz(y) - this.eye.z, d = Math.hypot(X, Z, this.eye.y - this.focus.y), side = (X * Math.cos(this.yaw) - Z * Math.sin(this.yaw)) / (d + 1);
    return { vol: clamp(1.12 - d / 330, 0, 1) ** 1.4 * 1.1, pan: clamp(side * 0.9, -0.9, 0.9), near: d < 90 };
  }
}
