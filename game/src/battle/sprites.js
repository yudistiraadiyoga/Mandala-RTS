// Soldiers, mounts and war machines in 2.5D. Each figure is a small three-dimensional puppet: its parts have
// a place forward (f), to the right (r) and up (z) of the man. The puppet is turned to one of DIRS headings,
// projected with the camera of battle/projection.js and painted into the sprite atlas (battle/sprite-cache.js).
// Drawing real headings instead of rotating one picture keeps every man upright and every shield on the left arm.
import { shade } from '../core/util.js';
import { K, SUN } from './projection.js';
import { sheet, sheetCell } from './sprite-cache.js';

export const DIRS = 16;
export const FRAMES = 10; // 0 idle · 1–4 walk or gallop · 5–6 strike · 7 guard/aim · 8 falling · 9 fallen
const TAU = Math.PI * 2;
const OUT = '#1e1713', GOLD = '#e2b64e', DGOLD = '#a67c2a', METAL = '#c3c8cf', IRON = '#767b84', WOOD = '#6a4626', LEATHER = '#7a4f2c', HAIR = '#1d1613';
const SKIN = { nusantara: '#b9804f', tenggara: '#bd8755', tiongkok: '#dcb184', korea: '#dfb58a', jepang: '#dfb58a', india: '#a56f45', persia: '#d0a077', stepa: '#cf9d70', portugal: '#dba783' };

export function frameOf(sp, s, guard = false) {
  if (s.lunge > 0.25) return s.lunge > 0.65 ? 6 : 5;
  if (sp > 6) return 1 + (Math.floor(((s.wp % TAU) + TAU) % TAU / TAU * 4) % 4);
  return guard ? 7 : 0;
}
export const dirOf = h => ((Math.round(h / TAU * DIRS) % DIRS) + DIRS) % DIRS;

// ---------- what a unit looks like, worked out once per unit ----------
export function lookOf(u, col) {
  const d = u.def, id = d.id || '';
  let machine = null;
  if (d.cls === 'art' || d.cls === 'rocket') machine = /cetbang/.test(id) ? 'cetbang' : /hwacha/.test(id) ? 'hwacha' : /manjanik/.test(id) ? 'manjanik' : d.cls === 'rocket' ? 'rocketbox' : 'cannon';
  return {
    cul: d.culture || 'nusantara', cls: d.cls, tier: d.tier || 1, shield: d.shield ? d.shieldType : null, arms: d.arms || armsOf(d),
    gen: !!u.isGen, col, mount: u.mount, machine, armoredEle: d.cls === 'ele' && (/zirah/.test(id) || d.tier >= 3), monk: /sohei|biksu/.test(id), isle: d.region || '', role: 0,
  };
}
// Hand weapon by class, people and troop type.
function armsOf(d) {
  const id = d.id, cul = d.culture;
  if (d.cls === 'gen') return cul === 'portugal' ? 'espada' : cul === 'jepang' ? 'katana' : cul === 'nusantara' ? 'keris' : cul === 'tiongkok' || cul === 'korea' ? 'dao' : 'talwar';
  if (d.cls === 'spear') return /naginata|samuraitombak|biksu/.test(id) ? 'naginata' : 'spear';
  if (d.cls === 'archer') return /sumpit/.test(id) ? 'blowpipe' : /lembing|mlk_tombak/.test(id) ? 'javelin' : cul === 'jepang' ? 'yumi' : 'bow';
  if (d.cls === 'sword') {
    if (/pedangganda|krabi/.test(id)) return 'twin';
    if (/sohei/.test(id)) return 'naginata';
    if (/kampilan/.test(id)) return 'kampilan';
    if (/keris|hulubalang|moro|tubarani/.test(id)) return 'keris';
    return cul === 'portugal' ? 'espada' : cul === 'jepang' ? 'katana' : cul === 'nusantara' ? 'parang' : cul === 'tiongkok' || cul === 'korea' ? 'dao' : 'talwar';
  }
  return d.cls;
}
const keyOf = L => `${L.cul}|${L.col}|${L.cls}|${L.tier}|${L.shield}|${L.arms}|${L.gen ? 1 : 0}|${L.machine || ''}|${L.armoredEle ? 1 : 0}|${L.monk ? 1 : 0}|${L.mount}|${L.isle}|${L.role}`;

const LONG = { spear: 1, naginata: 1, blowpipe: 1 };
// Cell size in world units: [width, height, originX, originY]; the origin is the ground point under the figure.
function boxOf(L, fr) {
  if (L.mount === 'ele') return [66, 62, 33, 42];
  if (L.mount === 'gun') return L.machine === 'manjanik' ? [44, 50, 22, 32] : [40, 34, 20, 20];
  const level = fr >= 5;
  if (L.mount === 'horse') return L.cls === 'harcher' ? [32, 33, 16, 23] : level ? [46, 42, 23, 26] : [34, 36, 17, 27];
  if (fr >= 8) return [36, 28, 18, 16];
  if (LONG[L.arms] && L.cls !== 'archer') return level ? [38, 30, 19, 19] : [16, 25, 7, 20];
  const flag = L.role === 1 || (L.cul === 'jepang' && L.tier >= 2);
  return flag ? [26, 29, 12, 23] : [20, 19, 9, 14];
}
export function lookSheet(L, scale) { return sheet(keyOf(L), scale, FRAMES * DIRS); }
export function lookCell(sh, L, frame, dir) {
  return sheetCell(sh, frame * DIRS + dir, boxOf(L, frame), g => paint(g, L, frame, dir / DIRS * TAU, sh.scale));
}
export function paint(g, L, frame, ang, scale = 4) {
  const R = new Rig(g, ang, scale);
  if (L.mount === 'ele') elephant(R, L, frame);
  else if (L.mount === 'horse') rider(R, L, frame);
  else if (L.mount === 'gun') machine(R, L);
  else foot(R, L, frame);
  R.flush();
}

