// Soldier, mount and war-machine sprites, drawn once per look and kept in a cache.
// Every sprite faces +x (east) seen from above; the battle view rotates it with setTransform
// and draws it with drawImage, so detailed equipment costs nothing per frame.
// Cache key: culture · faction colour · class · tier · shield · commander · frame.
import { shade } from '../core/util.js';

const RES = 6; // sprite pixels per world unit
const TAU = Math.PI * 2;
const SKIN = '#c8986a';
const cache = new Map();

// Frames: 0 idle, 1–4 walk/gallop cycle, 5–6 strike (half and full lunge).
export function frameOf(sp, s) {
  if (s.lunge > 0.25) return s.lunge > 0.65 ? 6 : 5;
  if (sp > 6) return 1 + (Math.floor(((s.wp % TAU) + TAU) % TAU / TAU * 4) % 4);
  return 0;
}

// What a unit looks like, worked out once per unit.
export function lookOf(u, col) {
  const d = u.def;
  const cul = d.culture || 'nusantara';
  let shield = null;
  if (d.shield) {
    if (d.region === 'maluku') shield = 'salawaku';
    else if (cul === 'nusantara') shield = 'tameng';
    else if (cul === 'tiongkok' || cul === 'korea') shield = 'rattan';
    else if (cul === 'jepang') shield = 'tate';
    else shield = 'round';
  }
  let machine = null;
  if (d.cls === 'art' || d.cls === 'rocket') {
    machine = /cetbang/.test(d.id) ? 'cetbang' : /hwacha/.test(d.id) ? 'hwacha' : /manjanik/.test(d.id) ? 'manjanik' : d.cls === 'rocket' ? 'rocketbox' : 'cannon';
  }
  const armoredEle = d.cls === 'ele' && (/zirah/.test(d.id) || d.tier >= 3);
  return { cul, cls: d.cls, tier: d.tier || 1, shield, gen: !!u.isGen, col, mount: u.mount, machine, armoredEle, id: d.id, isle: d.region };
}

function keyOf(L, frame, res) { return `${res}|${L.lite ? 'l' : ''}|${L.cul}|${L.col}|${L.cls}|${L.tier}|${L.shield}|${L.gen ? 1 : 0}|${L.machine || ''}|${L.armoredEle ? 1 : 0}|${L.mount}|${frame}`; }

// Sprite size in world units: [width, height, originX, originY]
function boxOf(L) {
  if (L.lite && L.mount === 'foot') return [9, 9, 4.5, 4.5];
  if (L.lite && L.mount === 'horse') return [19, 11, 8.5, 5.5];
  if (L.mount === 'ele') return [52, 36, 22, 18];
  if (L.mount === 'horse') return [30, 18, 12, 9];
  if (L.mount === 'gun') return [26, 20, 11, 10];
  return [18, 14, 6, 7];
}

// res: sprite pixels per world unit — low for the mid zoom (many men on screen), high up close.
export function getSprite(L, frame, res = RES) {
  const k = keyOf(L, frame, res);
  let sp = cache.get(k);
  if (sp) return sp;
  const [w, h, ox, oy] = boxOf(L);
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * res); c.height = Math.ceil(h * res);
  const g = c.getContext('2d');
  g.scale(res, res); g.translate(ox, oy);
  g.lineCap = 'round'; g.lineJoin = 'round';
  if (L.mount === 'ele') drawElephant(g, L, frame);
  else if (L.mount === 'horse') drawRider(g, L, frame);
  else if (L.mount === 'gun') drawMachine(g, L);
  else drawFoot(g, L, frame);
  sp = { c, w, h, ox, oy };
  cache.set(k, sp);
  if (cache.size > 900) cache.delete(cache.keys().next().value);
  return sp;
}
export function clearSprites() { cache.clear(); }

// ---------- pieces ----------
const ell = (g, x, y, rx, ry, a = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, TAU); };
const circ = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); };
const METAL = '#b9bcc2', IRON = '#6e7177', GOLD = '#e2b64e', DARKGOLD = '#9c7526', WOOD = '#6a4626';

