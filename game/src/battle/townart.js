// Siege towns seen from above, in the architecture of the city's owner.
// Only drawing lives here: walls, gates and houses do not change the simulation.
import { makeRng } from '../core/util.js';

const TAU = Math.PI * 2;
// Look of each building tradition. roof: how house roofs are drawn; wall: wall colours; keep: the central landmark.
export function townStyle(culture, religion) {
  const islam = religion === 'islam';
  switch (culture) {
    case 'nusantara': return { roof: 'joglo', roofCol: ['#7b4a32', '#5e3522'], ground: 'rgba(150,120,80,0.5)', street: 'rgba(120,95,60,0.5)', wall: ['#7c3a26', '#b0573a'], tower: 'brick', gate: 'bentar', keep: islam ? 'masjid' : 'pendopo', trees: true };
    case 'tenggara': return { roof: 'tiered', roofCol: religion === 'hindubuddha' ? ['#8a4a2a', '#6a3418'] : ['#a3342a', '#2e6b3a'], ground: 'rgba(160,135,90,0.5)', street: 'rgba(130,105,70,0.5)', wall: ['#6e4a32', '#a57650'], tower: 'brick', gate: 'roofed', keep: religion === 'hindubuddha' ? 'kalan' : 'chedi', trees: true };
    case 'tiongkok': return { roof: 'curved', roofCol: ['#5a5e66', '#3e4248'], ground: 'rgba(150,140,120,0.55)', street: 'rgba(110,105,95,0.6)', wall: ['#5a5650', '#8d8a80'], tower: 'bastion', gate: 'gatehouse', keep: 'palace', grid: true, courtyards: true };
    case 'korea': return { roof: 'curved', roofCol: ['#3e4450', '#2a2e36'], ground: 'rgba(150,145,125,0.55)', street: 'rgba(115,110,100,0.6)', wall: ['#5e5c56', '#9a978c'], tower: 'bastion', gate: 'gatehouse', keep: 'palace', grid: true, courtyards: true };
    case 'jepang': return { roof: 'hip', roofCol: ['#3a3634', '#24201e'], ground: 'rgba(140,135,110,0.55)', street: 'rgba(105,100,85,0.6)', wall: ['#5a5650', '#e9e4d6'], tower: 'yagura', gate: 'torii', keep: 'tenshu', grid: true, moat: true };
    case 'india': return { roof: 'flat', roofCol: islam ? ['#d8cdb6', '#b8ab92'] : ['#c88a52', '#a86a3a'], ground: 'rgba(175,140,95,0.55)', street: 'rgba(140,110,70,0.6)', wall: ['#7e5232', '#b07a4a'], tower: 'round', gate: islam ? 'arch' : 'gopuram', keep: islam ? 'domes' : 'temple' };
    case 'persia': return { roof: 'flat', roofCol: ['#cdb48a', '#ad9468'], ground: 'rgba(190,165,115,0.55)', street: 'rgba(150,125,85,0.6)', wall: ['#8c7450', '#c4a473'], tower: 'round', gate: 'arch', keep: 'iwan', courtyards: true };
    case 'stepa': return { roof: 'ger', roofCol: ['#efe8d8', '#cfc5b0'], ground: 'rgba(170,160,110,0.45)', street: 'rgba(140,125,85,0.45)', wall: ['#4e3820', '#7a5a36'], tower: 'wood', gate: 'wood', keep: 'ordu' };
    default: return townStyle('tiongkok', 'mahayana');
  }
}