// ---------- the puppet ----------
class Rig {
  constructor(g, ang, scale) { this.g = g; this.c = Math.cos(ang); this.s = Math.sin(ang); this.q = []; this.n = 0; this.of = 0; this.or = 0; this.oz = 0; this.fall = 0; this.ow = scale < 0.8 ? 0.6 : scale < 1.6 ? 0.5 : 0.42; }
  P(f, r, z) {
    f += this.of; r += this.or; z += this.oz;
    if (this.fall) { const a = this.fall, cf = Math.cos(a), sf = Math.sin(a), ff = f * cf - z * sf; z = Math.max(0.5, f * sf + z * cf); f = ff; }
    const x = f * this.c - r * this.s, y = f * this.s + r * this.c;
    return [x, y * K - z, y];
  }
  add(d, fn, bias = 0) { this.q.push({ d: d + bias, n: this.n++, fn }); }
  line(a, b, w, col, bias = 0, plain = false) {
    const A = this.P(...a), B = this.P(...b), g = this.g, ow = w < 0.9 ? this.ow * 0.55 : this.ow;
    this.add((A[2] + B[2]) / 2, p => { if (p === 0 && plain) return; g.strokeStyle = p ? col : OUT; g.lineWidth = p ? w : w + ow * 2; g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.stroke(); }, bias);
  }
  path(pts, w, col, bias = 0, plain = false) {
    const Q = pts.map(p => this.P(...p)), g = this.g, ow = w < 0.9 ? this.ow * 0.55 : this.ow;
    this.add(Q.reduce((t, p) => t + p[2], 0) / Q.length, p => { if (p === 0 && plain) return; g.strokeStyle = p ? col : OUT; g.lineWidth = p ? w : w + ow * 2; g.beginPath(); Q.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.stroke(); }, bias);
  }
  poly(pts, col, bias = 0, plain = false) {
    const Q = pts.map(p => this.P(...p)); this.flat(Q, Q.reduce((t, p) => t + p[2], 0) / Q.length, col, bias, plain);
  }
  // a shape already in screen units
  flat(Q, depth, col, bias = 0, plain = false) {
    const g = this.g, ow = this.ow;
    this.add(depth, p => { if (p === 0 && plain) return; g.beginPath(); Q.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); if (p) { g.fillStyle = col; g.fill(); } else { g.strokeStyle = OUT; g.lineWidth = ow * 2; g.stroke(); } }, bias);
  }
  ball(p0, rx, rz, col, bias = 0, plain = false) {
    const A = this.P(...p0), g = this.g, ow = this.ow;
    this.add(A[2], p => { if (p === 0 && plain) return; const e = p ? 0 : ow; g.fillStyle = p ? col : OUT; g.beginPath(); g.ellipse(A[0], A[1], rx + e, rz + e, 0, 0, TAU); g.fill(); }, bias);
  }
  // flat ring of points around the vertical axis (hat brims, bases)
  ring(p0, r, col, bias = 0, plain = false) { this.ball(p0, r, r * K, col, bias, plain); }
  cone(p0, r, h, col, bias = 0) {
    const A = this.P(...p0), T = this.P(p0[0], p0[1], p0[2] + h), g = this.g, ow = this.ow;
    this.add(A[2], p => {
      const e = p ? 0 : ow; g.beginPath(); g.ellipse(A[0], A[1], r + e, r * K + e, 0, 0, Math.PI); g.lineTo(T[0], T[1] - e * 1.6); g.closePath(); g.fillStyle = p ? col : OUT; g.fill();
      if (p) { g.fillStyle = 'rgba(255,255,255,0.22)'; g.beginPath(); g.moveTo(T[0], T[1]); g.lineTo(A[0] - r * 0.9, A[1]); g.lineTo(A[0] - r * 0.25, A[1] + r * K * 0.9); g.fill(); }
    }, bias);
  }
  // upper half of a ball: helmets
  dome(p0, r, h, col, bias = 0) {
    const A = this.P(...p0), g = this.g, ow = this.ow;
    this.add(A[2], p => {
      const e = p ? 0 : ow; g.beginPath(); g.ellipse(A[0], A[1], r + e, h + e, 0, Math.PI, 0); g.ellipse(A[0], A[1], r + e, r * 0.4 + e, 0, 0, Math.PI); g.closePath(); g.fillStyle = p ? col : OUT; g.fill();
      if (p) { g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(A[0] - r * 0.38, A[1] - h * 0.5, r * 0.28, h * 0.28, -0.5, 0, TAU); g.fill(); }
    }, bias);
  }
  // upright plate (shield): outline in its own plane, normal at angle na from the facing; painter decorates the front
  plate(p0, na, shape, front, back, deco, bias = 0) {
    const nc = Math.cos(na), ns = Math.sin(na); // normal in (f, r); tangent is (-ns, nc)
    const at = (t, z) => this.P(p0[0] - ns * t, p0[1] + nc * t, p0[2] + z);
    const ny = nc * this.s + ns * this.c, C = this.P(...p0), g = this.g, ow = this.ow, Q = shape.map(([t, z]) => at(t, z));
    this.add(C[2] + (ny > 0 ? 0.5 : -0.5), p => {
      g.beginPath(); Q.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath();
      if (!p) { g.strokeStyle = OUT; g.lineWidth = ow * 2; g.stroke(); return; }
      g.fillStyle = ny > -0.05 ? front : back; g.fill();
      if (ny > 0.05 && deco) deco(g, at);
    }, bias);
  }
  shadow(len, wide, high, a = 0.3) {
    // the sun is fixed, so the shadow does not turn with the man
    const g = this.g, x = SUN.x * high, y = SUN.y * high, c = this.c, s = this.s;
    const hw = Math.hypot(len * c, wide * s), hh = Math.hypot(len * s, wide * c) * K;
    g.fillStyle = `rgba(20,16,8,${a})`; g.beginPath(); g.ellipse(0, 0, hw, hh, 0, 0, TAU); g.fill();
    g.beginPath(); g.moveTo(-hw * 0.7, hh * 0.7); g.lineTo(x - hw * 0.5, y + hh * 0.55); g.quadraticCurveTo(x + hw * 0.7, y + hh * 0.6, x + hw * 0.7, y - hh * 0.2); g.lineTo(hw * 0.7, -hh * 0.7); g.closePath(); g.fill();
  }
  flush() { this.q.sort((a, b) => a.d - b.d || a.n - b.n); for (const p of this.q) p.fn(0); for (const p of this.q) p.fn(1); }
}

// ---------- clothing and armour by culture ----------
const WEAR = {
  nusantara: { pants: '#4a3222', skirt: '#6b4326', sash: '#c99a3f', arm2: '#7a5836', arm3: '#c99a3f', skirtZ: 2.0, bare: true },
  tenggara: { pants: '#5a4630', skirt: '#8a5a30', sash: '#d8b04a', arm2: '#8c6a3c', arm3: '#d2a546', skirtZ: 2.1, bare: true },
  tiongkok: { pants: '#3a3a40', skirt: '#4b4f58', sash: '#b5302a', arm2: '#7b8088', arm3: '#c9ced4', skirtZ: 1.3 },
  korea: { pants: '#d8d4c6', skirt: '#2f3d5e', sash: '#c8bfa4', arm2: '#4a5060', arm3: '#aeb6c2', skirtZ: 1.3 },
  jepang: { pants: '#2f2a2c', skirt: '#2a2324', sash: '#d8d2c2', arm2: '#2c2628', arm3: '#7c1f1c', skirtZ: 2.2 },
  india: { pants: '#efe6d2', skirt: '#efe6d2', sash: '#e08a24', arm2: '#8a8f97', arm3: '#d2c08a', skirtZ: 1.6 },
  persia: { pants: '#4c3a2c', skirt: '#35606a', sash: '#d9c48a', arm2: '#8b9097', arm3: '#cfd4d8', skirtZ: 1.4 },
  stepa: { pants: '#4a3a28', skirt: '#6a4a2c', sash: '#c8742c', arm2: '#7d5b38', arm3: '#9aa0a6', skirtZ: 1.4 },
  portugal: { pants: '#55423a', skirt: '#3c2f2b', sash: '#4a2f1e', arm2: '#9096a0', arm3: '#d4d9de', skirtZ: 2.4 },
};

