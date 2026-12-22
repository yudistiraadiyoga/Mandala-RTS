// Real-time battle simulation (no DOM). Units are blocks of soldiers with morale, fatigue and facing.
import { T } from '../i18n/index.js';
import { UNITS, RANGED, MOUNTED } from '../data/units.js';
import * as TR from './terrain.js';
import { makeRng, clamp } from '../core/util.js';
import { advance, aboutFace, angDiff, turnTo } from './steering.js';
import { BattleAI } from './ai.js';
export { BattleAI };
import { factionMods } from '../data/factions.js';
import { GEN_TRAITS, addFx } from '../data/traits.js';

export const DT = 0.05;
const K_MELEE = 0.05, K_RANGED = 0.2;
const SPACING = { foot: [6, 6], horse: [9, 11], ele: [22, 26], gun: [28, 24] };
const TAU = Math.PI * 2;

let UID = 1;
export class BattleSim {
  constructor(setup) {
    this.T = setup.T;
    this.rng = makeRng(setup.seed || 7);
    this.time = 0; this.phase = 'deploy';
    this.units = []; this.projectiles = []; this.pending = []; this.effects = []; this.corpses = []; this.messages = []; this.events = [];
    this.timeLimit = setup.timeLimit || 1200;
    this.over = false; this.winner = null; this.retreated = null;
    this.sides = setup.sides.map((sd, i) => ({ ...sd, index: i, genDead: false, aiCtl: null }));
    this.rain = !!this.T.rain; this.fog = !!this.T.fog;
    // effects of each side: realm traits (data/factions.js) plus the commander's traits (data/traits.js)
    for (const sd of this.sides) {
      const g = sd.units.find(u => u.general);
      sd.fx = addFx(addFx({}, sd.fx || factionMods(sd.faction)), g?.genFx || (g?.genTrait ? GEN_TRAITS[g.genTrait]?.fx : null));
      if (sd.traits?.includes('army')) sd.fx.mor = (sd.fx.mor || 0) + 6;
    }
    for (const sd of this.sides) for (const u of sd.units) this.addUnit(sd.index, u);
    for (const sd of this.sides) this.autoDeploy(sd.index);
    for (const sd of this.sides) if (!sd.isPlayer) sd.aiCtl = new BattleAI(this, sd.index);
  }

  addUnit(side, src) {
    const def = UNITS[src.t];
    const mount = def.mount;
    const [sx, sy] = SPACING[mount];
    const men = Math.max(1, Math.round(src.men));
    const sd = this.sides[side];
    const fx = sd.fx || {}, mounted = MOUNTED.has(def.cls) || (def.cls === 'gen' && mount === 'horse');
    const infantry = def.cls === 'spear' || def.cls === 'sword';
    const vsRebels = this.sides.some(o => o.index !== side && o.faction === 'rebels');
    let mor = def.mor + (src.xp || 0) * 4 + (sd.techs?.includes('formasi') ? 5 : 0) + (fx.mor || 0) + (mount === 'ele' ? fx.eleMor || 0 : 0) + (src.general ? fx.bodyguard || 0 : 0);
    let arm = def.arm + (sd.techs?.includes('zirah') && def.tier >= 2 ? 8 : 0);
    const atkFx = (fx.atk || 0) + (infantry ? fx.infAtk || 0 : 0) + (mounted ? fx.cavAtk || 0 : 0) + (src.general ? fx.bodyguard || 0 : 0) + (vsRebels ? fx.rebelAtk || 0 : 0);
    const accFx = 1 + (fx.acc || 0) + (def.cls === 'gun' ? fx.gunAcc || 0 : 0) + (def.cls === 'harcher' ? fx.harcherAcc || 0 : 0);
    const u = {
      id: UID++, side, def, cls: def.cls, mount, src, isGen: !!src.general, name: src.general ? `${def.name} (${src.genName || T("Panglima")})` : def.name,
      men, startMen: men, maxMen: def.men, xp: src.xp || 0, stars: src.stars || 0,
      atk: def.atk + (src.xp || 0) * 3 + atkFx, defn: def.def + (src.xp || 0) * 3 + (fx.def || 0), arm, mor,
      chg: def.chg + (mounted ? fx.chg || 0 : 0), accMul: accFx, dmgMul: def.cls === 'art' || def.cls === 'rocket' ? 1 + (fx.siegeDmg || 0) : 1,
      x: 0, y: 0, a: side === 0 ? -Math.PI / 2 : Math.PI / 2, files: 1, ranks: 1, sx, sy,
      path: [], destA: null, run: false, order: null, fireAtWill: true,
      state: 'ready', morale: mor, shock: 0, recentLoss: 0, fatigue: 0, engaged: [], meleeTarget: null,
      ammo: def.ammo || 0, reload: 1 + this.rng() * 2, rangedTarget: null, chargeT: 0, speedNow: 0, wasEngaged: false,
      routCount: 0, rallyTimer: 0, panicT: 0, killAcc: 0, hpAcc: 0, inTown: false, kills: 0,
      soldiers: [], slotMap: [], reflowT: 0, selected: false, aiHold: false, lastHitT: -99, px: 0, py: 0, pa: 0,
    };
    if (def.cls === 'rocket' || def.cls === 'art') u.guns = Math.max(1, Math.ceil(men / (def.crewPer || 8)));
    this.setFiles(u, def.files || 20);
    for (let i = 0; i < u.men; i++) u.soldiers.push({ x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, alive: true, slot: i, jx: (this.rng() - 0.5) * sx * 0.3, jy: (this.rng() - 0.5) * sy * 0.3, ph: this.rng() * 6, h: u.a, wp: this.rng() * 6, lunge: 0, tempo: 3.5 + this.rng() * 2.5 });
    this.assignSlots(u);
    this.units.push(u);
    return u;
  }

