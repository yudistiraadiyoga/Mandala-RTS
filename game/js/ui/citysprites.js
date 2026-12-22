// Cities on the campaign map: small front-view silhouettes in the owner's architecture,
// growing with the city level (1–5) and walled by its wall level (0–3). Drawn once per look and cached.
const SC = 3;          // canvas pixels per sprite unit
const W = 80, H = 64;  // sprite units; the ground line is at GY
const GY = 58;
const cache = new Map();

export function cityStyle(culture, religion) {
  const islam = religion === 'islam';
  switch (culture) {
    case 'nusantara': return islam ? 'masjid' : 'jawa';
    case 'tenggara': return religion === 'hindubuddha' ? 'kalan' : 'wat';
    case 'tiongkok': return 'cina';
    case 'korea': return 'korea';
    case 'jepang': return 'tenshu';
    case 'india': return islam ? 'dome' : 'gopuram';
    case 'persia': return 'persia';
    case 'stepa': return 'ger';
    default: return 'jawa';
  }
}

// Returns { c, w, h } in sprite units; draw it with its ground line on the city's map point.
export function citySprite(style, level, walls, capital, color) {
  const k = `${style}|${level}|${walls}|${capital ? 1 : 0}|${color}`;
  let s = cache.get(k);
  if (s) return s;
  const c = document.createElement('canvas'); c.width = W * SC; c.height = H * SC;
  const g = c.getContext('2d'); g.scale(SC, SC); g.lineJoin = 'round'; g.lineCap = 'round';
  draw(g, style, level, walls, capital, color);
  s = { c, w: W, h: H, gy: GY };
  cache.set(k, s);
  return s;
}

const P = {
  jawa: { wall: ['#7c3a26', '#b0573a'], roof: ['#5e3522', '#7b4a32'], body: '#c98a5e' },
  masjid: { wall: ['#7c3a26', '#b0573a'], roof: ['#2f4a2e', '#46663f'], body: '#e6dcc4' },
  wat: { wall: ['#6e4a32', '#a57650'], roof: ['#a3342a', '#2e6b3a'], body: '#efe6d2' },
  kalan: { wall: ['#6e4a32', '#a57650'], roof: ['#8a4a2a', '#a35a34'], body: '#b8693c' },
  cina: { wall: ['#4f4c46', '#8d8a80'], roof: ['#3e4248', '#5a5e66'], body: '#b0362c' },
  korea: { wall: ['#55534d', '#9a978c'], roof: ['#2a2e36', '#3e4450'], body: '#9a3a2e' },
  tenshu: { wall: ['#6e685c', '#9a9488'], roof: ['#24201e', '#3a3634'], body: '#efebe0' },
  gopuram: { wall: ['#7e5232', '#b07a4a'], roof: ['#a8643a', '#d8a066'], body: '#c88a52' },
  dome: { wall: ['#7e5232', '#b07a4a'], roof: ['#d8d0bc', '#f2ede2'], body: '#e6dcc8' },
  persia: { wall: ['#8c7450', '#c4a473'], roof: ['#1e6e78', '#3ab0b8'], body: '#d8c49a' },
  ger: { wall: ['#4e3820', '#7a5a36'], roof: ['#cfc5b0', '#f2ecdc'], body: '#f2ecdc' },
};

function draw(g, style, level, walls, capital, color) {
  const p = P[style];
  const L = Math.max(1, Math.min(5, level));
  // ground shadow
  g.fillStyle = 'rgba(14,20,38,0.35)'; g.beginPath(); g.ellipse(W / 2, GY + 1.5, 10 + L * 5 + walls * 2, 3.2, 0, 0, Math.PI * 2); g.fill();
  // houses behind the landmark: more and wider with the city level
  const n = 1 + L;
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? 1 : -1, dist = 8 + Math.floor(i / 2) * 7.5 + (L > 3 ? 2 : 0);
    house(g, style, p, W / 2 + side * dist, GY - (walls ? 3 : 0), 5.5 + (i % 3), 5 + (i % 2) * 1.5);
  }
  landmark(g, style, p, W / 2, GY - (walls ? 3 : 0), 0.75 + L * 0.13, capital);
  if (walls) wall(g, style, p, walls, L);
  // owner's pennant on the highest point
  const top = GY - 26 - L * 3.5 - (walls ? 3 : 0);
  g.strokeStyle = '#1a140c'; g.lineWidth = 0.7; g.beginPath(); g.moveTo(W / 2, top + 6); g.lineTo(W / 2, top - 6); g.stroke();
  g.fillStyle = color; g.beginPath(); g.moveTo(W / 2, top - 6); g.lineTo(W / 2 + (capital ? 9 : 6), top - 4.2); g.lineTo(W / 2, top - 2.2); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(14,20,38,0.8)'; g.lineWidth = 0.5; g.stroke();
  if (capital) { g.fillStyle = '#f1d595'; g.beginPath(); g.arc(W / 2, top - 7, 1.4, 0, Math.PI * 2); g.fill(); }
}

