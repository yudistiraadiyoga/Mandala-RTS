// Buildings in 2.5D: small solids (boxes, roofs, domes) drawn with the same tilted camera as the soldiers,
// and the landmarks, houses, gates and towers of the eight cultures built from them.
// Used by the siege towns (battle/townart.js) and by the cities on the campaign map (ui/citysprites.js).
import { shade } from '../core/util.js';

const TAU = Math.PI * 2, INK = 'rgba(28,20,14,0.85)', GOLD = '#e2b64e';

// Look of each building tradition. wall: [dark, light]; roof: [dark, light].
export function archStyle(culture, religion) {
  const islam = religion === 'islam';
  switch (culture) {
    case 'nusantara': return { id: 'nusantara', islam, body: '#c98a5e', roof: ['#5e3522', '#82502f'], wall: ['#7c3a26', '#b0573a'], ground: '#b59a68', street: '#c9b184', wallKind: 'brick', tower: 'brick', gate: 'bentar', trees: true };
    case 'tenggara': return religion === 'hindubuddha'
      ? { id: 'kalan', body: '#b8693c', roof: ['#7e3f22', '#a35a34'], wall: ['#6e4a32', '#a57650'], ground: '#b89a68', street: '#cbb283', wallKind: 'brick', tower: 'brick', gate: 'prang', trees: true }
      : { id: 'wat', body: '#efe6d2', roof: ['#a3342a', '#c9502f'], roof2: '#2e6b3a', wall: ['#8d8372', '#d8cdb4'], ground: '#b89f6c', street: '#cdb98b', wallKind: 'white', tower: 'spire', gate: 'prang', trees: true };
    case 'korea': return { id: 'korea', body: '#a8402f', roof: ['#2a2e36', '#454c5a'], wall: ['#6a675f', '#a5a195'], ground: '#b3a888', street: '#c8bda0', wallKind: 'stone', tower: 'pavilion', gate: 'gatehouse', grid: true };
    case 'jepang': return { id: 'jepang', body: '#efebe0', roof: ['#4a3826', '#6e5638'], wall: ['#8a6a44', '#c6a678'], ground: '#a89d7c', street: '#bfb596', wallKind: 'earth', tower: 'yagura', gate: 'yaguramon', grid: true, moat: true };
    case 'india': return islam
      ? { id: 'dome', body: '#e6dcc8', roof: ['#cfc5ae', '#f2ede2'], wall: ['#8a5636', '#bf8656'], ground: '#c4a26c', street: '#d6ba87', wallKind: 'round', tower: 'round', gate: 'arch', flat: true }
      : { id: 'gopuram', body: '#d39a5e', roof: ['#a8643a', '#d8a066'], wall: ['#7e5232', '#b88454'], ground: '#c4a068', street: '#d6b884', wallKind: 'round', tower: 'round', gate: 'gopuram', flat: true };
    case 'persia': return { id: 'persia', body: '#d8c49a', roof: ['#1e6e78', '#3ab0b8'], wall: ['#94794f', '#cdae7c'], ground: '#c9ad78', street: '#d9c392', wallKind: 'round', tower: 'round', gate: 'iwan', flat: true };
    case 'stepa': return religion === 'mahayana' // the plateau: towns of stone under flat roofs, black tents on the pastures
      ? { id: 'tibet', body: '#f0e9da', roof: ['#7a2a24', '#9a3a2e'], wall: ['#7e6e58', '#c2b294'], ground: '#ad9f7c', street: '#c4b794', wallKind: 'stone', tower: 'dzong', gate: 'dzong', flat: true }
      : { id: 'stepa', body: '#f2ecdc', roof: ['#cfc5b0', '#f2ecdc'], wall: ['#4e3820', '#80603a'], ground: '#b5a772', street: '#c6b988', wallKind: 'wood', tower: 'wood', gate: 'wood' };
    case 'portugal': return { id: 'portugal', body: '#f1eadb', roof: ['#a8502c', '#cf7542'], wall: ['#7d6d58', '#bcaa8c'], ground: '#b7a071', street: '#cdbb90', wallKind: 'stone', tower: 'keep', gate: 'gatehouse' };
    default: return { id: 'cina', body: '#a83428', roof: ['#3a3f48', '#5f6672'], wall: ['#5a5750', '#979488'], ground: '#b5a884', street: '#c9bd9c', wallKind: 'stone', tower: 'pavilion', gate: 'gatehouse', grid: true };
  }
}