  // The frontage the commander wants; refile() may narrow it for a while at a gate or ford.
  setFiles(u, files) { this.refile(u, files); u.wantFiles = u.files; }
  refile(u, files) {
    const old = u.files, n = u.mount === 'gun' ? (u.guns || 1) : u.men;
    u.files = clamp(Math.round(files), 1, Math.max(1, n));
    u.ranks = Math.max(1, Math.ceil(n / u.files));
    u.w = u.files * u.sx; u.d = u.ranks * u.sy;
    if (!u.soldiers.length || u.mount === 'gun') return;
    if (old === u.files) { this.assignSlots(u); return; }
    // every man keeps his place from left to right: the old files are poured into the new ones
    const alive = u.soldiers.filter(s => s.alive).sort((a, b) => a.slot % old - b.slot % old || a.slot - b.slot), F = u.files, rem = alive.length - (u.ranks - 1) * F;
    u.slotMap = new Array(u.ranks * F).fill(null); let i = 0;
    for (let c = 0; c < F; c++) for (let r = 0, m = c < rem ? u.ranks : u.ranks - 1; r < m; r++) { const s = alive[i++]; s.slot = r * F + c; u.slotMap[s.slot] = s; }
  }
  // Soldiers keep a stable place in the block; the dead are replaced by the man behind them.
  assignSlots(u) {
    if (u.mount === 'gun') return;
    const alive = u.soldiers.filter(s => s.alive).sort((a, b) => a.slot - b.slot);
    u.slotMap = [];
    alive.forEach((s, i) => { s.slot = i; u.slotMap[i] = s; });
    u.ranks = Math.max(1, Math.ceil(alive.length / u.files)); u.d = u.ranks * u.sy;
  }
  compactSlots(u) {
    const F = u.files, map = u.slotMap, R = Math.max(1, Math.ceil(u.men / F));
    const holes = []; for (let j = 0; j < R * F; j++) if (!map[j]) holes.push(j);
    const movers = []; for (let j = R * F; j < map.length; j++) if (map[j]) movers.push(map[j]);
    // front holes are filled from the last rank too, so the block stays solid
    for (let j = (R - 1) * F; j < R * F; j++) if (map[j] && holes.some(h => Math.floor(h / F) < R - 1)) movers.push(map[j]);
    for (const s of movers) {
      const sf = s.slot % F; let best = -1, bd = 1e9;
      for (let k = 0; k < holes.length; k++) {
        const h = holes[k], hr = Math.floor(h / F);
        if (hr >= Math.floor(s.slot / F)) continue;
        const d = Math.abs(h % F - sf) + (R - 1 - hr) * 0.5;
        if (d < bd) { bd = d; best = k; }
      }
      if (best < 0) continue;
      const old = s.slot; map[old] = null; s.slot = holes[best]; map[s.slot] = s; holes.splice(best, 1);
      if (old < R * F) holes.push(old);
    }
    map.length = R * F;
    u.ranks = R; u.d = R * u.sy;
  }
  slotPos(u, j) {
    const file = j % u.files, rank = Math.floor(j / u.files);
    const ox = (file - (u.files - 1) / 2) * u.sx, oy = (rank - (u.ranks - 1) / 2) * u.sy;
    const fx = Math.cos(u.a), fy = Math.sin(u.a);
    return [u.x - fy * ox - fx * oy, u.y + fx * ox - fy * oy];
  }
  ev(e) { if (this.events.length < 400) this.events.push(e); }
  slot(u, i) {
    // local slot -> world position
    const n = u.mount === 'gun' ? (u.guns || 1) : u.men;
    const file = i % u.files, rank = Math.floor(i / u.files);
    const inLast = rank === u.ranks - 1 ? n - rank * u.files : u.files;
    const ox = (file - (Math.min(u.files, inLast) - 1) / 2) * u.sx;
    const oy = (rank - (u.ranks - 1) / 2) * u.sy;
    const fx = Math.cos(u.a), fy = Math.sin(u.a), rx = -fy, ry = fx;
    return [u.x + rx * ox - fx * oy, u.y + ry * ox - fy * oy];
  }
  snapSoldiers(u) {
    if (u.mount === 'gun') { this.snapGunCrew(u); return; }
    for (const s of u.soldiers) if (s.alive) { const [x, y] = this.slotPos(u, s.slot); s.x = s.px = x + s.jx; s.y = s.py = y + s.jy; s.vx = s.vy = 0; s.h = u.a; }
    u.px = u.x; u.py = u.y; u.pa = u.a;
  }
  snapGunCrew(u) {
    let k = 0; for (const s of u.soldiers) if (s.alive) { const g = Math.floor(k / (u.def.crewPer || 8)) % (u.guns || 1); const [x, y] = this.slot(u, g); const ang = (k % 8) / 8 * TAU; s.x = s.px = x + Math.cos(ang) * 9; s.y = s.py = y + Math.sin(ang) * 7 + 6; s.vx = s.vy = 0; s.h = u.a; k++; }
    u.px = u.x; u.py = u.y; u.pa = u.a;
  }

  // ---------- deployment ----------
  deployZone(side) {
    if (side === 1 && this.T.town) { const t = this.T.town; return { x0: t.x + 30, y0: t.y + 30, x1: t.x + t.w - 30, y1: t.y + t.h - 30 }; }
    return side === 0 ? { x0: 120, y0: TR.BH - 430, x1: TR.BW - 120, y1: TR.BH - 70 } : { x0: 120, y0: 70, x1: TR.BW - 120, y1: 430 };
  }
  autoDeploy(side) {
    const us = this.units.filter(u => u.side === side);
    const z = this.deployZone(side);
    const facing = side === 0 ? -Math.PI / 2 : Math.PI / 2;
    const fwd = side === 0 ? -1 : 1; // world y direction toward enemy
    const cx = (z.x0 + z.x1) / 2;
    const cy = side === 1 && this.T.town ? this.T.town.y + this.T.town.h - 110 : (side === 0 ? TR.BH - 230 : 230);
    const rows = { ranged: [], melee: [], cav: [], back: [], gen: [] };
    for (const u of us) {
      if (u.isGen) rows.gen.push(u);
      else if (u.cls === 'art' || u.cls === 'rocket') rows.back.push(u);
      else if (MOUNTED.has(u.cls)) rows.cav.push(u);
      else if (RANGED.has(u.cls)) rows.ranged.push(u);
      else rows.melee.push(u);
    }
    const place = (list, yOff, extraLeft = [], extraRight = []) => {
      const all = [...extraLeft, ...list, ...extraRight];
      const gap = 12; let total = all.reduce((t, u) => t + u.w, 0) + gap * (all.length - 1);
      const maxW = (z.x1 - z.x0) - 20;
      if (total > maxW) { for (const u of all) this.setFiles(u, Math.max(6, u.files * maxW / total)); total = all.reduce((t, u) => t + u.w, 0) + gap * (all.length - 1); }
      let x = cx - total / 2;
      for (const u of all) { u.x = x + u.w / 2; u.y = cy + yOff * -fwd; u.a = facing; x += u.w + gap; }
    };
    const cavL = rows.cav.filter((_, i) => i % 2 === 0), cavR = rows.cav.filter((_, i) => i % 2 === 1);
    place(rows.melee, 0, cavL, cavR);
    place(rows.ranged, -48);
    if (!rows.melee.length && rows.cav.length && !rows.ranged.length) place(rows.cav, 0);
    place(rows.back, 62);
    place(rows.gen, 118);
    for (const u of us) {
      u.x = clamp(u.x, z.x0 + u.w / 2, z.x1 - u.w / 2); u.y = clamp(u.y, z.y0 + u.d / 2, z.y1 - u.d / 2);
      u.inTown = TR.insideTown(this.T, u.x, u.y);
      this.snapSoldiers(u);
    }
  }
  begin() {
    this.phase = 'battle'; this.say(T("Pertempuran dimulai!")); this.ev({ t: 'begin' });
    // a feared commander shakes the enemy before contact
    for (const sd of this.sides) if (sd.fx?.terror) for (const u of this.units) if (u.side !== sd.index) u.mor -= sd.fx.terror;
  }

