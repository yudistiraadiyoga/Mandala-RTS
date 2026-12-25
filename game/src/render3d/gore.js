// Percikan, darah, noda tanah, dan benda yang terlepas. Semuanya hiasan: dibaca dari antrean kejadian Rust dan tidak pernah
// kembali ke simulasi, jadi hasil laga sama di ketiga tingkat. Setiap jenis memakai cincin berukuran tetap.
import * as THREE from 'three';
import { dress } from './surface.js';
import { pieceOf } from './kit.js';

const PARRY = 0, BLOCK = 1, WOUND = 2, KILL = 3, FALL = 4; // sama dengan `Kind` di crates/mandala-sim/src/combat/events.rs; 5 ke atas: tembakan dan ledakan
const HEAD = 1, ARM = 2, HELMET = 4, SHIELD = 8, STUCK = 1024; // `events::part`; 16..512 adalah panah tertancap, digambar oleh skin.js

// parts: bagian yang boleh terlepas. stain: noda di badan. ground: noda di tanah. drops: tetes darah per luka penuh.
// corpse: detik sebelum mayat menghilang (0 = tetap).
export const LEVELS = {
  off: { parts: 0, stain: 0, ground: 0, drops: 0, corpse: 6 },
  sedang: { parts: HELMET | SHIELD, stain: 0.55, ground: 0.55, drops: 9, corpse: 0 },
  penuh: { parts: HEAD | ARM | HELMET | SHIELD | STUCK, stain: 1, ground: 1, drops: 26, corpse: 0 },
};
export const PIECES = 128; // benda lepas per jenis pasukan dan bagian; yang tertua diganti bila penuh
const REACH = 220, REACH_MIN = 40, REACH_MAX = 110, SHADE = 24; // jarak gambar benda = ukurannya × REACH (sekitar 4 piksel di layar 1080), dan jarak bayangannya, dalam meter
const DROPS = 2048, POOLS = 96, STAMPS = 256, GRAVITY = 9.8;
export const FIELD = { w: 240, d: 120, px: 2048 }; // luas peta noda dalam meter; 12 cm per piksel, tepinya ditajamkan shader tanah

const rand = (a, b) => a + Math.random() * (b - a);