// Man standing (or sitting) at the current origin: legs, coat, arms, head. up = height of the hips.
function man(R, L, fr, seated = false) {
  const w = WEAR[L.cul] || WEAR.nusantara, col = L.monk ? shade(L.col, 0.1) : L.col, skin = SKIN[L.cul] || '#c8986a', t = L.gen ? 3 : L.tier;
  const walk = fr >= 1 && fr <= 4 ? Math.sin((fr - 1) / 4 * TAU) : 0, strike = fr === 5 ? 0.45 : fr === 6 ? 1 : 0, guard = fr === 7;
  const H = 3, S = 6.5; // hips and shoulders
  if (!seated) {
    const st = strike || guard ? 1.3 : 0, boot = L.cul === 'stepa' || L.cul === 'persia' || L.cul === 'portugal' ? '#3a2618' : L.cul === 'tiongkok' || L.cul === 'korea' ? '#26262a' : L.cul === 'jepang' ? '#e4dcc4' : skin;
    for (const [sd, ph] of [[1, 1], [-1, -1]]) { const f = walk * 1.7 * ph + st * ph * -sd * (sd > 0 ? 1 : 1); R.line([0, sd * 0.75, H + 0.4], [f, sd * 0.9, 0.9], 1.25, w.pants); R.line([f, sd * 0.9, 0.8], [f + 0.55, sd * 0.9, 0.35], 0.95, boot); }
  } else for (const sd of [1, -1]) { R.line([0.4, sd * 1.6, H], [1.2, sd * 2.3, 0.6], 1.2, w.pants); R.line([1.2, sd * 2.3, 0.6], [1.9, sd * 2.3, -0.6], 1.0, '#33241a'); }
  // coat: an oval column, wide across the shoulders and narrow from the side
  const lean = strike * 0.9, hx = (a, b) => Math.hypot(a * R.c, b * R.s);
  const top = R.P(lean, 0, S + 0.35), mid = R.P(lean * 0.4, 0, H + 0.7), hem = R.P(0, 0, seated ? H - 0.6 : w.skirtZ);
  const sw = hx(1.15, 1.85), mw = hx(1.0, 1.4), bw = hx(1.35, 1.65), dep = top[2];
  const skirt = shade(col, -0.22);
  R.flat([[mid[0] - mw, mid[1]], [mid[0] + mw, mid[1]], [hem[0] + bw, hem[1]], [hem[0] - bw, hem[1]]], dep, seated ? col : skirt, 0.01);
  if (!seated) R.flat([[hem[0] - bw * 0.98, hem[1] - 0.7], [hem[0] + bw * 0.98, hem[1] - 0.7], [hem[0] + bw, hem[1]], [hem[0] - bw, hem[1]]], dep, w.skirt, 0.015, true); // woven hem
  R.flat([[top[0] - sw * 0.7, top[1] - 0.35], [top[0] + sw * 0.7, top[1] - 0.35], [top[0] + sw, top[1] + 0.5], [mid[0] + mw, mid[1] + 0.2], [mid[0] - mw, mid[1] + 0.2], [top[0] - sw, top[1] + 0.5]], dep, col, 0.02);
  // light from the west: bright left edge, dark right edge
  R.flat([[top[0] + sw * 0.35, top[1]], [top[0] + sw, top[1] + 0.5], [mid[0] + mw, mid[1]], [mid[0] + mw * 0.45, mid[1]]], dep, 'rgba(0,0,0,0.24)', 0.03, true);
  R.flat([[top[0] - sw * 0.8, top[1]], [top[0] - sw * 0.35, top[1]], [mid[0] - mw * 0.5, mid[1]], [mid[0] - mw * 0.95, mid[1]]], dep, 'rgba(255,255,255,0.2)', 0.03, true);
  if (t >= 2 && !L.monk) { // breastplate or lamellar, worn over the faction coat
    const a = L.gen ? GOLD : t === 3 ? w.arm3 : w.arm2, k = t === 3 ? 0.78 : 0.62;
    const x0 = top[0] - sw * k, x1 = top[0] + sw * k, y0 = top[1] + 0.35, y1 = mid[1] - 0.2;
    R.flat([[x0, y0], [x1, y0], [mid[0] + mw * k, y1], [mid[0] - mw * k, y1]], dep, a, 0.04, true);
    if (L.cul === 'portugal') { const mx = (x0 + x1) / 2, bx = mid[0]; R.flat([[mx - 0.12, y0], [mx + 0.12, y0], [bx + 0.12, y1], [bx - 0.12, y1]], dep, 'rgba(255,255,255,0.7)', 0.05, true); R.flat([[x0, y0], [x0 + 0.35, y0], [mid[0] - mw * k + 0.35, y1], [mid[0] - mw * k, y1]], dep, 'rgba(255,255,255,0.45)', 0.05, true); } // smooth plate with a keel down the middle
    else if (!(L.cul === 'nusantara' && t === 2)) for (let i = 1; i <= 3; i++) { const y = y0 + (y1 - y0) * i / 4; R.flat([[x0, y - 0.1], [x1, y - 0.1], [x1, y + 0.1], [x0, y + 0.1]], dep, L.cul === 'jepang' ? (t === 3 ? '#e8c46a' : L.col) : 'rgba(0,0,0,0.38)', 0.05, true); }
    else R.flat([[x0, y0], [x0 + 0.7, y0], [mid[0] + mw * 0.7, y1], [mid[0] + mw * 0.3, y1]], dep, w.sash, 0.05, true);
  }
  if (L.monk) R.flat([[top[0] - sw * 0.9, top[1] + 0.2], [top[0] - sw * 0.2, top[1]], [mid[0] + mw * 0.9, mid[1]], [mid[0] + mw * 0.2, mid[1]]], dep, '#f0ead8', 0.05, true);
  R.flat([[mid[0] - mw, mid[1] - 0.35], [mid[0] + mw, mid[1] - 0.35], [mid[0] + mw, mid[1] + 0.3], [mid[0] - mw, mid[1] + 0.3]], dep, L.gen ? '#b5302a' : w.sash, 0.06, true);
  if ((L.cul === 'nusantara' || L.cul === 'tenggara') && L.tier >= 2) R.line([-1.2, 0.9, H + 0.4], [-1.1, -0.9, H + 1.8], 0.5, DGOLD, 0.02); // keris tucked in the back of the sash
  if (L.cul === 'jepang' && t >= 2) for (const sd of [1, -1]) R.poly([[0.9, sd * 1.7, S + 0.4], [-0.9, sd * 1.7, S + 0.4], [-1.0, sd * 2.5, S - 1.9], [1.0, sd * 2.5, S - 1.9]], t === 3 || L.gen ? '#8c2420' : shade(L.col, -0.25), 0.3); // sode
  if (L.gen || L.role === 2) R.poly([[-0.8, -1.7, S + 0.2], [-0.8, 1.7, S + 0.2], [-2.9 - Math.abs(walk) * 1.2, 2.5, seated ? 0.2 : 1.3], [-2.9 - Math.abs(walk) * 1.2, -2.5, seated ? 0.2 : 1.3]], L.role === 2 ? '#a3231f' : shade(L.col, -0.3), -0.4); // cloak
  head(R, L, lean + 0.1, 0, S + 1.75, t, skin);
  arms(R, L, w, { lean, walk, strike, guard, S, skin, col, seated });
  if (L.cul === 'jepang' && t >= 2 && L.role === 0) flag(R, -1.25, 0, S, 7.2, 2.3, 4.4, L.gen ? '#f0ead8' : L.col, L.gen ? L.col : '#f6f0e0'); // sashimono
  if (L.role === 1) flag(R, -1.25, 0, S, 11, 3.6, 5.6, L.col, GOLD, L.cul); // guards' standard
}
function flag(R, f, r, z0, len, w, h, col, mark) {
  R.line([f, r, z0 - 2], [f, r, z0 + len], 0.35, '#2a1c12', -0.3);
  const t = z0 + len;
  R.poly([[f, r, t], [f - 0.2, r - w, t], [f - 0.4, r - w, t - h], [f, r, t - h]], col, -0.3);
  R.poly([[f, r - w * 0.3, t - h * 0.32], [f - 0.2, r - w * 0.7, t - h * 0.32], [f - 0.3, r - w * 0.7, t - h * 0.6], [f, r - w * 0.3, t - h * 0.6]], mark, -0.28, true);
}