// Painter of solids. Coordinates are world units: x to the east, y to the south, z up; k is the tilt of the camera.
export class Arch {
  constructor(g, k = 0.62, line = 0.5) { this.g = g; this.k = k; this.lw = line; g.lineJoin = 'round'; g.lineCap = 'round'; }
  p(x, y, z) { return [x, y * this.k - z]; }
  face(pts, col, ink = true) {
    const g = this.g; g.beginPath(); pts.forEach((q, i) => { const a = this.p(q[0], q[1], q[2]); i ? g.lineTo(a[0], a[1]) : g.moveTo(a[0], a[1]); }); g.closePath();
    g.fillStyle = col; g.fill(); if (ink) { g.strokeStyle = INK; g.lineWidth = this.lw; g.stroke(); }
  }
  // shadow of a solid of half size (w, d) and height h, thrown to the south-east
  shade(x, y, w, d, h, a = 0.26) {
    const sx = h * 0.62, sy = h * 0.42 / this.k; const g = this.g;
    g.fillStyle = `rgba(20,16,8,${a})`; g.beginPath();
    [[x - w, y + d], [x - w, y - d], [x + w, y - d], [x + w + sx, y - d + sy], [x + w + sx, y + d + sy], [x - w + sx, y + d + sy]].forEach((q, i) => { const b = this.p(q[0], q[1], 0); i ? g.lineTo(b[0], b[1]) : g.moveTo(b[0], b[1]); });
    g.closePath(); g.fill();
  }
  box(x, y, w, d, z, h, col, top) { // w, d: full sizes
    const a = x - w / 2, b = x + w / 2, f = y + d / 2, r = y - d / 2;
    this.face([[a, r, z + h], [b, r, z + h], [b, f, z + h], [a, f, z + h]], top || shade(col, 0.22));
    this.face([[a, f, z], [b, f, z], [b, f, z + h], [a, f, z + h]], col);
    this.face([[b - w * 0.24, f, z], [b, f, z], [b, f, z + h], [b - w * 0.24, f, z + h]], 'rgba(0,0,0,0.14)', false);
  }
  // hipped roof over (w, d) with ridge length r·w; up: upturned corners
  roof(x, y, w, d, z, h, r, cols, up = 0, ridge = null) {
    const [c1, c2] = cols, a = x - w / 2, b = x + w / 2, f = y + d / 2, k = y - d / 2, m0 = x - w * r / 2, m1 = x + w * r / 2, g = this.g;
    if (d / 2 * this.k > h) this.face([[a, k, z], [b, k, z], [m1, y, z + h], [m0, y, z + h]], shade(c2, 0.12));
    this.face([[a, k, z + up], [a, f, z + up], [m0, y, z + h]], shade(c2, 0.1)); this.face([[b, k, z + up], [b, f, z + up], [m1, y, z + h]], shade(c1, -0.25));
    if (up) {
      const A = this.p(a, f, z + up), B = this.p(b, f, z + up), M = this.p(x, f, z - up * 0.15), P0 = this.p(m0, y, z + h), P1 = this.p(m1, y, z + h);
      g.beginPath(); g.moveTo(A[0], A[1]); g.quadraticCurveTo((A[0] + P0[0]) / 2 + (P0[0] - A[0]) * 0.25, (A[1] + P0[1]) / 2 + h * 0.18, P0[0], P0[1]); g.lineTo(P1[0], P1[1]);
      g.quadraticCurveTo((B[0] + P1[0]) / 2 + (P1[0] - B[0]) * 0.25, (B[1] + P1[1]) / 2 + h * 0.18, B[0], B[1]); g.quadraticCurveTo(M[0], M[1] + up * 0.6, A[0], A[1]); g.closePath();
      g.fillStyle = c1; g.fill(); g.strokeStyle = INK; g.lineWidth = this.lw; g.stroke();
    } else this.face([[a, f, z], [b, f, z], [m1, y, z + h], [m0, y, z + h]], c1);
    // tile courses catch the light
    g.strokeStyle = 'rgba(255,255,255,0.13)'; g.lineWidth = this.lw * 0.9; g.beginPath();
    const n = Math.max(3, Math.round(w / 5)); for (let i = 1; i < n; i++) { const t = i / n, q = this.p(a + w * t, f, z + up * 0.2), s = this.p(m0 + (m1 - m0) * t, y, z + h); g.moveTo(q[0], q[1] - 0.6); g.lineTo(s[0], s[1]); } g.stroke();
    if (ridge) { const q = this.p(m0, y, z + h), s = this.p(m1, y, z + h); g.strokeStyle = ridge; g.lineWidth = Math.max(0.8, h * 0.09); g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(s[0], s[1]); g.stroke(); }
  }
  cyl(x, y, r, z, h, col, top) {
    const g = this.g, a = this.p(x, y, z), b = this.p(x, y, z + h), ry = r * this.k;
    g.beginPath(); g.ellipse(a[0], a[1], r, ry, 0, 0, Math.PI); g.lineTo(b[0] - r, b[1]); g.lineTo(b[0] + r, b[1]); g.closePath(); g.fillStyle = col; g.fill(); g.strokeStyle = INK; g.lineWidth = this.lw; g.stroke();
    g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(b[0] + r * 0.3, b[1], r * 0.68, h + ry * 0.4); g.fillStyle = 'rgba(255,255,255,0.13)'; g.fillRect(b[0] - r * 0.75, b[1], r * 0.4, h + ry * 0.4);
    g.beginPath(); g.ellipse(b[0], b[1], r, ry, 0, 0, TAU); g.fillStyle = top || shade(col, 0.22); g.fill(); g.stroke();
  }
  cone(x, y, r, z, h, col, bell = 0) {
    const g = this.g, a = this.p(x, y, z), t = this.p(x, y, z + h);
    g.beginPath(); g.ellipse(a[0], a[1], r, r * this.k, 0, 0, Math.PI);
    g.quadraticCurveTo(a[0] - r * (1 - bell), a[1] - h * (0.5 - bell * 0.3), t[0], t[1]); g.quadraticCurveTo(a[0] + r * (1 - bell), a[1] - h * (0.5 - bell * 0.3), a[0] + r, a[1]); g.closePath();
    g.fillStyle = col; g.fill(); g.strokeStyle = INK; g.lineWidth = this.lw; g.stroke();
    g.fillStyle = 'rgba(0,0,0,0.15)'; g.beginPath(); g.moveTo(t[0], t[1]); g.lineTo(a[0] + r, a[1]); g.lineTo(a[0] + r * 0.3, a[1] + r * this.k * 0.9); g.fill();
  }
  dome(x, y, r, z, col, onion = 0.35, tip = GOLD) {
    const g = this.g, a = this.p(x, y, z), h = r * (1 + onion * 1.6), b = r * (1 + onion * 0.35);
    g.beginPath(); g.moveTo(a[0] - r, a[1]); g.bezierCurveTo(a[0] - b * 1.12, a[1] - r * 0.8, a[0] - r * 0.45, a[1] - h * 0.86, a[0], a[1] - h * 1.12); g.bezierCurveTo(a[0] + r * 0.45, a[1] - h * 0.86, a[0] + b * 1.12, a[1] - r * 0.8, a[0] + r, a[1]); g.ellipse(a[0], a[1], r, r * 0.35, 0, 0, Math.PI); g.closePath();
    const gr = g.createLinearGradient(a[0] - r, 0, a[0] + r, 0); gr.addColorStop(0, shade(col, 0.3)); gr.addColorStop(0.45, col); gr.addColorStop(1, shade(col, -0.4)); g.fillStyle = gr; g.fill(); g.strokeStyle = INK; g.lineWidth = this.lw; g.stroke();
    if (tip) { g.strokeStyle = tip; g.lineWidth = Math.max(0.6, r * 0.12); g.beginPath(); g.moveTo(a[0], a[1] - h * 1.1); g.lineTo(a[0], a[1] - h * 1.1 - r * 0.45); g.stroke(); }
  }
  door(x, y, w, h, col = '#2a1c12', arch = true) { const g = this.g, a = this.p(x, y, 0); g.fillStyle = col; g.beginPath(); g.moveTo(a[0] - w / 2, a[1]); g.lineTo(a[0] - w / 2, a[1] - h * (arch ? 0.6 : 1)); if (arch) g.quadraticCurveTo(a[0], a[1] - h * 1.25, a[0] + w / 2, a[1] - h * 0.6); else g.lineTo(a[0] + w / 2, a[1] - h); g.lineTo(a[0] + w / 2, a[1]); g.closePath(); g.fill(); }
  dots(x0, x1, y, z, n, r, col) { const g = this.g; g.fillStyle = col; for (let i = 0; i < n; i++) { const a = this.p(x0 + (x1 - x0) * (n > 1 ? i / (n - 1) : 0.5), y, z); g.beginPath(); g.arc(a[0], a[1], r, 0, TAU); g.fill(); } }
  pillars(x0, x1, y, z, h, n, w, col) { const g = this.g; g.fillStyle = col; for (let i = 0; i < n; i++) { const a = this.p(x0 + (x1 - x0) * i / (n - 1), y, z); g.fillRect(a[0] - w / 2, a[1] - h, w, h); } }
}