// ---------- partikel ----------
// Gerak dihitung di GPU dari posisi dan kecepatan awal, jadi CPU hanya menulis saat partikel lahir. Jenis: 0 darah, 1 bunga api, 2 debu.
class Drops extends THREE.Mesh {
  constructor() {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const add = n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(DROPS * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    const born = add('born'), move = add('move'), floor = new THREE.InstancedBufferAttribute(new Float32Array(DROPS), 1); floor.setUsage(THREE.DynamicDrawUsage); g.setAttribute('lantai', floor); born.array.fill(-99);
    super(g, new THREE.ShaderMaterial({
      uniforms: { now: { value: 0 } }, transparent: true, depthWrite: false,
      vertexShader: /* glsl */`
        attribute vec4 born; // tempat lahir, saat lahir
        attribute vec4 move; // kecepatan, lalu jenis + ukuran × 0,1
        attribute float lantai; uniform float now; varying vec2 vQ; varying float vKind; varying float vAge;
        void main() {
          float kind = floor(move.w), size = fract(move.w) * 10.0, life = kind < 0.5 ? 0.75 : kind < 1.5 ? 0.28 : 1.1, t = now - born.w;
          vQ = position.xy; vKind = kind; vAge = t / life;
          if (t < 0.0 || t > life) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
          float g = kind > 1.5 ? 0.6 : ${GRAVITY}; vec3 slow = kind > 1.5 ? move.xyz * (1.0 - 0.5 * vAge) : move.xyz;
          vec3 p = born.xyz + slow * t; p.y -= 0.5 * g * t * t; if (p.y < lantai + 0.03) { p.y = lantai + 0.03; if (kind < 0.5) size *= 0.6; }
          vec4 c = viewMatrix * vec4(p, 1.0); vec3 v = move.xyz; v.y -= g * t; vec2 along = (viewMatrix * vec4(v, 0.0)).xy; float speed = length(along);
          along = speed > 0.01 ? along / speed : vec2(0.0, 1.0);
          float longer = kind > 1.5 ? 1.0 + 2.5 * vAge : 1.0, streak = kind > 1.5 ? longer : longer + min(speed * (kind < 0.5 ? 0.8 : 0.9), 4.0);
          c.xy += (along * position.y * streak + vec2(along.y, -along.x) * position.x * longer) * size;
          gl_Position = projectionMatrix * c;
        }`,
      fragmentShader: /* glsl */`
        varying vec2 vQ; varying float vKind; varying float vAge;
        void main() {
          float d = dot(vQ, vQ); if (d > 1.0) discard;
          if (vKind < 0.5) gl_FragColor = vec4(vec3(0.13, 0.004, 0.003) * (1.0 + 0.6 * (1.0 - d)), 0.95 * (1.0 - smoothstep(0.8, 1.0, vAge)));
          else if (vKind < 1.5) gl_FragColor = vec4(mix(vec3(1.0, 0.45, 0.08), vec3(1.0, 0.93, 0.7), (1.0 - d) * (1.0 - vAge)) * 1.6, 1.0 - vAge * vAge);
          else gl_FragColor = vec4(0.42, 0.36, 0.26, 0.34 * (1.0 - d) * (1.0 - vAge));
          #include <colorspace_fragment>
        }` }), );
    this.frustumCulled = false; this.renderOrder = 20; this.born = born; this.move = move; this.floor = floor; this.height = () => 0; this.at = 0; this.last = -9;
  }
  add1(kind, x, y, z, vx, vy, vz, size, now) {
    const o = this.at * 4; this.born.array.set([x, y, z, now], o); this.move.array.set([vx, vy, vz, kind + Math.min(size, 9) * 0.1], o);
    this.floor.array[this.at] = this.height(x, z); for (const [a, w] of [[this.born, 4], [this.move, 4], [this.floor, 1]]) { a.addUpdateRange(this.at * w, w); a.needsUpdate = true; }
    this.at = (this.at + 1) % DROPS; this.last = now;
  }
  tick(now) { this.material.uniforms.now.value = now; this.visible = now - this.last < 1.2; }
}

// ---------- noda tanah ----------
// Setiap noda dicap sekali ke satu tekstur, jadi jumlahnya boleh tak terbatas dengan biaya tetap: satu pembacaan tekstur di shader tanah.
class Ground {
  constructor(renderer, field) {
    this.renderer = renderer;
    this.target = new THREE.WebGLRenderTarget(field.px, field.px * field.d / field.w, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: false });
    this.camera = new THREE.OrthographicCamera(-field.w / 2, field.w / 2, field.d / 2, -field.d / 2, 0, 10); this.camera.position.y = 5; this.camera.rotation.x = -Math.PI / 2; this.camera.updateMatrixWorld();
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: 'varying vec2 vQ; varying float vA; void main() { vQ = position.xz; vA = instanceColor.r; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vQ; varying float vA; void main() { float d = 1.0 - dot(vQ, vQ); if (d <= 0.0) discard; gl_FragColor = vec4(d * d * vA); }' });
    mat.defines = { USE_INSTANCING_COLOR: '' };
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), mat, STAMPS);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(STAMPS * 3), 3); this.mesh.frustumCulled = false; this.mesh.count = 0;
    this.scene = new THREE.Scene(); this.scene.add(this.mesh);
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.up = new THREE.Vector3(0, 1, 0); this.p = new THREE.Vector3(); this.s = new THREE.Vector3();
    this.clear();
  }
  stamp(x, z, dir, wide, long, a) {
    const n = this.mesh.count; if (n >= STAMPS) return;
    this.m.compose(this.p.set(x, 0, z), this.q.setFromAxisAngle(this.up, dir), this.s.set(wide, 1, long)); this.mesh.setMatrixAt(n, this.m); this.mesh.instanceColor.setX(n, a); this.mesh.count = n + 1;
  }
  // Noda dikumpulkan dan dicap tiap 12 frame (0,2 detik): berpindah ke tekstur lain membuat kartu grafis menunggu, berapa pun jumlah nodanya.
  draw(clear = false) {
    if (!clear && (!this.mesh.count || ++this.wait < 12 && this.mesh.count < STAMPS / 2)) return; this.wait = 0;
    const r = this.renderer, auto = r.autoClear, color = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha(), shadows = r.shadowMap.autoUpdate;
    this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor.needsUpdate = true;
    r.shadowMap.autoUpdate = false; r.autoClear = false; r.setRenderTarget(this.target); if (clear) { r.setClearColor(0, 0); r.clear(); } if (this.mesh.count) r.render(this.scene, this.camera);
    r.setRenderTarget(null); r.autoClear = auto; r.setClearColor(color, alpha); r.shadowMap.autoUpdate = shadows; this.mesh.count = 0;
  }
  clear() { this.draw(true); }
}

