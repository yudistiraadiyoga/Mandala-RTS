// Lukisan tanah: warna daratan dihitung sekali ke enam lapis kotak di sekitar titik pandang (clipmap), lalu tiap frame hanya disalin.
// Lapis 0 paling halus dan paling sempit; tiap lapis berikutnya dua kali lebih kasar dan lebih luas. Musim berganti dengan melukis ulang petak demi petak.
import * as THREE from 'three';

export const LAYERS = 6, TEXEL = 0.08, TILE = 256, SIDE = 6; // satu lapis: 6 × 6 petak berukuran 256 titik
const EMPTY = 1e9, STEPS = 8, SUN = new THREE.Vector3(-0.75, 1.25, -0.55).normalize();
export const sunDir = SUN;

const PAINT_V = `uniform vec4 petak; varying vec2 vPeta; void main() { vPeta = petak.xy + (position.xy * 0.5 + 0.5) * petak.zw; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const PAINT_F = `
uniform sampler2D tinggi, relief, tutupan, butir; uniform vec2 ukuran; uniform float musim, basah, panen, lapis; uniform vec3 surya; varying vec2 vPeta;
vec3 pangkat(vec3 c) { return c * c; }
void main() {
vec2 uv = vPeta / ukuran; float tanah = texture2D(tinggi, uv).r; vec4 R = texture2D(relief, uv), C = texture2D(tutupan, uv), besar = texture2D(butir, vPeta / 260.0), kecil = texture2D(butir, vPeta / 34.0);
float detail = 1.0 - smoothstep(2.0, 4.0, lapis), dekat = 1.0 - smoothstep(2.0, 4.5, lapis), utara = 1.0 - uv.y, sungai = R.a * 16.0 - 4.0, gKilau = 0.0; vec2 nxz = (R.rg * 2.0 - 1.0) * TALL; float lereng = length(nxz); vec3 warna, gNormal;
  float lembap = C.r, hutan = C.g, ladang = C.b;
  float bercak = besar.r * 0.6 + kecil.r * 0.4;
  // Rumput dari gurun ke sawah.
  vec3 gurun = pangkat(vec3(0.77, 0.65, 0.48)), stepa = pangkat(vec3(0.60, 0.55, 0.38)), rumput = pangkat(vec3(0.46, 0.48, 0.29)), tropis = pangkat(vec3(0.37, 0.43, 0.25));
  warna = mix(gurun, stepa, smoothstep(0.08, 0.34, lembap + (bercak - 0.5) * 0.24));
  warna = mix(warna, rumput, smoothstep(0.34, 0.6, lembap + (bercak - 0.5) * 0.3));
  warna = mix(warna, tropis, smoothstep(0.62, 0.95, lembap) * smoothstep(0.3, 0.56, uv.y));
  // Bukit pasir.
  float pasir = 1.0 - smoothstep(0.05, 0.16, lembap);
  warna *= 1.0 + pasir * 0.16 * (sin(vPeta.y * 0.9 + vPeta.x * 0.35 + besar.r * 26.0) * 0.5 - 0.2) * detail;
  // Petak ladang: hijau saat tanam, emas saat panen.
  if (ladang > 0.04) {
    vec2 q = vPeta / 4.2 + (besar.rb - 0.5) * 2.0; q = vec2(q.x * 0.82 + q.y * 0.57, q.y * 0.82 - q.x * 0.57);
    vec2 sel = floor(vec2(q.x, q.y * 1.7)), dl = abs(fract(vec2(q.x, q.y * 1.7)) - 0.5);
    float acak = fract(sin(dot(sel, vec2(12.9, 78.2))) * 437.5);
    vec3 hijau = mix(pangkat(vec3(0.41, 0.49, 0.25)), pangkat(vec3(0.55, 0.56, 0.34)), acak), emas = mix(pangkat(vec3(0.74, 0.63, 0.38)), pangkat(vec3(0.62, 0.52, 0.30)), acak);
    vec3 air = mix(pangkat(vec3(0.42, 0.55, 0.52)), hijau, 0.35);
    vec3 petakan = mix(hijau, emas, smoothstep(0.0, 1.0, panen * 1.15 - 0.55 * smoothstep(0.35, 0.95, acak) - 0.6 * smoothstep(0.42, 0.62, besar.g)));
    petakan = mix(petakan, air, step(0.72, acak) * smoothstep(0.62, 0.8, lembap) * (1.0 - panen) * 0.8);
    petakan *= 1.0 - 0.34 * smoothstep(0.41, 0.48, max(dl.x, dl.y)) * detail;
    warna = mix(warna, petakan, smoothstep(0.1, 0.55, ladang + (kecil.b - 0.5) * 0.35) * 0.9);
  }
  // Lantai hutan; dari jauh juga mewakili tajuk pohonnya.
  vec3 tajuk = mix(pangkat(vec3(0.27, 0.34, 0.20)), pangkat(vec3(0.21, 0.28, 0.21)), smoothstep(0.5, 0.75, utara));
  tajuk *= 0.72 + 0.6 * mix(besar.b, texture2D(butir, vPeta / 14.0).g, 0.65);
  warna = mix(warna, tajuk, smoothstep(0.08, 0.6, hutan) * mix(0.9, 0.62, dekat));
  // Batu di lereng curam dan di ketinggian.
  float batu = smoothstep(0.34, 0.75, lereng + (kecil.b - 0.5) * 0.4 + smoothstep(9.0, 17.0, tanah) * 0.22);
  vec3 cadas = mix(pangkat(vec3(0.53, 0.47, 0.40)), pangkat(vec3(0.40, 0.38, 0.37)), kecil.r); cadas *= 0.75 + 0.5 * kecil.g;
  warna = mix(warna, cadas, batu * 0.92);
  // Pantai berpasir.
  warna = mix(warna, pangkat(vec3(0.87, 0.78, 0.60)), (1.0 - smoothstep(0.1, 0.42, tanah + 0.14 * kecil.b)) * (1.0 - batu));
  // Jalan tanah, dan sungai dengan tepi basah.
  float jalan = C.a * 12.0;
  float setapak = 1.0 - smoothstep(0.95, mix(2.4, 1.75, dekat), jalan + (kecil.g - 0.5) * 0.4);
  warna = mix(warna, pangkat(vec3(0.72, 0.61, 0.44)) * (0.85 + 0.3 * kecil.g), setapak * 0.85);
  warna = mix(warna, warna * vec3(0.62, 0.68, 0.5), (1.0 - smoothstep(0.0, 1.6, sungai)) * 0.6);
  float air = 1.0 - smoothstep(-0.35, 0.05, sungai + (kecil.g - 0.5) * 0.25);
  if (air > 0.0) {
    vec3 arus = mix(pangkat(vec3(0.33, 0.50, 0.50)), pangkat(vec3(0.52, 0.52, 0.38)), basah * 0.55);
    float riak = texture2D(butir, vPeta / 11.0).a;
    warna = mix(warna, arus * (0.8 + 0.4 * riak), air); gKilau = max(gKilau, air * 0.9); lereng *= 1.0 - air;
  }
  // Hujan monsun: tanah gelap dan genangan di tempat datar.
  float hujan = basah * smoothstep(0.3, 0.7, lembap);
  warna *= 1.0 - 0.24 * hujan;
  float genang = hujan * (1.0 - smoothstep(0.02, 0.1, lereng)) * smoothstep(0.6, 0.72, besar.a * 0.5 + kecil.a * 0.5) * (1.0 - batu);
  warna = mix(warna, pangkat(vec3(0.38, 0.46, 0.48)), genang * 0.75); gKilau = max(gKilau, genang * 0.8);
  // Salju: garis salju turun jauh ke selatan pada musim Barat.
  float garis = mix(19.5, 14.0, musim) - smoothstep(0.52, 0.8, utara) * mix(4.0, 15.0, musim) + (besar.b - 0.5) * 3.4 + (kecil.b - 0.5) * 1.6;
  float salju = smoothstep(garis - 0.5, garis + 0.9, tanah) * (1.0 - smoothstep(0.75, 1.25, lereng)) * (1.0 - air);
  salju *= mix(1.0, 0.72 + 0.5 * kecil.g, smoothstep(6.0, 0.0, tanah));
  warna = mix(warna, vec3(0.86, 0.89, 0.94), clamp(salju, 0.0, 1.0) * 0.94);
  // Lekukan lembah lebih gelap, punggung lebih terang.
  float lekuk = R.b * 2.0 - 1.0; warna *= clamp(1.0 + lekuk * 0.9, 0.5, 1.4);
  vec4 tajam = texture2D(butir, vec2(vPeta.x + vPeta.y * 0.6, tanah * 2.6 + vPeta.y * 0.8 - vPeta.x * 0.5) / 13.0); warna *= 1.0 + batu * (tajam.b - 0.5) * 0.95 * detail;
  vec2 kasar = ((vec2(kecil.g, kecil.r) - 0.5) * (0.12 + batu * 0.45) + (vec2(tajam.g, tajam.b) - 0.5) * batu * 0.7) * detail;
  gNormal = normalize(vec3(nxz.x + kasar.x, max(0.25, R.r > 0.0 ? sqrt(max(0.0, 1.0 - dot(R.rg * 2.0 - 1.0, R.rg * 2.0 - 1.0))) : 1.0), nxz.y + kasar.y));

gl_FragColor = vec4(sqrt(clamp(warna, 0.0, 1.0)), clamp(dot(gNormal, surya), 0.0, 1.0));
}`;
// Bayangan di kaki pohon; di lapis yang jauh titik-titik ini menjadi tajuk hutan.
const TREE_V = `attribute vec4 letak; uniform vec4 petak; uniform float lapis; varying vec2 vTitik;
void main() { float r = letak.w * mix(0.62, 0.95, step(2.5, lapis)); vec2 p = (letak.xz + vec2(0.16, 0.12) * letak.w + position.xy * r - petak.xy) / petak.zw; vTitik = position.xy; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
const TREE_F = `uniform float lapis; varying vec2 vTitik; void main() { float a = (1.0 - smoothstep(0.35, 1.0, length(vTitik))); gl_FragColor = vec4(mix(vec3(1.0), vec3(0.62, 0.68, 0.64), a), 1.0); }`;

export class Ground {
  constructor(renderer, uniforms, tall) {
    this.renderer = renderer; const S = TILE * SIDE; this.rt = new THREE.WebGLArrayRenderTarget(S, S, LAYERS, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: false });
    const U = this.U = { petak: { value: new THREE.Vector4() }, lapis: { value: 0 }, musim: { value: 0 }, basah: { value: 0 }, panen: { value: 0 }, surya: { value: SUN } }; for (const k of ['tinggi', 'relief', 'tutupan', 'butir', 'ukuran']) U[k] = uniforms[k];
    const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); const plain = { depthTest: false, depthWrite: false, toneMapped: false };
    this.paint = new THREE.Mesh(tri, new THREE.ShaderMaterial({ uniforms: U, vertexShader: PAINT_V, fragmentShader: PAINT_F, defines: { TALL: tall.toFixed(2) }, ...plain })); this.paint.frustumCulled = false;
    const quad = new THREE.InstancedBufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); this.spots = new THREE.InstancedBufferAttribute(new Float32Array(12000 * 4), 4); this.spots.setUsage(THREE.DynamicDrawUsage); quad.setAttribute('letak', this.spots);
    this.shade = new THREE.Mesh(quad, new THREE.ShaderMaterial({ uniforms: U, vertexShader: TREE_V, fragmentShader: TREE_F, side: THREE.DoubleSide, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, ...plain })); this.shade.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.matrixAutoUpdate = false; this.scene.add(this.paint, this.shade); this.shade.renderOrder = 1; this.cam = new THREE.Camera();
    this.tags = new Float64Array(LAYERS * SIDE * SIDE * 3).fill(EMPTY); // kolom, baris, musim yang sudah dilukis
    this.rects = Array.from({ length: LAYERS }, () => new THREE.Vector4(1, 1, 0, 0)); this.uniforms = { lukisan: { value: this.rt.texture }, bidang: { value: this.rects } }; this.season = 0; this.finest = 0; this.todo = [];
  }
  // Lukis petak yang kurang, dari lapis kasar ke halus. `pixel`: ukuran satu titik layar di tanah terdekat.
  update(x, y, pixel, live, forest, budget) {
    const q = v => Math.round(v * STEPS) / STEPS, U = this.U, key = q(live.musim.value) * 100 + q(live.panen.value) + q(live.basah.value) * 10; this.season = key; U.musim.value = q(live.musim.value); U.basah.value = q(live.basah.value); U.panen.value = q(live.panen.value);
    const finest = Math.max(0, Math.min(LAYERS - 1, Math.floor(Math.log2(pixel / TEXEL) + 0.35))), todo = this.todo; todo.length = 0; this.finest = finest;
    for (let l = LAYERS - 1; l >= finest; l--) {
      const size = TILE * TEXEL * 2 ** l, c0 = Math.round(x / size) - SIDE / 2, r0 = Math.round(y / size) - SIDE / 2; let a = c0, b = r0, c = c0 + SIDE, d = r0 + SIDE;
      const tag = (cc, rr) => ((l * SIDE + ((rr % SIDE) + SIDE) % SIDE) * SIDE + ((cc % SIDE) + SIDE) % SIDE) * 3, has = (cc, rr) => { const t = tag(cc, rr); return this.tags[t] === cc && this.tags[t + 1] === rr; };
      for (let rr = r0; rr < r0 + SIDE; rr++) for (let cc = c0; cc < c0 + SIDE; cc++) { const t = tag(cc, rr), missing = !has(cc, rr); if (missing || this.tags[t + 2] !== key) todo.push([(missing ? 0 : 100) + (missing ? LAYERS - l : l) * 10 + Math.hypot(cc + 0.5 - x / size, rr + 0.5 - y / size), l, cc, rr, t]); }
      // Bidang yang sudah lengkap: buang sisi yang masih kosong.
      for (;;) { let side = -1, worst = 0; const gaps = [0, 0, 0, 0]; let any = 0; for (let rr = b; rr < d; rr++) for (let cc = a; cc < c; cc++) if (!has(cc, rr)) { any++; if (cc === a) gaps[0]++; if (rr === b) gaps[1]++; if (cc === c - 1) gaps[2]++; if (rr === d - 1) gaps[3]++; } if (!any) break; for (let i = 0; i < 4; i++) if (gaps[i] >= worst) { worst = gaps[i]; side = i; } if (side === 0) a++; else if (side === 1) b++; else if (side === 2) c--; else d--; if (a >= c || b >= d) { a = c; break; } }
      const pad = TEXEL * 2 ** l; if (a >= c || b >= d) this.rects[l].set(1, 1, 0, 0); else this.rects[l].set(a * size + pad, b * size + pad, c * size - pad, d * size - pad);
    }
    for (let l = 0; l < finest; l++) this.rects[l].set(1, 1, 0, 0);
    if (!todo.length) return; todo.sort((p, r) => p[0] - r[0]); const R = this.renderer, was = R.getRenderTarget(), auto = R.autoClear, shadow = R.shadowMap.needsUpdate; R.autoClear = false; R.shadowMap.needsUpdate = false;
    for (const [, l, cc, rr, t] of todo.slice(0, budget)) {
      const size = TILE * TEXEL * 2 ** l, sx = ((cc % SIDE) + SIDE) % SIDE * TILE, sy = ((rr % SIDE) + SIDE) % SIDE * TILE; U.petak.value.set(cc * size, rr * size, size, size); U.lapis.value = l; this.rt.viewport.set(sx, sy, TILE, TILE); this.rt.scissor.set(sx, sy, TILE, TILE); this.rt.scissorTest = true;
      const n = l < 4 ? forest.collect(cc * size - 3, rr * size - 3, cc * size + size + 3, rr * size + size + 3, this.spots.array) : 0; this.shade.visible = n > 0; if (n) { this.shade.geometry.instanceCount = n; this.spots.clearUpdateRanges(); this.spots.addUpdateRange(0, n * 4); this.spots.needsUpdate = true; }
      R.setRenderTarget(this.rt, l); R.render(this.scene, this.cam); this.tags[t] = cc; this.tags[t + 1] = rr; this.tags[t + 2] = key;
    }
    R.setRenderTarget(was); R.autoClear = auto; R.shadowMap.needsUpdate = shadow;
  }
}