// Head and headgear, seen from above; the soldier faces +x.
function headgear(g, L, x, y) {
  const t = L.tier, gen = L.gen;
  const cul = L.cul;
  if (gen) {
    // gilded helmet with a plume, any culture
    g.fillStyle = DARKGOLD; circ(g, x, y, 1.35); g.fill();
    g.fillStyle = GOLD; circ(g, x, y, 1.1); g.fill();
    g.fillStyle = '#c0322a'; ell(g, x - 1.1, y, 1.2, 0.45); g.fill();
    g.fillStyle = '#fff1c0'; circ(g, x + 0.3, y - 0.3, 0.3); g.fill();
    if (cul === 'jepang') { g.strokeStyle = GOLD; g.lineWidth = 0.35; g.beginPath(); g.moveTo(x + 0.4, y - 0.5); g.quadraticCurveTo(x + 1.8, y - 1.2, x + 2.2, y - 0.5); g.moveTo(x + 0.4, y + 0.5); g.quadraticCurveTo(x + 1.8, y + 1.2, x + 2.2, y + 0.5); g.stroke(); }
    return;
  }
  switch (cul) {
    case 'nusantara':
      if (t >= 3) { // gold crown ring (mahkota)
        g.fillStyle = '#2b1d14'; circ(g, x, y, 1.05); g.fill();
        g.strokeStyle = GOLD; g.lineWidth = 0.35; circ(g, x, y, 0.95); g.stroke();
        g.fillStyle = GOLD; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; circ(g, x + Math.cos(a) * 0.95, y + Math.sin(a) * 0.95, 0.22); g.fill(); }
      } else { // batik head cloth (ikat / blangkon) with the knot at the back
        g.fillStyle = SKIN; circ(g, x, y, 0.95); g.fill();
        g.fillStyle = t === 1 ? '#5a3b25' : '#3d2a1c'; ell(g, x - 0.15, y, 1.0, 0.95); g.fill();
        g.strokeStyle = '#b8894a'; g.lineWidth = 0.18; ell(g, x - 0.15, y, 0.7, 0.65); g.stroke();
        g.fillStyle = '#2a1c12'; ell(g, x - 1.05, y, 0.45, 0.35); g.fill();
      }
      break;
    case 'tenggara':
      if (t >= 3) { // pointed gilded helmet
        g.fillStyle = DARKGOLD; circ(g, x, y, 1.2); g.fill(); g.fillStyle = GOLD; circ(g, x, y, 0.9); g.fill();
        g.fillStyle = '#fff3c4'; circ(g, x, y, 0.3); g.fill();
      } else { // conical straw hat (nón)
        g.fillStyle = t === 1 ? '#d8c08a' : '#c4a46a'; circ(g, x, y, 1.75); g.fill();
        g.strokeStyle = 'rgba(90,60,20,0.55)'; g.lineWidth = 0.12;
        for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 1.7, y + Math.sin(a) * 1.7); g.stroke(); }
        g.fillStyle = '#8a6a34'; circ(g, x, y, 0.28); g.fill();
      }
      break;
    case 'tiongkok':
    case 'korea': {
      // iron helmet with a red horsehair tassel
      const helm = cul === 'korea' ? '#4a4d55' : '#707680';
      g.fillStyle = shade(helm, -0.3); circ(g, x, y, 1.25); g.fill();
      g.fillStyle = helm; circ(g, x, y, 1.0); g.fill();
      if (t >= 2) { g.fillStyle = '#c0242a'; ell(g, x - 0.75, y, 0.9, 0.55); g.fill(); g.fillStyle = '#e0453a'; circ(g, x, y, 0.38); g.fill(); }
      else { g.fillStyle = '#2e2e30'; circ(g, x, y, 0.55); g.fill(); }
      if (cul === 'korea' && t >= 2) { g.strokeStyle = '#2a2a2e'; g.lineWidth = 0.25; circ(g, x, y, 1.55); g.stroke(); } // wide brim of the jeonrip
      break;
    }
    case 'jepang':
      if (t === 1) { // jingasa: flat lacquered conical hat
        g.fillStyle = '#26221e'; circ(g, x, y, 1.55); g.fill(); g.fillStyle = '#4a3d30'; circ(g, x, y, 1.15); g.fill();
        g.fillStyle = '#c9a44a'; circ(g, x, y, 0.35); g.fill();
      } else { // kabuto with a flaring neck guard and gilded horns (kuwagata)
        g.fillStyle = '#1e1a18'; ell(g, x - 0.35, y, 1.25, 1.55); g.fill();
        g.fillStyle = '#3a3330'; circ(g, x, y, 0.95); g.fill();
        g.strokeStyle = GOLD; g.lineWidth = 0.3;
        g.beginPath(); g.moveTo(x + 0.3, y - 0.45); g.quadraticCurveTo(x + 1.6, y - 1.1, x + 1.9, y - 0.4); g.moveTo(x + 0.3, y + 0.45); g.quadraticCurveTo(x + 1.6, y + 1.1, x + 1.9, y + 0.4); g.stroke();
      }
      break;
    case 'india':
      if (t >= 3) { // pointed steel helmet with mail
        g.fillStyle = IRON; circ(g, x, y, 1.25); g.fill(); g.fillStyle = METAL; circ(g, x, y, 0.85); g.fill(); g.fillStyle = '#e8ecef'; circ(g, x, y, 0.25); g.fill();
      } else { // wound turban, saffron or white
        g.fillStyle = t === 1 ? '#efe7d6' : '#e39a2c'; circ(g, x, y, 1.15); g.fill();
        g.strokeStyle = 'rgba(120,70,20,0.45)'; g.lineWidth = 0.16;
        for (let r = 0.45; r < 1.1; r += 0.3) { g.beginPath(); g.arc(x, y, r, 0.6, TAU - 0.6); g.stroke(); }
      }
      break;
    case 'persia':
      if (t >= 2) { // spiked helmet with a mail aventail
        g.fillStyle = '#5b5f66'; ell(g, x - 0.3, y, 1.35, 1.25); g.fill();
        g.fillStyle = METAL; circ(g, x, y, 0.9); g.fill(); g.fillStyle = '#f4f6f8'; circ(g, x, y, 0.22); g.fill();
        g.strokeStyle = '#2f8e98'; g.lineWidth = 0.18; circ(g, x, y, 0.88); g.stroke();
      } else { // white turban around a red cap
        g.fillStyle = '#eee8da'; circ(g, x, y, 1.15); g.fill(); g.fillStyle = '#a3342a'; circ(g, x, y, 0.5); g.fill();
      }
      break;
    case 'stepa':
      if (t >= 3) { // tall iron helmet with a plume
        g.fillStyle = IRON; circ(g, x, y, 1.2); g.fill(); g.fillStyle = METAL; circ(g, x, y, 0.75); g.fill();
        g.fillStyle = '#c0322a'; ell(g, x - 1.0, y, 0.95, 0.35); g.fill();
      } else { // fur-trimmed hat
        g.fillStyle = '#6b4a2a'; circ(g, x, y, 1.35); g.fill();
        g.fillStyle = '#8f6a3e'; for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; circ(g, x + Math.cos(a) * 1.15, y + Math.sin(a) * 1.15, 0.32); g.fill(); }
        g.fillStyle = t === 1 ? '#3b5d8a' : '#a3342a'; circ(g, x, y, 0.65); g.fill();
      }
      break;
    default:
      g.fillStyle = SKIN; circ(g, x, y, 0.95); g.fill();
  }
}