export function drawTown(ctx, T) {
  const t = T.town; const st = townStyle(T.culture, T.religion);
  const rng = makeRng(T.seed + 4242);
  const cx = t.x + t.w / 2, cy = t.y + t.h / 2;
  // ground and moat
  if (st.moat && t.level >= 2) { ctx.strokeStyle = 'rgba(70,110,140,0.75)'; ctx.lineWidth = 18; ctx.strokeRect(t.x - 26, t.y - 26, t.w + 52, t.h + 52); }
  ctx.fillStyle = st.ground; ctx.fillRect(t.x, t.y, t.w, t.h);
  // streets: a grid for planned cities, a cross for others
  ctx.strokeStyle = st.street; ctx.lineWidth = 16; ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.moveTo(cx, t.y); ctx.lineTo(cx, t.y + t.h); ctx.moveTo(t.x, cy); ctx.lineTo(t.x + t.w, cy);
  if (st.grid) { ctx.lineWidth = 9; for (let x = t.x + t.w / 6; x < t.x + t.w; x += t.w / 6) { ctx.moveTo(x, t.y); ctx.lineTo(x, t.y + t.h); } for (let y = t.y + t.h / 4; y < t.y + t.h; y += t.h / 4) { ctx.moveTo(t.x, y); ctx.lineTo(t.x + t.w, y); } }
  ctx.stroke();
  // houses
  for (const h of T.houses) {
    if (Math.hypot(h.x - cx, h.y - (t.y + 70)) < 110) continue; // space around the keep
    house(ctx, st, h, rng);
  }
  if (st.trees) for (let i = 0; i < 26; i++) { const x = t.x + 30 + rng() * (t.w - 60), y = t.y + 30 + rng() * (t.h - 60); if (Math.abs(x - cx) < 20 || Math.abs(y - cy) < 20) continue; ctx.fillStyle = 'rgba(30,60,25,0.35)'; ctx.beginPath(); ctx.arc(x + 2, y + 2, 7, 0, TAU); ctx.fill(); ctx.fillStyle = rng() < 0.5 ? '#3f6a32' : '#527f3c'; ctx.beginPath(); ctx.arc(x, y, 6.5, 0, TAU); ctx.fill(); }
  keep(ctx, st, cx, t.y + 66, t.level);
  walls(ctx, st, T);
}

