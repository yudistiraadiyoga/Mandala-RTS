// Banners and emblems shared by the campaign map (ui/mapview.js) and the battlefield (battle/view.js).
// Every culture carries its own kind of standard; every realm its own emblem.
import { FACTIONS } from '../data/factions.js';

// Draws a standard at the origin: the pole stands at y = foot, the cloth hangs around y = 0 (about 40 px tall).
// wave(k): sideways sway of the cloth at distance k (0–1) from the pole. Returns the pole top and the emblem centre.
export function drawStandard(ctx, cul, col, rim, wave, foot = 25, glow = false) {
  const top = cul === 'jepang' ? -22 : cul === 'nusantara' ? -24 : -19;
  ctx.strokeStyle = '#141a2c'; ctx.lineWidth = 2; ctx.beginPath();
  if (cul === 'nusantara') { ctx.moveTo(0, foot); ctx.lineTo(0, top + 4); ctx.quadraticCurveTo(1, top - 2, 6, top - 4); } // bamboo pole bending over (umbul-umbul)
  else { ctx.moveTo(0, foot); ctx.lineTo(0, top - 3); }
  ctx.stroke();
  if (glow) { ctx.shadowColor = '#f1d595'; ctx.shadowBlur = 16; }
  // banner cloth in the culture's form
  const cloth = (path) => { path(2); ctx.fillStyle = rim; ctx.fill(); ctx.shadowBlur = 0; path(0); ctx.fillStyle = col; ctx.fill(); const gr = ctx.createLinearGradient(0, top, 0, 18); gr.addColorStop(0, 'rgba(255,255,255,0.22)'); gr.addColorStop(1, 'rgba(0,0,0,0.25)'); ctx.fillStyle = gr; ctx.fill(); };
  let ex = 10, ey = -6; // emblem centre
  switch (cul) {
    case 'jepang': { // nobori: tall banner held by a crossbar at the top
      ctx.strokeStyle = '#141a2c'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(0, top); ctx.lineTo(13, top + wave(0.6)); ctx.stroke();
      cloth(p => { ctx.beginPath(); ctx.moveTo(1 - p, top - p); ctx.lineTo(13 + p, top + wave(0.6) - p); ctx.lineTo(13 + p, 16 + wave(1) + p); ctx.lineTo(1 - p, 16 + p); ctx.closePath(); });
      ex = 7; ey = -4; break;
    }
    case 'nusantara': { // umbul-umbul: a long curved pennant hanging from the bent pole, striped
      cloth(p => { ctx.beginPath(); ctx.moveTo(6 - p, top - 4 - p); ctx.quadraticCurveTo(16 + p, top + 6, 13 + wave(1) + p, 18 + p); ctx.lineTo(8 + wave(1), 12); ctx.quadraticCurveTo(10 - p, top + 8, 1 - p, top - 1); ctx.closePath(); });
      ctx.strokeStyle = 'rgba(255,248,230,0.75)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(6, top + 3); ctx.quadraticCurveTo(12, top + 10, 11 + wave(1), 16); ctx.stroke();
      ex = 9; ey = -10; break;
    }
    case 'tiongkok': case 'korea': { // square war flag with a flame-tooth border
      cloth(p => { ctx.beginPath(); ctx.moveTo(1 - p, top - p); ctx.lineTo(22 + p, top + wave(1) - p); ctx.lineTo(22 + p, 6 + wave(1) + p); ctx.lineTo(1 - p, 6 + p); ctx.closePath(); });
      ctx.fillStyle = cul === 'korea' ? '#2a3a6a' : '#e2b64e';
      for (let i = 0; i < 5; i++) { const xx = 3 + i * 4.2; ctx.beginPath(); ctx.moveTo(xx, 6 + wave(xx / 22)); ctx.lineTo(xx + 2.1, 10 + wave(xx / 22)); ctx.lineTo(xx + 4.2, 6 + wave((xx + 4) / 22)); ctx.fill(); }
      ex = 11.5; ey = -6.5; break;
    }
    case 'tenggara': { // long vertical banner with a stepped tail (thong)
      cloth(p => { ctx.beginPath(); ctx.moveTo(1 - p, top - p); ctx.lineTo(15 + p, top + wave(0.6) - p); ctx.lineTo(15 + p, 12 + wave(1)); ctx.lineTo(11, 9 + wave(1)); ctx.lineTo(8, 16 + wave(1) + p); ctx.lineTo(5, 9 + wave(0.5)); ctx.lineTo(1 - p, 12 + p); ctx.closePath(); });
      ex = 8; ey = -6; break;
    }
    case 'stepa': case 'persia': { // tugh: horse-tail standard under a gilded finial, with a small banner
      ctx.fillStyle = '#e2b64e'; ctx.beginPath(); if (cul === 'persia') { ctx.arc(0, top - 6, 2.6, 0.3, Math.PI * 2 - 0.3); ctx.lineTo(0, top - 6); } else { ctx.moveTo(0, top - 10); ctx.lineTo(2.4, top - 4); ctx.lineTo(-2.4, top - 4); } ctx.fill();
      ctx.strokeStyle = cul === 'stepa' ? '#f2ecdc' : '#2a1c12'; ctx.lineWidth = 1.5;
      for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(0, top - 2); ctx.quadraticCurveTo(i * 2 + wave(0.6), top + 6, i * 2.4 + wave(1) * 1.4, top + 13); ctx.stroke(); }
      cloth(p => { ctx.beginPath(); ctx.moveTo(1 - p, top + 4 - p); ctx.lineTo(19 + p, top + 7 + wave(1)); ctx.lineTo(1 - p, top + 18 + p); ctx.closePath(); });
      ex = 7; ey = top + 11; break;
    }
    case 'portugal': { // bandeira: a square flag with a gold hem, hanging from a spar like the flags of a ship
      ctx.strokeStyle = '#141a2c'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-3, top); ctx.lineTo(20, top + wave(0.8)); ctx.stroke();
      cloth(p => { ctx.beginPath(); ctx.moveTo(1 - p, top + 1 - p); ctx.lineTo(19 + p, top + 1 + wave(0.8) - p); ctx.lineTo(19 + p, 4 + wave(1) + p); ctx.lineTo(1 - p, 4 + p); ctx.closePath(); });
      ctx.strokeStyle = '#e2b64e'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(1, 3.4); ctx.lineTo(19, 3.4 + wave(1)); ctx.stroke();
      ex = 10; ey = -7; break;
    }
    case 'rebels': {
      cloth(p => { ctx.beginPath(); ctx.moveTo(1 - p, top - p); ctx.lineTo(18 + p, top + 2 + wave(1)); ctx.lineTo(14, top + 7); ctx.lineTo(18 + p, top + 12 + wave(1)); ctx.lineTo(1 - p, top + 14 + p); ctx.closePath(); });
      ex = 8; ey = top + 7; break;
    }
    default: { // India and others: swallow-tailed pennant
      cloth(p => { ctx.beginPath(); ctx.moveTo(1 - p, top - p); ctx.lineTo(22 + p, top + 3 + wave(1)); ctx.lineTo(13, top + 10); ctx.lineTo(22 + p, top + 17 + wave(1) + p); ctx.lineTo(1 - p, top + 18 + p); ctx.closePath(); });
      ex = 8; ey = top + 9;
    }
  }
  ctx.shadowBlur = 0;
  return { top, ex, ey };
}