// Head and headgear: the silhouette that tells a culture apart from far away.
function head(R, L, f, r, z, t, skin) {
  const cul = L.cul;
  R.ball([f - 0.25, r, z + 0.05], 1.2, 1.25, HAIR); // back of the head
  R.ball([f + 0.42, r, z - 0.12], 1.0, 1.1, skin, 0.05, true); // face
  if (L.monk) { R.dome([f - 0.05, r, z + 0.35], 1.4, 1.35, '#efe9d9', 0.1); R.poly([[f - 1.1, -1.1, z + 0.4], [f - 1.1, 1.1, z + 0.4], [f - 1.2, 1.3, z - 1.8], [f - 1.2, -1.3, z - 1.8]], '#efe9d9', -0.1); return; }
  if (L.gen) { // gilded helmet and red plume; the shape still follows the culture
    if (cul === 'jepang') { kabuto(R, f, z, '#3a2c20', GOLD, 2.7); return; }
    if (cul === 'nusantara' || cul === 'tenggara') { crown(R, f, z, cul === 'tenggara' ? 4.4 : 3); return; }
    if (cul === 'portugal') { sallet(R, f, z, '#e8ecef'); R.path([[f - 0.1, 0, z + 1.8], [f - 1.0, 0, z + 3.4], [f - 2.6, 0, z + 2.6], [f - 3.0, 0, z + 0.9]], 1.0, '#f4eee0', 0.14); return; }
    if (cul === 'india' || cul === 'persia') { R.ball([f - 0.05, 0, z + 0.7], 1.75, 1.0, cul === 'india' ? '#f3ead6' : '#eee8da', 0.1); R.cone([f, 0, z + 1.1], 1.15, 2.2, GOLD, 0.15); R.line([f - 0.3, 0, z + 2.4], [f - 1.2, 0, z + 4.6], 0.7, '#c0322a', 0.1); return; }
    R.dome([f, 0, z + 0.35], 1.45, 1.7, GOLD, 0.1); R.line([f, 0, z + 2], [f, 0, z + 3.3], 0.4, DGOLD, 0.12); R.path([[f, 0, z + 3.3], [f - 1.2, 0, z + 3.7], [f - 2.3, 0, z + 2.3]], 0.9, '#c0322a', 0.12); return;
  }
  switch (cul) {
    case 'nusantara':
      if (t >= 3) crown(R, f, z, 1.9);
      else { // knotted batik head cloth
        const c = L.isle === 'kalimantan' || L.isle === 'maluku' || L.isle === 'filipina' ? '#a3342a' : t === 1 ? '#7a4d2c' : '#4a2f1d';
        R.dome([f - 0.1, 0, z + 0.35], 1.3, 1.15, c, 0.1); R.line([f - 1.2, 0, z + 0.5], [f - 2.0, 0, z + 1.3], 0.7, c, 0.05); R.line([f + 0.9, -0.8, z + 0.55], [f + 0.9, 0.8, z + 0.55], 0.35, '#d8a24a', 0.2, true);
        if (L.isle === 'kalimantan' || L.isle === 'maluku') for (const a of [-0.5, 0, 0.5]) R.line([f - 0.3, a, z + 1.2], [f - 0.9, a * 2.4, z + 4], 0.35, '#f2eee0', 0.05); // hornbill or cockatoo feathers
      }
      break;
    case 'tenggara':
      if (t >= 3) crown(R, f, z, 3.4);
      else if (t === 1 || L.cls === 'archer' || L.cls === 'xbow') R.cone([f, 0, z + 0.45], 2.35, 1.9, t === 1 ? '#dcc48c' : '#c9a765', 0.1); // conical hat
      else { R.dome([f, 0, z + 0.35], 1.3, 1.1, '#8a2f26', 0.1); R.cone([f, 0, z + 1.1], 0.75, 1.9, '#c9973c', 0.15); }
      break;
    case 'tiongkok':
      if (t === 1) R.cone([f, 0, z + 0.5], 2.0, 1.2, '#b79a5e', 0.1);
      else { // iron helmet, long red tassel, ear and neck guards
        R.ball([f - 0.35, 0, z - 0.2], 1.5, 1.2, t === 3 ? '#a8862e' : '#565c66', -0.02); R.dome([f, 0, z + 0.4], 1.4, 1.5, t === 3 ? METAL : '#8a919b', 0.1);
        R.line([f, 0, z + 1.8], [f, 0, z + 3.0], 0.3, GOLD, 0.12); R.path([[f, 0, z + 3.1], [f - 0.9, 0, z + 2.9], [f - 1.7, 0, z + 1.5]], 0.95, '#c8232a', 0.12);
      }
      break;
    case 'korea':
      if (t === 1) R.dome([f, 0, z + 0.35], 1.3, 1.0, '#ece6d4', 0.1);
      else { R.ring([f, 0, z + 0.6], 2.35, '#1c1c22', 0.08); R.dome([f, 0, z + 0.75], 1.25, 1.35, t === 3 ? '#4a5a86' : '#26262e', 0.12); R.path([[f, 0, z + 2.0], [f - 0.9, 0.3, z + 2.4], [f - 1.9, 0.5, z + 1.1]], 0.75, '#c8232a', 0.14); } // broad-brimmed jeonrip
      break;
    case 'jepang':
      if (t === 1) { R.cone([f, 0, z + 0.4], 2.15, 1.25, '#3a2f28', 0.1); R.ball([f + 0.9, 0, z + 0.75], 0.35, 0.3, GOLD, 0.2, true); } // jingasa
      else kabuto(R, f, z, t === 3 ? '#4a1512' : '#26201f', t === 3 ? GOLD : '#c9a44a', t === 3 ? 2.2 : 1.6);
      break;
    case 'india':
      if (t >= 3) { R.ball([f - 0.3, 0, z - 0.2], 1.5, 1.35, '#80858c', -0.02); R.dome([f, 0, z + 0.35], 1.35, 1.35, METAL, 0.1); R.line([f, 0, z + 1.6], [f, 0, z + 3.2], 0.4, GOLD, 0.12); }
      else turban(R, f, z, t === 1 ? '#f0e8d6' : '#e8952a', t === 1 ? '#d8cbb0' : '#c9701c');
      break;
    case 'persia':
      if (t >= 2) { R.ball([f - 0.3, 0, z - 0.25], 1.5, 1.35, '#6d727a', -0.02); R.cone([f, 0, z + 0.75], 1.4, 2.6, t === 3 ? '#e4e8ec' : METAL, 0.12); R.ball([f, 0, z + 0.7], 1.6, 0.75, '#f0eadb', 0.1); R.line([f, 0, z + 3.2], [f, 0, z + 4.1], 0.3, '#2f8e98', 0.14); }
      else turban(R, f, z, '#f0eadb', '#a3342a');
      break;
    case 'portugal':
      if (t === 1) { R.ring([f, 0, z + 0.75], 1.7, '#3a2730', 0.08); R.dome([f - 0.1, 0, z + 0.75], 1.5, 0.8, shade(L.col, -0.45), 0.1); } // round bonnet
      else if (t === 2) { R.ring([f, 0, z + 0.5], 2.05, '#7d838c', 0.08); R.dome([f, 0, z + 0.6], 1.35, 1.75, METAL, 0.12); } // brimmed war hat
      else sallet(R, f, z, '#dfe3e7');
      break;
    case 'stepa':
      if (t >= 3) { R.ball([f - 0.3, 0, z - 0.2], 1.55, 1.35, '#5d4a34', -0.02); R.cone([f, 0, z + 0.5], 1.45, 2.4, METAL, 0.1); R.path([[f, 0, z + 2.8], [f - 0.7, 0, z + 3.5], [f - 1.7, 0, z + 2.4]], 0.7, '#c0322a', 0.12); }
      else { R.cone([f, 0, z + 0.9], 1.2, 1.9, t === 1 ? '#35598c' : '#a3342a', 0.12); R.ball([f, 0, z + 0.65], 1.75, 0.95, '#5f3f22', 0.1); R.ball([f, 0, z + 0.8], 1.3, 0.55, '#8a643a', 0.11, true); } // fur-brimmed hat
      break;
  }
}
function sallet(R, f, z, c) { R.poly([[f - 0.8, -1.3, z + 0.3], [f - 0.8, 1.3, z + 0.3], [f - 2.3, 0.9, z - 1.1], [f - 2.3, -0.9, z - 1.1]], shade(c, -0.25), -0.05); R.dome([f, 0, z + 0.3], 1.45, 1.5, c, 0.1); R.line([f + 1.3, 0, z + 0.7], [f - 1.2, 0, z + 1.4], 0.3, '#f8fafb', 0.14, true); } // sallet: smooth bowl drawn out over the neck
function turban(R, f, z, c, c2) { R.ball([f - 0.05, 0, z + 0.85], 1.75, 1.15, c, 0.1); R.line([f + 0.5, -1.1, z + 0.6], [f + 0.5, 1.0, z + 1.4], 0.3, c2, 0.2, true); R.ball([f, 0, z + 1.85], 0.7, 0.5, c2, 0.12); R.line([f - 1.2, 0.3, z + 0.4], [f - 1.7, 0.4, z - 1.1], 0.6, c, -0.05); }
function crown(R, f, z, h) { // mahkota / chada: gilded tiers rising to a point
  R.ball([f, 0, z + 0.55], 1.45, 0.75, DGOLD, 0.1); R.cone([f, 0, z + 0.9], 1.25, h, GOLD, 0.14);
  R.path([[f - 0.9, 0, z + 0.7], [f - 2.0, 0, z + 1.4], [f - 1.7, 0, z + 2.6]], 0.55, GOLD, 0.05); R.ball([f + 1.0, 0, z + 0.8], 0.35, 0.35, '#c0322a', 0.2, true);
}
function kabuto(R, f, z, c, gold, horn) { // flared neck guard, bowl and gilded kuwagata
  const n = R.P(f - 0.35, 0, z - 0.2);
  R.flat([[n[0] - 1.2, n[1] - 0.9], [n[0] + 1.2, n[1] - 0.9], [n[0] + 2.2, n[1] + 0.9], [n[0] - 2.2, n[1] + 0.9]], n[2], c, -0.05);
  R.dome([f, 0, z + 0.45], 1.45, 1.45, c, 0.1);
  for (const s of [1, -1]) R.path([[f + 1.2, s * 0.25, z + 0.9], [f + 1.35, s * 1.1, z + 1.4], [f + 1.2, s * 1.5, z + 0.9 + horn]], 0.5, gold, 0.25);
}

