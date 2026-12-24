// Kuas lapisan atas pertempuran 3D: panji, garis perintah, bingkai pasukan, dan hujan. Perintahnya sama dengan kanvas 2D (hanya yang dipakai
// battle/scene.js), tetapi hasilnya satu panggilan gambar WebGL di frame yang sama. Kanvas 2D selebar layar memakan 10-20 FPS di kartu grafis
// lama, karena Chrome harus melukis dan memindahkannya lagi setiap frame.
import * as THREE from 'three';
import { cacheGen } from '../battle/sprite-cache.js';

const ROOM = 6000, STRIDE = 9, PAGE = 1024; // segi empat per frame, angka per titik, lebar halaman gambar kecil
const TAU = Math.PI * 2, colors = new Map(), ids = new WeakMap(); let nextId = 0;
const idOf = o => { let n = ids.get(o); if (!n) ids.set(o, n = ++nextId); return n; };
const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
function colorOf(css) {
  let c = colors.get(css); if (c) return c;
  probe.fillStyle = '#000'; probe.fillStyle = css; const s = probe.fillStyle;
  if (s[0] === '#') c = [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16) / 255).concat(1); else { const v = s.match(/[\d.]+/g).map(Number); c = [v[0] / 255, v[1] / 255, v[2] / 255, v[3] ?? 1]; }
  if (colors.size > 4000) colors.clear(); colors.set(css, c); return c;
}

