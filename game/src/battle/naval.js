// Pertempuran laut: tiap unit menumpang satu kapal. Tanpa DOM, tanpa acak selain makeRng, langkah tetap SEA.step detik.
// Tampilan (battle/naval-view.js dan battle3d/sea3d.js) hanya membaca. Hasil otomatis menjalankan simulasi yang sama dengan AI di kedua pihak.
// Arah: x ke kanan, y ke bawah; sudut 0 menghadap kanan. Penyerang (pihak 0) mulai di bawah.
import { T, L } from '../i18n/index.js';
import { GUARD_AFLOAT, UNITS, RANGED } from '../data/units.js';
import { factionMods, FACTIONS } from '../data/factions.js';
import { GEN_TRAITS, addFx } from '../data/traits.js';
import { ABOARD, BOARD, BOWS, FIRE, FLEETS, GRADE, GUNS, NERVE, OARS, RAM, RESCUE, ROWERS, SEA, SEAMAN, SHIPS, WIND } from '../data/naval.js';
import { clamp, makeRng } from '../core/util.js';
import * as CM from './combat-math.js';
import { NavalAI } from './naval-ai.js';

export const DT = SEA.step;
const TAU = Math.PI * 2;
export const turnBy = (from, to) => { let d = (to - from) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
// Pengali laju kapal layar menurut sudut antara haluan dan arah tujuan angin.
export function windPush(ship, heading, wind) { const c = Math.cos(heading - wind.a), v = 0.55 + 0.45 * wind.v; return (c >= 0 ? WIND.beam + (WIND.with - WIND.beam) * c : WIND.beam + (WIND.beam - ship.up) * c) * v; }
export const shipOf = (culture, t) => SHIPS[shipKey(culture, t)];
export const shipKey = (culture, t) => { const [sail, oar] = FLEETS[culture] || FLEETS.nusantara; return ROWERS.includes(UNITS[t].cls) ? oar : sail; };
// Seberapa baik satu unit bertempur di geladak, untuk perkiraan kekuatan.
export const deckPower0 = def => ABOARD[def.cls] ?? 1;
// Jumlah meriam yang siap di satu kapal: butuh teknologi Mesiu, kecuali kerajaan cetbang; unit artileri membawa miliknya sendiri.
export const gradeOf = def => def.rank || def.tier; // mutu pasukan menentukan kapalnya, lihat GRADE
export const gunsOf = (ship, def, men, techs, fx) => (techs?.includes('mesiu') || fx?.cetbang ? Math.max(1, Math.round(ship.guns * GRADE.guns[gradeOf(def)])) : 0) + (def.cls === 'art' ? Math.ceil(men / (def.crewPer || 8)) : 0);

// Jarak terdekat dua lambung, masing-masing garis tengah bertepi bulat. Mengembalikan celah di antara keduanya.
function pointGap(px, py, s) { const c = Math.cos(s.a), n = Math.sin(s.a), h = s.half, k = clamp((px - s.x) * c + (py - s.y) * n, -h, h); return Math.hypot(px - s.x - c * k, py - s.y - n * k); }
export function hullGap(a, b) {
  const ac = Math.cos(a.a) * a.half, as = Math.sin(a.a) * a.half, bc = Math.cos(b.a) * b.half, bs = Math.sin(b.a) * b.half;
  const rx = b.x - a.x, ry = b.y - a.y, den = ac * bs - as * bc; if (Math.abs(den) > 1e-6) { const t = (rx * bs - ry * bc) / den, u = (rx * as - ry * ac) / den; if (Math.abs(t) <= 1 && Math.abs(u) <= 1) return -a.rad - b.rad; }
  return Math.min(pointGap(a.x + ac, a.y + as, b), pointGap(a.x - ac, a.y - as, b), pointGap(b.x + bc, b.y + bs, a), pointGap(b.x - bc, b.y - bs, a)) - a.rad - b.rad;
}

export class NavalSim {
  constructor(setup) {
    const N = setup.naval || {};
    this.rng = makeRng(setup.seed || 7); this.time = 0; this.phase = 'deploy'; this.over = false; this.winner = null; this.retreated = null; this.timeLimit = setup.timeLimit || SEA.limit;
    this.ships = []; this.links = []; this.pending = []; this.events = []; this.messages = []; this.prizes = [0, 0];
    this.wind = { a: N.wind?.a ?? 0, v: N.wind?.v ?? 1, a0: N.wind?.a ?? 0, v0: N.wind?.v ?? 1, p: this.rng() * TAU, q: this.rng() * TAU }; this.rain = !!N.rain; this.season = N.season || 'timur';
    this.sides = setup.sides.map((sd, i) => {
      const g = sd.units.find(u => u.general), fx = addFx(addFx({}, sd.fx || factionMods(sd.faction)), g?.genFx || (g?.genTrait ? GEN_TRAITS[g.genTrait]?.fx : null));
      return { ...sd, index: i, fx, sea: clamp((sd.sea ?? SEAMAN.base) - SEAMAN.base, -2, SEAMAN.most), flag: null, genDead: false, aiCtl: null };
    });
    for (const sd of this.sides) for (const u of sd.units) this.addShip(sd, u);
    for (const sd of this.sides) { sd.start = this.ships.filter(s => s.side === sd.index).length; this.deploy(sd.index); if (!sd.isPlayer) sd.aiCtl = new NavalAI(this, sd.index); }
  }
  addShip(sd, src) {
    const own = UNITS[src.t], def = own.mount === 'ele' && own.general ? { ...own, ...GUARD_AFLOAT } : own, heads = def.men / own.men, culture = src.culture || FACTIONS[src.faction || sd.faction]?.culture || def.culture, key = shipKey(culture, src.t), K = SHIPS[key], fx = sd.fx, men = Math.max(1, Math.round(src.men * heads)), xp = src.xp || 0, skill = 1 + SEAMAN.hull * sd.sea;
    const aboard = ABOARD[def.cls] ?? 1, zirah = sd.techs?.includes('zirah') && def.tier >= 2 ? 8 : 0, ranged = RANGED.has(def.cls) && def.cls !== 'art' && def.range ? def : null;
    const s = {
      id: this.ships.length + 1, side: sd.index, src, def, key, ship: K, rig: K.rig, isGen: !!src.general, name: src.general ? `${L(K.name)} (${src.genName || T('Panglima')})` : `${L(K.name)}: ${def.name}`,
      men, startMen: men, heads, fight: aboard, hull: K.hull * skill * GRADE.hull[gradeOf(own)], maxHull: K.hull * skill * GRADE.hull[gradeOf(own)], sail: 1, fire: 0, spd: K.spd * GRADE.spd[gradeOf(own)] * (1 + SEAMAN.spd * sd.sea), half: (K.len - K.beam) / 2, rad: K.beam / 2,
      atk: def.atk + xp * 3 + (fx.atk || 0) + (fx.coastMor || 0) * 0.4, defn: def.def + xp * 3 + (fx.def || 0), arm: def.arm + zirah, mor: def.mor + xp * 4 + (fx.mor || 0) + (fx.coastMor || 0) + SEAMAN.mor * sd.sea + (sd.techs?.includes('formasi') ? 5 : 0),
      ranged, reach: ranged ? ranged.range * BOWS.scale : 0, acc: ranged ? ranged.acc * (1 + (fx.acc || 0)) : 0, ammo: ranged ? ranged.ammo : 0, load: 1 + this.rng() * 3,
      guns: gunsOf(K, def, men, sd.techs, fx), powder: GUNS.shots, gunLoad: [4 + this.rng() * 8, 4 + this.rng() * 8], heavy: sd.techs?.includes('meriam') || def.cls === 'art' && def.tier >= 3,
      x: 0, y: 0, a: 0, px: 0, py: 0, pa: 0, v: 0, tired: 0, trim: 0,
      state: 'ready', order: null, stance: 'tembak', run: false, flame: false, holds: 0, cut: 0, free: 0, ramT: 0, backT: 0, stunT: 0, nerve: 60, breakT: 0, foe: null, thinkT: this.rng(), 
      kills: 0, shock: 0, sinkT: 0, by: null, escaped: false, selected: false,
    };
    s.nerve = s.mor; if (K.rig === 'dayung') s.stance = K.ram >= 1 ? 'tubruk' : 'naik'; if (s.isGen) sd.flag = s; this.ships.push(s); return s;
  }
  // Barisan awal: kapal dayung di depan, kapal layar penembak di tengah, panglima dan pengangkut di belakang.
  deploy(side) {
    const mine = this.ships.filter(s => s.side === side), fwd = side ? 1 : -1, row = s => s.isGen || !s.fight || s.fight < 0.75 && !s.guns ? 2 : s.rig === 'dayung' ? 0 : 1, rows = [[], [], []]; for (const s of mine) rows[row(s)].push(s);
    let back = 0; for (const list of rows) { if (!list.length) continue; const per = Math.floor((SEA.w - 260) / SEA.gap); list.forEach((s, i) => { const r = Math.floor(i / per), n = Math.min(per, list.length - r * per), c = i % per; s.x = SEA.w / 2 + (c - (n - 1) / 2) * SEA.gap; s.y = SEA.h / 2 - fwd * (SEA.start + (back + r) * SEA.row - (side ? 0 : 0)); s.a = fwd * Math.PI / 2; this.snap(s); }); back += Math.ceil(list.length / per); }
  }
  snap(s) { s.y = clamp(s.y, 30, SEA.h - 30); s.px = s.x; s.py = s.y; s.pa = s.a; }
  begin() { this.phase = 'battle'; this.say(T('Pertempuran laut dimulai!')); this.ev({ t: 'begin' }); for (const sd of this.sides) if (sd.fx.terror) for (const s of this.ships) if (s.side !== sd.index) s.mor -= sd.fx.terror; }
  ev(e) { if (this.events.length < 400) this.events.push(e); }
  say(text, side = null) { this.messages.push({ t: this.time, text, side }); if (this.messages.length > 30) this.messages.shift(); }
  alive(s) { return !!s && (s.state === 'ready' || s.state === 'flee'); }
  active(s) { return !!s && s.state === 'ready'; }

  // ---------- perintah (pemain dan AI) ----------
  orderMove(s, x, y, a = null) {
    if (!this.active(s)) return; x = clamp(x, 20, SEA.w - 20); y = clamp(y, 20, SEA.h - 20);
    if (this.phase === 'deploy') { s.x = x; s.y = s.side ? Math.min(y, SEA.h / 2 - 180) : Math.max(y, SEA.h / 2 + 180); if (a !== null) s.a = a; this.snap(s); return; }
    if (s.holds && !s.cut) { s.cut = BOARD.cut; this.ev({ t: 'cut', x: s.x, y: s.y, side: s.side }); } s.order = { type: 'move', x, y, a };
  }
  orderAttack(s, target, stance = s.stance) { if (!this.active(s) || !this.alive(target) || this.phase === 'deploy') return; if (s.holds && target.side !== s.side && !this.linked(s, target) && !s.cut) s.cut = BOARD.cut; s.stance = stance; s.order = { type: 'attack', target }; }
  orderHalt(s) { s.order = null; s.run = false; }
  setStance(s, k) { s.stance = k; }
  retreat(side) { if (this.over) return; this.retreated = side; for (const s of this.ships) if (s.side === side && s.state === 'ready') this.flee(s, true); this.finish(1 - side); }

  // ---------- satu langkah ----------
  step() {
    if (this.over || this.phase !== 'battle') return; this.time += DT;
    for (const s of this.ships) { s.px = s.x; s.py = s.y; s.pa = s.a; }
    this.wind.a = this.wind.a0 + Math.sin(this.time / 47 + this.wind.p) * WIND.veer; this.wind.v = clamp(this.wind.v0 + Math.sin(this.time / 31 + this.wind.q) * WIND.gust, 0.4, 1.5);
    for (const sd of this.sides) sd.aiCtl?.update(DT);
    for (const s of this.ships) if (this.alive(s)) this.sailShip(s); else this.wreck(s);
    this.touch(); this.shoot(); this.land(); this.decks(); this.burn();
    for (const s of this.ships) if (this.alive(s)) this.nerve(s);
    this.checkEnd();
  }
  wreck(s) { if (s.state === 'sunk' && s.sinkT < 60) s.sinkT += DT; if (s.state === 'gone') return; s.x += Math.cos(this.wind.a) * WIND.drift * DT; s.y += Math.sin(this.wind.a) * WIND.drift * DT; }
  // Haluan dan laju yang diinginkan: [sudut, bagian laju 0..1].
  want(s) {
    if (s.state === 'flee') { const edge = s.side ? -1 : 1, d = Math.abs(Math.cos(this.wind.a)) > 0.8 && s.rig === 'layar' ? this.wind.a : edge * Math.PI / 2; return [Math.atan2(Math.sin(d) + edge * 0.7, Math.cos(d)), 1]; }
    if (s.backT > 0) return [s.a, -0.6];
    const o = s.order; if (!o) return [s.a, 0];
    if (o.type === 'move') { const d = Math.hypot(o.x - s.x, o.y - s.y); if (d < 14) { if (o.a !== null && Math.abs(turnBy(s.a, o.a)) > 0.06) return [o.a, 0.25]; s.order = null; return [s.a, 0]; } return [Math.atan2(o.y - s.y, o.x - s.x), clamp(d / 45, 0.35, 1)]; }
    const t = o.target; if (!this.alive(t)) { s.order = null; return [s.a, 0]; }
    const dx = t.x - s.x, dy = t.y - s.y, d = Math.hypot(dx, dy), to = Math.atan2(dy, dx);
    if (s.stance === 'tembak') {
      const reach = Math.max(s.guns ? GUNS.range : 0, s.ammo > 0 ? s.reach : 0); if (!reach) return d > 120 ? [to, 1] : [to + Math.PI, 0.6];
      if (d > reach * 0.72) return [to, 1];
      const guns = s.guns && s.rig === 'layar', edge = guns ? Math.PI / 2 : 0; // sisi lambung menghadap lawan, atau haluan bagi kapal dayung
      if (d < reach * 0.5 && t.stance !== 'tembak' && s.fight * s.men < t.fight * t.men * 2) return [this.away(s, to), 1]; // menjauh dari lawan yang ingin naik, searah angin bila bisa
      if (guns) { const l = to + edge, r = to - edge, k = Math.abs(turnBy(s.a, l)) - Math.abs(turnBy(s.a, r)); return [(Math.abs(k) < 0.2 ? windPush(s.ship, l, this.wind) > windPush(s.ship, r, this.wind) : k < 0) ? l : r, 0.45]; } // sama dekat: pilih yang searah angin
      return [to, 0.05];
    }
    const lead = Math.min(18, d / Math.max(4, s.v + 2)), ax = t.x + Math.cos(t.a) * t.v * lead, ay = t.y + Math.sin(t.a) * t.v * lead; // memotong jalan lawan
    if (s.stance === 'tubruk' && s.ramT > 0) return [to + Math.PI, 0.7]; // mengambil ancang-ancang
    if (s.stance === 'tubruk') s.run = d < 210 && s.tired < 0.85; else s.run = d < 120 && s.tired < 0.7;
    return [Math.atan2(ay - s.y, ax - s.x), s.stance === 'naik' && d < 40 ? 0.7 : 1];
  }
  away(s, to) { if (s.rig === 'dayung') return to + Math.PI; let best = to + Math.PI, top = 0; for (const k of [0, -0.8, 0.8]) { const h = to + Math.PI + k, v = windPush(s.ship, h, this.wind) * Math.cos(k * 0.6); if (v > top + 0.02) { top = v; best = h; } } return best; }
  sailShip(s) {
    const K = s.ship; s.ramT = Math.max(0, s.ramT - DT); s.backT = Math.max(0, s.backT - DT); s.stunT = Math.max(0, s.stunT - DT); s.free = Math.max(0, s.free - DT); s.shock = Math.max(0, s.shock - DT * 0.5);
    if (s.holds) { s.v *= 0.9; s.trim += (0 - s.trim) * 0.03; s.tired = Math.max(0, s.tired - OARS.rest * DT); s.x += Math.cos(this.wind.a) * WIND.drift * DT; s.y += Math.sin(this.wind.a) * WIND.drift * DT; return; }
    let [head, power] = this.want(s); if (s.stunT > 0) power = 0;
    if (power > 0) head = this.steerClear(s, head);
    let top; if (s.rig === 'dayung') {
      const sprint = s.run && power > 0.9 || s.state === 'flee' && s.tired < 0.9; top = s.spd * (sprint ? OARS.sprint : 1) * (1 - (1 - OARS.weak) * s.tired ** 2);
      s.tired = clamp(s.tired + (power === 0 ? -OARS.rest : sprint ? OARS.tire : OARS.cruise * Math.abs(power)) * DT, 0, 1);
    } else top = s.spd * windPush(K, s.a, this.wind) * (0.3 + 0.7 * s.sail) * (power < 0 ? 0.3 : 1);
    const crew = clamp(s.men / Math.max(1, s.startMen * 0.4), 0.5, 1), goal = top * power * crew; s.v += clamp(goal - s.v, -1.7 * DT, (s.rig === 'dayung' ? 1.25 : 0.75) * DT);
    const grip = 0.35 + 0.65 * clamp(Math.abs(s.v) / (s.spd * 0.7), 0, 1), rate = K.turn * grip * (s.stunT > 0 ? 0.2 : 1), d = turnBy(s.a, head); if (power >= 0) s.a += clamp(d, -rate * DT, rate * DT); s.trim += ((power > 0.1 ? 1 : 0.35) - s.trim) * 0.04;
    s.x += Math.cos(s.a) * s.v * DT; s.y += Math.sin(s.a) * s.v * DT;
    if (s.x < 6 || s.x > SEA.w - 6 || s.y < 6 || s.y > SEA.h - 6) { if (s.state === 'flee') { s.state = 'gone'; s.escaped = true; s.selected = false; this.say(T('{0} lolos dari pertempuran.', s.name), s.side); } else { s.x = clamp(s.x, 6, SEA.w - 6); s.y = clamp(s.y, 6, SEA.h - 6); } }
  }
  // Belok sedikit bila kapal kawan ada di depan haluan.
  steerClear(s, head) {
    let push = 0; for (const o of this.ships) { if (o === s || o.side !== s.side || o.state === 'gone' || o.state === 'sunk' && o.sinkT > 8) continue; const dx = o.x - s.x, dy = o.y - s.y, r = s.half + o.half + s.rad + o.rad + 14; if (dx * dx + dy * dy > r * r) continue; const at = turnBy(head, Math.atan2(dy, dx)); if (Math.abs(at) < 1.1) push += (at >= 0 ? -1 : 1) * (1.1 - Math.abs(at)) * 0.8; }
    return head + clamp(push, -0.9, 0.9);
  }
  linked(a, b) { return this.links.find(l => l.a === a && l.b === b || l.a === b && l.b === a) || null; }

  // ---------- bersentuhan: tubruk, kait, dan saling dorong ----------
  touch() {
    const L0 = this.ships; for (let i = 0; i < L0.length; i++) { const a = L0[i]; if (a.state === 'gone' || a.state === 'sunk' && a.sinkT > 6) continue; for (let j = i + 1; j < L0.length; j++) {
      const b = L0[j]; if (b.state === 'gone' || b.state === 'sunk' && b.sinkT > 6) continue; const dx = b.x - a.x, dy = b.y - a.y, r = a.half + b.half + a.rad + b.rad + BOARD.gap; if (dx * dx + dy * dy > r * r) continue;
      const gap = hullGap(a, b), foes = a.side !== b.side && this.alive(a) && this.alive(b), link = foes && this.linked(a, b);
      if (foes && !link && gap < 0.4) { const va = a.v, vb = b.v, A = this.canRam(a, b), B = this.canRam(b, a); if (A) this.ram(a, b, va, vb); if (B) this.ram(b, a, vb, va); }
      if (foes && !link && gap < BOARD.gap) this.grapple(a, b);
      if (gap < 0) { // lambung tidak saling menembus
        const d = Math.hypot(dx, dy) || 1, k = Math.min(2.2, -gap) * 0.25, wa = b.maxHull / (a.maxHull + b.maxHull); a.x -= dx / d * k * wa; a.y -= dy / d * k * wa; b.x += dx / d * k * (1 - wa); b.y += dy / d * k * (1 - wa);
        if (!link) { if (a.v > 1.5) a.v *= 0.94; if (b.v > 1.5) b.v *= 0.94; }
      }
    } }
  }
  // Hanya haluan yang menubruk, dan hanya bila lajunya cukup.
  canRam(a, b) {
    if (a.ramT > 0 || !this.active(a) || a.v < RAM.speed || a.holds || a.v - b.v * Math.cos(a.a - b.a) < RAM.speed) return false;
    return pointGap(a.x + Math.cos(a.a) * (a.half + a.rad), a.y + Math.sin(a.a) * (a.half + a.rad), b) <= b.rad + 2.5;
  }
  ram(a, b, va, vb) {
    const bx = a.x + Math.cos(a.a) * (a.half + a.rad), by = a.y + Math.sin(a.a) * (a.half + a.rad), side = Math.abs(Math.sin(a.a - b.a)), close = va - vb * Math.cos(a.a - b.a), flat = side < 0.5;
    const dmg = RAM.dmg * close ** 2 * (a.ship.ram >= 0.6 ? a.ship.ram : a.ship.ram * RAM.sail) * (flat ? RAM.head : 0.55 + 0.45 * side) * Math.sqrt(a.maxHull / 600) / b.ship.stout;
    b.hull -= dmg; a.hull -= dmg * RAM.self * (flat ? 3 : 1) * b.ship.stout; const men = Math.min(b.men - 1, Math.round(b.men * RAM.men * Math.min(2, dmg / 200) * this.rng())); this.lose(b, men, a);
    b.shock += RAM.shock * Math.min(1.5, dmg / 220); b.stunT = Math.max(b.stunT, 2.5); a.ramT = RAM.rest; a.v *= 0.25; if (a.stance === 'tubruk') a.backT = RAM.back; this.ev({ t: 'ram', x: bx, y: by, side: a.side, power: Math.min(1, dmg / 350), a: a.id, b: b.id });
    if (a.isGen || b.isGen || dmg > 260) this.say(T('{0} menubruk {1}!', a.name, b.name)); this.check(b, a); this.check(a, b);
  }
  grapple(a, b) {
    const eager = (s, t) => this.active(s) && s.stance === 'naik' && !s.free && !s.backT && !s.cut && (s.order?.type === 'attack' ? s.order.target === t : !s.order) && s.fight > 0;
    if (!(eager(a, b) || eager(b, a)) || a.holds >= BOARD.most || b.holds >= BOARD.most || Math.hypot(Math.cos(a.a) * a.v - Math.cos(b.a) * b.v, Math.sin(a.a) * a.v - Math.sin(b.a) * b.v) > 9) return;
    this.links.push({ a, b, t: this.time, by: eager(a, b) ? a : b }); a.holds++; b.holds++; this.ev({ t: 'grapple', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, side: a.side, a: a.id, b: b.id });
  }
  unlink(l) { const i = this.links.indexOf(l); if (i < 0) return; this.links.splice(i, 1); for (const s of [l.a, l.b]) { s.holds--; if (!s.holds) { s.cut = 0; s.free = Math.max(s.free, 2); } } }

  // ---------- tembakan ----------
  shoot() {
    for (const s of this.ships) {
      if (!this.active(s)) continue; s.load -= DT; s.gunLoad[0] -= DT; s.gunLoad[1] -= DT;
      if ((s.thinkT -= DT) <= 0 || !this.alive(s.foe)) { s.thinkT = 1; s.foe = this.nearest(s); }
      const near = s.order?.type === 'attack' && this.alive(s.order.target) ? s.order.target : s.foe; if (!near) continue;
      if (s.ammo > 0 && s.load <= 0) this.volley(s, this.dist(s, near) <= s.reach ? near : s.foe);
      if (s.guns) this.cannon(s, near);
    }
  }
  dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
  nearest(s) { let best = null, top = 1e9; for (const e of this.ships) if (e.side !== s.side && this.alive(e)) { const d = this.dist(s, e) + (this.linked(s, e) ? -60 : 0) + (e.state === 'flee' ? 90 : 0); if (d < top) { top = d; best = e; } } return best; }
  volley(s, t) {
    if (!t) return; const d = this.dist(s, t); if (d > s.reach || s.def.fire && this.rain && this.rng() < (s.def.rainFail || 0)) { if (d <= s.reach) s.load = s.def.reload; return; }
    const D = s.def, men = s.men * s.fight * (s.holds ? 0.45 : BOWS.share * GRADE.room[gradeOf(D)]), shots = D.shots ? D.shots * (s.men / D.men) * 0.35 : men, fire = s.flame && !D.fire;
    const p = clamp(s.acc * BOWS.hit * (1 + BOWS.wind * this.wind.v * Math.cos(Math.atan2(t.y - s.y, t.x - s.x) - this.wind.a)) * (1 - 0.55 * d / s.reach) * Math.max(0.3, 1 - BOWS.cover * t.ship.high) * (1 - (t.def.shield || 0) * 0.5), 0.02, 0.8), lethal = CM.lethality(D.mleth, t.arm), kill = lethal + (1 - lethal) * Math.min(1, CM.meanDamage(D.mdmg * D.rdmg, D.rap || 0, t.arm) / t.def.hp);
    const mean = shots * p * kill * (fire ? BOWS.fire.kills : 1), dead = Math.floor(mean * (0.7 + 0.6 * this.rng()) + this.rng()), fly = 0.35 + d / (D.fire ? 180 : 62);
    this.pending.push({ at: this.time + fly, s, t, dead, burn: (fire ? BOWS.fire.set : D.fire ? BOWS.fire.set * BOWS.gun : 0) * shots * p * 2.4 * (this.rain ? BOWS.fire.rain : 1), hull: 0 });
    this.ev({ t: 'volley', from: s.id, to: t.id, side: s.side, cls: D.cls, n: Math.round(shots), fire, secs: fly }); s.ammo--; s.load = D.reload * (0.9 + 0.2 * this.rng());
  }
  cannon(s, near) {
    const oar = s.rig === 'dayung', pick = side => { // lawan terdekat di dalam sudut tembak
      let best = null, top = GUNS.range; for (const e of near.side === s.side ? [] : this.ships) { if (e.side === s.side || !this.alive(e)) continue; const d = this.dist(s, e); if (d >= top) continue; const at = turnBy(s.a, Math.atan2(e.y - s.y, e.x - s.x)); if (oar ? Math.abs(at) > GUNS.bow : Math.abs(Math.abs(at) - Math.PI / 2) > GUNS.arc || (at > 0) !== (side === 1)) continue; top = d; best = e; }
      return best;
    };
    for (let side = 0; side < (oar ? 1 : 2); side++) {
      if (s.gunLoad[side] > 0) continue; const t = pick(side); if (!t) { s.gunLoad[side] = 0.4; continue; }
      const d = this.dist(s, t), p = (GUNS.near + (GUNS.far - GUNS.near) * d / GUNS.range) * clamp(t.ship.len / 30, 0.7, 1.25), dmg = GUNS.dmg * (s.heavy ? GUNS.heavy : 1); let hits = 0; for (let i = 0; i < s.guns; i++) if ((!this.rain || this.rng() < GUNS.rain) && this.rng() < p) hits++;
      const fly = 0.2 + d / 170; this.pending.push({ at: this.time + fly, s, t, dead: Math.floor(hits * GUNS.kills * (0.4 + 1.2 * this.rng()) + this.rng() * (hits ? 1 : 0)), burn: 0, hull: hits * dmg / t.ship.stout, sail: hits * GUNS.sail });
      this.ev({ t: 'gun', from: s.id, to: t.id, side: s.side, port: oar ? 0 : side ? 1 : -1, n: s.guns, hits, secs: fly }); s.gunLoad[side] = GUNS.reload * (0.9 + 0.25 * this.rng()) / clamp(s.men / (s.startMen * 0.5), 0.5, 1); if (!--s.powder) { s.guns = 0; return; } // mesiu habis: tinggal panah dan senjata tangan
    }
  }
  land() { for (let i = this.pending.length - 1; i >= 0; i--) { const q = this.pending[i]; if (q.at > this.time) continue; this.pending.splice(i, 1); const t = q.t; if (!this.alive(t)) continue; this.lose(t, q.dead, q.s); t.hull -= q.hull; t.fire = Math.min(1, t.fire + q.burn); t.sail = Math.max(0.1, t.sail - (q.sail || 0)); if (q.hull) t.shock += 1.2; this.check(t, q.s); } }
  lose(s, n, by) { n = clamp(n, 0, s.men); s.men -= n; if (by) by.kills += n; }

  // ---------- di atas geladak ----------
  decks() {
    for (const l of [...this.links]) {
      const { a, b } = l; if (!this.alive(a) || !this.alive(b)) { this.unlink(l); continue; }
      for (const s of [a, b]) if (s.cut > 0 && (s.cut -= DT / Math.max(1, s.holds)) <= 0) { s.cut = 0; a.free = b.free = BOARD.again; this.unlink(l); break; } if (!this.links.includes(l)) continue;
      const gap = hullGap(a, b); if (gap > 14) { this.unlink(l); continue; } // merapat dan sejajar perlahan
      const d = this.dist(a, b) || 1, k = clamp(gap - 0.3, -1, 1) * 0.5 * DT, ux = (b.x - a.x) / d, uy = (b.y - a.y) / d; a.x += ux * k; a.y += uy * k; b.x -= ux * k; b.y -= uy * k; let par = turnBy(a.a, b.a); if (Math.abs(par) > Math.PI / 2) par = turnBy(a.a, b.a + Math.PI); a.a += par * 0.05 * DT; b.a -= par * 0.05 * DT;
      if (this.time - l.t < 1.5) continue; const da = this.melee(a, b, l), db = this.melee(b, a, l); a.deck = (a.deck || 0) + da; b.deck = (b.deck || 0) + db;
      for (const [s, t] of [[a, b], [b, a]]) if (s.deck >= 1) { const n = Math.floor(s.deck); s.deck -= n; this.lose(t, n, s); }
      if (this.rng() < DT * 0.5) this.ev({ t: 'melee', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, a: a.id, b: b.id }); this.check(a, b); if (this.alive(b)) this.check(b, a);
    }
  }
  melee(s, t, l) { // korban di pihak t per langkah
    const D = s.def, up = t.ship.high - s.ship.high, leap = l.by === s ? 1 : 0, men = Math.min(s.men * s.fight, BOARD.front) / s.holds + 0.5, mean = CM.hitChance(s.atk + (D.vsInf || 0) - Math.max(0, up) * BOARD.high * 0.5, t.defn + up * BOARD.high * 0.5 + (leap ? (t.ship.spikes || 0) * BOARD.spikes : 0)), lethal = CM.lethality(D.leth, t.arm);
    return men / D.every * mean * (lethal + (1 - lethal) * Math.min(1, CM.meanDamage(D.dmg, D.ap, t.arm) / Math.min(200, t.def.hp))) * BOARD.pace * DT * (0.75 + 0.5 * this.rng());
  }
  burn() {
    for (const s of this.ships) { if (!(s.fire > 0) || s.state === 'gone') continue; if (s.state === 'sunk') { s.fire = Math.max(0, s.fire - DT * 0.1); continue; } const crew = this.alive(s) ? clamp(s.men / FIRE.men, 0, 1.4) * (s.holds ? 0.4 : 1) : 0.6, big = s.fire > FIRE.big ? 1 : 0; s.fire = clamp(s.fire + (big * FIRE.spread * (this.rain ? 0.2 : 1) - FIRE.douse * crew * (1 - 0.6 * s.fire)) * DT, 0, 1); s.hull -= FIRE.burn * s.fire * DT; s.sail = Math.max(0.1, s.sail - FIRE.sail * s.fire * DT); if (big && this.rng() < FIRE.kill * DT * s.fire * 4) this.lose(s, 1, null); if (this.alive(s)) this.check(s, null); }
  }
  // Karam, atau direbut setelah hampir semua pembelanya gugur.
  check(s, by) {
    if (!this.alive(s)) return;
    if (s.hull <= 0) { s.state = 'sunk'; s.order = null; this.fall(s); this.say(T('{0} karam!', s.name), s.side); this.ev({ t: 'sink', x: s.x, y: s.y, side: s.side, id: s.id }); return; }
    if (s.men <= Math.max(1, s.startMen * BOARD.yield) && (s.holds || s.men < 2)) this.take(s, by);
  }
  take(s, by) { const side = by && by.side !== s.side ? by.side : 1 - s.side; s.state = 'taken'; s.by = side; s.order = null; this.prizes[side]++; this.fall(s); this.say(T('{0} direbut!', s.name), s.side); this.ev({ t: 'take', x: s.x, y: s.y, side, id: s.id }); }
  fall(s) { s.selected = false; s.lostAt = this.time; for (const l of [...this.links]) if (l.a === s || l.b === s) this.unlink(l); const sd = this.sides[s.side]; if (sd.flag === s) { sd.flagLost = true; if (this.rng() < RESCUE.leader) { sd.genDead = true; this.say(T('Kapal panglima jatuh!'), s.side); } } }
  flee(s, all = false) { s.state = 'flee'; s.order = null; s.selected = false; for (const l of [...this.links]) if (l.a === s || l.b === s) this.unlink(l); if (!all) this.say(T('{0} melarikan diri.', s.name), s.side); }

  // ---------- semangat ----------
  nerve(s) {
    if (s.state === 'flee') return; const sd = this.sides[s.side]; if ((s.nerveT = (s.nerveT ?? s.thinkT) - DT) > 0) return; s.nerveT = 0.5;
    let mine = 0, theirs = 0; for (const o of this.ships) if (this.alive(o) && Math.abs(o.x - s.x) < NERVE.near && Math.abs(o.y - s.y) < NERVE.near) o.side === s.side ? mine++ : theirs++;
    const lost = 1 - this.ships.reduce((n, o) => n + (o.side === s.side && o.state === 'ready' ? 1 : 0), 0) / sd.start, flag = sd.flag && this.active(sd.flag) && this.dist(s, sd.flag) < NERVE.near ? NERVE.aura : sd.flagLost ? -NERVE.flag : 0;
    const goal = s.mor - NERVE.loss * (1 - s.men / s.startMen) - NERVE.hull * (1 - Math.max(0, s.hull) / s.maxHull) - (s.fire > 0.3 ? NERVE.fire : 0) - NERVE.fleet * lost * lost - (theirs > mine * 1.5 ? NERVE.outnumbered : 0) + flag - s.shock; s.nerve += (goal - s.nerve) * 0.25;
    s.breakT = s.nerve < NERVE.breakAt ? s.breakT + 0.5 : 0; if (s.breakT < NERVE.secs) return;
    if (s.holds) { if (s.nerve < NERVE.breakAt - NERVE.held) this.take(s, null); } else this.flee(s);
  }
  checkEnd() {
    const left = [0, 0]; for (const s of this.ships) if (this.active(s)) left[s.side]++;
    if (!left[0] || !left[1]) { this.finish(left[0] ? 0 : 1); return; }
    if (this.time > this.timeLimit) { const [a, d] = [0, 1].map(i => this.strength(i)); this.say(T('Malam turun dan kedua armada berpencar.')); this.finish(a > d * 1.5 ? 0 : 1); }
  }
  strength(side) { return this.ships.reduce((t, s) => t + (s.side === side && this.active(s) ? (s.hull / s.maxHull + 1) * (s.men * s.fight + s.guns * 12) : 0), 0); }
  finish(w) { if (this.over) return; this.over = true; this.winner = w; this.ev({ t: 'end', winner: w }); }
  // Bentuk yang sama dengan BattleSim.result(), ditambah kapal rampasan.
  result() {
    const out = { winner: this.winner === 0 ? 'att' : 'def', att: [], def: [], genDead: { att: this.sides[0].genDead, def: this.sides[1].genDead }, burnt: 0, naval: true, prizes: { att: this.prizes[0], def: this.prizes[1] }, sunk: { att: 0, def: 0 } };
    for (const s of this.ships) {
      const key = s.side ? 'def' : 'att', lost = s.side !== this.winner; if (s.state === 'sunk') out.sunk[key]++; const share = s.state === 'sunk' ? RESCUE.sunk : s.state === 'taken' ? (lost ? RESCUE.taken : RESCUE.regained) : s.state === 'ready' ? (lost ? RESCUE.lost : 1) : RESCUE.fled;
      out[key].push({ army: s.src.army, idx: s.src.idx, general: s.isGen, menLeft: Math.max(0, Math.round(s.men / s.heads * share)) });
    }
    return out;
  }
  stats(side) { const L1 = this.ships.filter(s => s.side === side); return { men: L1.reduce((t, s) => t + (this.alive(s) || s.escaped ? s.men : 0), 0), start: L1.reduce((t, s) => t + s.startMen, 0), kills: L1.reduce((t, s) => t + s.kills, 0), ready: L1.filter(s => s.state === 'ready').length, total: L1.length }; }
}
// Laga penuh tanpa pemain, untuk hasil otomatis dan pengujian.
export function playNaval(setup) { const sim = new NavalSim({ ...setup, sides: setup.sides.map(s => ({ ...s, isPlayer: false })) }); sim.begin(); while (!sim.over) { sim.step(); sim.events.length = 0; } return sim; }