// ---------- houses ----------
function house(ctx, st, h, rng) {
  ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(h.a);
  const w = h.w, d = h.h, [c1, c2] = st.roofCol;
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(-w / 2 + 3, -d / 2 + 3, w, d);
  switch (st.roof) {
    case 'joglo': { // square pyramid roof with a raised centre (tumpang)
      const s = Math.min(w, d) * 0.9;
      ctx.fillStyle = c1; ctx.fillRect(-s / 2, -s / 2, s, s);
      ctx.fillStyle = c2; ctx.beginPath(); ctx.moveTo(-s / 2, -s / 2); ctx.lineTo(0, 0); ctx.lineTo(s / 2, -s / 2); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-s / 2, s / 2); ctx.lineTo(0, 0); ctx.lineTo(-s / 2, -s / 2); ctx.closePath(); ctx.globalAlpha = 0.6; ctx.fill(); ctx.globalAlpha = 1;
      ctx.fillStyle = '#9a6442'; ctx.fillRect(-s * 0.18, -s * 0.18, s * 0.36, s * 0.36);
      break;
    }
    case 'tiered': { // long gables stacked in tiers, gilded ridge ends
      ctx.fillStyle = c1; ctx.fillRect(-w / 2, -d / 2, w, d);
      ctx.fillStyle = c2; ctx.fillRect(-w / 2 + 3, -d / 2 + 3, w - 6, d - 6);
      ctx.fillStyle = c1; ctx.fillRect(-w / 2 + 7, -d / 2 + 6, w - 14, d - 12);
      ctx.strokeStyle = '#e2b64e'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-w / 2 + 2, 0); ctx.lineTo(w / 2 - 2, 0); ctx.stroke();
      ctx.fillStyle = '#e2b64e'; for (const sx of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sx * w / 2, -2); ctx.lineTo(sx * (w / 2 + 4), -4); ctx.lineTo(sx * w / 2, 2); ctx.fill(); }
      break;
    }
    case 'curved': { // grey tiles, dark ridge, upturned eaves
      ctx.fillStyle = c2; ctx.fillRect(-w / 2 - 2, -d / 2 - 2, w + 4, d + 4);
      ctx.fillStyle = c1; ctx.fillRect(-w / 2, -d / 2, w, d);
      ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 0.7; for (let x = -w / 2 + 3; x < w / 2; x += 3) { ctx.beginPath(); ctx.moveTo(x, -d / 2); ctx.lineTo(x, d / 2); ctx.stroke(); }
      ctx.strokeStyle = '#26282c'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.lineTo(w / 2, 0); ctx.stroke();
      ctx.fillStyle = c2; for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { ctx.beginPath(); ctx.moveTo(sx * (w / 2 + 2), sy * (d / 2 + 2)); ctx.lineTo(sx * (w / 2 + 6), sy * (d / 2 + 5)); ctx.lineTo(sx * (w / 2 - 3), sy * (d / 2 + 2)); ctx.fill(); }
      break;
    }
    case 'hip': { // Japanese hip-and-gable, dark tiles and a white plaster wall line
      ctx.fillStyle = '#e9e4d6'; ctx.fillRect(-w / 2 - 1.5, -d / 2 - 1.5, w + 3, d + 3);
      ctx.fillStyle = c1; ctx.fillRect(-w / 2, -d / 2, w, d);
      ctx.fillStyle = c2; ctx.beginPath(); ctx.moveTo(-w / 2, -d / 2); ctx.lineTo(-w / 2 + d / 2, 0); ctx.lineTo(-w / 2, d / 2); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(w / 2, -d / 2); ctx.lineTo(w / 2 - d / 2, 0); ctx.lineTo(w / 2, d / 2); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#14100e'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(-w / 2 + d / 2, 0); ctx.lineTo(w / 2 - d / 2, 0); ctx.stroke();
      break;
    }
    case 'flat': { // flat roofs, a courtyard and a parapet
      ctx.fillStyle = c2; ctx.fillRect(-w / 2, -d / 2, w, d);
      ctx.fillStyle = c1; ctx.fillRect(-w / 2 + 2, -d / 2 + 2, w - 4, d - 4);
      if (w > 30) { ctx.fillStyle = 'rgba(90,70,40,0.45)'; ctx.fillRect(-w / 6, -d / 6, w / 3, d / 3); }
      if (rng() < 0.25) { ctx.fillStyle = st.wall[1] === '#c4a473' ? '#3a8b93' : '#e8e0cc'; ctx.beginPath(); ctx.arc(w / 4, 0, Math.min(w, d) / 4, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.arc(w / 4 - 2, -2, Math.min(w, d) / 10, 0, TAU); ctx.fill(); }
      break;
    }
    case 'ger': { // round felt tent with its smoke ring
      const r = Math.min(w, d) / 2;
      ctx.fillStyle = c2; ctx.beginPath(); ctx.arc(0, 0, r + 1.5, 0, TAU); ctx.fill();
      ctx.fillStyle = c1; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(120,90,50,0.55)'; ctx.lineWidth = 0.8; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.3, Math.sin(a) * r * 0.3); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); ctx.stroke(); }
      ctx.fillStyle = '#7a5a36'; ctx.beginPath(); ctx.arc(0, 0, r * 0.28, 0, TAU); ctx.fill();
      ctx.fillStyle = '#a3342a'; ctx.fillRect(r - 2, -2, 3, 4);
      break;
    }
  }
  ctx.restore();
}