// ---------- arms, shields and weapons ----------
const oval = (rx, rz, n = 16) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU; return [Math.cos(a) * rx, Math.sin(a) * rz]; });
const dot = (g, p, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(p[0], p[1], r, 0, TAU); g.fill(); };
function shieldPlate(R, L, p, na) {
  const col = L.col;
  switch (L.shield) {
    case 'tameng': // tall curved Javanese shield, gilt boss and a painted band
      R.plate(p, na, [[-1.1, -2.6], [-1.45, -1], [-1.45, 1.2], [-0.9, 2.8], [0, 3.2], [0.9, 2.8], [1.45, 1.2], [1.45, -1], [1.1, -2.6]], '#5b3822', '#3d2616', (g, at) => { g.strokeStyle = col; g.lineWidth = 1.5; g.beginPath(); g.moveTo(...at(0, 2.5).slice(0, 2)); g.lineTo(...at(0, -2.2).slice(0, 2)); g.stroke(); g.strokeStyle = GOLD; g.lineWidth = 0.3; g.beginPath(); for (const s of [-1, 1]) { g.moveTo(...at(s * 1.0, 2.2).slice(0, 2)); g.lineTo(...at(s * 1.05, -2.1).slice(0, 2)); } g.stroke(); dot(g, at(0, 0.3), 0.6, GOLD); }); break;
    case 'talawang': // long hexagonal Dayak shield
      R.plate(p, na, [[0, -3.4], [-1.25, -2], [-1.25, 2], [0, 3.6], [1.25, 2], [1.25, -2]], '#d8cba6', '#7a5a36', (g, at) => { g.strokeStyle = '#1e1a16'; g.lineWidth = 0.4; g.beginPath(); for (const z of [-1.4, 0, 1.4]) { g.moveTo(...at(-0.8, z - 0.5).slice(0, 2)); g.lineTo(...at(0, z + 0.4).slice(0, 2)); g.lineTo(...at(0.8, z - 0.5).slice(0, 2)); } g.stroke(); dot(g, at(0, 0), 0.6, col); }); break;
    case 'salawaku': // narrow waisted Moluccan shield with shell inlay
      R.plate(p, na, [[-0.9, -3], [-0.45, 0], [-0.9, 3.1], [0.9, 3.1], [0.45, 0], [0.9, -3]], '#241812', '#241812', (g, at) => { for (const z of [-2.2, -1.1, 0, 1.1, 2.2]) dot(g, at(0, z), 0.32, '#f4efe2'); }); break;
    case 'rotan': // woven rattan with a painted face
      R.plate(p, na, oval(2.15, 2.15), '#c09a55', '#8a6a34', (g, at) => { g.strokeStyle = '#8a6426'; g.lineWidth = 0.22; for (const r of [0.75, 1.2, 1.65]) { g.beginPath(); oval(r, r, 14).forEach(([t, z], i) => { const q = at(t, z); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }); g.closePath(); g.stroke(); } dot(g, at(0, 0), 0.95, col); dot(g, at(0, 0), 0.38, '#f4d27a'); }); break;
    case 'dhal': // round steel or hide shield with four bosses
      R.plate(p, na, oval(1.95, 1.95), L.cul === 'persia' ? '#3a7f88' : shade(col, -0.2), '#4a3626', (g, at) => { g.strokeStyle = GOLD; g.lineWidth = 0.32; g.beginPath(); oval(1.6, 1.6, 14).forEach(([t, z], i) => { const q = at(t, z); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }); g.closePath(); g.stroke(); for (const [t, z] of [[-0.6, 0.6], [0.6, 0.6], [-0.6, -0.6], [0.6, -0.6]]) dot(g, at(t, z), 0.33, METAL); if (L.cul === 'persia') dot(g, at(0, 0), 0.4, col); }); break;
    case 'rodela': // round steel buckler of the Iberians: a painted ring and a central spike
      R.plate(p, na, oval(2.0, 2.0), '#aeb4bc', '#5a4632', (g, at) => { g.strokeStyle = shade(col, -0.25); g.lineWidth = 0.6; g.beginPath(); oval(1.3, 1.3, 14).forEach(([t, z], i) => { const q = at(t, z); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }); g.closePath(); g.stroke(); dot(g, at(0, 0), 0.5, '#e8ecef'); }); break;
    default: // 'dang': oblong wood and hide shield of the mainland and the steppe
      R.plate(p, na, oval(1.45, 2.7), shade(col, -0.1), '#4a3220', (g, at) => { g.strokeStyle = '#e8d8a8'; g.lineWidth = 0.35; g.beginPath(); oval(1.0, 2.1, 14).forEach(([t, z], i) => { const q = at(t, z); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }); g.closePath(); g.stroke(); dot(g, at(0, 0), 0.55, METAL); });
  }
}
function arm(R, sd, from, hand, sleeve, skin) { R.line([from[0], sd * 1.75, from[1]], hand, 1.15, sleeve, 0.15); R.ball(hand, 0.55, 0.55, skin, 0.2); }
function blade(R, kind, h, dirF, dirZ, side = 0) { // h: hand; the blade runs along (dirF, dirZ)
  const at = (d, o = 0) => [h[0] + dirF * d - dirZ * o, h[1] + side * d, h[2] + dirZ * d + dirF * o];
  const len = kind === 'keris' ? 3.6 : kind === 'kampilan' ? 6 : kind === 'katana' ? 5 : 4.4;
  R.line(at(-0.6), at(0.2), 0.75, kind === 'katana' ? '#2a1c16' : DGOLD, 0.24);
  if (kind === 'keris') R.path([0.2, 1, 1.8, 2.6, 3.4].map((d, i) => at(d, i % 2 ? 0.25 : -0.2)), 0.5, '#dfe3e6', 0.25);
  else if (kind === 'parang' || kind === 'kampilan') { R.path([at(0.2), at(len * 0.6, 0.1), at(len, -0.1)], 0.65, '#d5d9dc', 0.25); if (kind === 'kampilan') R.line(at(len - 0.3), at(len + 0.2), 0.7, '#c0322a', 0.26); }
  else if (kind === 'espada') { R.path([at(0.2), at(len * 0.95)], 0.5, '#eef1f3', 0.25); R.line(at(0.25, -0.75), at(0.25, 0.75), 0.4, '#8b9097', 0.26); }
  else R.path([at(0.2), at(len * 0.5, kind === 'katana' ? 0.3 : 0.45), at(len, kind === 'talwar' ? -0.5 : -0.1)], 0.5, '#e6e9ec', 0.25);
}
function arms(R, L, w, o) {
  const { lean, walk, strike, guard, S, skin, col, seated } = o, bare = w.bare && L.tier <= 2 && !L.gen;
  const sl = bare && L.tier === 1 ? skin : L.gen ? shade(col, -0.2) : col, a = L.arms, R0 = [lean, S], sh = !!L.shield;
  const swing = walk * 0.9;
  const lh = sh ? [1.5 + strike * 0.5, -1.9, S - 2] : [0.6 - swing, -2.1, S - 2.7]; // left hand
  let rh = [0.6 + swing, 2.1, S - 2.6];
  const lead = strike || guard;
  if (seated && L.mount === 'horse' && L.cls !== 'harcher') { // lance or sword from the saddle
    if (L.gen && L.role !== 1) { rh = strike > 0.7 ? [2.6, 1.9, S - 0.6] : strike ? [0.2, 2.2, S + 1.8] : [1.2, 2.2, S - 1.2]; blade(R, a, rh, strike > 0.7 ? 0.95 : strike ? -0.3 : 0.25, strike > 0.7 ? -0.3 : 1); }
    else {
      rh = lead ? [0.8 + strike * 1.4, 2.0, S - 2.2] : [0.6, 2.1, S - 1.8];
      const p0 = lead ? [rh[0] - 5, 2.0, S - 1.5] : [0.4, 2.1, 0.6], p1 = lead ? [rh[0] + 12, 1.6, S - 3.6] : [1.6, 2.2, S + 9];
      R.line(p0, p1, 0.6, '#b08a52', 0.22); const tip = lead ? [p1[0] + 1.8, 1.55, p1[2] - 0.25] : [p1[0] + 0.2, 2.2, p1[2] + 1.8]; R.line(p1, tip, 0.75, '#e6e9ec', 0.23);
      if (L.cul === 'stepa' || L.cul === 'persia' || L.tier >= 3) { const b = lead ? [p1[0] - 2.6, 1.7, p1[2] + 0.35] : [p1[0] - 0.3, 2.2, p1[2] - 2.6]; R.poly([p1, b, lead ? [p1[0] - 2.4, 1.7, p1[2] - 1.6] : [p1[0] - 2.6, 2.2, p1[2] - 1.4]], L.col, 0.2); } // pennon
    }
    arm(R, 1, R0, rh, sl, skin); arm(R, -1, R0, [2.2, -1.2, S - 3], sl, skin);
    if (sh) shieldPlate(R, L, [0.6, -2.7, S - 2.4], -1.2);
    return;
  }
  if (a === 'spear' || a === 'naginata') {
    const len = L.cul === 'jepang' && a === 'spear' ? 16 : a === 'naginata' ? 12.5 : 14;
    if (lead) {
      const e = strike * 3 - 1; rh = [e * 0.6 + 0.2, 1.7, S - 1.9];
      const p0 = [e - len * 0.36, 1.7, S - 1.5], p1 = [e + len * 0.62, 1.3, S - 2.2];
      R.line(p0, p1, 0.48, '#8a6238', 0.22); tip(R, L, a, p1, [1, 0, -0.08]);
      if (!sh) lh[0] = e * 0.6 + 2.4, lh[1] = 0.2, lh[2] = S - 2.0;
    } else { rh = [1.0, 2.2, S - 1.7]; const p1 = [0.9 - swing * 0.6, 2.2, len]; R.line([1.1 + swing * 0.3, 2.2, 0.3], p1, 0.48, '#8a6238', 0.22); tip(R, L, a, p1, [0, 0, 1]); }
    arm(R, 1, R0, rh, sl, skin); arm(R, -1, R0, lh, sl, skin);
    if (sh) shieldPlate(R, L, [lead ? 2.3 : 1.5, -1.6, S - 2.6], lead ? 0 : -0.45);
    return;
  }
  if (a === 'bow' || a === 'yumi' || L.cls === 'harcher') {
    const big = a === 'yumi' || (L.cls === 'harcher' && L.cul === 'jepang'), hb = big ? 5 : 3.3, lo = big ? 2.6 : 3.1;
    const aim = guard || strike, sd = L.cls === 'harcher' ? -1 : -1;
    const g = aim ? [2.6, sd * 0.9, S - 0.4] : [1.2, sd * 2.0, S - 2.3], tz = aim ? 1 : 0.85, tf = aim ? 0 : 0.5;
    const up = [g[0] - 1.1 + tf * hb * 0.6, g[1], g[2] + hb * tz], dn = [g[0] - 1.1 - tf * lo * 0.6, g[1], g[2] - lo * tz];
    R.path([up, [g[0] - 0.1 + tf, g[1], g[2] + hb * 0.55], g, [g[0] - 0.1 - tf, g[1], g[2] - lo * 0.55], dn], 0.55, big ? '#2a1a12' : '#7a4a1e', 0.2);
    rh = aim ? [-0.4, 1.2, S - 0.3] : [0.6 + swing, 2.1, S - 2.6];
    R.path(aim ? [up, [-0.3, 0.4, S - 0.3], dn] : [up, dn], 0.18, '#efe8d4', 0.19, true);
    if (aim) R.line([-0.3, 0.5, S - 0.3], [3.6, -0.9, S - 0.4], 0.3, '#e8dcc0', 0.21, true);
    arm(R, 1, R0, rh, sl, skin); arm(R, -1, R0, g, sl, skin);
    R.line([-1.5, 1.0, S - 3], [-1.7, 0.5, S + 0.8], 1.2, LEATHER, -0.1); for (const q of [-0.3, 0.3]) R.line([-1.7, 0.5 + q, S + 0.8], [-1.8, 0.5 + q, S + 1.7], 0.35, '#efe8d8', -0.1, true); // quiver
    return;
  }
  if (a === 'blowpipe') { const lv = guard || strike; rh = lv ? [2.4, 0.5, S + 0.9] : [1.0, 2.0, S - 2]; R.line(lv ? [0.9, 0, S + 1.3] : [1, 2, 0.4], lv ? [9.5, 0, S + 1.6] : [0.8, 2, 11], 0.55, '#6a4220', 0.22); arm(R, 1, R0, rh, sl, skin); arm(R, -1, R0, lv ? [4, -0.2, S + 1.1] : lh, sl, skin); return; }
  if (a === 'javelin') { const lv = guard || strike; rh = lv ? [-0.8, 2.1, S + 1.6] : [0.9, 2.1, S - 2]; R.line([rh[0] - 3, 2.1, rh[2] - (lv ? 0.6 : 0.2)], [rh[0] + 4.5, 2.1, rh[2] + (lv ? 0.9 : 0.3)], 0.45, '#8a6238', 0.22); arm(R, 1, R0, rh, sl, skin); arm(R, -1, R0, lh, sl, skin); return; }
  if (a === 'xbow' || a === 'gun') {
    const lv = guard || strike, z = lv ? S - 0.3 : S - 2.4, g = a === 'gun', f1 = lv ? (g ? 8 : 4.6) : (g ? 4.5 : 3.2), z1 = lv ? z : z + (g ? 4 : 2);
    R.line([-0.6, 0.9, z - 0.3], [2.2, 0.6, z + (z1 - z) * 0.4], 1.0, WOOD, 0.2); R.line([1.8, 0.65, z + (z1 - z) * 0.35], [f1, 0.4, z1], g ? 0.6 : 0.75, g ? '#4e525a' : WOOD, 0.21);
    if (!g) R.path([[f1 - 1.6, -2.4, z1 - 0.1], [f1 - 0.1, -0.9, z1], [f1, 0.4, z1], [f1 - 0.1, 1.7, z1], [f1 - 1.6, 3.1, z1 - 0.1]], 0.55, '#3a2616', 0.22);
    if (g && L.gunMatch !== false) R.ball([1.6, 0.9, z + 0.4], 0.28, 0.28, '#ff8a3a', 0.3, true);
    arm(R, 1, R0, [0.6, 1.4, z - 0.4], sl, skin); arm(R, -1, R0, [2.8, 0, z + (z1 - z) * 0.4 - 0.2], sl, skin); return;
  }
  if (a === 'crew' || L.cls === 'crew') { R.line([1.2, 2.1, 0.3], [0.8, 2.1, 9], 0.5, WOOD, 0.2); arm(R, 1, R0, [1.0, 2.0, S - 2], sl, skin); arm(R, -1, R0, lh, sl, skin); return; }
  // swords: raised, cut down, or held ready
  const st = strike > 0.7 ? [[2.7, 1.2, S - 1.4], 0.95, -0.25] : strike ? [[0.4, 1.9, S + 1.9], -0.35, 0.95] : guard ? [[1.7, 1.9, S - 1.2], 0.55, 0.85] : [[0.8 + swing, 2.2, S - 2.7], 0.8, -0.35];
  rh = st[0]; blade(R, a === 'twin' ? 'dao' : a, rh, st[1], st[2]);
  arm(R, 1, R0, rh, sl, skin);
  if (a === 'twin') { const l2 = strike > 0.7 ? [0.8, -1.9, S + 1.6] : strike ? [2.5, -1.2, S - 1.4] : guard ? [1.8, -1.8, S - 1] : [0.8 - swing, -2.2, S - 2.7]; blade(R, 'dao', l2, strike > 0.7 ? -0.3 : 0.8, strike > 0.7 ? 0.95 : strike ? -0.2 : guard ? 0.7 : -0.35); arm(R, -1, R0, l2, sl, skin); }
  else arm(R, -1, R0, lh, sl, skin);
  if (sh) shieldPlate(R, L, [lead ? 2.0 : 1.4, -1.9, S - 2.4], lead ? -0.1 : -0.5);
}
function tip(R, L, a, p, d) {
  const at = (k, o = 0) => [p[0] + d[0] * k, p[1] + (d[2] ? o : 0), p[2] + d[2] * k + (d[0] ? o : 0)];
  if (a === 'naginata') { R.path([p, at(1.6, 0.15), at(3.2, 0.9)], 0.62, '#e6e9ec', 0.24); return; }
  R.line(p, at(1.9), 0.7, '#e6e9ec', 0.24); R.line(at(1.6), at(2.5), 0.4, '#f6f8fa', 0.24);
  if (L.cul === 'tiongkok' || L.cul === 'korea') R.ball(at(-0.4), 0.7, 0.7, '#c8232a', 0.25); // tassel under the blade
  else if (L.cul === 'nusantara' && L.tier >= 3) R.ball(at(-0.3), 0.6, 0.5, GOLD, 0.25);
}