// ---------- town houses ----------
export function house(A, st, w, d, v = 0) {
  const h = 6 + (v % 3), body = shade(st.body, v % 2 ? -0.08 : 0.04);
  switch (st.id) {
    case 'nusantara': A.shade(0, 0, w / 2, d / 2, 12); A.box(0, 0, w * 0.82, d * 0.8, 0, h - 1, v % 2 ? '#a87a4a' : '#c0905c'); A.door(0, d * 0.4, 4, 5, '#3a2416', false); // joglo with its raised centre
      A.roof(0, 0, w, d, h - 1, 5, 0.55, st.roof); A.roof(0, 0, w * 0.5, d * 0.5, h + 2.5, 7, 0.45, [st.roof[1], shade(st.roof[1], 0.15)]); break;
    case 'wat': case 'kalan': A.shade(0, 0, w / 2, d / 2, 13); A.pillars(-w * 0.36, w * 0.36, d * 0.4, 0, 3, 4, 1.1, '#5a3a22'); A.box(0, 0, w * 0.8, d * 0.75, 3, h - 2, v % 2 ? '#b58a58' : '#9c7142'); // house on stilts, steep roof
      A.roof(0, 0, w, d, h + 0.5, 9, 0.72, v % 3 === 0 ? st.roof : ['#7a5a34', '#9a7746'], 0, st.id === 'wat' ? GOLD : null); break;
    case 'cina': case 'korea': A.shade(0, 0, w / 2, d / 2, 11); A.box(0, 0, w * 0.86, d * 0.8, 0, h, v % 2 ? '#d9cfb8' : body); A.pillars(-w * 0.36, w * 0.36, d * 0.4, 0, h, 4, 1.2, st.id === 'korea' ? '#7a3a2a' : '#8c2a20'); A.door(0, d * 0.4, 4, 5, '#2e2018', false); A.roof(0, 0, w + 4, d + 3, h, 7, 0.62, st.roof, 1.8, '#1e2026'); break;
    case 'portugal': A.shade(0, 0, w / 2, d / 2, 11); A.box(0, 0, w * 0.88, d * 0.82, 0, h + 1, ['#f3ecdd', '#efe3cb', '#e9d9c0'][v % 3]); A.box(0, d * 0.41, w * 0.9, 0.8, 0, 1.6, '#4a6a8e'); A.door(-w * 0.16, d * 0.41, 3.6, 5.5, '#4e3524', false); A.dots(w * 0.06, w * 0.32, d * 0.41, h - 1.4, 2, 1, '#3d3128'); A.roof(0, 0, w + 1, d + 1, h + 1, 5.5, 0.6, st.roof); break; // whitewash, a blue skirting and red tiles
    case 'jepang': A.shade(0, 0, w / 2, d / 2, 11); A.box(0, 0, w * 0.86, d * 0.8, 0, h, '#e9e4d6'); A.pillars(-w * 0.36, w * 0.36, d * 0.4, 0, h, 5, 0.9, '#3a2a20'); A.roof(0, 0, w + 3, d + 3, h, 7.5, 0.6, v % 3 ? st.roof : ['#6d5a3a', '#8a7650'], 0.6); break;
    case 'stepa': { const r = Math.min(w, d) * 0.62; A.shade(0, 0, r * 0.9, r * 0.9, 8); A.cyl(0, 0, r, 0, 5.5, '#efe8d8'); A.cone(0, 0, r * 1.08, 5.5, 5, '#dcd2bc', 0.1); A.cyl(0, 0, r * 0.2, 10, 0.6, '#7a5a36'); const q = A.p(0, r, 0); A.g.fillStyle = v % 2 ? '#a3342a' : '#c8742c'; A.g.fillRect(q[0] - 1.6, q[1] - 4.6, 3.2, 4.4); A.g.strokeStyle = 'rgba(163,52,42,0.7)'; A.g.lineWidth = 0.8; A.g.beginPath(); const e = A.p(0, 0, 4.4); A.g.ellipse(e[0], e[1], r, r * A.k, 0, 0.1, Math.PI - 0.1); A.g.stroke(); break; }
    case 'tibet': {
      if (v % 4 === 3) { // black tent of yak hair, low and wide, held by its ropes
        const g = A.g, k = A.p(0, 0, 8.5); A.shade(0, 0, w * 0.42, d * 0.4, 6); g.strokeStyle = 'rgba(40,30,22,0.7)'; g.lineWidth = 0.6; for (const [x, y] of [[-0.62, 0.55], [0.62, 0.55], [-0.66, -0.3], [0.66, -0.3]]) { const q = A.p(x * w, y * d, 0); g.beginPath(); g.moveTo(k[0] + x * w * 0.4, k[1]); g.lineTo(q[0], q[1]); g.stroke(); }
        A.roof(0, 0, w * 0.92, d * 0.95, 0.6, 8, 0.5, ['#2c2420', '#40352e']); A.door(0, d * 0.47, 4, 5, '#120d0a', false); break;
      }
      const hh = h + 2, c = v % 3 ? '#efe8d8' : '#cdbb9a'; A.shade(0, 0, w / 2, d / 2, 11); A.box(0, 0, w * 0.88, d * 0.86, 0, hh, c, '#b8a684'); A.box(0, d * 0.43 - 0.4, w * 0.9, 0.8, hh - 1.6, 1.8, '#7a2a24'); // dark frames that widen downward
      { const g = A.g; for (const x of [-0.28, 0.02, 0.28]) { const q = A.p(x * w, d * 0.43, hh * 0.42); g.fillStyle = '#241a14'; g.beginPath(); g.moveTo(q[0] - 1.5, q[1] - 3.2); g.lineTo(q[0] + 1.5, q[1] - 3.2); g.lineTo(q[0] + 2, q[1]); g.lineTo(q[0] - 2, q[1]); g.fill(); } }
      if (v % 2) A.box(w * 0.2, -d * 0.12, w * 0.4, d * 0.5, hh, 5, c, '#b8a684'); break;
    }
    default: { // flat-roofed courtyard houses of India and Persia
      const c = st.id === 'persia' ? ['#d2ba8c', '#c4a978', '#dcc79c'][v % 3] : ['#d8a56c', '#e6dcc8', '#c98f58'][v % 3]; A.shade(0, 0, w / 2, d / 2, 9); A.box(0, 0, w * 0.92, d * 0.9, 0, h + 1.5, c, shade(c, 0.18)); A.box(0, 0, w * 0.6, d * 0.5, h + 1.5, 0.4, shade(c, -0.2), shade(c, -0.28)); A.door(-w * 0.18, d * 0.45, 3.4, 5.5, '#3a281a'); A.dots(w * 0.05, w * 0.32, d * 0.45, h - 1, 2, 0.9, '#3a281a');
      if (v % 4 === 0) A.dome(w * 0.22, 0, 4, h + 1.5, st.id === 'persia' ? '#3ab0b8' : '#f2ede2'); }
  }
}