// Bukan turunan Mesh: Object3D sudah punya sifat `scale` sendiri, yang akan menutupi scale() milik kuas.
export class Pen {
  constructor(renderer) {
    const data = new Float32Array(ROOM * 4 * STRIDE), buffer = new THREE.InterleavedBuffer(data, STRIDE), index = new Uint16Array(ROOM * 6), g = new THREE.BufferGeometry(); buffer.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < ROOM; i++) index.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    g.setIndex(new THREE.BufferAttribute(index, 1)); g.setAttribute('position', new THREE.InterleavedBufferAttribute(buffer, 2, 0)); g.setAttribute('isi', new THREE.InterleavedBufferAttribute(buffer, 3, 2)); g.setAttribute('warna', new THREE.InterleavedBufferAttribute(buffer, 4, 5));
    const page = new THREE.DataTexture(new Uint8Array(PAGE * PAGE * 4), PAGE, PAGE); page.magFilter = page.minFilter = THREE.LinearFilter; page.needsUpdate = true;
    const mesh = this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { layar: { value: new THREE.Vector2(1, 1) }, gambar: { value: page } }, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      // isi: jarak dari garis tengah dan setengah tebal garis (piksel layar), atau letak di halaman gambar bila isi.z negatif.
      vertexShader: 'attribute vec3 isi; attribute vec4 warna; uniform vec2 layar; varying vec3 vIsi; varying vec4 vWarna; void main() { vIsi = isi; vWarna = warna; gl_Position = vec4(position.x / layar.x * 2.0 - 1.0, 1.0 - position.y / layar.y * 2.0, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D gambar; varying vec3 vIsi; varying vec4 vWarna; void main() { gl_FragColor = vIsi.z < 0.0 ? textureLod(gambar, vIsi.xy, 0.0) * vWarna.a : vec4(vWarna.rgb, 1.0) * (vWarna.a * clamp(vIsi.z + 0.5 - abs(vIsi.x), 0.0, 1.0)); }',
    }));
    Object.assign(mesh, { frustumCulled: false, matrixAutoUpdate: false, renderOrder: 2 }); Object.assign(this, { renderer, buffer, data, page, n: 0, ratio: 1 }); this.stack = []; this.wipe(); this.reset();
  }
  reset() { Object.assign(this, { S: 1, X: 0, Y: 0, dash: [], fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, globalAlpha: 1, font: '10px sans-serif' }); this.subs = []; }
  wipe() { this.cells = new Map(); this.gen = cacheGen(); this.cx = this.cy = this.row = 0; }
  // w, h: ukuran kanvas yang ditiru. ratio: piksel layar sebenarnya per piksel kanvas itu.
  begin(w, h, ratio) { this.mesh.material.uniforms.layar.value.set(w, h); this.ratio = ratio; this.n = 0; this.reset(); if (this.gen !== cacheGen()) this.wipe(); }
  end() { this.mesh.geometry.setDrawRange(0, this.n * 6); this.mesh.visible = this.n > 0; this.buffer.clearUpdateRanges(); if (this.n) { this.buffer.addUpdateRange(0, this.n * 4 * STRIDE); this.buffer.needsUpdate = true; } }

  setTransform(a, b, c, d, e, f) { this.S = a; this.X = e; this.Y = f; }
  translate(x, y) { this.X += x * this.S; this.Y += y * this.S; }
  scale(k) { this.S *= k; }
  save() { this.stack.push([this.S, this.X, this.Y, this.fillStyle, this.strokeStyle, this.lineWidth, this.globalAlpha]); }
  restore() { [this.S, this.X, this.Y, this.fillStyle, this.strokeStyle, this.lineWidth, this.globalAlpha] = this.stack.pop(); }
  setLineDash(d) { this.dash = d; }

  // Empat titik: x, y, isi.x, isi.y masing-masing.
  quad(p, z, c) {
    if (this.n >= ROOM) return; const D = this.data, a = c[3] * this.globalAlpha; let o = this.n++ * 4 * STRIDE;
    for (let i = 0; i < 16; i += 4) { D[o] = p[i]; D[o + 1] = p[i + 1]; D[o + 2] = p[i + 2]; D[o + 3] = p[i + 3]; D[o + 4] = z; D[o + 5] = c[0]; D[o + 6] = c[1]; D[o + 7] = c[2]; D[o + 8] = a; o += STRIDE; }
  }
  line(x0, y0, x1, y1, w, c) {
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy); if (l < 1e-3) return; const half = w * this.ratio / 2, e = half + 1, k = e / this.ratio / l, nx = -dy * k, ny = dx * k;
    this.quad([x0 + nx, y0 + ny, e, 0, x1 + nx, y1 + ny, e, 0, x1 - nx, y1 - ny, -e, 0, x0 - nx, y0 - ny, -e, 0], half, c);
  }

  beginPath() { this.subs = []; }
  moveTo(x, y) { this.subs.push([x * this.S + this.X, y * this.S + this.Y]); }
  lineTo(x, y) { if (!this.subs.length) this.moveTo(x, y); else this.subs[this.subs.length - 1].push(x * this.S + this.X, y * this.S + this.Y); }
  closePath() { const s = this.subs[this.subs.length - 1]; if (s) s.push(s[0], s[1]); }
  rect(x, y, w, h) { this.moveTo(x, y); this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); this.closePath(); }
  ellipse(x, y, rx, ry, turn, from, to) { const n = Math.max(4, Math.ceil(Math.abs(to - from) / TAU * 36)); for (let i = 0; i <= n; i++) { const a = from + (to - from) * i / n; if (i || (this.subs.length && this.subs[this.subs.length - 1].length)) this.lineTo(x + Math.cos(a) * rx, y + Math.sin(a) * ry); else this.moveTo(x + Math.cos(a) * rx, y + Math.sin(a) * ry); } }
  arc(x, y, r, from, to) { this.ellipse(x, y, r, r, 0, from, to); }
  quadraticCurveTo(cx, cy, x, y) { const s = this.subs[this.subs.length - 1], x0 = (s[s.length - 2] - this.X) / this.S, y0 = (s[s.length - 1] - this.Y) / this.S; for (let i = 1; i <= 6; i++) { const t = i / 6, u = 1 - t; this.lineTo(u * u * x0 + 2 * u * t * cx + t * t * x, u * u * y0 + 2 * u * t * cy + t * t * y); } }

  stroke(path) {
    if (path) return this.icon(path); const c = colorOf(this.strokeStyle), w = this.lineWidth * this.S, dash = this.dash;
    for (const s of this.subs) {
      let k = 0, left = dash[0] * this.S;
      for (let i = 2; i < s.length; i += 2) {
        let x = s[i - 2], y = s[i - 1]; const X = s[i], Y = s[i + 1]; if (!dash.length) { this.line(x, y, X, Y, w, c); continue; }
        for (let l = Math.hypot(X - x, Y - y), guard = 0; l > 1e-3 && guard < 400; guard++) { const m = Math.min(l, left), nx = x + (X - x) * m / l, ny = y + (Y - y) * m / l; if (k % 2 === 0) this.line(x, y, nx, ny, w, c); x = nx; y = ny; l -= m; left -= m; if (left <= 1e-3) left = dash[++k % dash.length] * this.S; }
      }
    }
  }
  // Kipas dari titik pertama: cukup untuk bidang cembung yang dipakai di sini.
  fill() { const c = colorOf(this.fillStyle); for (const s of this.subs) for (let i = 4; i < s.length; i += 2) this.quad([s[0], s[1], 0, 0, s[i - 2], s[i - 1], 0, 0, s[i], s[i + 1], 0, 0, s[i], s[i + 1], 0, 0], 9, c); }
  fillRect(x, y, w, h) { const a = x * this.S + this.X, b = y * this.S + this.Y, c = a + w * this.S, d = b + h * this.S; this.quad([a, b, 0, 0, c, b, 0, 0, c, d, 0, 0, a, d, 0, 0], 9, colorOf(this.fillStyle)); }

  // ---------- gambar kecil: bendera, tanda formasi, dan huruf ----------
  // Dilukis sekali di kanvas kecil, lalu disalin ke halaman di kartu grafis.
  cell(key, w, h, draw) {
    let c = this.cells.get(key); if (c) return c; w = Math.ceil(w); h = Math.ceil(h);
    if (this.cx + w + 2 > PAGE) { this.cx = 0; this.cy += this.row; this.row = 0; }
    if (this.cy + h + 2 > PAGE) { if (this.full === this.renderer.info.render.frame) return null; this.full = this.renderer.info.render.frame; this.wipe(); this.n = 0; } // halaman penuh: mulai lagi dari kosong
    const g = probe, W = w + 2, H = h + 2; g.canvas.width = W; g.canvas.height = H; g.setTransform(1, 0, 0, 1, 1, 1); draw(g); const px = g.getImageData(0, 0, W, H).data, out = new Uint8Array(px.length);
    for (let i = 0; i < px.length; i += 4) { const a = px[i + 3] / 255; out[i] = px[i] * a; out[i + 1] = px[i + 1] * a; out[i + 2] = px[i + 2] * a; out[i + 3] = px[i + 3]; }
    const t = new THREE.DataTexture(out, W, H); t.needsUpdate = true; this.renderer.copyTextureToTexture(t, this.page, null, new THREE.Vector2(this.cx, this.cy)); t.dispose();
    c = [(this.cx + 1) / PAGE, (this.cy + 1) / PAGE, (this.cx + 1 + w) / PAGE, (this.cy + 1 + h) / PAGE, w, h]; this.cx += W; this.row = Math.max(this.row, H); this.cells.set(key, c); return c;
  }
  paste(c, x, y, w, h) { if (c) this.quad([x, y, c[0], c[1], x + w, y, c[2], c[1], x + w, y + h, c[2], c[3], x, y + h, c[0], c[3]], -1, [1, 1, 1, 1]); }
  drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh) { this.paste(this.cell(`${idOf(src)}|${sx}|${sy}`, sw, sh, g => g.drawImage(src, sx, sy, sw, sh, 0, 0, sw, sh)), dx * this.S + this.X, dy * this.S + this.Y, dw * this.S, dh * this.S); }
  icon(path) { const S = this.S, n = 34 * S, w = this.lineWidth, col = this.strokeStyle; this.paste(this.cell(`${idOf(path)}|${S}|${w}|${col}`, n, n, g => { g.scale(S, S); g.translate(5, 5); g.lineCap = 'round'; g.lineWidth = w; g.strokeStyle = col; g.stroke(path); }), Math.round(this.X - 5 * S), Math.round(this.Y - 5 * S), Math.ceil(n), Math.ceil(n)); }
  // Huruf selalu ditengahkan pada titiknya.
  fillText(text, x, y) { const S = this.S, font = this.font, col = this.fillStyle, n = Math.ceil(26 * S); this.paste(this.cell(`${text}|${font}|${S}|${col}`, n, n, g => { g.scale(S, S); g.font = font; g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 13, 13); }), Math.round(x * S + this.X - n / 2), Math.round(y * S + this.Y - n / 2), n, n); }

  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.page.dispose(); }
}