// Shields carried on the left (−y) side, facing forward.
function shield(g, L, lift) {
  const s = L.shield; if (!s) return;
  const x = 1.2 + lift * 0.4, y = -1.7;
  g.save(); g.translate(x, y);
  switch (s) {
    case 'tameng': // tall Javanese shield: dark wood with a painted centre band
      g.fillStyle = '#3a2416'; ell(g, 0, 0, 0.7, 2.3); g.fill();
      g.fillStyle = shade(L.col, -0.1); ell(g, 0.1, 0, 0.45, 1.6); g.fill();
      g.fillStyle = GOLD; circ(g, 0.15, 0, 0.3); g.fill();
      break;
    case 'salawaku': // narrow Moluccan shield inlaid with shell
      g.fillStyle = '#2a1a10'; g.fillRect(-0.4, -2.4, 0.8, 4.8);
      g.fillStyle = '#f1eee4'; for (const yy of [-1.7, -0.6, 0.6, 1.7]) { circ(g, 0, yy, 0.22); g.fill(); }
      break;
    case 'rattan': // round woven rattan shield with a painted face
      g.fillStyle = '#b08a4a'; circ(g, 0, 0, 1.6); g.fill();
      g.strokeStyle = '#7a5a2a'; g.lineWidth = 0.15; for (let r = 0.5; r < 1.6; r += 0.35) { circ(g, 0, 0, r); g.stroke(); }
      g.fillStyle = L.col; circ(g, 0.1, 0, 0.55); g.fill();
      break;
    case 'round': // round iron or hide shield with a boss
      g.fillStyle = '#4e4a44'; circ(g, 0, 0, 1.55); g.fill();
      g.fillStyle = L.cul === 'persia' ? '#3a8b93' : shade(L.col, -0.15); circ(g, 0, 0, 1.25); g.fill();
      g.fillStyle = METAL; circ(g, 0.1, 0, 0.45); g.fill();
      break;
    case 'tate':
      g.fillStyle = '#5a3e22'; g.fillRect(-0.35, -2, 0.7, 4);
      break;
  }
  g.restore();
}