  // ---------- orders (used by player view and AI) ----------
  orderMove(u, x, y, a = null, run = undefined) {
    if (!this.alive(u) || u.state !== 'ready') return;
    x = clamp(x, 20, TR.BW - 20); y = clamp(y, 20, TR.BH - 20);
    if (this.phase === 'deploy') {
      const z = this.deployZone(u.side);
      u.x = clamp(x, z.x0 + u.w / 2, z.x1 - u.w / 2); u.y = clamp(y, z.y0 + u.d / 2, z.y1 - u.d / 2);
      if (a !== null) u.a = a; this.snapSoldiers(u); return;
    }
    // riders may break off a melee to reposition (the infantry cannot)
    u.order = { type: 'move', disengage: u.engaged.length > 0 && u.mount === 'horse' };
    u.path = TR.planPath(this.T, u.x, u.y, x, y);
    u.destA = a;
    if (run !== undefined) u.run = run;
  }
  orderAttack(u, target, run = undefined) {
    if (!this.alive(u) || u.state !== 'ready' || !this.alive(target)) return;
    if (this.phase === 'deploy') return;
    u.order = { type: 'attack', target };
    u.path = []; u.repathT = 0; u.destA = null;
    if (run !== undefined) u.run = run;
  }
  orderHalt(u) { u.order = null; u.path = []; u.destA = null; }
  alive(u) { return u && u.state !== 'gone' && u.men > 0; }
  active(u) { return u.state === 'ready' && u.men > 0; }
  say(text, side = null) { this.messages.push({ t: this.time, text, side }); if (this.messages.length > 30) this.messages.shift(); }

  // ---------- main step ----------
  step() {
    if (this.over || this.phase !== 'battle') return;
    this.time += DT;
    for (const u of this.units) {
      u.px = u.x; u.py = u.y; u.pa = u.a;
      for (const s of u.soldiers) if (s.alive) { s.px = s.x; s.py = s.y; }
    }
    for (const sd of this.sides) sd.aiCtl?.update(DT);
    this.contacts();
    for (const u of this.units) if (u.state !== 'gone') this.moveUnit(u);
    this.melee();
    this.ranged();
    this.resolvePending();
    this.morale();
    for (const u of this.units) this.updateSoldiers(u);
    this.checkEnd();
  }

  // OBB overlap test with margin
  overlap(a, b, m = 3) {
    const ax = [Math.cos(a.a), Math.sin(a.a)], ay = [-ax[1], ax[0]];
    const bx = [Math.cos(b.a), Math.sin(b.a)], by = [-bx[1], bx[0]];
    const ahw = a.w / 2 + m, ahd = a.d / 2 + m, bhw = b.w / 2 + m, bhd = b.d / 2 + m;
    const dx = b.x - a.x, dy = b.y - a.y;
    for (const ax_ of [ax, ay, bx, by]) {
      const proj = (x, y) => Math.abs(x * ax_[0] + y * ax_[1]);
      const ra = proj(ay[0], ay[1]) * ahw + proj(ax[0], ax[1]) * ahd;
      const rb = proj(by[0], by[1]) * bhw + proj(bx[0], bx[1]) * bhd;
      if (proj(dx, dy) > ra + rb) return false;
    }
    return true;
  }
  contacts() {
    const us = this.units;
    for (const u of us) { u.wasEngaged = u.engaged.length > 0; u.engaged = []; }
    for (let i = 0; i < us.length; i++) {
      const a = us[i]; if (a.state === 'gone' || a.state === 'shattered' && a.men <= 0) continue;
      for (let j = i + 1; j < us.length; j++) {
        const b = us[j]; if (b.side === a.side || b.state === 'gone') continue;
        const r = (Math.max(a.w, a.d) + Math.max(b.w, b.d)) / 2 + 8;
        if (Math.abs(a.x - b.x) > r || Math.abs(a.y - b.y) > r) continue;
        if (this.overlap(a, b)) { a.engaged.push(b); b.engaged.push(a); }
      }
    }
    // charges on first contact
    for (const u of us) {
      if (!this.active(u) || !u.engaged.length || u.wasEngaged) continue;
      const tgt = u.engaged.reduce((best, e) => !best || this.d2(u, e) < this.d2(u, best) ? e : best, null);
      this.ev({ t: 'clash', x: (u.x + tgt.x) / 2, y: (u.y + tgt.y) / 2, side: u.side, mount: u.mount });
      const runSpd = u.def.spd;
      if (u.chg >= 10 && u.speedNow > runSpd * 0.6) this.charge(u, tgt);
    }
  }
  d2(a, b) { return (a.x - b.x) ** 2 + (a.y - b.y) ** 2; }
  blocked(x0, y0, x1, y1) {
    return TR.isBlocked(this.T, x1, y1) && !TR.isBlocked(this.T, x0, y0);
  }
  facingSide(target, attacker) {
    const fx = Math.cos(target.a), fy = Math.sin(target.a);
    const dx = attacker.x - target.x, dy = attacker.y - target.y; const L = Math.hypot(dx, dy) || 1;
    const c = (fx * dx + fy * dy) / L;
    return c > 0.42 ? 'front' : c < -0.42 ? 'rear' : 'flank';
  }
  charge(u, t) {
    const side = this.facingSide(t, u);
    const braced = t.cls === 'spear' && side === 'front' && t.state === 'ready' && (MOUNTED.has(u.cls) || u.cls === 'ele' || u.cls === 'gen');
    let mult = braced ? 0.2 : side === 'rear' ? 1.5 : side === 'flank' ? 1.25 : 1;
    if (TR.inForest(this.T, t.x, t.y) || TR.inMarsh(this.T, t.x, t.y)) mult *= 0.5;
    if (t.inTown && !u.inTown) mult *= 0.6;
    u.chargeT = 3.5;
    const armRed = clamp(t.arm / 100 * (1 - u.def.ap), 0, 0.85) * 0.7;
    const front = u.mount === 'ele' ? u.men * 6 : Math.min(u.men, u.files * 1.5);
    const impact = front * u.chg / 100 * 0.32 * (1 - armRed) * mult;
    this.inflict(t, impact, u);
    t.shock += u.chg / 5 * mult;
    if (braced) { this.inflict(u, u.men * 0.06 * (u.mount === 'ele' ? 0.3 : 1) * 4, t); u.shock += 8; }
    if (u.side === 0 || u.side === 1) this.effects.push({ kind: 'dust', x: (u.x + t.x) / 2, y: (u.y + t.y) / 2, t: this.time, r: 30 });
    this.ev({ t: 'charge', x: u.x, y: u.y, side: u.side, mount: u.mount, braced });
  }