// ---------- foot, horse, elephant ----------
function foot(R, L, fr) {
  if (fr >= 8) { R.shadow(fr === 9 ? 3.6 : 2, 1.6, fr === 9 ? 0.8 : 3); R.fall = fr === 9 ? 1.42 : 0.75; man(R, { ...L, role: 0 }, 0); return; }
  R.shadow(1.6, 1.9, 7.5); man(R, L, fr);
}
const COAT = { nusantara: ['#8a5a34', '#5b3a22'], tenggara: ['#7d5230', '#a57a4a'], tiongkok: ['#6b4529', '#3c2a1e'], korea: ['#8a5f3a', '#d8d0c0'], jepang: ['#4a2f1e', '#7a4e2c'], india: ['#d9cfbd', '#7a4e2e'], persia: ['#5c3a24', '#cfc6b6'], stepa: ['#a87c4a', '#6e4a2a'], portugal: ['#6b4529', '#3c2a1e'] };
function rider(R, L, fr) {
  const dead = fr >= 8, gal = fr >= 1 && fr <= 4, ph = (fr - 1) / 4 * TAU, coat = L.role === 2 ? '#efe9dc' : (COAT[L.cul] || COAT.stepa)[L.role === 1 ? 1 : 0], dk = shade(coat, -0.35);
  R.shadow(6.4, 2.6, dead ? 1 : 8);
  if (dead) R.fall = 0;
  const z = dead ? 2.2 : 6 + (gal ? Math.abs(Math.sin(ph)) * 0.7 : 0), rear = fr === 6 ? 1.2 : 0;
  for (const [f, r, p] of [[4, 1.2, 0], [4.2, -1.2, 0.6], [-4, 1.2, 2.6], [-3.8, -1.2, 3.2]]) {
    const sw = gal ? Math.sin(ph + p) * 3 : 0, lift = gal ? Math.max(0, Math.cos(ph + p)) * 1.6 : 0;
    if (dead) R.line([f, r, 1.6], [f + 1, r > 0 ? 6 : 4.5, 0.6], 1.1, dk);
    else { const up = rear && f > 0 ? 2.4 : 0; R.line([f, r, z - 1], [f + sw * 0.5 + up * 0.5, r, 3 + lift * 0.6 + up], 1.5, dk); R.line([f + sw * 0.5 + up * 0.5, r, 3 + lift * 0.6 + up], [f + sw, r, 0.4 + lift + up], 1.0, '#2a1d14'); }
  }
  R.path([[-5.4, 0, z + 0.6], [-7, 0, z + (gal ? 0.6 : -0.8)], [-7.8 - (gal ? 0.8 : 0), 0, z - (gal ? 0.6 : 3)]], 1.2, dk, -0.1); // tail
  R.line([-3.8, 0, z], [3.8, 0, z + 0.2], 4.6, coat); // barrel
  const nz = dead ? 1.6 : z + 4.6 + rear;
  R.line([4.2, 0, z + 0.7], [6.8, 0, nz], 2.5, coat, 0.05); R.line([6.7, 0, nz + 0.1], [9.3, 0, nz - 1.5], 1.7, coat, 0.1); // neck and head
  R.line([3.8, 0, z + 2.6], [6.0, 0, nz + 1.2], 0.9, dk, 0.06); for (const s of [0.5, -0.5]) R.line([6.5, s, nz + 0.9], [6.5, s * 1.3, nz + 1.9], 0.5, dk, 0.08); // mane, ears
  if (dead) { R.of = -1; R.oz = 0; R.or = -4.5; R.fall = 1.42; man(R, { ...L, role: 0 }, 0); return; }
  const heavy = L.cls === 'hcav' || L.gen;
  if (heavy) { // horse armour: skirts over chest and quarters, chamfron on the face
    const c = L.gen ? '#8c2420' : L.cul === 'persia' || L.cul === 'india' ? '#8b9199' : shade(L.col, -0.25), e = L.gen ? GOLD : METAL;
    for (const s of [1, -1]) { R.poly([[-5.2, s * 1.9, z + 1.6], [4.6, s * 1.9, z + 1.6], [5, s * 2.4, z - 2.8], [-5.6, s * 2.4, z - 2.8]], c, s * 0.2); for (const q of [0.4, -1.1, -2.5]) R.line([-5.3, s * 2.25, z + q], [4.8, s * 2.25, z + q], 0.35, e, s * 0.25, true); }
    R.poly([[4.9, -1.8, z + 1.8], [4.9, 1.8, z + 1.8], [5.4, 1.9, z - 2.6], [5.4, -1.9, z - 2.6]], c, 0.15); R.line([7.0, 0, nz + 0.3], [9.1, 0, nz - 1.0], 1.1, e, 0.2);
  } else for (const s of [1, -1]) R.poly([[-2, s * 2, z + 2], [1.8, s * 2, z + 2], [2, s * 2.5, z - 1.2], [-2.3, s * 2.5, z - 1.2]], shade(L.col, -0.05), s * 0.2); // saddle cloth
  R.line([8.6, 0.6, nz - 1.2], [2, 0.8, z + 3], 0.25, '#2a1a10', 0.12, true); // reins
  R.of = -0.2; R.oz = z - 0.6; man(R, L, fr, true); R.of = R.oz = 0;
}