// Hand weapon on the right (+y) side.
function weapon(g, L, lunge) {
  const cls = L.cls, cul = L.cul;
  const bx = 0.2, by = 1.5;
  g.lineCap = 'round';
  if (cls === 'spear') {
    const ext = lunge * 2.6, len = L.cul === 'jepang' && L.tier >= 2 ? 7 : 8;
    g.strokeStyle = '#5a3e22'; g.lineWidth = 0.45; g.beginPath(); g.moveTo(bx - 2.5 + ext, by); g.lineTo(bx + len + ext, by); g.stroke();
    g.fillStyle = '#dcdcd4';
    if (L.cul === 'jepang' && L.tier >= 2) { // naginata: curved blade
      g.beginPath(); g.moveTo(bx + len + ext, by - 0.35); g.quadraticCurveTo(bx + len + 2.6 + ext, by - 0.6, bx + len + 2.9 + ext, by + 0.1); g.lineTo(bx + len + ext, by + 0.35); g.fill();
    } else {
      g.beginPath(); g.moveTo(bx + len + 1.6 + ext, by); g.lineTo(bx + len + ext, by - 0.45); g.lineTo(bx + len + ext, by + 0.45); g.fill();
      if (cul === 'tiongkok' || cul === 'korea') { g.fillStyle = '#c0242a'; circ(g, bx + len - 0.3 + ext, by, 0.35); g.fill(); } // red tassel
    }
  } else if (cls === 'sword' || cls === 'gen') {
    const swing = lunge * 0.9;
    g.save(); g.translate(bx + 0.5, by); g.rotate(-0.35 + swing);
    g.fillStyle = '#3a2a1a'; g.fillRect(-0.6, -0.22, 0.9, 0.44);
    g.strokeStyle = '#e8e6de'; g.lineWidth = 0.38;
    g.beginPath(); g.moveTo(0.3, 0);
    if (cul === 'nusantara') { for (let i = 1; i <= 6; i++) g.lineTo(0.3 + i * 0.55, Math.sin(i * 1.7) * 0.22); } // keris: wavy blade
    else if (cul === 'jepang' || cul === 'stepa' || cul === 'persia') g.quadraticCurveTo(2, 0.15, 3.6, -0.35); // curved katana / sabre
    else if (cul === 'tiongkok' || cul === 'korea') g.quadraticCurveTo(1.8, 0.05, 3.2, -0.2); // dao
    else g.lineTo(3.3, 0); // straight blade (khanda)
    g.stroke();
    g.restore();
  } else if (cls === 'archer' || cls === 'harcher') {
    g.strokeStyle = cul === 'jepang' ? '#2a1a12' : '#6a4a22'; g.lineWidth = 0.35;
    g.beginPath(); g.arc(bx + 0.8, by - 0.3, cul === 'jepang' ? 2.4 : 1.9, -1.25, 1.25); g.stroke(); // bow (yumi is longer)
    g.strokeStyle = 'rgba(240,235,220,0.8)'; g.lineWidth = 0.12; g.beginPath(); g.moveTo(bx + 0.8 + Math.cos(-1.25) * 1.9, by - 0.3 + Math.sin(-1.25) * 1.9); g.lineTo(bx + 0.1 - lunge * 0.6, by - 0.3); g.lineTo(bx + 0.8 + Math.cos(1.25) * 1.9, by - 0.3 + Math.sin(1.25) * 1.9); g.stroke();
    g.fillStyle = '#7a4a22'; g.fillRect(-2.4, -1.4, 1.4, 0.8); // quiver on the back
  } else if (cls === 'xbow') {
    g.strokeStyle = '#4a321c'; g.lineWidth = 0.5; g.beginPath(); g.moveTo(bx - 0.5, by - 0.5); g.lineTo(bx + 3, by - 0.5); g.stroke();
    g.lineWidth = 0.35; g.beginPath(); g.arc(bx + 2.6, by - 0.5, 1.6, -1.5, 1.5); g.stroke();
  } else if (cls === 'gun') {
    g.strokeStyle = '#3e2a18'; g.lineWidth = 0.55; g.beginPath(); g.moveTo(bx - 1.2, by - 0.6); g.lineTo(bx + 1.5, by - 0.6); g.stroke();
    g.strokeStyle = '#4a4a4e'; g.lineWidth = 0.35; g.beginPath(); g.moveTo(bx + 1.5, by - 0.6); g.lineTo(bx + 5.2 + lunge * 0.3, by - 0.6); g.stroke();
    if (lunge > 0.5) { g.fillStyle = 'rgba(255,220,120,0.9)'; circ(g, bx + 5.8, by - 0.6, 0.5); g.fill(); }
  }
}