  // ---------- movement ----------
  moveUnit(u) {
    const def = u.def;
    if (u.state === 'routing' || u.state === 'shattered') { this.flee(u); return; }
    if (u.panicT > 0) { this.amok(u); return; }
    // attack order: chase target
    if (u.order?.type === 'attack') {
      const t = u.order.target;
      if (!this.alive(t) || t.state === 'gone' || (t.state !== 'ready' && t.state !== 'routing')) { u.order = null; u.path = []; }
      else {
        const dist = Math.sqrt(this.d2(u, t));
        if (RANGED.has(u.cls) && def.range && u.ammo > 0) {
          if (dist < this.rangeOf(u) * 0.95) u.path = [];
          else if ((u.repathT -= DT) <= 0) { u.repathT = 0.6; u.path = TR.planPath(this.T, u.x, u.y, t.x, t.y); }
        } else if (!u.engaged.includes(t) && (u.repathT -= DT) <= 0) {
          u.repathT = 0.4;
          let tx = t.x, ty = t.y;
          if (MOUNTED.has(u.cls) && dist > 140) { // cavalry swings toward the flank/rear
            const side = this.facingSide(t, u);
            if (side === 'front' && t.engaged.length) { tx = t.x - Math.cos(t.a) * (t.d / 2 + 50); ty = t.y - Math.sin(t.a) * (t.d / 2 + 50); }
          }
          u.path = TR.planPath(this.T, u.x, u.y, tx, ty);
        }
      }
    }
    if (u.engaged.length && u.engaged.some(e => e.state === 'ready')) {
      // fighting: face the enemy, hold ground
      const t = u.meleeTarget || u.engaged[0];
      const want = Math.atan2(t.y - u.y, t.x - u.x);
      if (!(u.order?.type === 'move' && u.order.disengage)) {
        u.a += clamp(angDiff(u.a, want), -0.4 * DT, 0.4 * DT);
        u.speedNow = 0; u.fatigue = Math.min(1, u.fatigue + 0.012 * DT);
        return;
      }
    }
    if (!u.path.length) {
      u.speedNow *= 0.8;
      if (u.aboutT > 0) u.aboutT -= DT;
      else if (u.destA !== null) { if (Math.abs(angDiff(u.a, u.destA)) > 2.15) aboutFace(this, u); else if (Math.abs(turnTo(u, u.destA, DT)) < 0.02) u.destA = null; }
      // ranged: turn toward target
      if (u.rangedTarget && RANGED.has(u.cls)) { const want = Math.atan2(u.rangedTarget.y - u.y, u.rangedTarget.x - u.x); turnTo(u, want, DT); }
      u.fatigue = Math.max(0, u.fatigue - 0.01 * DT);
      if (u.order?.type === 'move') u.order = null;
      return;
    }
    advance(this, u, DT);
    u.inTown = TR.insideTown(this.T, u.x, u.y);
    if (u.run) u.fatigue = Math.min(1, u.fatigue + (u.mount === 'horse' ? 0.008 : 0.013) * DT);
    else u.fatigue = Math.max(0, u.fatigue - 0.004 * DT);
    for (const o of this.units) {
      if (o === u || o.side !== u.side || o.state !== 'ready' || o.path.length) continue;
      const r = Math.min(u.w, u.d, o.w, o.d) * 0.5 + 6;
      const ddx = u.x - o.x, ddy = u.y - o.y, dd = Math.hypot(ddx, ddy);
      if (dd < r && dd > 0.1) { const px = u.x + ddx / dd * 0.6, py = u.y + ddy / dd * 0.6; if (!this.blocked(u.x, u.y, px, py)) { u.x = px; u.y = py; } }
    }
  }
  flee(u) {
    // run away from the nearest enemies toward the own map edge
    let ex = 0, ey = 0, n = 0;
    for (const e of this.units) if (e.side !== u.side && this.active(e) && this.d2(u, e) < 400 * 400) { ex += e.x; ey += e.y; n++; }
    let dx, dy;
    if (n) { dx = u.x - ex / n; dy = u.y - ey / n; } else { dx = 0; dy = u.side === 0 ? 1 : -1; }
    dy += (u.side === 0 ? 1 : -1) * 0.8 * Math.hypot(dx, dy);
    const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
    const want = Math.atan2(dy, dx); if (Math.abs(angDiff(u.a, want)) > 2.15) aboutFace(this, u); u.a += clamp(angDiff(u.a, want), -3 * DT, 3 * DT);
    const spd = u.def.spd * 1.05 * TR.speedMul(this.T, u.x, u.y, u.mount) * (u.engaged.length ? 0.5 : 1);
    let nx = u.x + Math.cos(u.a) * spd * DT, ny = u.y + Math.sin(u.a) * spd * DT;
    if (this.blocked(u.x, u.y, nx, ny)) {
      // slide along the obstacle toward the nearest ford or gate
      const way = TR.planPath(this.T, u.x, u.y, u.x, u.side === 0 ? TR.BH : 0)[0];
      const wx = way[0] - u.x, wy = way[1] - u.y, wl = Math.hypot(wx, wy) || 1;
      nx = u.x + wx / wl * spd * DT; ny = u.y + wy / wl * spd * DT;
      if (this.blocked(u.x, u.y, nx, ny)) { nx = u.x; ny = u.y; }
    }
    u.x = nx; u.y = ny; u.speedNow = spd;
    if (u.x < 5 || u.x > TR.BW - 5 || u.y < 5 || u.y > TR.BH - 5) { u.state = 'gone'; u.escaped = true; u.selected = false; this.say(T("{0} melarikan diri dari medan perang.", u.name), u.side); }
  }
  amok(u) {
    u.panicT -= DT;
    if (!u.amokA || this.rng() < 0.02) u.amokA = this.rng() * TAU;
    u.a += clamp(angDiff(u.a, u.amokA), -2 * DT, 2 * DT);
    const spd = u.def.spd;
    const nx = u.x + Math.cos(u.a) * spd * DT, ny = u.y + Math.sin(u.a) * spd * DT;
    if (nx < 30 || nx > TR.BW - 30 || ny < 30 || ny > TR.BH - 30 || this.blocked(u.x, u.y, nx, ny)) u.amokA += Math.PI;
    else { u.x = nx; u.y = ny; }
    // trample anyone nearby, friend or foe
    for (const o of this.units) {
      if (o === u || o.state === 'gone') continue;
      if (this.d2(u, o) < (Math.max(o.w, o.d) / 2 + 16) ** 2) { this.inflict(o, 0.9 * u.men * DT * 2, u); o.shock += 4 * DT; }
    }
    if (u.panicT <= 0) { u.shock = 0; }
  }