// ---------- the central landmark ----------
function keep(ctx, st, x, y, level) {
  ctx.save(); ctx.translate(x, y);
  const s = 1 + 0.12 * level;
  ctx.scale(s, s);
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(-58, -32, 124, 74);
  switch (st.keep) {
    case 'pendopo': { // walled kraton with a great pendopo pavilion
      ctx.fillStyle = '#9a4a32'; ctx.fillRect(-62, -36, 124, 74); ctx.fillStyle = '#c9a77a'; ctx.fillRect(-56, -30, 112, 62);
      tieredSquare(ctx, 0, 0, 44, ['#6a3a22', '#7e4a2c', '#9a6442'], 3);
      ctx.fillStyle = '#e2b64e'; ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, TAU); ctx.fill();
      break;
    }
    case 'masjid': { // mosque with a tiered roof crowned by a dome and a minaret
      ctx.fillStyle = '#d8ccb0'; ctx.fillRect(-60, -34, 120, 70);
      tieredSquare(ctx, -8, 0, 46, ['#3e5a3a', '#4e6e46', '#5e824e'], 3);
      dome(ctx, -8, 0, 8, '#e8e2d0', '#b8ae96');
      ctx.fillStyle = '#efe8d6'; ctx.beginPath(); ctx.arc(42, -20, 7, 0, TAU); ctx.fill(); ctx.fillStyle = '#3e5a3a'; ctx.beginPath(); ctx.arc(42, -20, 3.5, 0, TAU); ctx.fill();
      break;
    }
    case 'chedi': { // wat with a bell-shaped chedi and a tiered ordination hall
      ctx.fillStyle = '#e8e0cc'; ctx.fillRect(-60, -34, 120, 70);
      tiered(ctx, 22, 0, 54, 30, ['#a3342a', '#2e6b3a', '#a3342a']);
      for (const [r, c] of [[24, '#e9e3d2'], [18, '#d8d0bb'], [12, '#e9e3d2'], [6, '#e2b64e'], [2.5, '#fff1c0']]) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(-26, 0, r, 0, TAU); ctx.fill(); }
      break;
    }
    case 'kalan': { // brick temple towers (Cham / Khmer prang)
      ctx.fillStyle = '#b8936a'; ctx.fillRect(-60, -34, 120, 70);
      for (const xx of [-34, 0, 34]) for (const [r, c] of [[16, '#8a4a2a'], [12, '#a35a34'], [8, '#8a4a2a'], [4, '#c87a4a']]) { ctx.fillStyle = c; roundRect(ctx, xx - r, -r, r * 2, r * 2, r * 0.45); ctx.fill(); }
      break;
    }
    case 'palace': { // walled yamen/palace: halls around courtyards, a pagoda behind
      ctx.fillStyle = '#7a2a22'; ctx.fillRect(-62, -36, 124, 74); ctx.fillStyle = '#c9bca0'; ctx.fillRect(-56, -30, 112, 62);
      for (const [hx, hy, hw, hd] of [[0, -14, 70, 22], [0, 16, 56, 16], [-40, 4, 18, 36], [40, 4, 18, 36]]) curvedRoof(ctx, hx, hy, hw, hd, st.roofCol);
      for (const [r, c] of [[12, st.roofCol[1]], [9, st.roofCol[0]], [6, st.roofCol[1]], [3, '#e2b64e']]) { ctx.fillStyle = c; octagon(ctx, -44, -22, r); ctx.fill(); }
      break;
    }
    case 'tenshu': { // castle keep: stacked tiers of dark roofs over white walls, on a stone base
      ctx.fillStyle = '#7a7468'; ctx.fillRect(-48, -32, 96, 64); ctx.fillStyle = '#9a9488'; ctx.fillRect(-42, -26, 84, 52);
      for (const [w, d, c] of [[70, 44, '#e9e4d6'], [64, 38, '#2e2a28'], [50, 30, '#e9e4d6'], [44, 24, '#3a3634'], [30, 18, '#e9e4d6'], [24, 12, '#2e2a28']]) { ctx.fillStyle = c; ctx.fillRect(-w / 2, -d / 2, w, d); }
      ctx.strokeStyle = '#e2b64e'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(10, 0); ctx.stroke();
      ctx.fillStyle = '#e2b64e'; ctx.beginPath(); ctx.arc(-12, 0, 2.5, 0, TAU); ctx.arc(12, 0, 2.5, 0, TAU); ctx.fill(); // shachihoko
      break;
    }
    case 'temple': { // Hindu temple: stepped vimana, mandapa hall, temple tank
      ctx.fillStyle = '#c8a47a'; ctx.fillRect(-62, -36, 124, 74);
      for (const [r, c] of [[26, '#a8643a'], [21, '#c88a52'], [16, '#a8643a'], [11, '#d8a066'], [6, '#a8643a'], [2.5, '#e2b64e']]) { ctx.fillStyle = c; ctx.fillRect(-20 - r, -r, r * 2, r * 2); }
      ctx.fillStyle = '#b8763e'; ctx.fillRect(14, -16, 30, 32);
      ctx.fillStyle = '#5a88a0'; ctx.fillRect(48, -26, 12, 52);
      break;
    }
    case 'domes': { // Indo-Islamic palace: white domes and slender minarets
      ctx.fillStyle = '#d8cdb6'; ctx.fillRect(-62, -36, 124, 74);
      dome(ctx, 0, 0, 22, '#f2ede2', '#c9bfa8');
      for (const [xx, yy] of [[-40, -22], [40, -22], [-40, 22], [40, 22]]) { dome(ctx, xx, yy, 7, '#eee8da', '#c0b69e'); }
      break;
    }
    case 'iwan': { // Timurid complex: turquoise dome, iwan gate, minarets
      ctx.fillStyle = '#cdb48a'; ctx.fillRect(-62, -36, 124, 74);
      ctx.fillStyle = '#a8865a'; ctx.fillRect(-46, -26, 92, 52); ctx.fillStyle = '#d8c49a'; ctx.fillRect(-36, -18, 72, 36);
      dome(ctx, 6, 0, 18, '#3ab0b8', '#1e6e78');
      ctx.fillStyle = '#2a5e9a'; ctx.fillRect(-50, -10, 12, 20); ctx.fillStyle = '#e8d8a8'; ctx.fillRect(-46, -6, 6, 12);
      for (const [xx, yy] of [[-56, -30], [56, -30], [-56, 30], [56, 30]]) { ctx.fillStyle = '#b08a5a'; ctx.beginPath(); ctx.arc(xx, yy, 5, 0, TAU); ctx.fill(); ctx.fillStyle = '#3ab0b8'; ctx.beginPath(); ctx.arc(xx, yy, 2.6, 0, TAU); ctx.fill(); }
      break;
    }
    case 'ordu': { // the khan's great tent among the camp, a tugh standard before it
      ctx.fillStyle = 'rgba(150,130,90,0.6)'; ctx.beginPath(); ctx.arc(0, 0, 54, 0, TAU); ctx.fill();
      ctx.fillStyle = '#c9a56a'; ctx.beginPath(); ctx.arc(0, 0, 30, 0, TAU); ctx.fill();
      ctx.fillStyle = '#f2ecdc'; ctx.beginPath(); ctx.arc(0, 0, 27, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(160,40,30,0.7)'; ctx.lineWidth = 2; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 8, Math.sin(a) * 8); ctx.lineTo(Math.cos(a) * 27, Math.sin(a) * 27); ctx.stroke(); }
      ctx.fillStyle = '#e2b64e'; ctx.beginPath(); ctx.arc(0, 0, 8, 0, TAU); ctx.fill();
      ctx.fillStyle = '#2a1c12'; ctx.beginPath(); ctx.arc(0, 44, 3, 0, TAU); ctx.fill(); ctx.strokeStyle = '#2a1c12'; ctx.lineWidth = 1.4; for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; ctx.beginPath(); ctx.moveTo(0, 44); ctx.lineTo(Math.cos(a) * 7, 44 + Math.sin(a) * 7); ctx.stroke(); }
      break;
    }
  }
  ctx.restore();
}
function tieredSquare(ctx, x, y, s, cols, n) { for (let i = 0; i < n; i++) { const k = s * (1 - i * 0.28); ctx.fillStyle = cols[i % cols.length]; ctx.fillRect(x - k / 2, y - k / 2, k, k); ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - k / 2, y - k / 2); ctx.lineTo(x + k / 2, y + k / 2); ctx.moveTo(x + k / 2, y - k / 2); ctx.lineTo(x - k / 2, y + k / 2); ctx.stroke(); } }
function tiered(ctx, x, y, w, d, cols) { for (let i = 0; i < cols.length; i++) { const kw = w - i * 10, kd = d - i * 7; ctx.fillStyle = cols[i]; ctx.fillRect(x - kw / 2, y - kd / 2, kw, kd); } ctx.strokeStyle = '#e2b64e'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x - w / 2, y); ctx.lineTo(x + w / 2, y); ctx.stroke(); }
function curvedRoof(ctx, x, y, w, d, [c1, c2]) { ctx.fillStyle = c2; ctx.fillRect(x - w / 2 - 3, y - d / 2 - 3, w + 6, d + 6); ctx.fillStyle = c1; ctx.fillRect(x - w / 2, y - d / 2, w, d); ctx.strokeStyle = '#1e2024'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x - w / 2, y); ctx.lineTo(x + w / 2, y); ctx.stroke(); ctx.fillStyle = '#e2b64e'; ctx.beginPath(); ctx.arc(x - w / 2, y, 2, 0, TAU); ctx.arc(x + w / 2, y, 2, 0, TAU); ctx.fill(); }
function dome(ctx, x, y, r, c1, c2) { const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r); g.addColorStop(0, c1); g.addColorStop(1, c2); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.fillStyle = '#e2b64e'; ctx.beginPath(); ctx.arc(x, y, Math.max(1.5, r * 0.12), 0, TAU); ctx.fill(); }
function octagon(ctx, x, y, r) { ctx.beginPath(); for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU; i ? ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r) : ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } ctx.closePath(); }
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