function body(g, L, wide = 1) {
  const col = L.col, dark = shade(col, -0.45);
  g.fillStyle = 'rgba(0,0,0,0.25)'; ell(g, 1.0, 1.2, 2.2 * wide, 2.9 * wide); g.fill();
  g.fillStyle = dark; ell(g, 0, 0, 1.95 * wide, 2.75 * wide); g.fill();
  g.fillStyle = col; ell(g, 0, 0, 1.45 * wide, 2.2 * wide); g.fill();
  // armour by quality: lamellar for regulars, plates for elites, gilded for commanders
  if (L.gen) {
    g.fillStyle = 'rgba(226,182,78,0.85)'; ell(g, 0.15, 0, 1.05, 1.7); g.fill();
  } else if (L.tier >= 3) {
    g.fillStyle = 'rgba(200,205,212,0.85)'; ell(g, 0.15, 0, 1.05, 1.75); g.fill();
    g.strokeStyle = 'rgba(70,72,80,0.7)'; g.lineWidth = 0.12; for (const yy of [-0.9, 0, 0.9]) { g.beginPath(); g.moveTo(-0.7, yy); g.lineTo(1.0, yy); g.stroke(); }
  } else if (L.tier === 2) {
    g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = 0.14; for (const yy of [-0.8, 0, 0.8]) { g.beginPath(); g.moveTo(-0.9, yy); g.lineTo(0.9, yy); g.stroke(); }
  }
  // culture accents: batik sash, Persian blue, Japanese sashimono flag
  if (L.cul === 'nusantara' && !L.gen) { g.strokeStyle = '#3a2418'; g.lineWidth = 0.4; g.beginPath(); g.moveTo(-1.0, -1.6); g.lineTo(1.0, 1.6); g.stroke(); }
  if (L.cul === 'persia' && L.tier >= 2) { g.strokeStyle = '#2f8e98'; g.lineWidth = 0.25; ell(g, 0, 0, 1.45, 2.2); g.stroke(); }
}
function sashimono(g, L) {
  g.fillStyle = '#1a1410'; g.fillRect(-2.7, -0.15, 2.0, 0.3);
  g.fillStyle = L.gen ? GOLD : L.col; g.fillRect(-2.9, -1.1, 0.9, 2.2);
  g.fillStyle = 'rgba(255,255,255,0.85)'; circ(g, -2.45, 0, 0.38); g.fill();
}
function cape(g, L) { // commander's cloak streaming behind
  g.fillStyle = shade(L.col, -0.25);
  g.beginPath(); g.moveTo(-0.4, -1.9); g.quadraticCurveTo(-3.4, -2.3, -4.2, 0); g.quadraticCurveTo(-3.4, 2.3, -0.4, 1.9); g.closePath(); g.fill();
  g.strokeStyle = GOLD; g.lineWidth = 0.25; g.stroke();
}

function drawFoot(g, L, frame) {
  const walk = frame >= 1 && frame <= 4, lunge = frame === 5 ? 0.5 : frame === 6 ? 1 : 0;
  // feet
  if (walk) {
    const st = Math.sin((frame - 1) / 4 * TAU) * 1.4;
    g.fillStyle = 'rgba(45,35,25,0.9)'; circ(g, st, -0.9, 0.6); g.fill(); circ(g, -st, 0.9, 0.6); g.fill();
  }
  if (L.gen) cape(g, L);
  if (L.cul === 'jepang' && L.tier >= 2) sashimono(g, L);
  body(g, L);
  shield(g, L, lunge);
  if (!L.lite) weapon(g, L, lunge);
  headgear(g, L, 0.45, 0);
}