  // ---------- combat ----------
  melee() {
    for (const u of this.units) {
      if (!u.engaged.length || u.state === 'gone') continue;
      if (u.state !== 'ready') continue; // routing units don't fight back
      let t = u.order?.type === 'attack' && u.engaged.includes(u.order.target) ? u.order.target : null;
      if (!t) t = u.engaged.reduce((b, e) => !b || this.d2(u, e) < this.d2(u, b) ? e : b, null);
      u.meleeTarget = t;
      const side = this.facingSide(t, u);
      let atk = u.atk + u.stars * 2 + (u.chargeT > 0 ? u.chg * 0.45 * (u.chargeT / 3.5) : 0) - u.fatigue * 8;
      if (u.def.antiCav && (MOUNTED.has(t.cls) || t.cls === 'gen' && t.mount === 'horse' || t.cls === 'ele')) atk += u.def.antiCav;
      let def = t.defn - t.fatigue * 10 + (t.state === 'routing' || t.state === 'shattered' ? -30 : 0);
      if (t.inTown && !u.inTown) def += (8 + 4 * (this.T.town?.level || 0)) * (1 + (this.sides[t.side].fx.wallHp || 0)) * (1 - 0.5 * (this.sides[u.side].fx.siegeDmg || 0));
      if (TR.inForest(this.T, u.x, u.y)) atk += this.sides[u.side].fx.forestAtk || 0;
      const eu = TR.elevation(this.T, u.x, u.y), et = TR.elevation(this.T, t.x, t.y);
      atk += clamp((eu - et) * 14, -8, 8);
      const hit = clamp(0.4 + (atk - def) / 100, 0.08, 0.92);
      const armRed = clamp(t.arm / 100 * (1 - u.def.ap), 0, 0.85) * 0.75;
      const flankMul = side === 'rear' ? 1.8 : side === 'flank' ? 1.4 : 1;
      let front = u.mount === 'ele' ? u.men * (u.def.kill || 6) : u.mount === 'gun' ? u.men * 0.5 : Math.min(u.men, u.files * 1.6);
      if (u.mount === 'horse') front = Math.min(u.men, u.files * 1.2) * 1.1;
      if (t.state === 'routing' || t.state === 'shattered') front *= 1.6;
      const kills = front * K_MELEE * hit * (1 - armRed) * flankMul * DT;
      this.inflict(t, kills, u);
      if (side !== 'front') t.flankedT = 1.0;
      u.chargeT = Math.max(0, u.chargeT - DT);
    }
  }
  rangeOf(u) { return (u.def.range || 0) * (this.fog ? 0.7 : 1) * (1 + clamp(TR.elevation(this.T, u.x, u.y) * 0.15, 0, 0.18)); }
  ranged() {
    for (const u of this.units) {
      if (!this.active(u) || !u.def.range || u.ammo <= 0 || u.panicT > 0) { u.rangedTarget = null; continue; }
      if (u.engaged.length) { u.rangedTarget = null; continue; }
      const moving = u.path.length > 0;
      if (moving && u.cls !== 'harcher') { u.rangedTarget = null; continue; }
      const R = this.rangeOf(u);
      let t = null;
      if (u.order?.type === 'attack' && this.alive(u.order.target) && u.order.target.state !== 'gone') t = u.order.target;
      if (t && this.d2(u, t) > R * R) t = null;
      if (!t && u.fireAtWill) {
        let bd = R * R;
        for (const e of this.units) {
          if (e.side === u.side || e.state === 'gone' || e.state === 'shattered') continue;
          if (e.engaged.some(x => x.side === u.side) && u.cls !== 'art') continue; // avoid hitting friends in melee
          const d = this.d2(u, e); if (d < bd) { bd = d; t = e; }
        }
      }
      u.rangedTarget = t;
      if (!t) continue;
      const want = Math.atan2(t.y - u.y, t.x - u.x);
      if (u.cls !== 'harcher' && Math.abs(angDiff(u.a, want)) > 1.0) continue; // horse archers shoot in any direction
      u.reload -= DT;
      if (u.reload > 0) continue;
      u.reload = u.def.reload * (0.9 + this.rng() * 0.2);
      this.fire(u, t);
    }
  }
  fire(u, t) {
    const def = u.def;
    if (def.rainFail && this.rain && this.rng() < def.rainFail) { u.reload *= 0.6; if (this.rng() < 0.3) this.say(T("Mesiu {0} basah oleh hujan.", u.name), u.side); return; }
    u.ammo--;
    const dist = Math.sqrt(this.d2(u, t));
    const R = this.rangeOf(u);
    let acc = def.acc * u.accMul * (1 - 0.45 * dist / R) * (u.cls === 'harcher' && u.path.length ? 0.8 : 1);
    if (TR.inForest(this.T, t.x, t.y)) acc *= 0.6;
    if (t.mount === 'horse' && t.speedNow > 15) acc *= 1 - 0.35 * Math.min(1, t.speedNow / 55); // riders on the move are hard to hit
    if (t.path.length) acc *= 0.85;
    if (this.rain && !def.fire) acc *= 0.85;
    acc *= 1 + clamp((TR.elevation(this.T, u.x, u.y) - TR.elevation(this.T, t.x, t.y)) * 0.3, -0.2, 0.25);
    if (t.inTown && !u.inTown) acc *= 0.75;
    let shooters = u.men;
    if (def.cls === 'art') shooters = Math.ceil(u.men / (def.crewPer || 8));
    if (def.cls === 'rocket') shooters = def.shots * u.men / Math.max(1, u.maxMen);
    const armRed = clamp(t.arm / 100 * (1 - (def.rap || 0)), 0, 0.85) * 0.8;
    const sideHit = this.facingSide(t, u);
    const shield = t.def.shield && sideHit === 'front' ? t.def.shield : 0;
    let kills = shooters * acc * K_RANGED * (def.rdmg || 1) * u.dmgMul * (1 - armRed) * (1 - shield);
    if (t.mount === 'ele') kills *= 0.8;
    kills *= 0.7 + this.rng() * 0.6;
    const speed = def.cls === 'gun' ? 900 : def.cls === 'art' ? 520 : def.cls === 'rocket' ? 300 : 380;
    const flight = dist / speed;
    this.pending.push({ at: this.time + flight, target: t, kills, shock: def.shock || 0, fire: !!def.fire, src: u, splash: def.splash, kind: def.cls });
    this.ev({ t: 'volley', cls: def.cls, x: u.x, y: u.y, side: u.side, flight });
    // visuals
    const nVis = def.cls === 'art' ? shooters : def.cls === 'rocket' ? 24 : Math.min(26, Math.ceil(u.men / 4));
    const kind = def.cls === 'gun' ? 'bullet' : def.cls === 'art' ? 'ball' : def.cls === 'rocket' ? 'rocket' : 'arrow';
    const alive = u.soldiers.filter(s => s.alive), talive = t.soldiers.filter(s => s.alive);
    for (let i = 0; i < nVis; i++) {
      const s = alive[Math.floor(this.rng() * alive.length)] || u, e = talive[Math.floor(this.rng() * talive.length)] || t;
      const sc = def.cls === 'art' ? 10 : 18;
      this.projectiles.push({ x0: s.x, y0: s.y, x1: e.x + (this.rng() - 0.5) * sc, y1: e.y + (this.rng() - 0.5) * sc, t0: this.time + this.rng() * (kind === 'rocket' ? 1.2 : 0.25), t1: 0, kind, h: kind === 'arrow' ? dist * 0.18 : kind === 'rocket' ? dist * 0.08 : 0 });
      const p = this.projectiles[this.projectiles.length - 1]; p.t1 = p.t0 + flight;
    }
    if (def.fire) this.effects.push({ kind: 'smoke', x: u.x + Math.cos(u.a) * u.d / 2, y: u.y + Math.sin(u.a) * u.d / 2, t: this.time, r: def.cls === 'art' ? 26 : 18, w: u.w });
  }
  resolvePending() {
    const now = this.time;
    if (!this.pending.length) return;
    const keep = [];
    for (const p of this.pending) {
      if (p.at > now) { keep.push(p); continue; }
      const t = p.target; if (!t || t.state === 'gone') continue;
      this.inflict(t, p.kills, p.src);
      t.shock += p.shock;
      this.ev({ t: 'impact', cls: p.kind, x: t.x, y: t.y, side: t.side });
      if (p.fire && t.mount === 'ele' && t.state === 'ready' && this.rng() < 0.12 + p.shock * 0.02) { t.panicT = 7 + this.rng() * 5; this.say(T("{0} panik dan mengamuk!", t.name), t.side); this.ev({ t: 'elephant', x: t.x, y: t.y }); }
      if (p.splash) { this.effects.push({ kind: 'blast', x: t.x + (this.rng() - 0.5) * t.w * 0.6, y: t.y + (this.rng() - 0.5) * t.d * 0.6, t: now, r: 22 }); }
    }
    this.pending = keep;
    this.projectiles = this.projectiles.filter(p => p.t1 > now - 0.05);
    this.effects = this.effects.filter(e => now - e.t < (e.kind === 'smoke' ? 5 : 1.2));
  }
  inflict(t, kills, src) {
    if (kills <= 0 || t.state === 'gone') return;
    let n;
    if (t.mount === 'ele' || (t.isGen && t.mount === 'ele')) {
      t.hpAcc += kills / (t.def.hp || 12);
      n = Math.floor(t.hpAcc); t.hpAcc -= n;
    } else { t.killAcc += kills; n = Math.floor(t.killAcc); t.killAcc -= n; }
    if (n <= 0) return;
    n = Math.min(n, t.men);
    t.men -= n; t.recentLoss += n / Math.max(1, t.startMen); t.lastHitT = this.time;
    if (src) src.kills += n;
    // remove soldiers, preferring the front ranks
    let removed = 0;
    const kill = s => { s.alive = false; removed++; this.corpses.push({ x: s.x, y: s.y, unit: t.id, mount: t.mount, side: t.side, a: s.h, vx: s.vx, vy: s.vy, t: this.time }); };
    if (t.mount === 'gun') {
      const alive = []; for (let i = 0; i < t.soldiers.length; i++) if (t.soldiers[i].alive) alive.push(i);
      while (removed < n && alive.length) { const pick = Math.floor(this.rng() * alive.length); kill(t.soldiers[alive[pick]]); alive.splice(pick, 1); }
    } else {
      const map = t.slotMap, F = t.files;
      while (removed < n) {
        let j = -1;
        for (let tries = 0; tries < 6 && j < 0; tries++) { const c = Math.floor(this.rng() ** 2 * Math.min(map.length, F * 2)); if (map[c]) j = c; }
        if (j < 0) j = map.findIndex(x => x);
        if (j < 0) break;
        kill(map[j]); map[j] = null;
        let hole = j; // the man behind steps forward, and so on down the file
        while (hole + F < map.length && map[hole + F]) { const b = map[hole + F]; map[hole] = b; b.slot = hole; map[hole + F] = null; hole += F; }
      }
    }
    if (t.mount === 'gun') t.guns = Math.max(1, Math.ceil(t.men / (t.def.crewPer || 8)));
    t.reflowT = 0.6;
    if (t.men <= 0) {
      t.state = 'gone'; t.selected = false;
      this.say(T("{0} hancur.", t.name), t.side);
      if (t.isGen) this.generalFalls(t);
    }
  }
  generalFalls(g) {
    const sd = this.sides[g.side]; if (sd.genDead) return;
    sd.genDead = true;
    this.say(T("Panglima {0} gugur!", sd.name), g.side);
    this.ev({ t: 'gendead', side: g.side, x: g.x, y: g.y });
    for (const u of this.units) if (u.side === g.side && u.state === 'ready') u.shock += 14;
  }

