// Tekstur yang digambar sekali saat memuat: butiran tanah, riak laut, serat kertas, dan awan tinta Asia untuk kabut perang.
import * as THREE from 'three';
import { makeRng } from '../core/util.js';

const canvas = n => { const c = document.createElement('canvas'); c.width = c.height = n; return [c, c.getContext('2d', { willReadFrequently: true })]; };
function tile(src, { color = false, aniso = 4 } = {}) {
  const t = src.isTexture ? src : new THREE.CanvasTexture(src); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = aniso; t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true; return t;
}
// Derau yang menyambung di tepinya.
function noise(n, cells, seed, octaves = 4) {
  const out = new Float32Array(n * n); let amp = 1, sum = 0;
  for (let o = 0; o < octaves; o++) {
    const m = cells << o, rng = makeRng(seed + o * 71), g = Float32Array.from({ length: m * m }, () => rng()), k = m / n;
    for (let y = 0; y < n; y++) {
      const fy = y * k, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty), a = (y0 % m) * m, b = ((y0 + 1) % m) * m;
      for (let x = 0; x < n; x++) { const fx = x * k, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx), c = x0 % m, d = (x0 + 1) % m, p = g[a + c] + (g[a + d] - g[a + c]) * sx, q = g[b + c] + (g[b + d] - g[b + c]) * sx; out[y * n + x] += (p + (q - p) * sy) * amp; }
    }
    sum += amp; amp *= 0.55;
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum; return out;
}

// r: bercak besar, g: butiran halus, b: rumpun, a: riak. Satu tekstur untuk semua kebutuhan tanah dan laut.
export function grain(n = 512) {
  const A = noise(n, 4, 11, 5), B = noise(n, 32, 12, 4), C = noise(n, 12, 13, 5), D = noise(n, 10, 14, 4), d = new Uint8Array(n * n * 4);
  const norm = v => Math.max(0, Math.min(255, (v - 0.5) * 420 + 128));
  for (let i = 0; i < n * n; i++) { d[i * 4] = norm(A[i]); d[i * 4 + 1] = norm(B[i]); d[i * 4 + 2] = norm(C[i]); d[i * 4 + 3] = norm(D[i]); }
  return tile(new THREE.DataTexture(d, n, n), { aniso: 8 });
}

// Awan xiangyun: r = garis tinta, g = badan awan putih, b = serat kertas.
export function clouds(n = 1024) {
  const [c, g] = canvas(n), rng = makeRng(405);
  g.fillStyle = '#000'; g.fillRect(0, 0, n, n); g.lineCap = g.lineJoin = 'round';
  // Satu gulungan: lingkaran putih dengan pilin tinta di dalamnya.
  const curl = (x, y, r, dir) => {
    g.fillStyle = 'rgb(0,235,0)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    g.strokeStyle = 'rgb(255,235,0)'; g.lineWidth = Math.max(1.6, r * 0.085); g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke();
    g.beginPath(); for (let k = 0; k <= 40; k++) { const t = k / 40, a = dir * t * 8.5 + 0.6, q = r * 0.78 * (1 - t * 0.86), px = x + Math.cos(a) * q, py = y + Math.sin(a) * q; k ? g.lineTo(px, py) : g.moveTo(px, py); } g.lineWidth = Math.max(1.2, r * 0.06); g.stroke();
  };
  // Satu awan: ekor panjang mendatar dengan beberapa gulungan di atasnya.
  const cloud = (x, y, s, dir) => {
    for (const [ox, oy] of [[0, 0], [n, 0], [-n, 0], [0, n], [0, -n]]) {
      const X = x + ox, Y = y + oy; if (X < -s * 5 || X > n + s * 5 || Y < -s * 3 || Y > n + s * 3) continue;
      g.fillStyle = 'rgb(0,235,0)'; g.strokeStyle = 'rgb(255,235,0)'; g.lineWidth = Math.max(1.4, s * 0.07);
      for (let k = 0; k < 3; k++) { const L = s * (4.4 - k * 0.9), h = s * 0.34, yy = Y + s * (0.55 + k * 0.42), xx = X - L / 2 + dir * s * (0.5 + k * 0.7); g.beginPath(); g.roundRect(xx, yy, L, h, h / 2); g.fill(); g.stroke(); }
      curl(X - dir * s * 1.35, Y + s * 0.25, s * 0.55, -dir); curl(X + dir * s * 1.25, Y + s * 0.2, s * 0.62, dir); curl(X - dir * s * 0.45, Y - s * 0.2, s * 0.78, -dir); curl(X + dir * s * 0.45, Y - s * 0.02, s * 0.66, dir);
    }
  };
  for (let row = 0; row < 5; row++) for (let k = 0; k < 2; k++) cloud((k + (row % 2) * 0.5 + rng() * 0.3) * n / 2, (row + 0.35 + rng() * 0.3) * n / 5, n / 26 * (0.7 + rng() * 0.7), rng() < 0.5 ? 1 : -1);
  const img = g.getImageData(0, 0, n, n), P = img.data, fibre = noise(n, 8, 21, 6), fine = noise(n, 90, 22, 2);
  for (let i = 0; i < n * n; i++) { P[i * 4 + 2] = Math.max(0, Math.min(255, 128 + (fibre[i] - 0.5) * 300 + (fine[i] - 0.5) * 150)); P[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0); return tile(c, { aniso: 8 });
}