// ---------- walls, towers and gates ----------
function walls(ctx, st, T) {
  const t = T.town; const lvl = t.level;
  const wallW = 8 + lvl * 4;
  const [dark, light] = st.wall;
  ctx.lineCap = 'square';
  for (const w of T.wallSegs) {
    if (st.tower === 'wood') { // palisade of stakes
      ctx.strokeStyle = dark; ctx.lineWidth = wallW; line(ctx, w);
      const len = Math.hypot(w[2] - w[0], w[3] - w[1]), n = Math.floor(len / 6);
      ctx.fillStyle = light; for (let i = 0; i <= n; i++) { const k = i / Math.max(1, n); ctx.beginPath(); ctx.arc(w[0] + (w[2] - w[0]) * k, w[1] + (w[3] - w[1]) * k, wallW * 0.35, 0, TAU); ctx.fill(); }
      continue;
    }
    ctx.strokeStyle = dark; ctx.lineWidth = wallW + 4; line(ctx, w);
    ctx.strokeStyle = light; ctx.lineWidth = wallW; line(ctx, w);
    if (st.tower === 'yagura') { ctx.strokeStyle = '#7a7468'; ctx.lineWidth = wallW * 0.45; line(ctx, w, wallW * 0.25); } // stone base under white plaster
    // crenellations / walkway marks
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 2; ctx.setLineDash([4, 5]); line(ctx, w); ctx.setLineDash([]);
    if (st.tower === 'brick') { ctx.strokeStyle = 'rgba(255,220,180,0.25)'; ctx.lineWidth = 1; ctx.setLineDash([2, 3]); line(ctx, w, -wallW * 0.25); ctx.setLineDash([]); }
  }
  // towers at corners and beside the gates
  const tw = [[t.x, t.y], [t.x + t.w, t.y], [t.x, t.y + t.h], [t.x + t.w, t.y + t.h]];
  if (lvl >= 2) for (const g of T.gates) { const off = g.w / 2 + 12; if (g.side === 'S') tw.push([g.x - off, g.y], [g.x + off, g.y]); else tw.push([g.x, g.y - off], [g.x, g.y + off]); }
  const ts = 12 + lvl * 2;
  for (const [x, y] of tw) tower(ctx, st, x, y, ts);
  for (const g of T.gates) gate(ctx, st, g, wallW);
}
const line = (ctx, w, off = 0) => { const dx = w[2] - w[0], dy = w[3] - w[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L * off, ny = dx / L * off; ctx.beginPath(); ctx.moveTo(w[0] + nx, w[1] + ny); ctx.lineTo(w[2] + nx, w[3] + ny); ctx.stroke(); };
function tower(ctx, st, x, y, s) {
  const [dark, light] = st.wall;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  switch (st.tower) {
    case 'round': ctx.beginPath(); ctx.arc(x + 3, y + 3, s, 0, TAU); ctx.fill(); ctx.fillStyle = dark; ctx.beginPath(); ctx.arc(x, y, s, 0, TAU); ctx.fill(); ctx.fillStyle = light; ctx.beginPath(); ctx.arc(x, y, s - 4, 0, TAU); ctx.fill(); break;
    case 'yagura': ctx.fillRect(x - s + 3, y - s + 3, s * 2, s * 2); ctx.fillStyle = '#7a7468'; ctx.fillRect(x - s, y - s, s * 2, s * 2); ctx.fillStyle = '#2e2a28'; ctx.fillRect(x - s + 3, y - s + 3, s * 2 - 6, s * 2 - 6); ctx.fillStyle = '#e9e4d6'; ctx.fillRect(x - s * 0.4, y - s * 0.4, s * 0.8, s * 0.8); break;
    case 'bastion': ctx.fillRect(x - s + 3, y - s + 3, s * 2, s * 2); ctx.fillStyle = dark; ctx.fillRect(x - s, y - s, s * 2, s * 2); ctx.fillStyle = light; ctx.fillRect(x - s + 3, y - s + 3, s * 2 - 6, s * 2 - 6); curvedRoof(ctx, x, y, s * 1.3, s * 1.1, st.roofCol); break;
    case 'wood': ctx.fillRect(x - s + 3, y - s + 3, s * 2, s * 2); ctx.fillStyle = '#5a4026'; ctx.fillRect(x - s, y - s, s * 2, s * 2); ctx.strokeStyle = '#8a6a40'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x - s, y - s); ctx.lineTo(x + s, y + s); ctx.moveTo(x + s, y - s); ctx.lineTo(x - s, y + s); ctx.stroke(); break;
    default: ctx.fillRect(x - s + 3, y - s + 3, s * 2, s * 2); ctx.fillStyle = dark; ctx.fillRect(x - s, y - s, s * 2, s * 2); ctx.fillStyle = light; ctx.fillRect(x - s + 3, y - s + 3, s * 2 - 6, s * 2 - 6);
      if (st.tower === 'brick') { ctx.fillStyle = st.roofCol[0]; ctx.fillRect(x - s * 0.5, y - s * 0.5, s, s); }
  }
}
function gate(ctx, st, g, wallW) {
  const horiz = g.side === 'S' || g.side === 'N';
  ctx.save(); ctx.translate(g.x, g.y); if (!horiz) ctx.rotate(Math.PI / 2);
  const hw = g.w / 2, d = wallW + 10;
  switch (st.gate) {
    case 'bentar': // split gate: two stepped brick halves with an open passage
      for (const sx of [-1, 1]) { for (let i = 0; i < 3; i++) { const w = 18 - i * 5, dd = d - i * 4; ctx.fillStyle = i % 2 ? '#b0573a' : '#7c3a26'; ctx.fillRect(sx * (hw + 9) - w / 2, -dd / 2, w, dd); } }
      break;
    case 'gatehouse': curvedRoof(ctx, 0, 0, g.w + 24, d + 8, st.roofCol); ctx.fillStyle = '#7a2a22'; ctx.fillRect(-hw + 6, d / 2 + 2, g.w - 12, 4); break;
    case 'roofed': ctx.fillStyle = st.roofCol[0]; ctx.fillRect(-hw - 6, -d / 2 - 2, g.w + 12, d + 4); ctx.fillStyle = st.roofCol[1]; ctx.fillRect(-hw, -d / 2 + 2, g.w, d - 4); ctx.strokeStyle = '#e2b64e'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-hw - 6, 0); ctx.lineTo(hw + 6, 0); ctx.stroke(); break;
    case 'torii': ctx.fillStyle = '#b3352a'; ctx.fillRect(-hw - 10, d / 2 + 10, g.w + 20, 4); ctx.fillRect(-hw - 4, d / 2 + 6, 4, 12); ctx.fillRect(hw, d / 2 + 6, 4, 12); curvedRoof(ctx, 0, 0, g.w + 16, d + 4, st.roofCol); break;
    case 'gopuram': for (const [w, dd, c] of [[g.w + 30, d + 16, '#a8643a'], [g.w + 16, d + 8, '#c88a52'], [g.w, d, '#d8a066']]) { ctx.fillStyle = c; ctx.fillRect(-w / 2, -dd / 2, w, dd); } ctx.fillStyle = '#e2b64e'; ctx.fillRect(-g.w / 2 + 4, -2, g.w - 8, 4); break;
    case 'arch': for (const sx of [-1, 1]) { ctx.fillStyle = st.wall[0]; ctx.beginPath(); ctx.arc(sx * (hw + 10), 0, 14, 0, TAU); ctx.fill(); ctx.fillStyle = st.keep === 'iwan' ? '#3ab0b8' : st.wall[1]; ctx.beginPath(); ctx.arc(sx * (hw + 10), 0, 9, 0, TAU); ctx.fill(); } break;
    case 'wood': ctx.fillStyle = '#4e3820'; ctx.fillRect(-hw - 10, -d / 2, 10, d); ctx.fillRect(hw, -d / 2, 10, d); break;
  }
  ctx.restore();
}