  // ---------- morale ----------
  morale() {
    const gens = this.sides.map(sd => this.units.find(u => u.side === sd.index && u.isGen && u.state === 'ready'));
    for (const u of this.units) {
      if (u.state === 'gone') continue;
      u.recentLoss = Math.max(0, u.recentLoss - u.recentLoss * 0.12 * DT * 2);
      u.shock = Math.max(0, u.shock - 3 * DT);
      u.flankedT = Math.max(0, (u.flankedT || 0) - DT);
      let m = u.mor + 6 + u.stars * 2 + (u.isGen ? 20 : 0);
      const g = gens[u.side]; const fx = this.sides[u.side].fx;
      const aura = 300 * (1 + (fx.genAura || 0));
      if (g && g !== u && this.d2(u, g) < aura * aura) m += 10;
      if (!g && this.sides[u.side].genDead) m -= 8;
      m += clamp(TR.elevation(this.T, u.x, u.y) * 6, 0, 6);
      if (u.inTown && u.side === 1) m += 8 + (fx.defendMor || 0);
      if (this.T.coastal) m += fx.coastMor || 0;
      m -= (1 - u.men / Math.max(1, u.startMen)) * 50;
      m -= u.recentLoss * 85;
      m -= u.shock;
      m -= u.fatigue * 14;
      if (u.flankedT > 0) m -= 14;
      let routNear = 0;
      for (const o of this.units) if (o !== u && o.side === u.side && (o.state === 'routing' || o.state === 'shattered') && this.d2(u, o) < 260 * 260) routNear++;
      m -= Math.min(18, routNear * 5);
      if (u.engaged.some(e => e.state === 'routing' || e.state === 'shattered')) m += 8;
      if (fx.forestMor && (TR.inForest(this.T, u.x, u.y) || TR.elevation(this.T, u.x, u.y) > 0.3)) m += fx.forestMor;
      u.morale = m;
      if (u.state === 'ready') {
        if (u.mount === 'ele' && m < 12 && u.panicT <= 0 && this.rng() < 0.01) { u.panicT = 6 + this.rng() * 4; this.say(T("{0} panik dan mengamuk!", u.name), u.side); this.ev({ t: 'elephant', x: u.x, y: u.y }); }
        if (m < 0 || u.men < u.startMen * 0.12) this.rout(u);
      } else if (u.state === 'routing') {
        const near = this.units.some(e => e.side !== u.side && this.active(e) && this.d2(u, e) < 180 * 180);
        if (near) u.rallyTimer = 0; else u.rallyTimer += DT * Math.max(0.3, 1 + (fx.rally || 0));
        const rallyBonus = (g && this.d2(u, g) < aura * aura ? 15 : 0) + 20 * (fx.rally || 0);
        if (u.rallyTimer > 7 && m + 30 + rallyBonus > 12 && u.men >= u.startMen * 0.15) {
          u.state = 'ready'; u.routCount++; u.mor -= 8; u.shock = 0; u.recentLoss = 0; u.path = []; u.order = null; u.rallyTimer = 0;
          this.say(T("{0} berhasil dihimpun kembali.", u.name), u.side);
        }
      }
    }
  }
  rout(u) {
    this.ev({ t: 'rout', x: u.x, y: u.y, side: u.side });
    if (u.routCount >= 2 || u.men < u.startMen * 0.12) { u.state = 'shattered'; this.say(T("{0} bubar!", u.name), u.side); }
    else { u.state = 'routing'; this.say(T("{0} kabur!", u.name), u.side); }
    u.order = null; u.path = []; u.panicT = 0; u.selected = u.selected && false; u.rallyTimer = 0;
  }