// ---------- the central landmark: temple, palace, castle or great tent (about 110 wide, 60 deep) ----------
export function landmark(A, st, big = false) {
  switch (st.id) {
    case 'nusantara': {
      A.shade(0, 0, 52, 26, 10); A.box(0, 0, 108, 54, 0, 3, '#8c4a32', '#c9a77a');
      if (st.islam) { // mosque with a tiered roof, beside a brick drum tower like that of Kudus
        A.shade(-8, 0, 28, 18, 26); A.box(-8, 0, 54, 34, 3, 9, '#e6dcc4'); A.pillars(-32, 16, 17, 3, 9, 7, 1.6, '#7a4a2a'); A.door(-8, 17, 7, 9);
        A.roof(-8, 0, 66, 44, 12, 9, 0.35, ['#2f4a2e', '#4e6e46']); A.roof(-8, 0, 44, 29, 18, 9, 0.3, ['#365434', '#587a4e']); A.roof(-8, 0, 25, 17, 25, 11, 0, ['#2f4a2e', '#4e6e46']); A.dome(-8, 0, 3.4, 36, '#e8e2d0', 0.5);
        A.shade(40, 8, 8, 8, 32); [[19, 4], [16, 5], [12.5, 9], [15, 3]].reduce((z, [s, h], i) => { A.box(40, 8, s, s, z, h, i % 2 ? '#a4553a' : '#b8683f'); return z + h; }, 3); A.dots(36, 44, 14.2, 17, 3, 0.9, '#e8c9a0'); A.pillars(34, 46, 15, 24, 6, 3, 1.3, '#5e3522'); A.roof(40, 8, 20, 20, 30, 5, 0.25, st.roof); A.roof(40, 8, 12, 12, 34, 6, 0, [st.roof[1], '#9a6442']);
      } else { // kraton: great joglo pendopo beside a slender meru
        A.shade(-14, 2, 30, 18, 18); A.pillars(-40, 12, 19, 3, 9, 7, 1.7, '#6a3a20'); A.box(-14, -4, 44, 22, 3, 8, '#a87246'); A.roof(-14, 1, 66, 44, 12, 8, 0.6, st.roof); A.roof(-14, 0, 36, 24, 17, 13, 0.5, [st.roof[1], '#9a6442'], 0, GOLD);
        A.shade(36, 2, 11, 11, 40); A.box(36, 2, 22, 22, 3, 7, '#a4553a'); for (let i = 0; i < (big ? 6 : 5); i++) { const s = 27 - i * 4; A.roof(36, 2, s, s, 10 + i * 6.4, 5, 0.2, i % 2 ? st.roof : ['#33251c', '#4e3a2c']); A.box(36, 2, s * 0.4, s * 0.4, 14 + i * 6.4, 2.6, '#a4553a'); } A.cone(36, 2, 2, 12 + (big ? 6 : 5) * 6.4, 5, GOLD);
      } break;
    }
    case 'wat': {
      A.shade(0, 0, 52, 26, 8); A.box(0, 0, 108, 54, 0, 3, '#cfc4aa', '#e8dfc8');
      A.shade(-24, 0, 18, 18, 42); A.cyl(-24, 0, 20, 3, 5, '#e2d8c0'); A.cyl(-24, 0, 16, 8, 5, '#efe6d2'); A.cone(-24, 0, 14, 13, 24, '#f4eddb', 0.35); for (let i = 0; i < 5; i++) A.cyl(-24, 0, 4.2 - i * 0.7, 30 + i * 2.6, 2.2, GOLD); A.cone(-24, 0, 1.6, 43, 13, GOLD); // gilded chedi
      A.shade(24, 2, 24, 14, 22); A.box(24, 2, 42, 24, 3, 10, st.body); A.pillars(6, 42, 14, 3, 10, 6, 1.7, '#d8b04a'); A.roof(24, 2, 54, 34, 12, 11, 0.72, [st.roof[0], st.roof2], 2.5, GOLD); A.roof(24, 2, 38, 24, 18, 11, 0.7, st.roof, 2.5, GOLD); A.roof(24, 2, 22, 14, 24, 11, 0.7, [st.roof2, st.roof[1]], 2.5, GOLD); break;
    }
    case 'kalan': { // brick prang of Angkor and Champa
      A.shade(0, 0, 52, 26, 8); A.box(0, 0, 108, 54, 0, 4, '#96603c', '#b8936a');
      for (const [x, y, h] of [[-34, -8, 0.8], [34, -8, 0.8], [0, 4, big ? 1.3 : 1.12]]) { A.shade(x, y, 12 * h, 11 * h, 44 * h); for (let i = 0; i < 6; i++) { const s = (26 - i * 3.6) * h; A.box(x, y, s, s, 4 + i * 7 * h, 7 * h, i % 2 ? '#a35a34' : st.body); A.dots(x - s * 0.42, x + s * 0.42, y + s / 2, 10 * h + i * 7 * h, 4, 0.9 * h, '#7e3f22'); } A.dome(x, y, 4 * h, 4 + 42 * h, '#c87a4a', 0.7); A.door(x, y + 13 * h, 6 * h, 11 * h); } break;
    }
    case 'cina': case 'korea': {
      const k = st.id === 'korea';
      A.shade(0, 0, 54, 27, 9); A.box(0, 0, 110, 56, 0, 4, k ? '#8f8b7f' : '#c9c0a8', k ? '#b5b0a0' : '#ddd4bc');
      if (!k) { A.shade(-40, -12, 8, 8, 60); for (let i = 0; i < 7; i++) { const s = 17 - i * 1.6; A.box(-40, -12, s, s, 4 + i * 8, 6, '#b8452f'); A.dots(-40 - s * 0.3, -40 + s * 0.3, -12 + s / 2, 7 + i * 8, 3, 0.9, '#2a1a14'); A.roof(-40, -12, s + 7, s + 7, 9.5 + i * 8, 3.2, 0.35, st.roof, 1.4); } A.cone(-40, -12, 1.6, 61, 8, GOLD); } // pagoda
      else for (const x of [-42, 42]) { A.box(x, 8, 20, 18, 4, 7, '#d8cfb8'); A.pillars(x - 8, x + 8, 17, 4, 7, 4, 1.2, '#2f6a58'); A.roof(x, 8, 27, 25, 11, 7, 0.6, st.roof, 2, '#1e2026'); }
      A.shade(6, 0, 34, 18, 26); A.box(k ? 0 : 8, 0, 66, 34, 4, 3, '#e8e2d2', '#f0eadc'); const x = k ? 0 : 8; // audience hall with two curved roofs
      A.box(x, 0, 54, 24, 7, 10, st.body); A.pillars(x - 25, x + 25, 12, 7, 10, 8, 1.7, k ? '#2f6a58' : '#6e1c14'); A.door(x, 12, 8, 14, '#2a1410', false); A.roof(x, 0, 74, 42, 16, 11, 0.62, st.roof, 3.4, '#16181c'); A.box(x, 0, 36, 15, 24, 6, st.body); A.roof(x, 0, 52, 28, 29, 11, 0.6, [st.roof[1], shade(st.roof[1], 0.15)], 3.2, k ? '#16181c' : GOLD); A.dots(x - 15, x + 15, 0, 41, 2, 1.6, GOLD); break;
    }
    case 'jepang': { // residence of a military governor: halls under bark roofs, a pond, and a storeyed pavilion as at Kitayama
      const g = A.g, bark = [st.roof[0], st.roof[1]], paper = '#f1ecde', post = '#4a3626';
      A.shade(0, 0, 52, 26, 5); A.box(0, 0, 108, 54, 0, 2, '#a3916a', '#cdbf99'); { const q = A.p(30, 16, 2); g.fillStyle = '#5f8f94'; g.strokeStyle = '#7d8a6a'; g.lineWidth = 2; g.beginPath(); g.ellipse(q[0], q[1], 22, 7, 0, 0, TAU); g.fill(); g.stroke(); g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(q[0] - 12, q[1] + 1, 14, 1); }
      A.shade(-24, -12, 16, 8, 14); A.box(-24, -13, 34, 14, 2, 8, paper); A.roof(-24, -13, 46, 24, 10, 9, 0.62, bark, 1);
      A.shade(-20, 6, 26, 11, 16); A.box(-20, 6, 54, 21, 2, 2, '#8a6a44', '#b8986a'); A.box(-20, 5, 46, 16, 4, 8, paper); A.pillars(-42, 2, 13, 4, 8, 8, 1.3, post); A.door(-20, 13, 7, 11, post, false); A.roof(-20, 6, 64, 32, 12, 13, 0.6, bark, 1.6, '#2a2018');
      A.shade(32, -6, 12, 10, 34); A.box(32, -6, 26, 19, 2, 2, '#8a6a44', '#b8986a'); const n = big ? 3 : 2; for (let i = 0; i < n; i++) { const w = 22 - i * 4, d = 16 - i * 3, z = 4 + i * 11, c = i ? '#d9ab3c' : paper; A.box(32, -6, w, d, z, 8, c); A.pillars(32 - w * 0.44, 32 + w * 0.44, -6 + d / 2, z, 8, 5, 0.9, i ? '#9a7220' : post); A.roof(32, -6, w + 11, d + 10, z + 8, i === n - 1 ? 9 : 4.5, i === n - 1 ? 0 : 0.62, bark, 1.3); }
      { const q = A.p(32, -6, 4 + (n - 1) * 11 + 16.5); g.strokeStyle = GOLD; g.lineWidth = 1.2; g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(q[0], q[1] - 4); g.moveTo(q[0] - 3, q[1] - 6); g.lineTo(q[0], q[1] - 4); g.lineTo(q[0] + 3, q[1] - 6); g.stroke(); } break;
    }
    case 'portugal': { // the square keep of A Famosa beside a white church with a bell gable
      const g = A.g, st2 = '#c2b093', dark = '#3a2e24'; A.shade(0, 0, 52, 26, 8); A.box(0, 0, 110, 54, 0, 3, '#9c8a6c', '#cdbb95');
      const n = big ? 4 : 3, top = 3 + n * 12; A.shade(-28, 0, 16, 15, top); A.box(-28, 0, 32, 30, 3, n * 12, st2, '#d6c6a6'); for (let i = 0; i < n; i++) { A.box(-28, 0, 33, 31, 13 + i * 12, 1.4, '#a8967a'); A.dots(-37, -19, 15.2, 9 + i * 12, 2, 1.5, dark); }
      for (const x of [-42, -35, -28, -21, -14]) for (const y of [-13.5, 13.5]) A.box(x, y, 4, 3, top, 4, '#d0bf9f'); A.box(-28, 0, 12, 11, top, 7, '#efe7d6'); A.roof(-28, 0, 16, 15, top + 7, 6, 0, st.roof); A.door(-28, 15, 7, 9, dark);
      A.shade(24, 0, 26, 14, 24); A.box(24, -3, 50, 28, 3, 15, st.body); A.roof(24, -3, 54, 32, 18, 11, 0.86, st.roof); A.box(24, 12, 22, 4, 3, 24, '#f8f3e8'); A.box(24, 12, 10, 4, 27, 8, '#f8f3e8'); A.door(24, 14, 8, 12, '#5a3a26'); A.dots(24, 24.1, 14, 20.5, 1, 2.6, '#4a6a8e'); A.dots(24, 24.1, 14, 31, 1, 2.2, dark); A.dots(24, 24.1, 14.2, 30.6, 1, 1.2, GOLD);
      { const q = A.p(24, 12, 35); g.strokeStyle = '#2e2620'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(q[0], q[1] - 8); g.moveTo(q[0] - 2.8, q[1] - 5.6); g.lineTo(q[0] + 2.8, q[1] - 5.6); g.stroke(); } A.dots(6, 10, 11, 11, 1, 1.5, dark); A.dots(40, 44, 11, 11, 1, 1.5, dark); break;
    }
    case 'gopuram': { // stepped gateway tower and a pillared hall
      A.shade(0, 0, 52, 26, 8); A.box(0, 0, 110, 54, 0, 3, '#a8764a', '#d8b888'); A.shade(28, 0, 22, 14, 14); A.box(28, 0, 40, 28, 3, 10, '#c88a52'); A.pillars(10, 46, 14, 3, 10, 7, 2, '#8a5630'); A.dome(28, 0, 8, 13, '#d8a066', 0.3);
      A.shade(-22, 2, 18, 13, 60); const c = ['#d8a066', '#4f8f86', '#c9583a', '#d8b04a', '#4a78a8', '#c88a52', '#b8485a', '#e0b86a']; for (let i = 0; i < (big ? 8 : 7); i++) { const w = 42 - i * 4.2, d = 26 - i * 2.4; A.box(-22, 2, w, d, 3 + i * 7, 7, c[i]); A.dots(-22 - w * 0.42, -22 + w * 0.42, 2 + d / 2, 6.6 + i * 7, Math.max(3, 8 - i), 1.1, i % 2 ? '#f0e2c0' : '#7a4a28'); }
      const z = 3 + (big ? 8 : 7) * 7; A.box(-22, 2, 13, 8, z, 4, '#c88a52'); A.dots(-27, -17, 2, z + 6, 4, 1.5, GOLD); A.door(-22, 15, 8, 14); break;
    }
    case 'dome': { // a broad dome over arches, with four small domes at the corners, as on the tombs of Mandu and Delhi
      A.shade(0, 0, 52, 26, 8); A.box(0, 0, 110, 54, 0, 4, '#c98a5e', '#e2d6bc');
      A.shade(0, 0, 32, 18, 30); A.box(0, 0, 74, 36, 4, 17, st.body); for (const x of [-30, 30]) A.dome(x, -11, 5, 21, '#f2ede2', 0.2); for (const x of [-25, 25]) A.door(x, 18, 9, 11, '#8a6e52'); A.box(0, 15, 20, 5, 4, 21, '#f2ede2'); A.door(0, 17.5, 11, 17, '#6a4e38'); A.cyl(0, 0, 13, 21, 5, '#e2d8c2'); A.dome(0, 0, big ? 18 : 16, 26, '#f8f4ea', 0.16); for (const x of [-30, 30]) { A.cyl(x, 11, 5.4, 21, 2, '#e2d8c2'); A.dome(x, 11, 5, 23, '#f2ede2', 0.2); } break;
    }
    case 'persia': { // turquoise dome behind a tiled iwan, brick minarets
      A.shade(0, 0, 52, 26, 8); A.box(0, 0, 110, 54, 0, 3, '#b0935f', '#dcc796'); A.shade(0, 0, 38, 18, 26); A.box(0, -4, 78, 34, 3, 16, st.body); for (const x of [-28, 28]) { A.door(x, 13, 9, 12, '#7a5c38'); A.dots(x - 7, x + 7, 13, 17, 5, 0.9, '#2f8e98'); }
      A.cyl(0, -6, 15, 19, 9, '#2a5e9a'); A.dots(-13, 13, 9, 26, 9, 1.1, '#e8d8a8'); A.dome(0, -6, big ? 18 : 16, 28, '#35aeb6', 0.42);
      A.box(0, 14, 28, 6, 3, 31, '#2a6f9a', '#5aa0c0'); { const g = A.g, q = A.p(0, 17, 0); g.strokeStyle = '#e8d8a8'; g.lineWidth = 1.1; g.strokeRect(q[0] - 11.5, q[1] - 31.5, 23, 29); } A.door(0, 17, 17, 24, '#e2cfa0'); A.door(0, 17, 8, 12, '#4a3422');
      for (const x of [-19, 19]) { A.cyl(x, 14, 3.6, 3, 44, '#b98f5c'); for (const z of [14, 26, 38]) A.cyl(x, 14, 3.9, z, 2.2, '#35aeb6'); A.dome(x, 14, 3.8, 47, '#35aeb6', 0.5); } break;
    }
    case 'tibet': { // many-storeyed stupa of Gyantse beside a fortress-monastery
      const g = A.g; A.shade(0, 0, 52, 26, 8); A.box(0, 0, 108, 54, 0, 3, '#8f8068', '#c4b694');
      A.shade(-30, -4, 18, 13, 30); A.box(-30, -4, 38, 26, 3, 15, '#efe8d8'); A.box(-30, -4, 39, 27, 18, 4, st.roof[0], '#b8a684'); A.box(-33, -8, 22, 15, 22, 10, '#b0463a'); A.box(-33, -8, 23, 16, 32, 2.5, '#5a1e1a', '#b8a684'); A.dots(-46, -14, 9, 12, 6, 1.4, '#241a14'); A.dots(-42, -24, -0.5, 27, 4, 1.3, '#2a1512'); A.door(-30, 9, 6, 9, '#3a1a14', false); A.cone(-33, -8, 2, 34.5, 5, GOLD);
      A.shade(22, 2, 24, 20, 40); const n = big ? 5 : 4; for (let i = 0; i < n; i++) { const w = 56 - i * 8.5, d = 40 - i * 6, z = 3 + i * 6.4; A.box(22, 2, w, d, z, 5, '#f4eede'); A.box(22, 2, w + 1.4, d + 1.4, z + 5, 1.4, '#9a3a2e', '#e2d6bc'); A.dots(22 - w * 0.4, 22 + w * 0.4, 2 + d / 2, z + 2.6, 9 - i, 1, '#3a2a20'); }
      const z = 3 + n * 6.4; A.cyl(22, 2, 10.5, z, 8, '#f8f3e6'); A.box(22, 2, 9, 7, z + 8, 5, GOLD); { const q = A.p(22, 5.5, z + 10.5); g.fillStyle = '#2a1c14'; g.fillRect(q[0] - 3, q[1] - 0.6, 2, 1.2); g.fillRect(q[0] + 1, q[1] - 0.6, 2, 1.2); } A.cone(22, 2, 4.6, z + 13, 13, '#d8a83c', 0.1); A.cyl(22, 2, 4, z + 24, 1.2, GOLD); A.cone(22, 2, 1.2, z + 25, 4, GOLD);
      const a = A.p(22, 2, z + 26), b = A.p(-33, -8, 38); g.strokeStyle = 'rgba(60,44,30,0.8)'; g.lineWidth = 0.6; g.beginPath(); g.moveTo(a[0], a[1]); g.quadraticCurveTo((a[0] + b[0]) / 2, Math.max(a[1], b[1]) + 9, b[0], b[1]); g.stroke(); // prayer flags
      ['#3a6ab0', '#f2ecdc', '#b8362c', '#3f8a4a', '#e0b030', '#3a6ab0', '#f2ecdc', '#b8362c', '#3f8a4a', '#e0b030'].forEach((c, i) => { const t = (i + 0.7) / 10.4, m = [(a[0] + b[0]) / 2, Math.max(a[1], b[1]) + 9], u = 1 - t; g.fillStyle = c; g.fillRect(u * u * a[0] + 2 * u * t * m[0] + t * t * b[0] - 1.3, u * u * a[1] + 2 * u * t * m[1] + t * t * b[1], 2.8, 3.2); }); break;
    }
    case 'stepa': { // the khan's ordu: great felt tent, lesser gers, horse-tail standards
      const g = A.g; for (const [x, y, r] of [[-36, -10, 10], [36, -10, 10]]) { A.shade(x, y, r, r, 10); A.cyl(x, y, r, 0, 7, '#e6dfcd'); A.cone(x, y, r * 1.08, 7, 7, '#d3c8b0', 0.1); }
      A.shade(0, 2, 25, 24, 18); A.cyl(0, 2, 27, 0, 12, '#f4eee0'); A.cone(0, 2, 29, 12, 14, '#eadfca', 0.15); A.cyl(0, 2, 6, 24, 3, GOLD); g.strokeStyle = '#a3342a'; g.lineWidth = 2.2; for (const z of [3, 9]) { const e = A.p(0, 2, z); g.beginPath(); g.ellipse(e[0], e[1], 27, 27 * A.k, 0, 0.08, Math.PI - 0.08); g.stroke(); } g.fillStyle = 'rgba(200,116,44,0.75)'; for (let i = 0; i < 7; i++) { const a = 0.35 + i * 0.41, q = A.p(Math.cos(a) * 24, 2 + Math.sin(a) * 24, 14); g.beginPath(); g.arc(q[0], q[1], 1.8, 0, TAU); g.fill(); }
      A.door(0, 29, 9, 11, '#a3342a', false); for (const x of [-22, 22]) { const q = A.p(x, 30, 0); g.strokeStyle = '#2a1c12'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(q[0], q[1] - 38); g.stroke(); g.fillStyle = GOLD; g.beginPath(); g.arc(q[0], q[1] - 39, 2.2, 0, TAU); g.fill(); g.strokeStyle = '#f2ecdc'; g.lineWidth = 1.6; for (const d of [-4, -2, 0, 2, 4]) { g.beginPath(); g.moveTo(q[0], q[1] - 36); g.quadraticCurveTo(q[0] + d, q[1] - 30, q[0] + d * 1.2, q[1] - 22); g.stroke(); } } break;
    }
  }
}