function outline(g) { g.strokeStyle = 'rgba(14,20,38,0.85)'; g.lineWidth = 0.9; g.stroke(); }

function house(g, style, p, x, gy, w, h) {
  g.beginPath(); g.rect(x - w / 2, gy - h, w, h); g.fillStyle = style === 'ger' ? '#e8e0cc' : shade(p.body, -0.08); g.fill(); outline(g);
  g.beginPath();
  switch (style) {
    case 'jawa': case 'masjid': case 'wat': case 'kalan': g.moveTo(x - w / 2 - 1.5, gy - h); g.lineTo(x, gy - h - 4.5); g.lineTo(x + w / 2 + 1.5, gy - h); break;
    case 'cina': case 'korea': g.moveTo(x - w / 2 - 2.5, gy - h - 1); g.quadraticCurveTo(x, gy - h - 2, x - w / 2 + 1, gy - h - 4); g.lineTo(x + w / 2 - 1, gy - h - 4); g.quadraticCurveTo(x, gy - h - 2, x + w / 2 + 2.5, gy - h - 1); break;
    case 'tenshu': g.moveTo(x - w / 2 - 1.5, gy - h); g.lineTo(x - w / 4, gy - h - 3.5); g.lineTo(x + w / 4, gy - h - 3.5); g.lineTo(x + w / 2 + 1.5, gy - h); break;
    case 'ger': g.moveTo(x - w / 2, gy - h); g.quadraticCurveTo(x, gy - h - 5, x + w / 2, gy - h); break;
    default: g.rect(x - w / 2 - 0.5, gy - h - 1.2, w + 1, 1.2); // flat roof with parapet
  }
  g.closePath(); g.fillStyle = p.roof[0]; g.fill(); outline(g);
}