  // ---------- soldiers (visual positions) ----------
  updateSoldiers(u) {
    if (u.state === 'gone' && !u.escaped) return;
    u.reflowT -= DT;
    const gun = u.mount === 'gun';
    if (u.reflowT <= 0 && u.reflowT > -DT * 1.5 && u.men > 0) {
      if (gun) { u.ranks = Math.max(1, Math.ceil(u.guns / u.files)); u.d = u.ranks * u.sy; }
      else if (u.men < u.files) this.refile(u, u.men);
      else this.compactSlots(u);
    }
    const routing = u.state !== 'ready';
    const fighting = u.engaged.length > 0 && !routing;
    const uvx = (u.x - u.px) / DT, uvy = (u.y - u.py) / DT;
    const fx = Math.cos(u.a), fy = Math.sin(u.a);
    const maxV = u.def.spd * (routing ? 1.7 : 1.4) + 22;
    const gain = routing ? 1.6 : 3.2, resp = Math.min(1, DT * (routing ? 3 : 6));
    let faceA = u.a;
    if (fighting && u.meleeTarget) faceA = Math.atan2(u.meleeTarget.y - u.y, u.meleeTarget.x - u.x);
    else if (u.rangedTarget && !u.path.length) faceA = Math.atan2(u.rangedTarget.y - u.y, u.rangedTarget.x - u.x);
    // among trees and in mud the ranks open up
    const rough = !fighting && (TR.inForest(this.T, u.x, u.y) || TR.inMarsh(this.T, u.x, u.y)) ? 3.2 : 1; u.loose = (u.loose || 1) + (rough - (u.loose || 1)) * DT;
    let i = 0; const hf = (u.files - 1) / 2, hr = (u.ranks - 1) / 2;
    for (const s of u.soldiers) {
      if (!s.alive) continue;
      let tx, ty;
      if (gun) { const g = Math.floor(i / (u.def.crewPer || 8)) % (u.guns || 1); [tx, ty] = this.slot(u, g); const ang = (i % 8) / 8 * TAU + 0.3; tx += Math.cos(ang) * 9; ty += Math.sin(ang) * 7; }
      else { const j = s.slot, rank = (j / u.files) | 0, ox = (j - rank * u.files - hf) * u.sx, oy = (rank - hr) * u.sy; tx = u.x - fy * ox - fx * oy + s.jx * u.loose; ty = u.y + fx * ox - fy * oy + s.jy * u.loose; } // slotPos() without its array
      if (routing) { s.ph += DT * 2.2; tx += Math.sin(s.ph * 1.7 + i) * 16; ty += Math.cos(s.ph * 1.3 + i * 0.7) * 16; s.lunge = 0; }
      else if (fighting && !gun && s.slot < u.files * 2) {
        // front ranks press forward and strike in their own rhythm
        s.ph += DT * s.tempo;
        const l = Math.max(0, Math.sin(s.ph)) ** 2; s.lunge = l;
        const push = (s.slot < u.files ? 1.8 : 0.8) + l * 2.4;
        tx += fx * push; ty += fy * push;
      } else {
        s.lunge *= 0.7; s.ph += DT * 0.7;
        tx += Math.sin(s.ph + i) * 0.3; ty += Math.cos(s.ph * 1.13 + i) * 0.3;
      }
      // spring toward the slot, carried along by the unit's own motion
      let dvx = uvx + (tx - s.x) * gain, dvy = uvy + (ty - s.y) * gain;
      const dl = Math.sqrt(dvx * dvx + dvy * dvy); if (dl > maxV) { dvx *= maxV / dl; dvy *= maxV / dl; }
      s.vx += (dvx - s.vx) * resp; s.vy += (dvy - s.vy) * resp;
      let nx = s.x + s.vx * DT, ny = s.y + s.vy * DT;
      if (TR.isBlocked(this.T, nx, ny) && !TR.isBlocked(this.T, s.x, s.y) && Math.abs(tx - s.x) + Math.abs(ty - s.y) < 150) { // slide along walls and water; a man left far behind catches up
        if (!TR.isBlocked(this.T, nx, s.y)) { ny = s.y; s.vx += Math.sign(s.vx) * 6; } else if (!TR.isBlocked(this.T, s.x, ny)) { nx = s.x; s.vy += Math.sign(s.vy) * 6; } else { nx = s.x; ny = s.y; }
      }
      s.x = nx; s.y = ny;
      const sp = Math.sqrt(s.vx * s.vx + s.vy * s.vy);
      const wantH = sp > 10 && !fighting ? Math.atan2(s.vy, s.vx) : faceA;
      s.h += clamp(angDiff(s.h, wantH), -5 * DT, 5 * DT);
      s.wp += sp * DT * 0.5;
      i++;
    }
  }