function horse(g, L, frame) {
  const gallop = frame >= 1 && frame <= 4 ? Math.sin((frame - 1) / 4 * TAU) : 0;
  const coat = L.cul === 'stepa' ? '#7a5a36' : L.cul === 'persia' ? '#5a3c26' : L.cul === 'jepang' ? '#3e2a1c' : '#6b4a2e';
  g.fillStyle = 'rgba(0,0,0,0.25)'; ell(g, 2, 2.2, 6.2, 2.9); g.fill();
  g.strokeStyle = '#3e2a18'; g.lineWidth = 0.75;
  for (const [f, side, ph] of [[3.2, 1, 0], [3.2, -1, 0.5], [-3.2, 1, 0.25], [-3.2, -1, 0.75]]) {
    const sw = Math.sin((frame - 1) / 4 * TAU + ph * TAU) * (frame >= 1 && frame <= 4 ? 2 : 0);
    g.beginPath(); g.moveTo(f, side * 1.6); g.lineTo(f + sw, side * 3.0); g.stroke();
  }
  // tail
  g.strokeStyle = shade(coat, -0.35); g.lineWidth = 0.9; g.beginPath(); g.moveTo(-4.8, 0); g.quadraticCurveTo(-6.4, gallop * 0.8, -7.4, gallop * 1.2); g.stroke();
  // barding for heavy horse and commanders
  if (L.cls === 'hcav' || L.gen) {
    g.fillStyle = L.gen ? '#7a1f1a' : shade(L.col, -0.3); ell(g, -0.2, 0, 5.6, 2.9); g.fill();
    g.strokeStyle = L.gen ? GOLD : 'rgba(200,205,212,0.9)'; g.lineWidth = 0.3; ell(g, -0.2, 0, 5.3, 2.6); g.stroke();
    g.fillStyle = L.gen ? GOLD : METAL; for (let i = -3; i <= 3; i += 1.5) { circ(g, i, 2.3, 0.22); g.fill(); circ(g, i, -2.3, 0.22); g.fill(); }
  }
  g.fillStyle = coat; ell(g, 0, 0, 5, 2.3); g.fill();
  g.fillStyle = shade(coat, -0.2); ell(g, 5.3 + gallop * 0.3, 0, 1.9, 1.2); g.fill(); // head
  g.strokeStyle = shade(coat, -0.45); g.lineWidth = 0.55; g.beginPath(); g.moveTo(1.5, 0); g.lineTo(4.4, 0); g.stroke(); // mane
  if (L.cls === 'hcav' || L.gen) { g.fillStyle = METAL; ell(g, 5.6, 0, 1.2, 0.8); g.fill(); } // chamfron
  // saddle cloth
  g.fillStyle = L.gen ? GOLD : shade(L.col, 0.15); g.fillRect(-1.5, -1.6, 2.4, 3.2);
}
function drawRider(g, L, frame) {
  const lunge = frame === 5 ? 0.5 : frame === 6 ? 1 : 0;
  horse(g, L, frame);
  if (L.gen) cape(g, L);
  if (L.cul === 'jepang' && (L.tier >= 2 || L.gen)) sashimono(g, L);
  const col = L.col;
  g.fillStyle = shade(col, -0.45); circ(g, 0, 0, 2.3); g.fill();
  g.fillStyle = col; circ(g, 0, 0, 1.7); g.fill();
  if (L.gen) { g.fillStyle = 'rgba(226,182,78,0.85)'; circ(g, 0.1, 0, 1.15); g.fill(); }
  else if (L.tier >= 3 || L.cls === 'hcav') { g.fillStyle = 'rgba(200,205,212,0.85)'; circ(g, 0.1, 0, 1.15); g.fill(); }
  if (L.cls === 'harcher') {
    g.strokeStyle = '#5a3e1c'; g.lineWidth = 0.45; g.beginPath(); g.arc(0.4, -2.2, 1.9, -1.2 - lunge * 0.2, 1.2); g.stroke();
    g.fillStyle = '#7a4a22'; g.fillRect(-2.6, 1.2, 1.6, 0.8);
  } else if (!L.lite && (L.cls === 'cav' || L.cls === 'hcav' || L.gen)) {
    const e = lunge * 2;
    g.strokeStyle = '#d6cbb0'; g.lineWidth = 0.55; g.beginPath(); g.moveTo(-1.5, 1.6); g.lineTo(9.5 + e, 1.6); g.stroke();
    g.fillStyle = '#e8e8e0'; g.beginPath(); g.moveTo(11 + e, 1.6); g.lineTo(9.4 + e, 1.15); g.lineTo(9.4 + e, 2.05); g.fill();
    if (L.cul === 'stepa' || L.cul === 'persia') { g.fillStyle = L.gen ? GOLD : L.col; g.beginPath(); g.moveTo(8.8 + e, 1.6); g.lineTo(7.2 + e, 2.9); g.lineTo(7.4 + e, 1.6); g.fill(); } // pennon
  }
  headgear(g, L, 0.35, 0);
}