function elephant(R, L, fr) {
  const dead = fr >= 8, w = fr >= 1 && fr <= 4 ? Math.sin((fr - 1) / 4 * TAU) : 0, st = fr === 5 ? 0.5 : fr === 6 ? 1 : 0, arm = L.armoredEle || L.gen;
  R.shadow(10, 6, dead ? 1 : 15, 0.32);
  const G = '#8f8b86', D = '#6f6b67', z = dead ? 4 : 10.5;
  if (!dead) for (const [f, r, p] of [[6, 3.6, 1], [6, -3.6, -1], [-6, 3.6, -1], [-6, -3.6, 1]]) { R.line([f, r, z - 1], [f + w * 2.2 * p, r, 1.4], 4.2, D); R.line([f + w * 2.2 * p, r, 1.2], [f + w * 2.2 * p + 0.3, r, 1.0], 4.3, '#5d5955'); }
  R.line([-9.6, 0, z + 1], [-11, 0, z - 6], 0.9, D, -0.2); // tail
  R.line([-5, 0, z + 0.4], [4.5, 0, z + 1], 12, G); R.line([-5, -1.2, z + 3.8], [4, -1.2, z + 4.2], 4, 'rgba(255,255,255,0.12)', 0.01, true);
  R.ball([9.6, 0, z + 2.6], 4.5, 4.7, G, 0.1);
  for (const s of [1, -1]) R.plate([7.6, s * 3.9, z + 1.8], s * 0.9, [[-2.6, 2.6], [1.8, 3.2], [2.8, 0], [1, -3.6], [-1.6, -2.6]], '#7f7a75', '#86817c', null, 0.2);
  R.path([[13, 0, z + 1], [15, 0, z - 3], [15 + st * 3, w, z - 7 + st * 8]], 2.6, G, 0.2);
  for (const s of [1, -1]) { R.line([12.4, s * 1.8, z - 0.6], [16.4 + st, s * 2.5, z - 1.2 + st * 1.5], 1.1, '#f6f0e0', 0.25); if (arm) R.line([15.6 + st, s * 2.4, z - 1.1 + st * 1.4], [18.6 + st, s * 2.8, z - 0.2 + st * 1.7], 0.7, METAL, 0.27); R.ball([12, s * 2.6, z + 3.4], 0.5, 0.5, '#1a1410', 0.3, true); }
  if (dead) return;
  const cloth = L.gen ? '#8c2420' : shade(L.col, -0.05);
  for (const s of [1, -1]) {
    const c = arm ? (L.cul === 'persia' ? '#7d8690' : '#8b9098') : cloth;
    R.poly([[-7.5, s * 5.2, z + 4.6], [5.4, s * 5.2, z + 5], [5.8, s * 6.4, z - 4.2], [-8, s * 6.4, z - 4.2]], c, s * 0.4);
    if (arm) { for (const q of [3, 0.8, -1.4]) R.line([-7.6, s * 6.0, z + q], [5.6, s * 6.0, z + q], 0.4, '#4a4f57', s * 0.45, true); R.poly([[-3.6, s * 6.3, z + 3.6], [1.4, s * 6.3, z + 3.8], [1.4, s * 6.6, z - 3.4], [-3.6, s * 6.6, z - 3.4]], L.col, s * 0.5, true); }
    R.path([[-8, s * 6.5, z - 4.1], [-1, s * 6.6, z - 4.4], [5.8, s * 6.5, z - 4.1]], 0.8, GOLD, s * 0.52);
    for (const f of [-6.4, -3.2, 0, 3.2]) R.ball([f, s * 6.6, z - 5.0], 0.5, 0.7, GOLD, s * 0.55, true);
  }
  if (arm) { R.ball([10.6, 0, z + 4.4], 3.4, 2.8, '#8b9098', 0.3); R.ball([12.4, 0, z + 4.2], 1.0, 1.1, GOLD, 0.35, true); } else R.ball([10.8, 0, z + 5], 2.8, 1.7, cloth, 0.3); // headpiece
  // howdah: open battle platform, ornamented for the elite and the commander
  const hz = z + 6.6, a0 = -5.6, a1 = 2.6, b = 3.7, wall = arm ? '#8c2420' : '#7a5230', trim = arm ? GOLD : '#caa368', hh = arm ? 3.4 : 2.8;
  R.poly([[a0, -b, hz + hh], [a1, -b, hz + hh], [a1, -b, hz], [a0, -b, hz]], shade(wall, -0.2), -0.6);
  R.poly([[a0, -b, hz + hh], [a0, b, hz + hh], [a0, b, hz], [a0, -b, hz]], shade(wall, -0.1), -0.55 + (R.c < 0 ? 1.4 : 0));
  crewman(R, L, -3.6, -1.2, hz - 1.5, fr); crewman(R, L, 0.4, 1.0, hz - 1.5, fr);
  R.poly([[a1, -b, hz + hh], [a1, b, hz + hh], [a1, b, hz], [a1, -b, hz]], wall, 0.6 - (R.c < 0 ? 1.4 : 0) + (R.s > 0.5 ? 1.5 : 0));
  R.poly([[a0, b, hz + hh], [a1, b, hz + hh], [a1, b, hz], [a0, b, hz]], wall, R.c > 0 ? 1.8 : -0.5);
  R.line([a0, b, hz + hh], [a1, b, hz + hh], 0.7, trim, R.c > 0 ? 1.9 : -0.45); R.line([a1, -b, hz + hh], [a1, b, hz + hh], 0.7, trim, 0.7);
  if (arm) { // canopy on gilded posts, a parasol of rank for the commander
    const cz = hz + 11.5; for (const [f, r] of [[a0, -b], [a0, b], [a1, -b], [a1, b]]) R.line([f, r, hz + hh], [f, r, cz], 0.5, DGOLD, r > 0 ? 0.9 : -0.7);
    const C = R.P((a0 + a1) / 2, 0, cz), rx = 6.2, g = R.g, ow = R.ow, c1 = L.gen ? GOLD : L.col;
    R.add(C[2] + 6, p => { const e = p ? 0 : ow; g.fillStyle = p ? c1 : OUT; g.beginPath(); g.ellipse(C[0], C[1], rx + e, rx * 0.5 + e, 0, 0, Math.PI); g.quadraticCurveTo(C[0] - rx * 0.7, C[1] - 2.6 - e, C[0], C[1] - 5.6 - e * 2); g.quadraticCurveTo(C[0] + rx * 0.7, C[1] - 2.6 - e, C[0] + rx + e, C[1]); g.fill(); if (p) { g.strokeStyle = L.gen ? '#b5302a' : GOLD; g.lineWidth = 0.8; g.beginPath(); g.ellipse(C[0], C[1], rx, rx * 0.5, 0, 0.05, Math.PI - 0.05); g.stroke(); g.fillStyle = 'rgba(255,255,255,0.22)'; g.beginPath(); g.moveTo(C[0], C[1] - 5.4); g.lineTo(C[0] - 5.2, C[1]); g.lineTo(C[0] - 2, C[1] + 2.2); g.fill(); g.fillStyle = '#fff1c0'; g.beginPath(); g.arc(C[0], C[1] - 6, 0.7, 0, TAU); g.fill(); } });
  }
  R.of = 7.2; R.oz = z + 3; man(R, { ...L, gen: false, tier: 1, shield: null, arms: 'crew', cls: 'crew', role: 0, isle: '' }, 0, true); R.of = R.oz = 0; // mahout
}
function crewman(R, L, f, r, z, fr) { R.of = f; R.or = r; R.oz = z; man(R, { ...L, gen: L.gen && f < 0, role: L.gen && f < 0 ? 2 : 0, tier: Math.max(2, L.tier), cls: 'archer', arms: f < 0 && L.gen ? 'talwar' : L.cul === 'jepang' ? 'yumi' : 'bow', shield: null, mount: 'foot' }, fr >= 5 ? 7 : 0, true); R.of = R.or = R.oz = 0; }