// Menyalin gambar 3D ke layar. Gambar 3D boleh lebih kecil dari layar (`bagian` = pecahan tekstur yang terisi, lalu ukuran satu pikselnya);
// tepinya ditajamkan lagi di sini. Lapisan atas tetap digambar pada ukuran layar. Warna musim dan
// gelap di tepi layar dihitung di sini juga; angkanya sama dengan tint() di battle/scene.js.
export class Screen extends THREE.Mesh {
  constructor(tint) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    super(g, new THREE.ShaderMaterial({
      uniforms: { gambar: { value: null }, bagian: { value: new THREE.Vector4(1, 1, 0, 0) }, tajam: { value: 0 }, layar: { value: new THREE.Vector2(1, 1) }, musim: { value: new THREE.Vector4(...tint.all) }, atas: { value: new THREE.Vector4(...tint.top) }, bawah: { value: new THREE.Vector2(...tint.fade) } }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D gambar; uniform vec2 layar, bawah; uniform vec4 musim, atas, bagian; uniform float tajam; varying vec2 vUv;
        vec3 ambil(vec2 p) { return texture2D(gambar, clamp(p, bagian.zw * 0.5, bagian.xy - bagian.zw * 0.5)).rgb; }
        void main() {
          vec2 p = vUv * bagian.xy; vec3 c = ambil(p);
          if (tajam > 0.0) { // dibatasi nilai tetangganya, supaya tidak timbul garis terang di tepi
            vec3 u = ambil(p + vec2(0.0, bagian.w)), d = ambil(p - vec2(0.0, bagian.w)), l = ambil(p - vec2(bagian.z, 0.0)), r = ambil(p + vec2(bagian.z, 0.0));
            c = clamp(c + (4.0 * c - u - d - l - r) * tajam, min(c, min(min(u, d), min(l, r))), max(c, max(max(u, d), max(l, r))));
          }
          c = mix(c, musim.rgb, musim.a); float y = 1.0 - vUv.y; c = mix(c, atas.rgb, y > bawah.y ? 0.0 : mix(atas.a, bawah.x, clamp(y / 0.4, 0.0, 1.0)));
          float r0 = min(layar.x, layar.y) * 0.5, r1 = max(layar.x, layar.y) * 0.72; c = mix(c, vec3(0.055, 0.047, 0.071), 0.42 * clamp((length((vUv - 0.5) * layar) - r0) / (r1 - r0), 0.0, 1.0)); gl_FragColor = vec4(c, 1.0);
        }`,
    }));
    this.frustumCulled = false; this.matrixAutoUpdate = false; this.renderOrder = 1;
  }
}