function drawElephant(g, L, frame) {
  const walk = frame >= 1 && frame <= 4 ? Math.sin((frame - 1) / 4 * TAU) : 0;
  const lunge = frame === 5 ? 0.5 : frame === 6 ? 1 : 0;
  g.fillStyle = 'rgba(0,0,0,0.28)'; ell(g, 3, 3, 13, 8.5); g.fill();
  g.fillStyle = '#6f6d69';
  for (const [lx, ly] of [[6, 5.6], [6, -5.6], [-6, 5.6], [-6, -5.6]]) { ell(g, lx + walk * (lx * ly > 0 ? 1.5 : -1.5), ly, 2.2, 1.8); g.fill(); }
  g.fillStyle = '#8c8a86'; ell(g, 0, 0, 12, 7.5); g.fill();
  g.fillStyle = '#7a7874'; ell(g, 10, 0, 5, 4.5); g.fill();
  ell(g, 7, -5.5, 3.5, 2.5, 0.4); g.fill(); ell(g, 7, 5.5, 3.5, 2.5, -0.4); g.fill();
  g.strokeStyle = '#6f6d69'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(14, 0); g.quadraticCurveTo(18, walk * 2, 20 + lunge * 3, walk * 3); g.stroke();
  g.strokeStyle = '#f4efe2'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(13, -2); g.lineTo(17 + lunge, -3.5); g.moveTo(13, 2); g.lineTo(17 + lunge, 3.5); g.stroke();
  if (L.armoredEle) {
    // iron plates over the body and head, tusk blades
    g.fillStyle = '#5d6168';
    for (let i = -8; i <= 6; i += 3.5) { g.beginPath(); g.ellipse(i, 0, 1.9, 7, 0, 0, TAU); g.fill(); }
    g.strokeStyle = '#a9adb4'; g.lineWidth = 0.35; for (let i = -8; i <= 6; i += 3.5) { g.beginPath(); g.ellipse(i, 0, 1.9, 7, 0, -1.3, 1.3); g.stroke(); }
    g.fillStyle = '#8a8e96'; ell(g, 10.5, 0, 3.6, 3.4); g.fill();
    g.strokeStyle = '#dfe3e8'; g.lineWidth = 0.6; g.beginPath(); g.moveTo(17 + lunge, -3.5); g.lineTo(20 + lunge, -4.2); g.moveTo(17 + lunge, 3.5); g.lineTo(20 + lunge, 4.2); g.stroke();
  } else {
    // painted caparison
    g.fillStyle = shade(L.col, -0.2); g.fillRect(-6, -7, 10, 14);
    g.fillStyle = GOLD; for (let i = -5; i <= 3; i += 2) { g.fillRect(i, -7.2, 0.8, 0.8); g.fillRect(i, 6.4, 0.8, 0.8); }
  }
  // howdah: ornate for armoured and commanders' elephants
  const orn = L.armoredEle || L.gen;
  g.fillStyle = orn ? '#7a1f1a' : '#5a3a20'; g.fillRect(-5, -4.2, 8, 8.4);
  g.strokeStyle = orn ? GOLD : '#c9a56a'; g.lineWidth = orn ? 0.7 : 0.4; g.strokeRect(-5, -4.2, 8, 8.4);
  if (orn) {
    g.fillStyle = GOLD; for (const [cx, cy] of [[-5, -4.2], [3, -4.2], [-5, 4.2], [3, 4.2]]) { circ(g, cx, cy, 0.7); g.fill(); }
    g.fillStyle = 'rgba(226,182,78,0.55)'; circ(g, -1, 0, 3.2); g.fill(); // canopy
  }
  // crew
  g.fillStyle = shade(L.col, -0.4); circ(g, -2.4, 0, 1.4); g.fill(); g.fillStyle = L.col; circ(g, -2.4, 0, 1.0); g.fill();
  g.fillStyle = SKIN; circ(g, 5.8, 0, 1.0); g.fill(); // mahout on the neck
  headgear(g, { ...L, gen: L.gen }, -2.2, 0);
  if (L.gen) { g.fillStyle = L.col; g.fillRect(-6.2, -0.3, 0.6, -6); g.fillRect(-6.2, -6.3, 3.2, 2.2); }
}

// War machines, one sprite per gun; the crew are drawn as foot soldiers.
function drawMachine(g, L) {
  g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(-7, -4, 18, 9);
  switch (L.machine) {
    case 'cetbang': { // light bronze swivel gun on a wooden post, with a dragon-head muzzle
      g.fillStyle = WOOD; g.fillRect(-3, -1, 4, 2); circ(g, -1, 0, 1.6); g.fill();
      const gr = g.createLinearGradient(0, -1.2, 0, 1.2); gr.addColorStop(0, '#e8c268'); gr.addColorStop(0.5, '#b8862e'); gr.addColorStop(1, '#7a5418');
      g.fillStyle = gr; g.fillRect(-2, -1.1, 10, 2.2);
      g.fillStyle = '#7a5418'; for (const xx of [0, 3, 6]) g.fillRect(xx, -1.3, 0.6, 2.6);
      g.fillStyle = '#e8c268'; g.beginPath(); g.moveTo(8, -1.6); g.lineTo(10.2, 0); g.lineTo(8, 1.6); g.closePath(); g.fill();
      g.fillStyle = '#c0322a'; circ(g, 8.8, -0.5, 0.3); g.fill();
      break;
    }
    case 'hwacha': { // two-wheeled cart with a rack of fire arrows
      g.fillStyle = '#4a3220'; circ(g, -2, -5, 2.4); g.fill(); circ(g, -2, 5, 2.4); g.fill();
      g.fillStyle = '#7a5a36'; g.fillRect(-7, -4, 12, 8); g.strokeStyle = '#3e2a18'; g.lineWidth = 0.3; g.strokeRect(-7, -4, 12, 8);
      g.fillStyle = '#3a2a1a'; for (let yy = -3.2; yy <= 3.2; yy += 0.8) for (let xx = -1; xx <= 4; xx += 1) { circ(g, xx, yy, 0.25); g.fill(); }
      g.fillStyle = '#c0322a'; for (let yy = -3.2; yy <= 3.2; yy += 1.6) { circ(g, 4.6, yy, 0.3); g.fill(); }
      g.strokeStyle = '#5a3e22'; g.lineWidth = 0.5; g.beginPath(); g.moveTo(-7, -2); g.lineTo(-11, -2); g.moveTo(-7, 2); g.lineTo(-11, 2); g.stroke();
      break;
    }
    case 'manjanik': { // counterweight trebuchet: frame, long arm and sling
      g.fillStyle = '#5a3e22'; g.fillRect(-6, -4.5, 12, 1.2); g.fillRect(-6, 3.3, 12, 1.2);
      g.fillRect(-1.2, -4.5, 2.4, 9);
      g.strokeStyle = '#7a5a36'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(-5, 0); g.lineTo(9, 0); g.stroke();
      g.fillStyle = '#6a6862'; g.fillRect(-7.5, -2, 3, 4);
      g.strokeStyle = '#3a2a1a'; g.lineWidth = 0.25; g.beginPath(); g.moveTo(9, 0); g.lineTo(11, 1.2); g.stroke();
      g.fillStyle = '#8a8680'; circ(g, 11.3, 1.3, 0.7); g.fill();
      break;
    }
    case 'rocketbox': { // Chinese box launcher of fire arrows
      g.fillStyle = '#6b4a2e'; g.fillRect(-7, -5, 12, 10);
      g.fillStyle = '#3a2a1a'; for (let i = -4; i <= 4; i += 2) g.fillRect(-6, i - 0.5, 12, 1);
      g.fillStyle = '#c0322a'; g.fillRect(4.5, -5, 1, 10);
      break;
    }
    default: { // great cannon on a wheeled carriage
      g.fillStyle = '#4a3a26'; circ(g, -3, -5, 2.6); g.fill(); circ(g, -3, 5, 2.6); g.fill();
      g.fillStyle = '#5a4a32'; g.fillRect(-8, -4, 9, 8);
      const gr = g.createLinearGradient(0, -2, 0, 2); gr.addColorStop(0, '#5a5c60'); gr.addColorStop(0.5, '#2e3034'); gr.addColorStop(1, '#1e2022');
      g.fillStyle = gr; g.fillRect(-4, -2, 15, 4); g.fillStyle = '#1e2022'; g.fillRect(10, -2.6, 2.5, 5.2);
    }
  }
}