// ---------- fortifications ----------
export function crenels(A, st, x0, x1, y, z, step = 5) {
  const g = A.g, light = st.wallKind === 'white' ? '#efe8d6' : st.wall[1], q0 = A.p(x0, y, z)[1]; g.lineWidth = A.lw * 0.8; g.strokeStyle = INK; g.fillStyle = shade(light, 0.12);
  for (let x = x0; x + step * 0.62 <= x1 + 0.2; x += step) {
    g.beginPath();
    if (st.wallKind === 'round') { g.moveTo(x, q0); g.lineTo(x, q0 - 2.4); g.arc(x + step * 0.31, q0 - 2.4, step * 0.31, Math.PI, 0); g.lineTo(x + step * 0.62, q0); }
    else if (st.wallKind === 'white') { g.moveTo(x, q0); g.lineTo(x + step * 0.31, q0 - 4.6); g.lineTo(x + step * 0.62, q0); }
    else g.rect(x, q0 - 3, step * 0.62, 3);
    g.closePath(); g.fill(); g.stroke();
  }
}
// A stretch of wall along x, seen from the south: its walkway on top and its outer or inner face.
// crack: 0–1 damage, for sieges.
export function wallX(A, st, w, t, h, crack = 0, seed = 0) {
  const g = A.g, [dk, lt] = st.wall; A.shade(0, 0, w / 2, t / 2, h, 0.24);
  if (st.wallKind === 'wood') { // palisade of sharpened stakes
    for (let x = -w / 2; x < w / 2; x += 3.4) { const hh = h * (0.92 + ((x * 7 + seed) % 5 + 5) % 5 * 0.03) * (crack > 0.5 && (x * 3 + seed) % 4 < 2 ? 0.5 : 1); const q = A.p(x + 1.7, 0, 0); g.fillStyle = (Math.round(x / 3.4) & 1) ? lt : shade(lt, -0.12); g.beginPath(); g.moveTo(q[0] - 1.7, q[1]); g.lineTo(q[0] - 1.7, q[1] - hh + 3); g.lineTo(q[0], q[1] - hh); g.lineTo(q[0] + 1.7, q[1] - hh + 3); g.lineTo(q[0] + 1.7, q[1]); g.closePath(); g.fill(); g.strokeStyle = INK; g.lineWidth = A.lw * 0.8; g.stroke(); }
    const q = A.p(0, 0, h * 0.55); g.strokeStyle = dk; g.lineWidth = 1.6; g.beginPath(); g.moveTo(q[0] - w / 2, q[1]); g.lineTo(q[0] + w / 2, q[1]); g.stroke(); return;
  }
  const f = t / 2;
  if (st.wallKind === 'earth') { // rammed earth between posts, plastered above, under a shingled coping, on an earthen bank
    A.face([[-w / 2, f + 1.5, 0], [w / 2, f + 1.5, 0], [w / 2, f, h * 0.66], [-w / 2, f, h * 0.66]], lt, false); A.face([[-w / 2, f + 6, 0], [w / 2, f + 6, 0], [w / 2, f + 1, h * 0.36], [-w / 2, f + 1, h * 0.36]], '#7d7a4c', false); A.box(0, 0, w, t, h * 0.64, h * 0.24, '#e6dcc6', '#cdbf99'); A.roof(0, f - 1, w, 8, h * 0.88, 3.4, 1, st.roof);
    g.strokeStyle = 'rgba(80,52,28,0.35)'; g.lineWidth = 0.6; g.beginPath(); for (let r = 3; r < 5; r++) { const q = A.p(-w / 2, f + 1.2, h * 0.15 * r); g.moveTo(q[0], q[1]); g.lineTo(q[0] + w, q[1]); } g.stroke(); A.pillars(-w / 2 + 1, w / 2 - 1, f + 1, h * 0.34, h * 0.52, Math.max(2, Math.round(w / 11) + 1), 1.5, '#5a4028');
  } else {
    A.face([[-w / 2, -f, h], [w / 2, -f, h], [w / 2, f, h], [-w / 2, f, h]], shade(lt, 0.2), false); A.face([[-w / 2, f + 1.5, 0], [w / 2, f + 1.5, 0], [w / 2, f, h], [-w / 2, f, h]], st.wallKind === 'white' ? '#e2d8c0' : lt, false);
    g.strokeStyle = st.wallKind === 'brick' ? 'rgba(80,28,16,0.3)' : 'rgba(40,34,26,0.24)'; g.lineWidth = 0.6; g.beginPath(); const rows = Math.round(h / 3.4); for (let r = 1; r < rows; r++) { const q = A.p(-w / 2, f + 1, h * r / rows); g.moveTo(q[0], q[1]); g.lineTo(q[0] + w, q[1]); } g.stroke();
    if (st.wallKind === 'brick') { const q = A.p(-w / 2, f, h * 0.82); g.fillStyle = dk; g.fillRect(q[0], q[1] - 1.6, w, 1.8); const b = A.p(-w / 2, f + 1.5, 0); g.fillRect(b[0], b[1] - 3, w, 3); }
    const q = A.p(-w / 2, f, h); g.strokeStyle = INK; g.lineWidth = A.lw; g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(q[0] + w, q[1]); g.stroke(); crenels(A, st, -w / 2 + 0.8, w / 2, f, h);
  }
  if (crack > 0.05) { g.strokeStyle = 'rgba(20,14,10,0.8)'; g.lineWidth = 0.9 + crack; g.beginPath(); const n = Math.ceil(crack * 3); for (let i = 0; i < n; i++) { let x = -w * 0.3 + w * 0.6 * ((i * 0.61 + seed * 0.37) % 1), z = h; const s = A.p(x, f, z); g.moveTo(s[0], s[1]); for (let j = 1; j < 5; j++) { x += ((j * 37 + i * 17 + seed) % 7 - 3) * 0.9; z -= h * 0.2; const q = A.p(x, f + 1, z); g.lineTo(q[0], q[1]); } } g.stroke(); }
}
// A stretch of wall running away from the viewer: mostly its walkway, with the sunlit or shaded edge.
export function wallY(A, st, len, t, h, crack = 0, seed = 0) {
  const g = A.g, [dk, lt] = st.wall; A.shade(0, 0, t / 2, len / 2, h, 0.24);
  if (st.wallKind === 'wood') { for (let y = -len / 2; y < len / 2; y += 3.4) { const q = A.p(0, y, 0), hh = h * (0.92 + ((y * 5 + seed) % 4 + 4) % 4 * 0.03); g.fillStyle = shade(lt, (Math.round(y / 3.4) & 1) ? -0.05 : -0.15); g.beginPath(); g.moveTo(q[0] - 2, q[1]); g.lineTo(q[0] - 2, q[1] - hh + 3); g.lineTo(q[0], q[1] - hh); g.lineTo(q[0] + 2, q[1] - hh + 3); g.lineTo(q[0] + 2, q[1]); g.closePath(); g.fill(); g.strokeStyle = INK; g.lineWidth = A.lw * 0.8; g.stroke(); } return; }
  const c = st.wallKind === 'white' ? '#e2d8c0' : st.wallKind === 'earth' ? '#e6dcc6' : lt, f = t / 2;
  A.face([[-f, len / 2, 0], [f, len / 2, 0], [f, len / 2, h], [-f, len / 2, h]], st.wallKind === 'earth' ? lt : shade(c, -0.12), false);
  A.face([[-f, -len / 2, h], [f, -len / 2, h], [f, len / 2, h], [-f, len / 2, h]], st.wallKind === 'earth' ? st.roof[1] : shade(c, 0.18), false);
  g.lineWidth = 1.8; for (const [s, col] of [[-1, shade(c, 0.3)], [1, dk]]) { const a = A.p(s * f, -len / 2, h), b = A.p(s * f, len / 2, h); g.strokeStyle = col; g.setLineDash([3.2, 2]); g.beginPath(); g.moveTo(a[0], a[1] - 1.2); g.lineTo(b[0], b[1] - 1.2); g.stroke(); g.setLineDash([]); }
  if (crack > 0.05) { g.strokeStyle = 'rgba(20,14,10,0.7)'; g.lineWidth = 0.8 + crack; const a = A.p(-f, 0, h), b = A.p(f, 3, h); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo((a[0] + b[0]) / 2, a[1] + 2.5); g.lineTo(b[0], b[1]); g.stroke(); }
}
export function rubble(A, st, w, d, seed = 0) {
  const g = A.g; const [dk, lt] = st.wall; for (let i = 0; i < 26; i++) { const a = (i * 0.618 + seed * 0.13) % 1, b = (i * 0.414 + seed * 0.29) % 1, q = A.p((a - 0.5) * w * 1.1, (b - 0.5) * d * 1.8, 0), s = 1.6 + (i % 4) * 1.1; g.fillStyle = i % 3 ? lt : dk; g.beginPath(); g.moveTo(q[0] - s, q[1]); g.lineTo(q[0] - s * 0.6, q[1] - s); g.lineTo(q[0] + s * 0.7, q[1] - s * 0.8); g.lineTo(q[0] + s, q[1]); g.closePath(); g.fill(); g.strokeStyle = INK; g.lineWidth = A.lw * 0.8; g.stroke(); }
}
export function tower(A, st, s, h, broken = false) { // s: half width
  const [dk, lt] = st.wall; A.shade(0, 0, s, s, h * (broken ? 0.5 : 1)); if (broken) h *= 0.45;
  const top = (w, z) => crenels(A, st, -w, w, w, z, 4.4);
  switch (st.tower) {
    case 'round': A.cyl(0, 0, s * 1.05, 0, h, lt); A.cyl(0, 0, s * 1.18, h - 3, 3, dk); if (!broken) { for (let i = 0; i < 7; i++) { const a = 0.2 + i * 0.46, q = A.p(Math.cos(a) * s * 1.1, Math.sin(a) * s * 1.1, h); A.g.fillStyle = shade(lt, 0.12); A.g.beginPath(); A.g.arc(q[0], q[1] - 1.4, 1.7, 0, TAU); A.g.fill(); } if (st.id !== 'gopuram') A.dome(0, 0, s * 0.62, h, st.id === 'persia' ? '#35aeb6' : '#f2ede2', 0.4); } A.dots(0, 0, s, h * 0.6, 1, 1.3, '#2a1c12'); break;
    case 'pavilion': A.box(0, 0, s * 2, s * 2, 0, h, lt); top(s, h); if (!broken) { A.box(0, 0, s * 1.3, s * 1.2, h, 7, st.body); A.pillars(-s * 0.6, s * 0.6, s * 0.6, h, 7, 4, 1, '#5a1c14'); A.roof(0, 0, s * 2.3, s * 2.1, h + 7, 7, 0.45, st.roof, 2, '#1e2026'); } break;
    case 'yagura': { // watchtower of timber: braced posts, a boarded cabin, a shingled roof
      const g = A.g, k = s * 0.85; for (const y of [-k, k]) A.pillars(-k, k, y, 0, h, 2, 2.4, '#5a4028'); for (const z of [0.08, 0.5]) { const a = A.p(-k, k, h * z), b = A.p(k, k, h * (z + 0.38)); g.strokeStyle = '#7a5a38'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.moveTo(b[0], a[1]); g.lineTo(a[0], b[1]); g.moveTo(a[0], b[1]); g.lineTo(b[0], b[1]); g.stroke(); }
      if (!broken) { A.box(0, 0, s * 2.1, s * 2.1, h, 6.5, '#8a6a44', '#a88a5c'); A.dots(-s * 0.6, s * 0.6, s * 1.05, h + 3.8, 3, 1.1, '#2a1c12'); A.pillars(-s * 0.9, s * 0.9, s * 0.9, h + 6.5, 5, 2, 1.4, '#5a4028'); A.roof(0, 0, s * 2.8, s * 2.6, h + 11, 7, 0.4, st.roof, 0.8); } break;
    }
    case 'dzong': A.face([[-s * 1.15, s * 1.15, 0], [s * 1.15, s * 1.15, 0], [s, s, h], [-s, s, h]], '#e8dfcc'); A.box(0, 0, s * 2, s * 2, h - 4, 4, st.roof[0], '#b8a684'); A.dots(-s * 0.5, s * 0.5, s, h * 0.5, 2, 1.3, '#241a14'); if (!broken) { top(s, h); A.cone(0, 0, 1.6, h, 8, GOLD); } break;
    case 'wood': for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) A.pillars(x * s * 0.8, x * s * 0.8 + 0.01, y * s * 0.8, 0, h, 2, 2.2, st.wall[0]); { const g = A.g, a = A.p(-s * 0.8, s * 0.8, 2), b = A.p(s * 0.8, s * 0.8, h - 3); g.strokeStyle = st.wall[1]; g.lineWidth = 1.4; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.moveTo(b[0], a[1]); g.lineTo(a[0], b[1]); g.stroke(); } if (!broken) { A.box(0, 0, s * 2, s * 2, h, 4.5, st.wall[1]); A.roof(0, 0, s * 2.4, s * 2.2, h + 9, 6, 0.2, ['#6d5a3a', '#8a7650']); } break;
    case 'keep': A.box(0, 0, s * 2, s * 2, 0, h, lt); A.box(0, 0, s * 2.12, s * 2.12, h * 0.55, 1.6, dk); A.dots(-s * 0.4, s * 0.4, s, h * 0.75, 2, 1.2, '#2e241c'); top(s, h); if (!broken) { A.box(0, 0, s * 1.1, s * 1.1, h, 6, '#efe7d6'); A.roof(0, 0, s * 1.5, s * 1.5, h + 6, 6, 0, st.roof); } break;
    case 'spire': A.box(0, 0, s * 2, s * 2, 0, h, '#e2d8c0'); top(s, h); if (!broken) { A.cone(0, 0, s * 0.95, h, 16, '#f4eddb', 0.3); A.cone(0, 0, 1.6, h + 13, 7, GOLD); } break;
    default: A.box(0, 0, s * 2, s * 2, 0, h, lt); A.box(0, 0, s * 2.2, s * 2.2, h * 0.78, 3, dk); top(s, h); if (!broken) A.roof(0, 0, s * 2.3, s * 2.1, h + 6, 8, 0.15, st.roof), A.pillars(-s * 0.8, s * 0.8, s * 0.8, h, 6, 3, 1.4, '#5a3a22'), A.cone(0, 0, 1, h + 13.4, 3.5, GOLD);
  }
}
// Gate across a passage of width w in an x-running wall (side gates use the same picture without the passage).
// open: the doors are gone or thrown open. part 'back' is drawn before men in the passage, 'front' after them.
export function gate(A, st, w, t, h, open = true, side = false) {
  const g = A.g, hw = w / 2, [dk, lt] = st.wall, pier = 13, ph = h * 1.25, px = hw + pier / 2;
  const doors = c => { if (open || side) return; for (const s of [-1, 1]) A.face([[0, t / 2, 0], [s * hw, t / 2, 0], [s * hw, t / 2, h * 0.86], [0, t / 2, h * 0.86]], c); A.dots(-hw + 5, hw - 5, t / 2, h * 0.3, 8, 0.9, '#d8b04a'); A.dots(-hw + 5, hw - 5, t / 2, h * 0.6, 8, 0.9, '#d8b04a'); };
  A.shade(-px, 0, pier / 2, t / 2 + 2, ph); A.shade(px, 0, pier / 2, t / 2 + 2, ph);
  switch (st.gate) {
    case 'bentar': // candi bentar: a temple tower split down the middle
      doors('#6a4322'); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const ww = 24 - i * 3.6, x = s * (hw + ww / 2 - 0.5); A.box(x, 0, ww, t + 5 - i * 1.2, i * ph * 0.21, ph * 0.21, i % 2 ? '#b0573a' : '#94452e'); if (i === 5) A.cone(s * (hw + 3), 0, 2.2, ph * 1.26, 5, '#7c3a26'); A.dots(x - ww * 0.3, x + ww * 0.3, t / 2 + 2.5 - i * 0.6, (i + 0.5) * ph * 0.21, 2, 1, '#e8c9a0'); } break;
    case 'gatehouse': doors('#7a2018'); for (const s of [-1, 1]) A.box(s * px, 0, pier, t + 5, 0, h, lt); A.box(0, 0, w + pier * 2, t + 5, h * 0.92, 4, lt); crenels(A, st, -hw - pier, hw + pier, t / 2 + 2.5, h * 0.92 + 4); A.box(0, 0, w * 0.86, t * 0.8, h + 1, 9, st.body); A.pillars(-w * 0.41, w * 0.41, t * 0.42, h + 1, 9, 7, 1.6, '#5a1c14'); A.roof(0, 0, w * 1.18, t + 12, h + 10, 8, 0.66, st.roof, 3.2, '#16181c'); A.box(0, 0, w * 0.55, t * 0.5, h + 16, 5, st.body); A.roof(0, 0, w * 0.82, t + 4, h + 20, 8, 0.62, st.roof, 3, st.id === 'korea' ? '#16181c' : GOLD); break;
    case 'yaguramon': doors('#4a3626'); for (const s of [-1, 1]) { A.box(s * px, 0, pier, t, 0, h * 0.86, lt); A.pillars(s * hw, s * (hw + pier), t / 2 + 1, 0, h * 0.9, 2, 3, '#4a3626'); } A.box(0, 0, w + pier * 2, t + 4, h * 0.86, 3, '#5a4028'); A.box(0, 0, w + pier * 2 - 6, t, h * 0.86 + 3, 9, '#8a6a44'); A.dots(-hw, hw, t / 2, h * 0.86 + 8, 7, 1.2, '#2a1c12'); A.roof(0, 0, w + pier * 2 + 8, t + 14, h * 0.86 + 12, 9, 0.72, st.roof, 1.4, '#2a2018'); break;
    case 'dzong': doors('#6a2a1e'); for (const s of [-1, 1]) { A.box(s * px, 0, pier, t + 4, 0, h * 1.15, '#e8dfcc'); A.box(s * px, 0, pier + 1, t + 5, h * 1.15 - 4, 4, st.roof[0], '#b8a684'); } A.box(0, 0, w + 2, t + 2, h * 0.86, h * 0.34, '#e8dfcc'); A.box(0, 0, w + 3, t + 3, h * 1.2, 3.5, st.roof[0], '#b8a684'); A.dots(-hw + 6, hw - 6, t / 2 + 1, h * 1.02, 7, 1.3, '#241a14'); for (const x of [-hw * 0.5, 0, hw * 0.5]) A.cone(x, 0, 1.8, h * 1.2 + 3.5, 6, GOLD); break;
    case 'gopuram': doors('#5a3418'); for (const s of [-1, 1]) A.box(s * px, 0, pier + 4, t + 7, 0, h, '#b8763e'); { const c = ['#c88a52', '#4f8f86', '#c9583a', '#d8b04a', '#4a78a8']; for (let i = 0; i < 5; i++) { const ww = (w + pier * 2 + 4) * (1 - i * 0.14); A.box(0, 0, ww, t + 7 - i * 2.4, h * 0.95 + i * 7, 7, c[i]); A.dots(-ww * 0.44, ww * 0.44, t / 2 + 3.5 - i * 1.2, h * 0.95 + 3.5 + i * 7, 9 - i, 1.3, i % 2 ? '#f0e2c0' : '#7a4a28'); } A.dots(-w * 0.2, w * 0.2, 0, h * 0.95 + 37, 5, 1.8, GOLD); } break;
    case 'prang': { const bod = st.id === 'wat' ? '#e2d8c0' : '#a35a34'; doors('#5a3418'); for (const s of [-1, 1]) { A.box(s * px, 0, pier, t + 5, 0, h, bod); for (let i = 0; i < 4; i++) A.box(s * px, 0, 12 - i * 2.4, 12 - i * 2.4, h + i * 5, 5, i % 2 ? shade(bod, -0.12) : bod); A.cone(s * px, 0, 2.4, h + 20, 10, GOLD); } A.roof(0, 0, w + 8, t + 8, h * 0.88, 9, 0.75, st.roof, 2.6, GOLD); A.roof(0, 0, w * 0.6, t + 2, h * 0.88 + 6, 9, 0.7, [st.roof2 || st.roof[1], st.roof[1]], 2.6, GOLD); break; }
    case 'arch': case 'iwan': { const tile = st.gate === 'iwan'; doors('#5a3a20'); for (const s of [-1, 1]) { A.cyl(s * (hw + 9), 2, 10, 0, h * 1.2, lt); A.cyl(s * (hw + 9), 2, 11, h * 1.2 - 3, 3, dk); if (tile) A.cyl(s * (hw + 9), 2, 10.3, h * 0.7, 3, '#35aeb6'); A.dome(s * (hw + 9), 2, 7.5, h * 1.2, tile ? '#35aeb6' : '#f2ede2', 0.4); } A.box(0, 0, w + 2, t, h * 0.86, h * 0.42, tile ? '#2a6f9a' : '#e6dcc8'); A.dots(-hw + 5, hw - 5, t / 2, h * 1.08, 9, 1.3, tile ? '#e8d8a8' : '#b0764a'); crenels(A, st, -hw, hw, t / 2, h * 1.28); break; }
    default: doors('#5a4026'); for (const s of [-1, 1]) { A.pillars(s * (hw + 3), s * (hw + 3) + 0.01, t / 2, 0, h * 1.35, 2, 4.4, st.wall[0]); A.box(s * (hw + 8), 0, 10, 10, h, 4, st.wall[1]); } A.box(0, 0, w + 14, 4, h * 1.2, 4, st.wall[1]); { const q = A.p(0, 2, h * 1.2 + 4); g.strokeStyle = '#f2ecdc'; g.lineWidth = 1.5; for (const d of [-5, -2.5, 0, 2.5, 5]) { g.beginPath(); g.moveTo(q[0], q[1] - 12); g.quadraticCurveTo(q[0] + d, q[1] - 7, q[0] + d, q[1] - 1); g.stroke(); } g.fillStyle = GOLD; g.beginPath(); g.arc(q[0], q[1] - 13, 2, 0, TAU); g.fill(); } }
}

