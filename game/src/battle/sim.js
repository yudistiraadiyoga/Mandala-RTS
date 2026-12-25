// Real-time battle simulation (no DOM). Units are blocks of soldiers with morale, fatigue and facing.
import { T } from '../i18n/index.js';
import { UNITS, RANGED, MOUNTED, LARGE } from '../data/units.js';
import { FORMATIONS, MORALE, TIRE, DOCTRINES } from '../data/combat.js';
import * as CM from './combat-math.js';
import { setForm, formOf, shapeUnit, canMode, updateDoctrine, deployDoctrine, docBonus, docReload } from './formations.js';
import { updateMorale, amokStart } from './morale.js';
import * as TR from './terrain.js';
import { initSiege, updateSiege, resolveShots, siegeMove, orderPart, wayIn, spark, burntShare, gearCover } from './siege.js';
import { makeRng, clamp } from '../core/util.js';
import { advance, aboutFace, angDiff, turnTo } from './steering.js';
import { BattleAI, pickDoctrine, autoModes } from './ai.js';
export { BattleAI };
import { factionMods } from '../data/factions.js';
import { GEN_TRAITS, addFx } from '../data/traits.js';

export const DT = 0.05;
const SPACING = { foot: [6, 6], horse: [9, 11], ele: [22, 26], gun: [28, 24] };
const TAU = Math.PI * 2;