// ---------- war machines (the crew are drawn as foot soldiers) ----------
function wheel(R, f, r, rad) { for (const [c, k] of [['#3e2b1a', 1], ['#7a5632', 0.72]]) R.poly(oval(rad * k, rad * k, 14).map(([a, z]) => [f + a, r, rad + z]), c, r > 0 ? 0.6 : -0.6, k < 1); R.poly(oval(rad * 0.26, rad * 0.26, 8).map(([a, z]) => [f + a, r, rad + z]), '#c9a35a', r > 0 ? 0.7 : -0.6, true); }
function machine(R, L) {
  R.shadow(8, 5, 6, 0.32);
  switch (L.machine) {
    case 'cetbang': // light bronze swivel gun on a post, dragon muzzle
      for (const s of [1, -1]) { R.line([-4, s * 3, 0.6], [0, 0, 4.4], 1.1, WOOD); R.line([4, s * 2.6, 0.6], [0, 0, 4.4], 1.1, WOOD); }
      R.line([-5, 0, 5.2], [6.5, 0, 6.6], 2.4, '#b8862e', 0.3); R.line([-4.6, 0, 5.9], [6, 0, 7.2], 0.7, '#f0cf7a', 0.31, true); for (const f of [-2, 1.6, 5]) R.ball([f, 0, 5.6 + f * 0.12], 1.5, 1.5, '#8f651c', 0.32);
      R.ball([7.6, 0, 6.9], 1.9, 1.7, '#d8a43c', 0.34); R.ball([8.6, 0, 6.8], 0.8, 0.8, '#1a120c', 0.36, true); for (const s of [1, -1]) R.line([7, s, 8], [6, s * 1.6, 9.4], 0.5, '#d8a43c', 0.35); R.line([-5, 0, 5.2], [-8, 0, 4.4], 0.8, WOOD, 0.2); break;
    case 'hwacha': // two-wheeled cart with a rack of fire arrows
      wheel(R, -1, -4.6, 3.4); R.line([-3, 2.4, 3], [-11, 2.4, 1], 0.8, WOOD); R.line([-3, -2.4, 3], [-11, -2.4, 1], 0.8, WOOD);
      R.poly([[-4, -4, 4], [4, -4, 7], [4, 4, 7], [-4, 4, 4]], '#7a5a36'); R.poly([[-4, 4, 4], [4, 4, 7], [4, 4, 11], [-4, 4, 8]], '#5e4326', 0.4); R.poly([[-4, -4, 8], [4, -4, 11], [4, 4, 11], [-4, 4, 8]], '#8a6840', 0.5); R.poly([[4, -4, 7], [4, 4, 7], [4, 4, 11], [4, -4, 11]], '#3a2a1a', 0.45);
      for (let r = -3; r <= 3; r += 1.5) for (const z of [8.1, 9.9]) { R.line([4, r, z], [6, r, z + 0.6], 0.35, '#e8dcc0', 0.6, true); R.ball([6, r, z + 0.6], 0.4, 0.4, '#c0322a', 0.62, true); }
      wheel(R, -1, 4.6, 3.4); break;
    case 'manjanik': // counterweight trebuchet
      for (const s of [1, -1]) { R.line([-6, s * 3.4, 0.6], [6, s * 3.4, 0.6], 1.2, '#5a3e22'); R.line([-4.6, s * 3.4, 0.6], [0, s * 2.4, 12], 1.1, '#6b4a2a', s * 0.2); R.line([4.6, s * 3.4, 0.6], [0, s * 2.4, 12], 1.1, '#6b4a2a', s * 0.2); }
      R.line([5, 0, 8], [-10, 0, 17], 1.2, '#8a6438', 0.1); R.poly([[3.4, -1.8, 8.6], [6.6, -1.8, 8.6], [6.6, 1.8, 8.6], [6.6, 1.8, 4.4], [3.4, 1.8, 4.4]], '#5e5b55', 0.3); R.path([[-10, 0, 17], [-10.6, 0, 11], [-8.6, 0, 9]], 0.4, '#d8c8a0', 0.1); R.ball([-8.6, 0, 8.6], 1.1, 1.1, '#8a8680', 0.15); break;
    case 'rocketbox': // Ming box launchers of fire arrows on a barrow
      wheel(R, -1, -4.4, 3);
      for (const r of [-2, 2]) { R.poly([[-4, r - 1.8, 4], [-4, r + 1.8, 4], [3, r + 1.8, 7], [3, r - 1.8, 7]], '#6b3a24', 0); R.poly([[-4, r + 1.8, 4], [3, r + 1.8, 7], [3, r + 1.8, 10.6], [-4, r + 1.8, 7.6]], '#8c2f22', 0.3); R.poly([[-4, r - 1.8, 7.6], [3, r - 1.8, 10.6], [3, r + 1.8, 10.6], [-4, r + 1.8, 7.6]], '#a8402c', 0.35); R.poly([[3, r - 1.8, 7], [3, r + 1.8, 7], [3, r + 1.8, 10.6], [3, r - 1.8, 10.6]], '#241812', 0.4); for (const q of [-1, 0, 1]) R.ball([3.4, r + q, 8.8], 0.45, 0.45, '#e8b04a', 0.5, true); }
      wheel(R, -1, 4.4, 3); R.line([-4, 0, 4], [-10, 0, 2], 0.8, WOOD); break;
    default: // great cannon on a wheeled carriage
      wheel(R, 0, -3.8, 3.4); R.line([-8.5, 0, 1.2], [1, 0, 4], 2.4, '#5a4128'); R.line([-5, 0, 4.6], [9.5, 0, 6.2], 3.4, '#3a3e46', 0.2); R.line([-4.6, 0, 5.7], [9, 0, 7.2], 0.8, '#8a909a', 0.22, true);
      for (const f of [-3.6, 1, 5.4]) R.line([f, 0, 4.7 + f * 0.11], [f + 0.5, 0, 4.8 + f * 0.11], 4.1, L.cul === 'india' || L.cul === 'persia' ? '#a67c2a' : '#24272d', 0.21); R.ball([10, 0, 6.3], 2.1, 2.1, '#24272d', 0.25); R.ball([10.7, 0, 6.3], 1.1, 1.1, '#0a0a0c', 0.3, true); wheel(R, 0, 3.8, 3.4);
  }
}