function landmark(g, style, p, x, gy, s, capital) {
  g.save(); g.translate(x, gy); g.scale(s, s);
  const O = () => outline(g);
  const R = (x0, y0, w, h, c) => { g.beginPath(); g.rect(x0, y0, w, h); g.fillStyle = c; g.fill(); O(); };
  switch (style) {
    case 'jawa': { // meru: tiered roofs on a brick base, beside a candi
      R(-9, -6, 18, 6, '#a4553a');
      for (let i = 0; i < 4 + (capital ? 1 : 0); i++) { const w = 22 - i * 4, y = -8 - i * 5; g.beginPath(); g.moveTo(-w / 2, y + 2); g.lineTo(-w / 2 + 3, y - 2); g.lineTo(w / 2 - 3, y - 2); g.lineTo(w / 2, y + 2); g.closePath(); g.fillStyle = i % 2 ? p.roof[1] : p.roof[0]; g.fill(); O(); }
      g.fillStyle = '#e2b64e'; g.beginPath(); g.arc(0, -10 - (4 + (capital ? 1 : 0)) * 5, 1.2, 0, 7); g.fill();
      break;
    }
    case 'masjid': { // tiered mosque roof with a dome finial and a minaret
      R(-10, -7, 20, 7, p.body);
      for (let i = 0; i < 3; i++) { const w = 24 - i * 6, y = -9 - i * 5; g.beginPath(); g.moveTo(-w / 2, y + 2); g.lineTo(-w / 2 + 3, y - 2); g.lineTo(w / 2 - 3, y - 2); g.lineTo(w / 2, y + 2); g.closePath(); g.fillStyle = i % 2 ? p.roof[1] : p.roof[0]; g.fill(); O(); }
      dome(g, 0, -24, 4, '#e8e2d0');
      R(13, -22, 3.5, 22, '#efe8d6'); dome(g, 14.75, -22, 2.2, p.roof[1]);
      break;
    }
    case 'wat': { // bell-shaped chedi with a spire and a swept-roof hall
      g.beginPath(); g.moveTo(-8, 0); g.quadraticCurveTo(-8, -12, -2, -16); g.lineTo(-1, -26); g.lineTo(1, -26); g.lineTo(2, -16); g.quadraticCurveTo(8, -12, 8, 0); g.closePath(); g.fillStyle = '#f2ecdc'; g.fill(); O();
      g.fillStyle = '#e2b64e'; g.beginPath(); g.moveTo(-1, -26); g.lineTo(0, -33); g.lineTo(1, -26); g.fill();
      R(9, -6, 11, 6, p.body); g.beginPath(); g.moveTo(8, -6); g.lineTo(14.5, -14); g.lineTo(21, -6); g.closePath(); g.fillStyle = p.roof[0]; g.fill(); O();
      g.strokeStyle = '#e2b64e'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(14.5, -14); g.lineTo(14.5, -17); g.stroke();
      break;
    }
    case 'kalan': { // three brick tower-temples
      for (const [xx, hh] of [[-9, 18], [0, 26], [9, 18]]) { g.beginPath(); g.moveTo(xx - 4, 0); g.lineTo(xx - 4, -hh * 0.55); g.lineTo(xx - 2.5, -hh * 0.75); g.lineTo(xx - 1, -hh); g.lineTo(xx + 1, -hh); g.lineTo(xx + 2.5, -hh * 0.75); g.lineTo(xx + 4, -hh * 0.55); g.lineTo(xx + 4, 0); g.closePath(); g.fillStyle = p.body; g.fill(); O(); }
      break;
    }
    case 'cina': case 'korea': { // gate tower with two curved roofs, pagoda behind
      if (style === 'cina') for (let i = 0; i < 5; i++) { const w = 9 - i * 1.3, y = -14 - i * 4.5; g.beginPath(); g.rect(-15 - w / 2 + 1, y, w - 2, 3); g.fillStyle = p.body; g.fill(); O(); eave(g, -15, y, w, p.roof[0]); }
      R(-11, -9, 22, 9, p.body); eave(g, 0, -9, 28, p.roof[0]);
      R(-7, -17, 14, 6, p.body); eave(g, 0, -17, 20, p.roof[1]);
      g.fillStyle = '#e2b64e'; g.beginPath(); g.arc(-9, -19.5, 0.9, 0, 7); g.arc(9, -19.5, 0.9, 0, 7); g.fill();
      if (style === 'korea') { g.fillStyle = '#c9c3b2'; R(13, -10, 4, 10, '#b8b2a2'); eave(g, 15, -10, 7, p.roof[0]); eave(g, 15, -14, 6, p.roof[0]); }
      break;
    }
    case 'tenshu': { // castle keep: white tiers under dark roofs on a sloped stone base
      g.beginPath(); g.moveTo(-14, 0); g.lineTo(-11, -7); g.lineTo(11, -7); g.lineTo(14, 0); g.closePath(); g.fillStyle = p.wall[1]; g.fill(); O();
      for (let i = 0; i < 4; i++) { const w = 20 - i * 4, y = -7 - (i + 1) * 5.5; R(-w / 2, y, w, 5.5, p.body); g.beginPath(); g.moveTo(-w / 2 - 2.5, y + 1); g.lineTo(-w / 2 + 2, y - 1.6); g.lineTo(w / 2 - 2, y - 1.6); g.lineTo(w / 2 + 2.5, y + 1); g.closePath(); g.fillStyle = p.roof[0]; g.fill(); O(); }
      g.fillStyle = '#e2b64e'; g.beginPath(); g.arc(-3, -30.5, 0.9, 0, 7); g.arc(3, -30.5, 0.9, 0, 7); g.fill();
      g.strokeStyle = '#b3352a'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(17, 0); g.lineTo(17, -8); g.moveTo(23, 0); g.lineTo(23, -8); g.moveTo(15.5, -8); g.lineTo(24.5, -8); g.moveTo(16, -6.3); g.lineTo(24, -6.3); g.stroke();
      break;
    }
    case 'gopuram': { // stepped gateway tower, richly coloured
      for (let i = 0; i < 6; i++) { const w = 20 - i * 2.8, y = -i * 5.2; R(-w / 2, y - 5.2, w, 5.2, i % 2 ? p.roof[1] : p.body); }
      g.beginPath(); g.ellipse(0, -33, 3.5, 2, 0, 0, 7); g.fillStyle = '#e2b64e'; g.fill(); O();
      R(-3, -6, 6, 6, '#5a3a22');
      break;
    }
    case 'dome': { // white onion dome with minarets
      R(-11, -9, 22, 9, p.body);
      onion(g, 0, -9, 8, '#f2ede2');
      for (const xx of [-14, 14]) { R(xx - 1.8, -22, 3.6, 22, '#efe8d6'); onion(g, xx, -22, 2.3, '#f2ede2'); }
      break;
    }
    case 'persia': { // turquoise dome on a drum, iwan portal, minarets
      R(-12, -10, 24, 10, p.body);
      R(-5, -14, 10, 4, '#c4a473');
      onion(g, 0, -14, 8, '#3ab0b8');
      g.beginPath(); g.rect(-15, -16, 7, 16); g.fillStyle = '#2a5e9a'; g.fill(); O();
      g.beginPath(); g.moveTo(-13.5, 0); g.lineTo(-13.5, -9); g.quadraticCurveTo(-11.5, -13, -9.5, -9); g.lineTo(-9.5, 0); g.fillStyle = '#e8d8a8'; g.fill();
      for (const xx of [14, 19]) { R(xx - 1.6, -24, 3.2, 24, '#b08a5a'); g.fillStyle = '#3ab0b8'; g.fillRect(xx - 1.6, -17, 3.2, 1.6); }
      break;
    }
    case 'ger': { // the khan's great tent with a horse-tail standard
      g.beginPath(); g.moveTo(-13, 0); g.lineTo(-13, -8); g.quadraticCurveTo(0, -20, 13, -8); g.lineTo(13, 0); g.closePath(); g.fillStyle = '#f2ecdc'; g.fill(); O();
      g.strokeStyle = '#a3342a'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(-13, -5); g.quadraticCurveTo(0, -9, 13, -5); g.stroke();
      R(-2.5, -6, 5, 6, '#a3342a');
      g.strokeStyle = '#2a1c12'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(17, 0); g.lineTo(17, -24); g.stroke();
      g.fillStyle = '#e2b64e'; g.beginPath(); g.arc(17, -24.5, 1.5, 0, 7); g.fill();
      g.strokeStyle = '#3a2a1a'; g.lineWidth = 1.1; for (const dx of [-1.6, 0, 1.6]) { g.beginPath(); g.moveTo(17, -22.5); g.quadraticCurveTo(17 + dx, -18, 17 + dx * 1.6, -14); g.stroke(); }
      break;
    }
  }
  g.restore();
}
function eave(g, x, y, w, c) { g.beginPath(); g.moveTo(x - w / 2 - 2, y + 0.6); g.quadraticCurveTo(x - w / 2, y - 0.2, x - w / 2 + 2, y - 2.6); g.lineTo(x + w / 2 - 2, y - 2.6); g.quadraticCurveTo(x + w / 2, y - 0.2, x + w / 2 + 2, y + 0.6); g.closePath(); g.fillStyle = c; g.fill(); outline(g); }
function dome(g, x, y, r, c) { g.beginPath(); g.arc(x, y, r, Math.PI, 0); g.closePath(); g.fillStyle = c; g.fill(); outline(g); g.fillStyle = '#e2b64e'; g.beginPath(); g.arc(x, y - r - 0.6, 0.7, 0, 7); g.fill(); }
function onion(g, x, y, r, c) {
  g.beginPath(); g.moveTo(x - r, y); g.bezierCurveTo(x - r * 1.25, y - r * 0.9, x - r * 0.3, y - r * 1.3, x, y - r * 1.85); g.bezierCurveTo(x + r * 0.3, y - r * 1.3, x + r * 1.25, y - r * 0.9, x + r, y); g.closePath();
  g.fillStyle = c; g.fill(); outline(g);
  g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(x - r * 0.35, y - r * 0.8, r * 0.22, r * 0.45, 0.3, 0, 7); g.fill();
  g.fillStyle = '#e2b64e'; g.beginPath(); g.arc(x, y - r * 1.9, Math.max(0.6, r * 0.12), 0, 7); g.fill();
}