// ---------- nature ----------
export function tree(A, kind, v = 0) {
  const g = A.g, blob = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
  const s = 1 + (v % 4) * 0.12;
  g.fillStyle = 'rgba(20,24,10,0.28)'; g.beginPath(); g.ellipse(8 * s, 5 * s, 12 * s, 5.5 * s, 0.35, 0, TAU); g.fill();
  if (kind === 'palm') { g.strokeStyle = '#6e4f2c'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(2, -12 * s, 4 + v % 3, -24 * s); g.stroke(); const X = 4 + v % 3, Y = -24 * s; for (let i = 0; i < 9; i++) { const a = -Math.PI + i / 8 * Math.PI + 0.02, L = 11 * s; g.strokeStyle = i % 2 ? '#4f8a3a' : '#2f6428'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + Math.cos(a) * L * 0.6, Y + Math.sin(a) * L * 0.7 - 2, X + Math.cos(a) * L, Y + Math.sin(a) * L * 0.3 + 4); g.stroke(); } blob(X, Y + 1.5, 1.6, '#7a4f24'); return; }
  if (kind === 'pine') { g.fillStyle = '#5a3f26'; g.fillRect(-1.2, -7 * s, 2.4, 7 * s); for (let i = 0; i < 4; i++) { const w = (10 - i * 2.1) * s, y = (-5 - i * 6) * s; g.fillStyle = i % 2 ? '#2f5638' : '#264a31'; g.beginPath(); g.moveTo(-w, y); g.quadraticCurveTo(0, y + 3, w, y); g.lineTo(0, y - 10 * s); g.closePath(); g.fill(); g.fillStyle = 'rgba(190,220,150,0.16)'; g.beginPath(); g.moveTo(-w, y); g.lineTo(-w * 0.2, y + 1); g.lineTo(0, y - 10 * s); g.fill(); } return; }
  if (kind === 'bush') { blob(-3, -2.5, 4, '#6d7a3c'); blob(3, -3, 4.4, '#7d8a46'); blob(0, -5, 4, '#8d9a54'); return; }
  const c = [['#355c2a', '#46743a', '#6d9a4c'], ['#2e5230', '#3f6c3a', '#5f8f48'], ['#48652a', '#5f8236', '#88a852'], ['#3a5a26', '#527a34', '#7da04a']][v % 4]; // broadleaf
  g.fillStyle = '#5b4028'; g.fillRect(-1.5, -10 * s, 3, 10 * s);
  for (const [x, y, r] of [[-6, -11, 6.5], [6, -11.5, 6.8], [0, -10, 7], [-3, -18, 7], [4, -19, 6.4]]) blob(x * s, y * s, r * s, c[0]); for (const [x, y, r] of [[-6, -13, 5], [4, -13, 5.4], [-1, -19, 6]]) blob(x * s, y * s, r * s, c[1]); for (const [x, y, r] of [[-7, -15, 2.6], [-2, -22, 3.4], [3, -16, 2.4]]) blob(x * s, y * s, r * s, c[2]);
}
export function rock(A, r, v = 0, tone = '#8a8377') {
  const g = A.g; A.shade(0, 0, r * 0.8, r * 0.6, r * 0.7); const h = r * (0.9 + (v % 3) * 0.25);
  A.face([[-r, r * 0.4, 0], [-r * 0.2, r * 0.8, 0], [-r * 0.1, r * 0.1, h], [-r * 0.6, -r * 0.2, h * 0.75]], shade(tone, 0.16)); A.face([[-r * 0.2, r * 0.8, 0], [r, r * 0.35, 0], [r * 0.6, 0, h * 0.6], [-r * 0.1, r * 0.1, h]], shade(tone, -0.2)); A.face([[-r * 0.6, -r * 0.2, h * 0.75], [-r * 0.1, r * 0.1, h], [r * 0.6, 0, h * 0.6], [0, -r * 0.5, h * 0.7]], shade(tone, 0.35));
  g.fillStyle = 'rgba(80,110,50,0.35)'; g.beginPath(); const q = A.p(0, r * 0.75, 0); g.ellipse(q[0], q[1], r * 0.9, r * 0.2, 0, 0, TAU); g.fill();
}