// Pre-rotated sprites at the screen's own scale, for the mid zoom where thousands of men are visible:
// copying an unrotated, unscaled image is the cheapest draw a canvas can do.
export const DIRS = 32;
const rotCache = new Map();
export function getRotSprite(L, frame, dir, scale) {
  const k = keyOf(L, frame, 'r' + dir + '@' + scale);
  let r = rotCache.get(k);
  if (r) return r;
  const base = getSprite(L, frame, Math.max(2, Math.ceil(scale * 1.5)));
  const ang = dir / DIRS * TAU;
  const R = Math.hypot(Math.max(base.ox, base.w - base.ox), Math.max(base.oy, base.h - base.oy));
  const size = Math.ceil(R * 2 * scale) + 2;
  const off = typeof OffscreenCanvas !== 'undefined';
  const c = off ? new OffscreenCanvas(size, size) : document.createElement('canvas');
  if (!off) { c.width = c.height = size; }
  const g = c.getContext('2d');
  g.translate(size / 2, size / 2); g.scale(scale, scale); g.rotate(ang);
  g.drawImage(base.c, -base.ox, -base.oy, base.w, base.h);
  // an ImageBitmap is the fastest source to copy from
  r = { c: off ? c.transferToImageBitmap() : c, half: size / 2 };
  rotCache.set(k, r);
  if (rotCache.size > 6000) for (const key of [...rotCache.keys()].slice(0, 1500)) rotCache.delete(key);
  return r;
}

// One atlas per look and screen scale: every frame × direction in a single image, so a whole unit
// draws from one source (the canvas can batch those copies).
const atlasCache = new Map();
export function getAtlas(L, scale) {
  const k = keyOf(L, 0, 'atlas@' + scale);
  let a = atlasCache.get(k);
  if (a) return a;
  const FR = 7;
  const res = Math.max(2, Math.ceil(scale * 1.5));
  const base0 = getSprite(L, 0, res);
  const R = Math.hypot(Math.max(base0.ox, base0.w - base0.ox), Math.max(base0.oy, base0.h - base0.oy));
  const cell = Math.ceil(R * 2 * scale) + 2;
  const c = document.createElement('canvas'); c.width = cell * FR; c.height = cell * DIRS;
  const g = c.getContext('2d');
  for (let f = 0; f < FR; f++) {
    const b = getSprite(L, f, res);
    for (let d = 0; d < DIRS; d++) {
      g.setTransform(scale, 0, 0, scale, f * cell + cell / 2, d * cell + cell / 2);
      g.rotate(d / DIRS * TAU);
      g.drawImage(b.c, -b.ox, -b.oy, b.w, b.h);
    }
  }
  a = { c, cell, half: cell / 2 };
  atlasCache.set(k, a);
  if (atlasCache.size > 160) atlasCache.delete(atlasCache.keys().next().value);
  return a;
}