// The front wall with its towers and gate, in the tradition's materials.
function wall(g, style, p, walls, L) {
  const half = 12 + L * 5 + walls * 1.5, h = 3 + walls * 1.6, y = GY;
  const [dark, light] = p.wall;
  g.beginPath();
  if (style === 'ger') { // palisade of stakes
    for (let x = -half; x <= half; x += 2.2) { g.moveTo(W / 2 + x - 0.8, y); g.lineTo(W / 2 + x - 0.8, y - h - 1.5); g.lineTo(W / 2 + x, y - h - 2.6); g.lineTo(W / 2 + x + 0.8, y - h - 1.5); g.lineTo(W / 2 + x + 0.8, y); }
    g.fillStyle = light; g.fill(); outline(g); return;
  }
  if (style === 'tenshu') { // sloped stone base, white plaster, dark tile cap
    g.moveTo(W / 2 - half - 2, y); g.lineTo(W / 2 - half, y - h); g.lineTo(W / 2 + half, y - h); g.lineTo(W / 2 + half + 2, y); g.closePath(); g.fillStyle = light; g.fill(); outline(g);
    g.beginPath(); g.rect(W / 2 - half, y - h - 2, half * 2, 2); g.fillStyle = '#efebe0'; g.fill(); outline(g);
    g.beginPath(); g.rect(W / 2 - half - 0.6, y - h - 3, half * 2 + 1.2, 1.1); g.fillStyle = '#24201e'; g.fill();
  } else {
    g.rect(W / 2 - half, y - h, half * 2, h); g.fillStyle = light; g.fill(); outline(g);
    // crenellations: merlons for most, rounded for Persian and Indian
    g.fillStyle = light;
    for (let x = -half; x < half - 1; x += 2.6) {
      g.beginPath();
      if (style === 'persia' || style === 'dome' || style === 'gopuram') g.arc(W / 2 + x + 1, y - h, 0.95, Math.PI, 0); else g.rect(W / 2 + x + 0.2, y - h - 1.4, 1.6, 1.4);
      g.fill(); outline(g);
    }
    if (style === 'jawa' || style === 'masjid' || style === 'kalan' || style === 'wat') { g.strokeStyle = 'rgba(60,20,10,0.35)'; g.lineWidth = 0.4; for (let yy = y - h + 1.2; yy < y; yy += 1.3) { g.beginPath(); g.moveTo(W / 2 - half, yy); g.lineTo(W / 2 + half, yy); g.stroke(); } } // brick courses
  }
  // towers at both ends
  for (const sx of [-1, 1]) {
    const tx = W / 2 + sx * half, th = h + 2.5 + walls;
    g.beginPath();
    if (style === 'persia' || style === 'dome' || style === 'gopuram') { g.moveTo(tx - 2.6, y); g.lineTo(tx - 2.6, y - th); g.arc(tx, y - th, 2.6, Math.PI, 0); g.lineTo(tx + 2.6, y); }
    else g.rect(tx - 2.6, y - th, 5.2, th);
    g.fillStyle = dark; g.fill(); outline(g);
    if (style === 'cina' || style === 'korea') eave(g, tx, y - th, 6, p.roof[0]);
  }
  // gate
  if (style === 'jawa' || style === 'masjid') { // candi bentar: a split gate
    for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(W / 2 + sx * 1.2, y); g.lineTo(W / 2 + sx * 1.2, y - h - 6); g.lineTo(W / 2 + sx * 3, y - h - 4); g.lineTo(W / 2 + sx * 4.5, y - h - 1); g.lineTo(W / 2 + sx * 5.5, y); g.closePath(); g.fillStyle = dark; g.fill(); outline(g); }
  } else {
    g.beginPath(); g.moveTo(W / 2 - 2.2, y); g.lineTo(W / 2 - 2.2, y - h * 0.65); g.quadraticCurveTo(W / 2, y - h * 1.05, W / 2 + 2.2, y - h * 0.65); g.lineTo(W / 2 + 2.2, y); g.fillStyle = '#2a1c12'; g.fill();
    if (style === 'cina' || style === 'korea') eave(g, W / 2, y - h, 9, p.roof[0]);
  }
}

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, gg = (n >> 8) & 255, b = n & 255;
  const f = v => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k);
  return '#' + [f(r), f(gg), f(b)].map(v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('');
}