// ---------- benda lepas ----------
// Benda disimpan di `list`; yang digambar hanya yang masih terbaca dari kamera. Yang dekat ditulis lebih dulu, karena hanya itu yang berbayangan.
export class Pieces extends THREE.InstancedMesh {
  constructor(geometry, skin, stain, share) {
    const g = geometry.clone(), look = new THREE.InstancedBufferAttribute(new Float32Array(PIECES * 3), 3), anim = new THREE.InstancedBufferAttribute(new Float32Array(PIECES * 4), 4);
    g.setAttribute('look', look); g.setAttribute('anim', anim);
    // `dress` mengharapkan deklarasi dari vat.js; benda lepas tidak beranimasi, jadi cukup yang ini.
    const wear = dress(skin, { stain, declared: false }), mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    mat.onBeforeCompile = s => { wear(s); s.vertexShader = 'attribute vec4 anim; int sendiPutus() { return -1; }\n' + s.vertexShader; }; mat.customProgramCacheKey = () => 'lepas' + wear.key;
    super(g, mat, PIECES); this.look = look; this.anim = anim; this.bit = share.bit; this.list = []; this.at = 0; this.count = 0; this.near = 0; this.shown = 0; this.frustumCulled = false; this.castShadow = true; this.receiveShadow = true;
    const b = g.boundingBox || (g.computeBoundingBox(), g.boundingBox), w = b.max.x - b.min.x, h = b.max.y - b.min.y, d = b.max.z - b.min.z; this.low = Math.min(w, h, d) / 2;
    this.reach = Math.min(REACH_MAX, Math.max(REACH_MIN, Math.hypot(w, h, d) / 2 * REACH)); this.eye = new THREE.Vector3(1e9, 0, 0); this.dirty = false;
    for (const a of [this.instanceMatrix, look, anim]) a.setUsage(THREE.DynamicDrawUsage);
    this.onBeforeShadow = () => { this.count = this.near; }; this.onAfterShadow = () => { this.count = this.shown; };
  }
  // `still` = langsung diam di tempatnya (tombak tertancap).
  launch(e, p, v, spin, q, still = false) {
    this.list[this.at] = { p, v, q, spin, moving: !still, size: 0.95 + e.variant * 0.1, side: e.side, variant: e.variant }; this.at = (this.at + 1) % PIECES; this.dirty = true;
  }
  // `eye` = letak kamera; tanpa itu semua benda digambar.
  tick(dt, onHit, height, eye = null) {
    for (const o of this.list) {
      if (!o.moving) continue; this.dirty = true;
      o.v.y -= GRAVITY * dt; o.p.addScaledVector(o.v, dt); const w = o.spin.length(); if (w > 0.01) o.q.premultiply(Q.setFromAxisAngle(A.copy(o.spin).divideScalar(w), w * dt));
      const floor = height(o.p.x, o.p.z) + this.low;
      if (o.p.y < floor) {
        o.p.y = floor; if (o.v.y < -1.2) onHit(this, o); o.v.y = Math.abs(o.v.y) * 0.32; o.v.x *= 0.6; o.v.z *= 0.6; o.spin.multiplyScalar(0.55);
        if (o.v.lengthSq() < 0.12) o.moving = false;
      }
    }
    if (this.dirty || eye && this.list.length && this.eye.distanceToSquared(eye) > 1) this.sift(eye);
  }
  sift(eye) {
    this.dirty = false; if (eye) this.eye.copy(eye); let n = 0; const far = this.reach;
    for (const close of [true, false]) {
      for (const o of this.list) { const d = eye ? o.p.distanceTo(eye) : 0; if (d < far && d < SHADE === close) this.write(n++, o, Math.min(1, (1 - d / far) * 8)); } // mengecil di ujung jarak gambar, tidak lenyap mendadak
      if (close) this.near = n;
    }
    this.count = this.shown = n; if (!n) return;
    for (const [a, w] of [[this.instanceMatrix, 16], [this.look, 3], [this.anim, 4]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * w); a.needsUpdate = true; }
  }
  write(k, o, shrink) { this.setMatrixAt(k, M.compose(o.p, o.q, S.setScalar(o.size * shrink))); this.look.setXYZ(k, o.side, o.variant, 0); this.anim.setXYZW(k, 0, 0, 0, this.bit & (HEAD | ARM) ? 0.55 : 0.3); }
  reset() { this.count = this.near = this.shown = 0; this.at = 0; this.list.length = 0; }
}
const M = new THREE.Matrix4(), S = new THREE.Vector3(), Q = new THREE.Quaternion(), A = new THREE.Vector3();