  // ---------- end ----------
  sideActive(side) { return this.units.some(u => u.side === side && u.state === 'ready'); }
  checkEnd() {
    if (this.over) return;
    const a = this.sideActive(0), d = this.sideActive(1);
    this.brokenT = this.brokenT || [0, 0];
    this.brokenT[0] = a ? 0 : this.brokenT[0] + DT; this.brokenT[1] = d ? 0 : this.brokenT[1] + DT;
    const canRally = side => this.units.some(u => u.side === side && u.state === 'routing' && u.routCount < 2);
    for (const side of [0, 1]) if (this.brokenT[side] > (canRally(side) ? 6 : 0.5)) { this.finish(1 - side); return; }
    if (this.time > this.timeLimit) { this.say(T("Waktu habis: pihak bertahan menang.")); this.finish(1); }
  }
  finish(winnerSide) {
    this.over = true; this.winner = winnerSide; this.phase = 'over';
    this.say(T("{0} menang!", this.sides[winnerSide].name));
    this.ev({ t: 'end', winner: winnerSide });
  }
  retreat(side) { this.retreated = side; this.say(T("{0} mundur dari medan perang.", this.sides[side].name)); this.finish(1 - side); }

  result() {
    // map back to campaign: per side list of { army, idx, general, menLeft }
    const out = { winner: this.winner === 0 ? 'att' : 'def', att: [], def: [], genDead: { att: this.sides[0].genDead, def: this.sides[1].genDead } };
    for (const u of this.units) {
      const key = u.side === 0 ? 'att' : 'def';
      let men = u.men;
      const lost = u.side !== this.winner;
      if (lost) men *= u.state === 'ready' ? 0.85 : 0.65;
      out[key].push({ army: u.src.army, idx: u.src.idx, general: u.isGen, menLeft: Math.max(0, Math.round(men)) });
    }
    return out;
  }
  stats(side) {
    const us = this.units.filter(u => u.side === side);
    return { men: us.reduce((t, u) => t + (u.state !== 'gone' || u.escaped ? u.men : 0), 0), start: us.reduce((t, u) => t + u.startMen, 0), kills: us.reduce((t, u) => t + u.kills, 0), ready: us.filter(u => u.state === 'ready').length, total: us.length };
  }
}