// ---------- faction emblems ----------
const EMBLEMS = {
  majapahit: 'surya', malaka: 'crescent', demak: 'crescent', ayutthaya: 'chakra', daiviet: 'char:越', ava: 'star', ming: 'char:明', joseon: 'yong',
  ashikaga: 'hikiryo', hosokawa: 'bishi', yamana: 'kiri', ryukyu: 'tomoe', timuriyah: 'rings', mongol: 'flame', vijayanagara: 'sun', bahmani: 'crescent', mughal: 'crescent', tibet: 'ratna', portugis: 'cross',
};
const REL_EMBLEM = { islam: 'crescent', theravada: 'chakra', hindubuddha: 'lotus', mahayana: 'lotus', shinto: 'mon', stepa: 'flame', kristen: 'cross' };
export function emblemOf(f) { return EMBLEMS[f] || REL_EMBLEM[FACTIONS[f]?.religion] || 'star'; }
// pale emblems on dark cloth, dark ones on pale cloth
export function inkOn(col) { const n = parseInt(col.slice(1), 16); return (n >> 16) * 0.3 + (n >> 8 & 255) * 0.59 + (n & 255) * 0.11 > 176 ? '#4a2c14' : '#fff6dc'; }
export function drawEmblem(ctx, kind, x, y, r, ink = '#fff6dc') {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = ink; ctx.strokeStyle = ink; ctx.lineWidth = 1.1;
  const P2 = Math.PI * 2;
  if (kind.startsWith('char:')) { ctx.font = `700 ${r * 2.1}px "Noto Serif CJK SC","Microsoft YaHei","SimSun",serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(kind.slice(5), 0, 0.5); ctx.restore(); return; }
  switch (kind) {
    case 'surya': // Surya Majapahit: an eight-rayed sun
      for (let i = 0; i < 8; i++) { const a = i / 8 * P2; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5); ctx.lineTo(Math.cos(a + 0.2) * r * 1.05, Math.sin(a + 0.2) * r * 1.05); ctx.lineTo(Math.cos(a - 0.2) * r * 1.05, Math.sin(a - 0.2) * r * 1.05); ctx.fill(); }
      ctx.beginPath(); ctx.arc(0, 0, r * 0.5, 0, P2); ctx.fill(); break;
    case 'sun': for (let i = 0; i < 12; i++) { const a = i / 12 * P2; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); ctx.stroke(); } ctx.beginPath(); ctx.arc(0, 0, r * 0.45, 0, P2); ctx.fill(); break;
    case 'crescent': ctx.beginPath(); ctx.arc(0, 0, r * 0.9, 0.5, P2 - 0.5); ctx.arc(r * 0.35, 0, r * 0.68, P2 - 0.75, 0.75, true); ctx.fill(); ctx.beginPath(); ctx.arc(r * 0.65, 0, r * 0.22, 0, P2); ctx.fill(); break;
    case 'chakra': ctx.beginPath(); ctx.arc(0, 0, r * 0.85, 0, P2); ctx.stroke(); for (let i = 0; i < 8; i++) { const a = i / 8 * P2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * r * 0.85, Math.sin(a) * r * 0.85); ctx.stroke(); } ctx.beginPath(); ctx.arc(0, 0, r * 0.22, 0, P2); ctx.fill(); break;
    case 'yong': { // the dragon of the king's banners, on yellow
      ctx.fillStyle = '#e8b83a'; ctx.beginPath(); ctx.arc(0, 0, r, 0, P2); ctx.fill(); ctx.strokeStyle = ctx.fillStyle = '#23407a'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const pts = []; for (let i = 0; i <= 24; i++) { const t = i / 24; pts.push([(-0.78 + t * 1.2) * r, (Math.sin(t * 8.6 + 0.6) * (0.2 + t * 0.2) + 0.12) * r]); }
      for (let i = 1; i < pts.length; i++) { ctx.lineWidth = r * (0.06 + 0.17 * Math.sin(i / 24 * 2.5)); ctx.beginPath(); ctx.moveTo(...pts[i - 1]); ctx.lineTo(...pts[i]); ctx.stroke(); }
      const [hx, hy] = pts[24]; ctx.lineWidth = r * 0.07; ctx.beginPath(); for (const [i, d] of [[7, 1], [9, 1], [15, -1], [17, -1]]) { ctx.moveTo(...pts[i]); ctx.lineTo(pts[i][0] - r * 0.1, pts[i][1] + d * r * 0.3); } for (const [x, y] of [[-0.18, -0.3], [-0.3, -0.14]]) { ctx.moveTo(hx, hy); ctx.lineTo(hx + x * r, hy + y * r); } ctx.stroke();
      ctx.beginPath(); ctx.moveTo(hx - r * 0.12, hy - r * 0.15); ctx.lineTo(hx + r * 0.36, hy - r * 0.06); ctx.lineTo(hx + r * 0.1, hy + r * 0.04); ctx.lineTo(hx + r * 0.3, hy + r * 0.16); ctx.lineTo(hx - r * 0.12, hy + r * 0.14); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c0242a'; ctx.beginPath(); ctx.arc(r * 0.62, -r * 0.42, r * 0.13, 0, P2); ctx.fill(); break;
    }
    case 'mon': ctx.beginPath(); ctx.arc(0, 0, r * 0.9, 0, P2); ctx.stroke(); for (let i = 0; i < 3; i++) { const a = i / 3 * P2 - Math.PI / 2; ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.38, Math.sin(a) * r * 0.38, r * 0.3, 0, P2); ctx.fill(); } break;
    case 'kiri': { // paulownia, five-seven-five: the Yamana
      const leaf = (x, y, a, k) => { ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-k * 0.75, k * 0.1, -k * 0.5, k * 0.5); ctx.quadraticCurveTo(-k * 0.25, k * 0.55, 0, k); ctx.quadraticCurveTo(k * 0.25, k * 0.55, k * 0.5, k * 0.5); ctx.quadraticCurveTo(k * 0.75, k * 0.1, 0, 0); ctx.fill(); ctx.restore(); };
      leaf(0, r * 0.08, 0, r * 0.9); leaf(-r * 0.16, 0, 1.38, r * 0.82); leaf(r * 0.16, 0, -1.38, r * 0.82); ctx.lineWidth = r * 0.08;
      for (const [x, a, n] of [[-0.42, -0.35, 5], [0, 0, 7], [0.42, 0.35, 5]]) { ctx.save(); ctx.translate(x * r, -r * 0.08); ctx.rotate(a); const L = r * (n === 7 ? 0.86 : 0.62); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -L); ctx.stroke(); for (let i = 0; i < n; i++) { const t = (Math.floor(i / 2) + 1) / ((n + 1) / 2); ctx.beginPath(); ctx.arc(i === n - 1 ? 0 : (i % 2 ? 1 : -1) * r * 0.13, -L * t, r * 0.09, 0, P2); ctx.fill(); } ctx.restore(); } break;
    }
    case 'tomoe': // three commas in a whirl: the kings of Ryūkyū
      for (let i = 0; i < 3; i++) { ctx.save(); ctx.rotate(i / 3 * P2); ctx.beginPath(); ctx.arc(0, -r * 0.45, r * 0.34, 0, P2); ctx.fill(); ctx.beginPath(); ctx.moveTo(-r * 0.3, -r * 0.6); ctx.quadraticCurveTo(r * 0.35, -r * 1.05, r * 0.92, -r * 0.18); ctx.quadraticCurveTo(r * 0.5, -r * 0.62, r * 0.2, -r * 0.3); ctx.fill(); ctx.restore(); } break;
    case 'rings': for (const [dx, dy] of [[0, -0.45], [-0.45, 0.32], [0.45, 0.32]]) { ctx.beginPath(); ctx.arc(dx * r, dy * r, r * 0.34, 0, P2); ctx.stroke(); } break; // Timur's three rings
    case 'flame': ctx.beginPath(); ctx.moveTo(0, -r); ctx.quadraticCurveTo(r * 0.6, -r * 0.2, 0, r * 0.1); ctx.quadraticCurveTo(-r * 0.6, -r * 0.2, 0, -r); ctx.fill(); ctx.beginPath(); ctx.arc(0, r * 0.45, r * 0.32, 0, P2); ctx.fill(); ctx.fillRect(-r * 0.7, r * 0.85, r * 1.4, r * 0.18); break;
    case 'lotus': for (const a of [-0.9, -0.45, 0, 0.45, 0.9]) { ctx.save(); ctx.rotate(a); ctx.beginPath(); ctx.ellipse(0, -r * 0.35, r * 0.22, r * 0.6, 0, 0, P2); ctx.fill(); ctx.restore(); } break;
    case 'cross': { // the red cross of the Order of Christ, painted on the sails of the India fleets
      const arms = (w, e) => { ctx.beginPath(); for (let i = 0; i < 4; i++) { ctx.save(); ctx.rotate(i * Math.PI / 2); ctx.moveTo(-w * r, w * r); ctx.lineTo(-w * r, -r * 0.62 * e); ctx.lineTo(-r * (0.2 + w) * e, -r * 0.95 * e); ctx.lineTo(r * (0.2 + w) * e, -r * 0.95 * e); ctx.lineTo(w * r, -r * 0.62 * e); ctx.lineTo(w * r, w * r); ctx.closePath(); ctx.restore(); } ctx.fill(); };
      ctx.fillStyle = '#b3202a'; arms(0.2, 1); ctx.fillStyle = '#fbf6ea'; ctx.fillRect(-r * 0.07, -r * 0.62, r * 0.14, r * 1.24); ctx.fillRect(-r * 0.62, -r * 0.07, r * 1.24, r * 0.14); break;
    }
    case 'hikiryo': // two bars in a ring: the Ashikaga
      ctx.beginPath(); ctx.arc(0, 0, r * 0.9, 0, P2); ctx.stroke(); ctx.fillRect(-r * 0.74, -r * 0.45, r * 1.48, r * 0.32); ctx.fillRect(-r * 0.74, r * 0.13, r * 1.48, r * 0.32); break;
    case 'bishi': // a tall pine of three lozenges: the Hosokawa
      for (const [dy, w, h] of [[-0.62, 0.55, 0.3], [0, 1, 0.42], [0.62, 0.55, 0.3]]) { ctx.beginPath(); ctx.moveTo(-w * r, dy * r); ctx.lineTo(0, (dy - h) * r); ctx.lineTo(w * r, dy * r); ctx.lineTo(0, (dy + h) * r); ctx.fill(); } break;
    case 'ratna': // the flaming jewels of Tibet
      for (const [dx, dy] of [[0, -0.2], [-0.42, 0.4], [0.42, 0.4]]) { ctx.beginPath(); ctx.arc(dx * r, dy * r, r * 0.34, 0, P2); ctx.fill(); }
      ctx.beginPath(); ctx.moveTo(-r * 0.95, r * 0.45); ctx.quadraticCurveTo(-r * 0.9, -r * 0.4, 0, -r); ctx.quadraticCurveTo(r * 0.9, -r * 0.4, r * 0.95, r * 0.45); ctx.stroke(); break;
    default: ctx.beginPath(); for (let i = 0; i < 5; i++) { const a = i / 5 * P2 - Math.PI / 2, b = a + Math.PI / 5; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); ctx.lineTo(Math.cos(b) * r * 0.45, Math.sin(b) * r * 0.45); } ctx.fill();
  }
  ctx.restore();
}