export class Gore extends THREE.Group {
  // kinds: hasil loadKinds(). ground: uniform { map, power } milik shader tanah (stage.js).
  // lag: gambar tertinggal satu langkah dari simulasi (interpolasi), jadi kejadian ditahan selama itu supaya pas dengan senjatanya.
  // height(x, z) = tinggi tanah. field = luas peta noda.
  constructor(renderer, kinds, ground, { lag = 0.05, height = () => 0, field = FIELD } = {}) {
    super(); this.lag = lag; this.height = height; this.waiting = [];
    this.uniforms = { parts: { value: 0 }, stain: { value: 0 } }; this.groundUniforms = ground;
    this.drops = new Drops(); this.drops.height = height; this.ground = new Ground(renderer, field); ground.map.value = this.ground.target.texture;
    this.kinds = kinds; this.pieces = []; this.loose = new Map(); // benda lepas dibuat saat pertama kali dibutuhkan: `${jenis}/${bit}`
    this.hit = (piece, o) => { if (piece.bit & (HEAD | ARM)) this.ground.stamp(o.p.x, o.p.z, 0, 0.28, 0.28, 0.5); };
    this.pools = []; this.now = 0; this.heard = []; this.add(this.drops); this.setLevel('sedang');
  }
  setLevel(name) {
    this.level = LEVELS[name] ? name : 'sedang'; const L = this.rules = LEVELS[this.level];
    this.uniforms.parts.value = L.parts; this.uniforms.stain.value = L.stain; this.groundUniforms.power.value = L.ground;
    for (const p of this.pieces) p.visible = !!(L.parts & p.bit);
    return L;
  }

  // Panggil sekali per frame sebelum menggambar. `heard` = kejadian yang baru terlihat di frame ini, untuk suara.
  // `eye` = letak kamera, untuk melewatkan benda lepas yang terlalu jauh untuk terbaca.
  update(events, dt, eye = null) {
    this.now += dt; this.heard.length = 0;
    for (const e of events) this.waiting.push({ ...e, due: this.now + this.lag - 0.008 });
    let k = 0; for (const e of this.waiting) if (e.due <= this.now + 1e-6) this.react(e); else this.waiting[k++] = e; this.waiting.length = k;
    for (const p of this.pieces) if (p.visible) p.tick(dt, this.hit, this.height, eye);
    // Genangan melebar pelan di bawah mayat.
    let n = 0; for (const p of this.pools) { p.t += dt; if (p.t > p.next) { p.next += 0.5; const r = p.size * Math.sqrt(p.t / 6); this.ground.stamp(p.x + rand(-0.12, 0.12), p.z + rand(-0.12, 0.12), rand(0, 6), r, r * rand(0.7, 1), 0.075); } if (p.t < 6) this.pools[n++] = p; } this.pools.length = n;
    this.ground.draw(); this.drops.tick(this.now);
  }