const turnOf = (px, py, qx, qy, rx, ry) => (qx - px) * (ry - py) - (qy - py) * (rx - px);
// Does the line from (x0, y0) to (x1, y1) run through the wall w = [x0, y0, x1, y1]?
const cross = (x0, y0, x1, y1, w) => turnOf(x0, y0, x1, y1, w[0], w[1]) * turnOf(x0, y0, x1, y1, w[2], w[3]) < 0 && turnOf(w[0], w[1], w[2], w[3], x0, y0) * turnOf(w[0], w[1], w[2], w[3], x1, y1) < 0;
const behindWall = (T, a, b) => { for (const w of T.wallSegs) if (cross(a.x, a.y, b.x, b.y, w)) return true; return false; };
// Separating axis (ux, uy) between two blocks: forward (cos, sin) and side (-sin, cos) of each, half sizes with margin.
const apart = (ux, uy, dx, dy, ac, as, ahw, ahd, bc, bs, bhw, bhd) => Math.abs(dx * ux + dy * uy) > Math.abs(-as * ux + ac * uy) * ahw + Math.abs(ac * ux + as * uy) * ahd + (Math.abs(-bs * ux + bc * uy) * bhw + Math.abs(bc * ux + bs * uy) * bhd);
const marching = u => u.path.length > 0 && u.order?.type === 'move';
const tire = (u, v) => { u.fatigue = clamp(u.fatigue + v * DT, 0, 1); };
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
    for (const sd of this.sides) { sd.culture = this.units.find(u => u.side === sd.index && u.isGen)?.def.culture || this.units.find(u => u.side === sd.index)?.def.culture; if (!sd.isPlayer) sd.doctrine = pickDoctrine(this, sd.index); }
    for (const sd of this.sides) this.autoDeploy(sd.index);
    this.siege = null; if (this.T.town) initSiege(this, setup.siege);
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
      id: this.units.length + 1, side, def, cls: def.cls, mount, src, isGen: !!src.general, name: src.general ? `${def.name} (${src.genName || T("Panglima")})` : def.name,
      men, startMen: men, maxMen: def.men, xp: src.xp || 0, stars: src.stars || 0, engagedAt: 0,
      atk: def.atk + (src.xp || 0) * 3 + atkFx, defn: def.def + (src.xp || 0) * 3 + (fx.def || 0), arm, mor,
      chg: def.chg + (mounted ? fx.chg || 0 : 0), accMul: accFx, dmgMul: def.cls === 'art' || def.cls === 'rocket' ? 1 + (fx.siegeDmg || 0) : 1,
      x: 0, y: 0, a: side === 0 ? -Math.PI / 2 : Math.PI / 2, files: 1, ranks: 1, sx, sy,
      path: [], destA: null, run: false, order: null, fireAtWill: true,
      state: 'ready', morale: mor, shock: 0, recentLoss: 0, fatigue: 0, engaged: [], lastFoes: [], meleeTarget: null, breakT: 0, repathT: 0, dealt: 0, taken: 0, flankedT: 0, rearT: 0, // morale.js
      base: [sx, sy], form: 'line', formT: 0, skirmish: !!sd.isPlayer && !!def.range && mount !== 'gun', guard: false, stillT: 0, wear: 0, down: 0, swing: 0, chargePow: 0,
      ammo: def.ammo || 0, reload: 1 + this.rng() * 2, rangedTarget: null, chargeT: 99, speedNow: 0, wasEngaged: false,
      routCount: 0, rallyTimer: 0, panicT: 0, inTown: false, kills: 0,
      soldiers: [], slotMap: [], reflowT: 0, selected: false, aiHold: false, lastHitT: -99, px: 0, py: 0, pa: 0,
      // Filled in later by the modules named here. Every unit lists them from the start, so that all units keep one hidden class: with a
      // shape per unit, V8 boxes each number read from a unit, a hundred bytes per soldier per step. New fields belong in this list too.
      w: 0, d: 0, wantFiles: 1, guns: 0, loose: 1, shape: null, aboutT: 0, slide: 0, climb: null, escape: null, amokA: 0, // steering.js and below
      why: null, moraleTo: 0, doc: null, assaultT: undefined, gear: null, fire: undefined, wayT: 0, openT: undefined, goX: undefined, goY: undefined, escaped: false, // morale.js, formations.js, siege.js
      kite: 0, back: null, again: null, prefer: null, lookT: undefined, stuck: undefined, slotA: undefined, slotAt: undefined, inT: undefined, menIn: undefined, noSight: false, sightOf: null, sightT: 0, sight: false, // ai.js
    };
    if (def.cls === 'rocket' || def.cls === 'art') u.guns = Math.max(1, Math.ceil(men / (def.crewPer || 8)));
    this.setFiles(u, def.files || 20);
    for (let i = 0; i < u.men; i++) u.soldiers.push({ k: i, x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, alive: true, hp: def.hp, slot: i, jx: (this.rng() - 0.5) * sx * 0.3, jy: (this.rng() - 0.5) * sy * 0.3, ph: this.rng() * 6, h: u.a, wp: this.rng() * 6, lunge: 0, tempo: 3.5 + this.rng() * 2.5 });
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
    if (old === u.files) { this.assignSlots(u); shapeUnit(u); return; }
    // every man keeps his place from left to right: the old files are poured into the new ones
    const alive = u.soldiers.filter(s => s.alive).sort((a, b) => a.slot % old - b.slot % old || a.slot - b.slot), F = u.files, rem = alive.length - (u.ranks - 1) * F;
    u.slotMap = new Array(u.ranks * F).fill(null); let i = 0;
    for (let c = 0; c < F; c++) for (let r = 0, m = c < rem ? u.ranks : u.ranks - 1; r < m; r++) { const s = alive[i++]; s.slot = r * F + c; u.slotMap[s.slot] = s; }
    shapeUnit(u);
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
    u.ranks = R; u.d = R * u.sy; if (u.form !== 'line') shapeUnit(u);
  }
  slotPos(u, j) {
    if (u.shape && j * 2 < u.shape.length) { const f = u.shape[j * 2], l = u.shape[j * 2 + 1], c = Math.cos(u.a), s = Math.sin(u.a); return [u.x + c * f - s * l, u.y + s * f + c * l]; }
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
    const us = this.units.filter(u => u.side === side && !u.src.rear);
    const z = this.deployZone(side);
    const facing = side === 0 ? -Math.PI / 2 : Math.PI / 2;
    const fwd = side === 0 ? -1 : 1; // world y direction toward enemy
    const cx = (z.x0 + z.x1) / 2;
    const cy = side === 1 && this.T.town ? this.T.town.y + this.T.town.h - 110 : (side === 0 ? TR.BH - 230 : 230);
    const rows = { ranged: [], melee: [], cav: [], back: [], gen: [], guns: [] };
    for (const u of us) {
      if (u.isGen) rows.gen.push(u);
      else if (u.cls === 'art' && u.def.arc === 'flat') rows.guns.push(u); // cannon need a clear line: at both ends of the foot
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
    place(rows.melee, 0, [...cavL, ...rows.guns.filter((_, i) => i % 2 === 0)], [...rows.guns.filter((_, i) => i % 2 === 1), ...cavR]);
    place(rows.ranged, -48);
    if (!rows.melee.length && rows.cav.length && !rows.ranged.length) place(rows.cav, 0);
    place(rows.back, 62);
    place(rows.gen, 118);
    for (const u of us) {
      u.x = clamp(u.x, z.x0 + u.w / 2, z.x1 - u.w / 2); u.y = clamp(u.y, z.y0 + u.d / 2, z.y1 - u.d / 2);
      u.inTown = TR.insideTown(this.T, u.x, u.y);
      this.snapSoldiers(u);
    }
    deployDoctrine(this, side); this.deployRear();
  }
  // A garrison that joins the battle comes from behind the besiegers, from both corners, wherever there is room.
  deployRear() {
    const done = this.units.filter(u => !u.src.rear), rear = this.units.filter(u => u.src.rear); let n = 0;
    for (const u of rear) {
      const r = Math.max(u.w, u.d) / 2 + 8;
      for (let k = 0; k < 160; k++) { const l = (n + k) % 2 ? 1 : -1, i = k >> 1, x = TR.BW / 2 + l * (TR.BW / 2 - r - 20 - Math.floor(i / 10) * 100), y = r + 10 + (i % 10) * 62; if (k < 159 && done.some(o => Math.abs(o.x - x) < r + (o.src.rear ? Math.max(o.w, o.d) : o.w) / 2 && Math.abs(o.y - y) < r + (o.src.rear ? Math.max(o.w, o.d) : o.d) / 2)) continue; u.x = x; u.y = y; u.a = l > 0 ? Math.PI * 0.75 : Math.PI * 0.25; break; }
      n++; done.push(u); u.inTown = false; this.snapSoldiers(u);
    }
  }
  // The doctrine is chosen before the battle; the army lines up in its shape at once.
  setDoctrine(side, key) { if (this.phase !== 'deploy' || (key && !DOCTRINES[key]?.cultures.includes(this.sides[side].culture))) return false; this.sides[side].doctrine = key || null; this.autoDeploy(side); return true; }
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
      if (u.src.rear) return; // they are on the far side of the enemy
      const z = this.deployZone(u.side);
      u.x = clamp(x, z.x0 + u.w / 2, z.x1 - u.w / 2); u.y = clamp(y, z.y0 + u.d / 2, z.y1 - u.d / 2);
      if (a !== null) u.a = a; this.snapSoldiers(u); return;
    }
    if (FORMATIONS[u.form].still) setForm(this, u, 'line'); // a square cannot march: it opens first
    u.kite = 0; u.back = null;
    // riders may break off a melee to reposition (the infantry cannot)
    u.order = { type: 'move', disengage: u.engaged.length > 0 && u.mount === 'horse' };
    u.path = TR.planPath(this.T, u.x, u.y, x, y, u.side === 1);
    u.destA = a;
    if (run !== undefined) u.run = run;
  }
  orderAttack(u, target, run = undefined) {
    if (!this.alive(u) || u.state !== 'ready' || !this.alive(target)) return;
    if (this.phase === 'deploy') return;
    if (FORMATIONS[u.form].still) setForm(this, u, 'line');
    u.kite = 0; u.back = null;
    u.order = { type: 'attack', target };
    u.path = []; u.repathT = 0; u.destA = null;
    if (run !== undefined) u.run = run;
  }
  // Attack a wall, gate or tower: storming, breaking or bombarding, whatever the unit is able to do.
  orderPart(u, part, run) { return orderPart(this, u, part, run); }
  orderForm(u, f) { return this.alive(u) && setForm(this, u, f); }
  orderMode(u, m, on) { if (!canMode(u, m)) return false; u[m] = !!on; return true; }
  orderHalt(u) { u.order = null; u.path = []; u.destA = null; u.kite = 0; u.back = null; }
  alive(u) { return u && u.state !== 'gone' && u.men > 0; }
  active(u) { return u.state === 'ready' && u.men > 0; }
  say(text, side = null) { this.messages.push({ t: this.time, text, side }); if (this.messages.length > 30) this.messages.shift(); }

  // ---------- main step ----------
  step() {
    if (this.over || this.phase !== 'battle') return;
    this.time += DT;
    for (const u of this.units) { u.px = u.x; u.py = u.y; u.pa = u.a; }
    for (const sd of this.sides) { sd.aiCtl?.update(DT); updateDoctrine(this, sd.index, DT); }
    autoModes(this, DT);
    this.contacts();
    for (const u of this.units) if (u.state !== 'gone') this.moveUnit(u);
    this.melee();
    this.ranged();
    this.resolvePending();
    if (this.siege) { resolveShots(this); updateSiege(this); }
    updateMorale(this);
    for (const u of this.units) this.updateSoldiers(u);
    this.checkEnd();
  }

  // OBB overlap test with margin. Runs for every pair of enemies that stand close, so it makes no arrays.
  overlap(a, b, m = 3) {
    const ac = Math.cos(a.a), as = Math.sin(a.a), bc = Math.cos(b.a), bs = Math.sin(b.a), dx = b.x - a.x, dy = b.y - a.y;
    const ahw = a.w / 2 + m, ahd = a.d / 2 + m, bhw = b.w / 2 + m, bhd = b.d / 2 + m;
    return !apart(ac, as, dx, dy, ac, as, ahw, ahd, bc, bs, bhw, bhd) && !apart(-as, ac, dx, dy, ac, as, ahw, ahd, bc, bs, bhw, bhd)
      && !apart(bc, bs, dx, dy, ac, as, ahw, ahd, bc, bs, bhw, bhd) && !apart(-bs, bc, dx, dy, ac, as, ahw, ahd, bc, bs, bhw, bhd);
  }
  contacts() {
    const us = this.units;
    for (const u of us) { u.wasEngaged = u.engaged.length > 0; const old = u.lastFoes; u.lastFoes = u.engaged; old.length = 0; u.engaged = old; } // the two lists change places every step
    for (let i = 0; i < us.length; i++) {
      const a = us[i]; if (a.state === 'gone' || a.state === 'shattered' && a.men <= 0) continue;
      for (let j = i + 1; j < us.length; j++) {
        const b = us[j]; if (b.side === a.side || b.state === 'gone') continue;
        const r = (Math.max(a.w, a.d) + Math.max(b.w, b.d)) / 2 + 8;
        if (Math.abs(a.x - b.x) > r || Math.abs(a.y - b.y) > r) continue;
        if (this.siege && !a.climb && !b.climb && behindWall(this.T, a, b)) continue; // a wall between them
        if (this.overlap(a, b, a.lastFoes.includes(b) && !marching(a) && !marching(b) ? 9 : 3)) { // a fight that has begun does not flicker while the blocks turn
          a.engaged.push(b); b.engaged.push(a); }
      }
    }
    // charges on first contact
    for (const u of us) {
      if (!u.engaged.length || u.wasEngaged) continue; u.engagedAt = this.time; if (!this.active(u)) continue;
      const tgt = u.engaged.reduce((best, e) => !best || this.d2(u, e) < this.d2(u, best) ? e : best, null);
      this.ev({ t: 'clash', x: (u.x + tgt.x) / 2, y: (u.y + tgt.y) / 2, side: u.side, mount: u.mount });
      if (u.chg + docBonus(this, u, 'chg') >= 10 && u.speedNow > u.def.spd * 0.6) this.charge(u, tgt);
    }
  }
  d2(a, b) { return (a.x - b.x) ** 2 + (a.y - b.y) ** 2; }
  blocked(x0, y0, x1, y1, u) {
    const own = u?.side === 1; return TR.isBlocked(this.T, x1, y1, own) && !TR.isBlocked(this.T, x0, y0, own);
  }
  facingSide(target, attacker) {
    // measured between the outlines of both blocks: a wide line that is struck near its end is still struck in front
    const fx = Math.cos(target.a), fy = Math.sin(target.a), dx = attacker.x - target.x, dy = attacker.y - target.y, f = fx * dx + fy * dy, l = -fy * dx + fx * dy;
    const c = attacker.w ? Math.abs(Math.cos(attacker.a - target.a)) : 0, s = attacker.w ? Math.sqrt(1 - c * c) : 0, w = attacker.w || 0, d = attacker.d || 0;
    if (Math.abs(f) - target.d / 2 - (d * c + w * s) / 2 >= Math.abs(l) - target.w / 2 - (w * c + d * s) / 2) return f >= 0 ? 'front' : 'rear';
    return 'flank';
  }
  sideOf(t, u) { return formOf(t).around ? 'front' : this.facingSide(t, u); }
  armorOf(u) { return u.arm * (1 - u.wear) * CM.fatigueOf(u.fatigue).arm; }
  // How firmly spears (or a square) stand against a charge from u right now; 0 when they are moving or hit elsewhere.
  braceAgainst(t, u) {
    if (t.state !== 'ready' || this.sideOf(t, u) !== 'front' || t.engaged.some(e => e !== u && e.engagedAt < this.time - 2)) return 0;
    return CM.braceOf(t.cls === 'spear' || t.form === 'square', t.stillT, formOf(t).brace || 1, t.ranks);
  }
  charge(u, t) {
    const side = this.sideOf(t, u), brace = this.braceAgainst(t, u), big = LARGE.has(u.mount), rough = TR.inForest(this.T, t.x, t.y) || TR.inMarsh(this.T, t.x, t.y);
    let pow = CM.fatigueOf(u.fatigue).chg * (formOf(u).chg || 1) * (formOf(t).chgIn || 1); if (rough) pow *= 0.4; if (t.inTown && !u.inTown) pow *= 0.6;
    const hitPow = pow * (brace ? Math.max(0, 1 - brace * 0.8) : 1), chg = u.chg + docBonus(this, u, 'chg');
    u.chargeT = 0; u.chargePow = brace ? (big ? 0 : pow * 0.4) : pow; // spears that stand ready take the whole bonus from riders
    const p = CM.knockdown(u.def.mass, Math.min(1, u.speedNow / u.def.spd), t.def.mass, t.ranks, brace), front = u.mount === 'ele' ? u.men * 3 : Math.min(u.men, u.files * (u.mount === 'horse' ? 1.7 : 1)), arm = this.armorOf(t);
    let fell = 0; for (let i = 0; i < front; i++) if (this.rng() < p) { fell++; this.strike(t, (u.def.dmg + chg * 1.4) * hitPow, u.def.ap, Math.min(0.6, u.def.leth * 3.5) * hitPow, arm, u, true); }
    t.down = Math.min(0.8, t.down + fell / Math.max(6, t.files * 1.5));
    t.shock += chg / 5 * hitPow * (side === 'rear' ? 1.8 : side === 'flank' ? 1.3 : 1);
    if (brace && big) { // reflected: the riders run onto the points
      const dmg = t.def.dmg + (t.def.vsLarge || 0) + chg * CM.reflect(brace) * 1.4, a = this.armorOf(u), n = u.mount === 'ele' ? t.files * 0.7 : front; for (let i = 0; i < n; i++) if (this.rng() < 0.42 * Math.min(1.5, brace)) this.strike(u, dmg, t.def.ap, t.def.leth * 6, a, t, true);
      u.shock += 8 * brace;
    }
    this.effects.push({ kind: 'dust', x: (u.x + t.x) / 2, y: (u.y + t.y) / 2, t: this.time, r: 30 });
    this.ev({ t: 'charge', x: u.x, y: u.y, side: u.side, mount: u.mount, braced: brace > 0 });
  }

  // ---------- movement ----------
  moveUnit(u) {
    const def = u.def;
    if (u.state === 'routing' || u.state === 'shattered') { this.flee(u); return; }
    if (u.panicT > 0) { this.amok(u); return; }
    if (u.formT > 0) u.formT -= DT; u.down = Math.max(0, u.down - DT / 3.5); u.chargeT += DT;
    u.stillT = u.path.length || u.speedNow > 4 ? 0 : u.stillT + DT;
    const load = 0.8 + u.arm / 125, form = FORMATIONS[u.form], hot = this.T.type === 'gurun' ? TIRE.desert : 1; if (form.run === false) u.run = false;
    if (form.still) u.path = [];
    if (u.climb || u.order?.part) { if (siegeMove(this, u)) return; }
    // attack order: chase target
    if (u.order?.type === 'attack') {
      const t = u.order.target;
      if (!this.alive(t) || t.state === 'gone' || (t.state !== 'ready' && t.state !== 'routing')) { u.order = null; u.path = []; }
      else {
        const dist = Math.sqrt(this.d2(u, t));
        if (this.siege && u.side === 0 && u.mount !== 'gun' && !(RANGED.has(u.cls) && u.ammo > 0) && !u.engaged.length && (u.wayT = (u.wayT || 0) - DT) <= 0) { // the target stands behind walls: open a way first
          u.wayT = 0.7; if (!TR.connected(this.T, u.x, u.y, t.x, t.y)) { const p = wayIn(this, u, t.x, t.y); if (p && orderPart(this, u, p)) { u.order.then = t; return; } }
        }
        if (RANGED.has(u.cls) && def.range && u.ammo > 0) {
          if (dist < this.rangeOf(u) * 0.95 && this.clearShot(u, t)) u.path = [];
          else if (u.mount === 'gun' && dist < this.rangeOf(u) * 0.95) u.path = []; // cannon wait for a clear line instead of rolling into the melee
          else if ((u.repathT -= DT) <= 0) { u.repathT = 0.6; u.path = TR.planPath(this.T, u.x, u.y, t.x, t.y, u.side === 1); }
        } else if (!u.engaged.includes(t) && dist < 170 && u.fatigue < 0.9 && !u.engaged.length && form.run !== false && !this.sides[u.side].aiCtl) u.run = true; // the last stretch of an attack is always a charge
        if (!(RANGED.has(u.cls) && def.range && u.ammo > 0) && !u.engaged.includes(t) && (u.repathT -= DT) <= 0) {
          u.repathT = 0.4;
          let tx = t.x, ty = t.y;
          if (MOUNTED.has(u.cls) && dist > 140) { // cavalry swings toward the flank/rear
            const side = this.facingSide(t, u);
            if (side === 'front' && t.engaged.length) { tx = t.x - Math.cos(t.a) * (t.d / 2 + 50); ty = t.y - Math.sin(t.a) * (t.d / 2 + 50); }
          }
          u.path = TR.planPath(this.T, u.x, u.y, tx, ty, u.side === 1);
        }
      }
    }
    if (u.engaged.length && u.engaged.some(e => e.state === 'ready')) {
      // fighting: face the enemy, hold ground
      const t = u.meleeTarget || u.engaged[0];
      const want = Math.atan2(t.y - u.y, t.x - u.x);
      if (!(u.order?.type === 'move' && u.order.disengage)) {
        u.a += clamp(angDiff(u.a, want), -0.3 * DT, 0.3 * DT);
        u.speedNow = 0; tire(u, TIRE.fight * load * hot);
        return;
      }
    }
    if (!u.path.length) {
      u.speedNow *= 0.8;
      if (u.aboutT > 0) u.aboutT -= DT;
      else if (u.destA !== null) { if (Math.abs(angDiff(u.a, u.destA)) > 2.15) aboutFace(this, u); else if (Math.abs(turnTo(u, u.destA, DT)) < 0.02) u.destA = null; }
      // ranged: turn toward target
      if (u.rangedTarget && RANGED.has(u.cls)) { const want = Math.atan2(u.rangedTarget.y - u.y, u.rangedTarget.x - u.x); turnTo(u, want, DT); }
      tire(u, u.rangedTarget ? TIRE.shoot : TIRE.rest);
      if (u.order?.type === 'move') u.order = null;
      return;
    }
    advance(this, u, DT);
    u.inTown = TR.insideTown(this.T, u.x, u.y);
    if (u.run) tire(u, (u.mount === 'horse' ? TIRE.ride : TIRE.run) * load * hot * (TR.inMarsh(this.T, u.x, u.y) ? TIRE.mud : 1) * (TR.elevation(this.T, u.x + Math.cos(u.a) * 20, u.y + Math.sin(u.a) * 20) > TR.elevation(this.T, u.x, u.y) + 0.02 ? TIRE.climb : 1));
    else tire(u, TIRE.walk);
    for (const o of this.units) {
      if (o === u || o.side !== u.side || o.state !== 'ready' || o.path.length) continue;
      const r = Math.min(u.w, u.d, o.w, o.d) * 0.5 + 6;
      const ddx = u.x - o.x, ddy = u.y - o.y, dd = Math.hypot(ddx, ddy);
      if (dd < r && dd > 0.1) { const px = u.x + ddx / dd * 0.6, py = u.y + ddy / dd * 0.6; if (!this.blocked(u.x, u.y, px, py, u)) { u.x = px; u.y = py; } }
    }
  }
  flee(u) {
    if (u.escape) { // around a wall, a river or rocks: follow the way out to its end
      u.path = u.escape; u.run = true; advance(this, u, DT); u.escape = u.path.length ? u.path : null; u.path = []; if (u.x < 10 || u.x > TR.BW - 10 || u.y < 10 || u.y > TR.BH - 10) this.leave(u); return;
    }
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
    if (this.blocked(u.x, u.y, nx, ny, u)) {
      u.escape = TR.planPath(this.T, u.x, u.y, u.x, u.side === 0 ? TR.BH - 8 : 8, u.side === 1); nx = u.x; ny = u.y;
    }
    u.x = nx; u.y = ny; u.speedNow = spd;
    if (u.x < 5 || u.x > TR.BW - 5 || u.y < 5 || u.y > TR.BH - 5) this.leave(u);
  }
  leave(u) { u.state = 'gone'; u.escaped = true; u.selected = false; this.say(T("{0} melarikan diri dari medan perang.", u.name), u.side); }
  amok(u) {
    u.panicT -= DT;
    if (!u.amokA || this.rng() < 0.02) u.amokA = this.rng() * TAU;
    u.a += clamp(angDiff(u.a, u.amokA), -2 * DT, 2 * DT);
    const spd = u.def.spd;
    const nx = u.x + Math.cos(u.a) * spd * DT, ny = u.y + Math.sin(u.a) * spd * DT;
    if (nx < 30 || nx > TR.BW - 30 || ny < 30 || ny > TR.BH - 30 || this.blocked(u.x, u.y, nx, ny, u)) u.amokA += Math.PI;
    else { u.x = nx; u.y = ny; }
    // trample anyone nearby, friend or foe
    for (const o of this.units) {
      if (o === u || o.state === 'gone') continue;
      if (this.d2(u, o) < (Math.max(o.w, o.d) / 2 + 16) ** 2) { u.swing += u.men * DT * 1.6; const a = this.armorOf(o); while (u.swing >= 1) { u.swing--; this.strike(o, u.def.dmg, u.def.ap, u.def.leth, a, u, true); } o.shock += 4 * DT; }
    }
    if (u.panicT <= 0) { u.shock = 0; }
  }

  // ---------- combat ----------
  // One blow or missile that found its mark: wounds or kills one man. front: the victim stands in the front ranks.
  strike(t, dmg, ap, leth, armor, src, front) {
    if (t.state === 'gone' || t.men <= 0) return false;
    const map = t.mount === 'gun' ? t.soldiers : t.slotMap, n = map.length, reach = front && t.mount !== 'gun' ? Math.min(n, t.files * 2) : n; let j = -1;
    for (let k = 0; k < 6 && j < 0; k++) { const r = this.rng(), c = Math.floor((front ? r * r : r) * reach); if (map[c]?.alive) j = c; }
    if (j < 0) j = map.findIndex(x => x?.alive); if (j < 0) return false;
    const s = map[j], d = CM.damage(dmg, ap, armor, this.rng());
    t.wear = Math.min(CM.WEAR_MAX, t.wear + CM.wear(dmg, t.men * (t.mount === 'ele' ? 12 : 1)));
    if (this.rng() >= CM.lethality(leth, armor, t.mount) && (s.hp -= d) > 0) return false;
    this.fell(t, j, src, !front); return true;
  }
  melee() {
    for (const u of this.units) {
      if (!u.engaged.length || u.state !== 'ready' || u.panicT > 0) continue; // routing units don't fight back
      let t = u.order?.type === 'attack' && u.engaged.includes(u.order.target) ? u.order.target : null;
      if (!t) t = u.engaged.reduce((b, e) => !b || this.d2(u, e) < this.d2(u, b) ? e : b, null);
      u.meleeTarget = t; if (t.state === 'gone') continue;
      const m = this.meleeOdds(u, t), run = t.state !== 'ready';
      if (m.side !== 'front') { t.flankedT = 1; if (m.side === 'rear') t.rearT = 1; }
      let front = u.mount === 'ele' ? u.men * u.def.sweep : u.mount === 'gun' ? u.men * 0.4 : Math.min(u.men, u.files * (u.mount === 'horse' ? 1.3 : 1.5)); if (run) front *= 0.9;
      u.swing += front * (1 - u.down) * DT / u.def.every;
      while (u.swing >= 1) { u.swing--; if (this.rng() < m.hit) this.strike(t, m.dmg, u.def.ap, u.def.leth, m.arm, u, true); }
    }
  }
  // Everything that decides a melee between u and t now. The tooltip shows the same numbers.
  meleeOdds(u, t) {
    const side = this.sideOf(t, u), Fu = CM.fatigueOf(u.fatigue), Ft = CM.fatigueOf(t.fatigue), fu = formOf(u), ft = formOf(t), fxu = this.sides[u.side].fx, run = t.state !== 'ready';
    const charge = (u.chg + docBonus(this, u, 'chg')) * u.chargePow * CM.chargeLeft(u.chargeT), plus = LARGE.has(t.mount) ? u.def.vsLarge || 0 : u.def.vsInf || 0;
    let atk = (u.atk + u.stars * 2) * Fu.atk + (fu.atk || 0) + docBonus(this, u, 'atk') + charge + plus;
    if (TR.inForest(this.T, u.x, u.y)) atk += fxu.forestAtk || 0; if (u.climb) atk -= 8;
    atk += clamp((TR.elevation(this.T, u.x, u.y) - TR.elevation(this.T, t.x, t.y)) * 14, -8, 8);
    let def = run ? 0 : (t.climb ? 0.7 : 1) * (t.defn * Ft.def + (side === 'front' ? ft.def || 0 : Math.min(0, ft.def || 0)) + docBonus(this, t, 'def')) * (1 - t.down * 0.5);
    const Q = this.siege; if (Q && t.side === 1 && t.inTown && u.inTown && !run && Q.centre.own === 1) def += Q.streets; // the defenders know every street and yard
    if (t.inTown && !u.inTown) def += (8 + 4 * (this.T.town?.level || 0)) * (1 + (this.sides[t.side].fx.wallHp || 0)) * (1 - 0.5 * (fxu.siegeDmg || 0));
    return { side, charge, plus, atk, def, hit: CM.hitChance(atk, def, run ? 'rear' : side), dmg: u.def.dmg + plus + charge, arm: this.armorOf(t) };
  }
  rangeOf(u) { return (u.def.range || 0) * (this.fog ? 0.7 : 1) * (this.rain && !u.def.fire ? 0.85 : 1) * (1 + clamp(TR.elevation(this.T, u.x, u.y) * 0.15, 0, 0.18)); }
  ranged() {
    for (const u of this.units) {
      if (!this.active(u) || !u.def.range || u.ammo <= 0 || u.panicT > 0) { u.rangedTarget = null; continue; }
      if (u.engaged.length) { u.rangedTarget = null; continue; }
      const moving = u.path.length > 0;
      if (moving && u.cls !== 'harcher') { u.rangedTarget = null; continue; }
      const R = this.rangeOf(u), flat = u.def.arc === 'flat'; u.noSight = false;
      let t = null;
      if (u.order?.type === 'attack' && this.alive(u.order.target) && u.order.target.state !== 'gone') t = u.order.target;
      if (t && this.d2(u, t) > R * R) t = null;
      if (t && !this.clearShot(u, t)) { t = null; u.noSight = true; }
      if (!t && u.fireAtWill) {
        let bd = R * R;
        for (const e of this.units) {
          if (e.side === u.side || e.state === 'gone' || e.state === 'shattered') continue;
          if (e.engaged.some(x => x.side === u.side) && u.cls !== 'art') continue; // avoid hitting friends in melee
          const d = this.d2(u, e); if (d < bd) { if (flat && !this.clearShot(u, e)) { u.noSight = true; continue; } bd = d; t = e; }
        }
      }
      u.rangedTarget = t;
      if (!t) continue;
      const want = Math.atan2(t.y - u.y, t.x - u.x);
      if (u.cls !== 'harcher' && Math.abs(angDiff(u.a, want)) > 1.0) continue; // horse archers shoot in any direction
      u.reload -= DT;
      if (u.reload > 0) continue;
      u.reload = u.def.reload * CM.fatigueOf(u.fatigue).rel * docReload(this, u) * (0.9 + this.rng() * 0.2); u.noSight = false;
      this.fire(u, t);
    }
  }
  // Guns and cannon shoot flat: no hill, wall or friend may stand between. Bows and rockets arc over everything.
  clearShot(u, t) {
    if (u.def.arc !== 'flat') return true;
    if (u.sightOf === t && this.time - u.sightT < 0.5) return u.sight;
    u.sightOf = t; u.sightT = this.time; const dx = t.x - u.x, dy = t.y - u.y, L = Math.hypot(dx, dy) || 1, h0 = TR.elevation(this.T, u.x, u.y) + 0.06, h1 = TR.elevation(this.T, t.x, t.y) + 0.06; let ok = true;
    for (let i = 1; i < 10 && ok; i++) { const k = i / 10; if (TR.elevation(this.T, u.x + dx * k, u.y + dy * k) > h0 + (h1 - h0) * k + 0.05) ok = false; }
    if (ok && u.def.cls !== 'art') for (const w of this.T.wallSegs) if (cross(u.x, u.y, t.x, t.y, w)) { ok = false; break; } // cannon may batter the wall itself
    for (const o of this.units) { // friends in the line of fire, unless the guns stand clearly above them
      if (!ok) break; if (o === u || o === t || o.side !== u.side || o.state === 'gone') continue;
      const ox = o.x - u.x, oy = o.y - u.y, along = (ox * dx + oy * dy) / L; if (along < u.d / 2 || along > L - t.d / 2) continue;
      const c = Math.abs(Math.cos(o.a) * dx + Math.sin(o.a) * dy) / L, half = (o.w * c + o.d * (1 - c)) / 2; if (Math.abs(ox * dy - oy * dx) / L < half + Math.min(u.w, 60) * 0.15 && h0 + (h1 - h0) * along / L < TR.elevation(this.T, o.x, o.y) + 0.22) ok = false;
    }
    return u.sight = ok;
  }
  // Chance per shot, spread and number of shots for a volley of u at t. The tooltip shows the same numbers.
  shotOdds(u, t) {
    const def = u.def, dist = Math.sqrt(this.d2(u, t)), rise = TR.elevation(this.T, u.x, u.y) - TR.elevation(this.T, t.x, t.y), flat = def.arc === 'flat';
    const r = CM.spread(def.calA, def.calD, def.acc * 100 * u.accMul * (u.cls === 'harcher' && u.path.length ? 0.75 : 1), dist);
    const turned = Math.abs(Math.cos(Math.atan2(u.y - t.y, u.x - t.x) - t.a)), w = t.w * turned + t.d * (1 - turned), d = t.d * turned + t.w * (1 - turned);
    let p = CM.shotChance(r, w, d, t.sx * (t.loose || 1) ** 0.4, t.sy * (t.loose || 1) ** 0.4, CM.BODY[t.mount], flat) * (formOf(t).arrows || 1) * (t.mount === 'gun' ? 1 : t.men / Math.max(1, t.files * t.ranks));
    if (TR.inForest(this.T, t.x, t.y)) p *= 0.7;
    if (t.mount === 'horse' && t.speedNow > 15) p *= 1 - 0.4 * Math.min(1, t.speedNow / 55); // riders on the move are hard to hit
    else if (t.path.length) p *= 0.88;
    if (t.inTown && !u.inTown) p *= 0.72; if (t.gear) p *= gearCover(t);
    p *= 1 + clamp(rise * 0.3, -0.2, 0.25);
    const block = def.cls !== 'art' && def.cls !== 'rocket' && t.def.shield && !(t.state !== 'ready') && this.sideOf(t, u) === 'front' ? Math.min(0.85, t.def.shield + (formOf(t).block || 0)) : 0;
    return { p: Math.min(0.95, p), r, block, dist, shots: def.cls === 'art' ? Math.ceil(u.men / (def.crewPer || 8)) : def.cls === 'rocket' ? Math.round(def.shots * u.men / Math.max(1, u.maxMen)) : u.men };
  }
  fire(u, t) {
    const def = u.def;
    if (def.rainFail && this.rain && this.rng() < def.rainFail) { u.reload *= 0.6; if (this.rng() < 0.3) this.say(T("Mesiu {0} basah oleh hujan.", u.name), u.side); return; }
    u.ammo--;
    const o = this.shotOdds(u, t), dist = o.dist, shooters = o.shots;
    const mate = t.engaged.find(x => x.side === u.side && x.state !== 'gone'); // shots into a melee also strike friends
    const speed = def.cls === 'gun' ? 900 : def.cls === 'art' ? 520 : def.cls === 'rocket' ? 300 : 380;
    const flight = dist / speed;
    this.pending.push({ at: this.time + flight, target: t, mate, shots: o.shots, p: o.p, block: o.block, shock: def.shock || 0, fire: !!def.fire, src: u, splash: def.splash, kind: def.cls });
    this.ev({ t: 'volley', cls: def.cls, x: u.x, y: u.y, side: u.side, flight, by: u.id, on: t.id });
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
      const d = p.src.def, arm = this.armorOf(t), dmg = d.mdmg * (d.rdmg || 1) * p.src.dmgMul; let hits = 0; const mate = p.mate && p.mate.state !== 'gone' ? p.mate : null;
      for (let i = 0; i < p.shots; i++) if (this.rng() < p.p && !(p.block && this.rng() < p.block)) { hits++; for (let k = 0; k < (d.bodies || 1); k++) this.strike(t, dmg, d.rap || 0, d.mleth, arm, p.src, false); } else if (mate && this.rng() < p.p * 0.35) this.strike(mate, dmg, d.rap || 0, d.mleth, this.armorOf(mate), null, false);
      t.shock += p.shock * Math.min(1, 0.3 + hits / 12); if (p.fire && t.inTown && p.kind !== 'gun') spark(this, t.x, t.y, 0.3);
      this.ev({ t: 'impact', cls: p.kind, x: t.x, y: t.y, side: t.side });
      // elephants fear fire and explosions, also beside them
      if (p.fire) for (const e of this.units) if (e.mount === 'ele' && e.state === 'ready' && e.panicT <= 0 && (e === t || (p.splash && this.d2(e, t) < 70 * 70)) && this.rng() < (e === t ? 0.12 + p.shock * 0.02 : 0.06) + e.shock * 0.004) amokStart(this, e);
      if (p.splash) { this.effects.push({ kind: 'blast', x: t.x + (this.rng() - 0.5) * t.w * 0.6, y: t.y + (this.rng() - 0.5) * t.d * 0.6, t: now, r: 22 }); }
    }
    this.pending = keep;
    this.projectiles = this.projectiles.filter(p => p.t1 > now - 0.05);
    this.effects = this.effects.filter(e => now - e.t < (e.kind === 'smoke' ? 5 : 1.2));
  }
  // Removes one man (or elephant) at place j of the unit's list; the man behind steps forward.
  fell(t, j, src, shot = false) {
    const gun = t.mount === 'gun', map = gun ? t.soldiers : t.slotMap, s = map[j], F = t.files, worth = t.mount === 'ele' ? 8 : 1;
    s.alive = false; t.men--; t.recentLoss += 1 / Math.max(1, t.startMen); t.lastHitT = this.time; t.taken += worth;
    if (src) { src.kills++; src.dealt += worth; }
    this.corpses.push({ x: s.x, y: s.y, unit: t.id, mount: t.mount, side: t.side, a: s.h, vx: s.vx, vy: s.vy, t: this.time, k: s.k, by: src?.id || 0, shot }); // k, by, shot: only for the picture
    if (gun) t.guns = Math.max(1, Math.ceil(t.men / (t.def.crewPer || 8)));
    else { map[j] = null; let hole = j; while (hole + F < map.length && map[hole + F]) { const b = map[hole + F]; map[hole] = b; b.slot = hole; map[hole + F] = null; hole += F; } }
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

  rout(u) {
    this.ev({ t: 'rout', x: u.x, y: u.y, side: u.side });
    if (u.routCount >= MORALE.maxRouts || u.men < u.startMen * 0.2) { u.state = 'shattered'; this.say(T("{0} bubar!", u.name), u.side); }
    else { u.state = 'routing'; this.say(T("{0} kabur!", u.name), u.side); }
    if (u.climb) { if (u.climb.t > u.climb.secs / 2) { u.x = u.climb.x1; u.y = u.climb.y1; } else { u.x = u.climb.x0; u.y = u.climb.y0; } u.climb = null; } u.gear = null;
    u.order = null; u.path = []; u.panicT = 0; u.breakT = 0; u.escape = null; if (u.form !== 'line') { u.form = 'line'; u.formT = 0; [u.sx, u.sy] = u.base; this.setFiles(u, u.def.files || 20); } u.selected = u.selected && false; u.rallyTimer = 0;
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
    const routing = u.state !== 'ready', own = u.side === 1;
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
    // The loop below runs for every soldier in every step. TR.isBlocked(), angDiff() and clamp() are written out in it: as calls they
    // would box their numbers, a hundred bytes per soldier per step for the garbage collector.
    const grid = this.T.grid || TR.buildGrid(this.T), list = u.soldiers; let i = 0, cell = 0; const hf = (u.files - 1) / 2, hr = (u.ranks - 1) / 2;
    const ux = u.x, uy = u.y, usx = u.sx, usy = u.sy, loose = u.loose, files = u.files, shape = u.shape, square = u.form === 'square' && !fighting, climbing = !!u.climb;
    for (let n = 0; n < list.length; n++) {
      const s = list[n];
      if (!s.alive) continue;
      let tx = 0, ty = 0, out = faceA;
      if (gun) { const g = Math.floor(i / (u.def.crewPer || 8)) % (u.guns || 1), p = this.slot(u, g); tx = +p[0]; ty = +p[1]; const ang = (i % 8) / 8 * TAU + 0.3; tx += Math.cos(ang) * 9; ty += Math.sin(ang) * 7; }
      else if (shape && s.slot * 2 < shape.length) { const f = shape[s.slot * 2], l = shape[s.slot * 2 + 1]; tx = ux + fx * f - fy * l + s.jx; ty = uy + fy * f + fx * l + s.jy; if (square) out = Math.atan2(fy * f + fx * l, fx * f - fy * l); }
      else { const j = s.slot, rank = (j / files) | 0, ox = (j - rank * files - hf) * usx, oy = (rank - hr) * usy; tx = ux - fy * ox - fx * oy + s.jx * loose; ty = uy + fx * ox - fy * oy + s.jy * loose; } // slotPos() without its array
      if (routing) { s.ph += DT * 2.2; tx += Math.sin(s.ph * 1.7 + i) * 16; ty += Math.cos(s.ph * 1.3 + i * 0.7) * 16; s.lunge = 0; }
      else if (fighting && !gun && s.slot < files * 2) {
        // front ranks press forward and strike in their own rhythm
        s.ph += DT * s.tempo;
        const l = Math.max(0, Math.sin(s.ph)) ** 2; s.lunge = l;
        const push = (s.slot < files ? 1.8 : 0.8) + l * 2.4;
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
      if (!climbing && !(nx >= 0 && ny >= 0 && nx < TR.BW && ny < TR.BH && (cell = grid[((ny / TR.CELL) | 0) * TR.GC + ((nx / TR.CELL) | 0)]) !== 1 && (cell !== 3 || own)) && !TR.isBlocked(this.T, s.x, s.y, own) && Math.abs(tx - s.x) + Math.abs(ty - s.y) < 150) { // slide along walls and water; a man left far behind catches up
        if (!TR.isBlocked(this.T, nx, s.y, own)) { ny = s.y; s.vx += Math.sign(s.vx) * 6; } else if (!TR.isBlocked(this.T, s.x, ny, own)) { nx = s.x; s.vy += Math.sign(s.vy) * 6; } else { nx = s.x; ny = s.y; }
      }
      s.px = s.x; s.py = s.y; s.x = nx; s.y = ny;
      const sp = Math.sqrt(s.vx * s.vx + s.vy * s.vy);
      const wantH = sp > 10 && !fighting ? Math.atan2(s.vy, s.vx) : out;
      let d = wantH - s.h; if (d >= TAU || d <= -TAU) d %= TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; s.h += d < -5 * DT ? -5 * DT : d > 5 * DT ? 5 * DT : d;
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
    const out = { winner: this.winner === 0 ? 'att' : 'def', att: [], def: [], genDead: { att: this.sides[0].genDead, def: this.sides[1].genDead }, burnt: burntShare(this) };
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