  react(e) {
    const { rules: L, drops: D, now } = this, sx = Math.sin(e.dir), sz = Math.cos(e.dir), many = (n, f) => { for (let i = 0; i < n; i++) f(i); };
    this.heard.push(e);
    if (e.kind === PARRY) { many(9, () => D.add1(1, e.x - sx * 0.55, e.y + 0.1, e.z - sz * 0.55, rand(-2.4, 2.4), rand(0.4, 3.2), rand(-2.4, 2.4), 0.011, now)); return; }
    if (e.kind === BLOCK) { many(6, () => D.add1(1, e.x - sx * 0.62, e.y + 0.1, e.z - sz * 0.62, rand(-1.6, 1.6) - sx, rand(0.2, 2.2), rand(-1.6, 1.6) - sz, 0.010, now)); many(2, () => D.add1(2, e.x - sx * 0.4, e.y, e.z - sz * 0.4, rand(-0.4, 0.4), 0.3, rand(-0.4, 0.4), 0.09, now)); return; }
    if (e.kind === WOUND || e.kind === KILL) {
      const kill = e.kind === KILL, power = kill ? 1 : e.strength;
      // Tanpa darah, pukulan yang masuk tetap terbaca dari kepulan debu dan kilatan.
      if (!L.drops) { many(kill ? 5 : 3, () => D.add1(2, e.x, e.y, e.z, rand(-0.5, 0.5) - sx * 0.6, rand(0, 0.7), rand(-0.5, 0.5) - sz * 0.6, 0.12, now)); many(3, () => D.add1(1, e.x, e.y, e.z, rand(-1.5, 1.5), rand(0.5, 2), rand(-1.5, 1.5), 0.009, now)); return; }
      const cut = e.parts & L.parts & (HEAD | ARM), n = Math.round(L.drops * (0.35 + 0.65 * power) * (cut ? 1.7 : 1));
      // Sebagian besar searah senjata, sisanya memercik balik.
      many(n, i => { const back = i % 4 === 0 ? -0.5 : 1, v = rand(0.6, 3.4) * (0.6 + power * 0.6) * back; D.add1(0, e.x, e.y + (cut ? 0.05 : 0), e.z, sx * v + rand(-0.9, 0.9), rand(0.1, cut ? 4.2 : 2.4), sz * v + rand(-0.9, 0.9), rand(0.004, 0.013), now); });
      const far = rand(0.35, 0.9); this.ground.stamp(e.x + sx * far, e.z + sz * far, e.dir, 0.22 + 0.16 * power, 0.45 + 0.75 * power, 0.35 + 0.35 * power);
      if (this.level === 'penuh') many(3, () => { const f = rand(0.5, 2), s = rand(-0.5, 0.5); this.ground.stamp(e.x + sx * f + sz * s, e.z + sz * f - sx * s, e.dir, 0.12, 0.24, 0.6); });
      if (kill) this.breakOff(e, sx, sz);
      return;
    }
    if (e.kind !== FALL) return; // tembakan, ledakan, dan injakan digambar oleh pemakai lewat `heard`
    const base = this.height(e.x, e.z);
    many(3, () => D.add1(2, e.x, base + 0.08, e.z, rand(-0.7, 0.7), rand(0.1, 0.5), rand(-0.7, 0.7), 0.2, now));
    if (L.ground && this.pools.length < POOLS) this.pools.push({ x: e.x, z: e.z, t: 0, next: 0.3, size: (this.level === 'penuh' ? 0.85 : 0.5) * (0.7 + 0.5 * e.strength) });
    if (e.parts & L.parts & STUCK) { // tombak lawan berdiri miring dari badan korban
      const tip = 1.2, tilt = 0.35 + 0.3 * e.variant, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI - tilt, e.dir + e.variant * 6, 0, 'YXZ')), up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
      this.throwOne(STUCK, e.byKind ?? 1 - e.side, e, new THREE.Vector3(e.x, base - 0.06, e.z).addScaledVector(up, -tip), new THREE.Vector3(), new THREE.Vector3(), q, true);
    }
  }
  breakOff(e, sx, sz) {
    const facing = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), e.yaw), fx = Math.sin(e.yaw), fz = Math.cos(e.yaw), base = this.height(e.x, e.z);
    for (const [bit, y, side, front, v, up, w] of [[HEAD, 1.62, 0, 0, 1.5, 2.9, 9], [ARM, 1.1, -0.28, 0.2, 1.8, 1.8, 8], [HELMET, 1.68, 0, 0, 1.3, 2.4, 10], [SHIELD, 1.1, 0.25, 0.3, 1.1, 1.3, 5]]) {
      if (!(e.parts & this.rules.parts & bit)) continue;
      const p = new THREE.Vector3(e.x + fx * front + fz * side + sx * 0.14, base + y, e.z + fz * front - fx * side + sz * 0.14);
      this.throwOne(bit, e.ofKind ?? e.side, e, p, new THREE.Vector3(sx * v + rand(-0.6, 0.6), up * rand(0.8, 1.15), sz * v + rand(-0.6, 0.6)), new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(w), facing.clone());
    }
  }
  throwOne(bit, kind, e, ...rest) {
    const key = `${kind}/${bit}`;
    if (!this.loose.has(key)) { const k = this.kinds[kind], g = k && pieceOf(k, bit), p = g && new Pieces(g, k.skin, this.uniforms.stain, { bit }); this.loose.set(key, p); if (p) { this.pieces.push(p); this.add(p); } }
    this.loose.get(key)?.launch({ ...e, side: 0 }, ...rest);
  }
}
