// Peta kontinu di aturan kampanye. Kampanye dengan s.geo memakai posisi, Action Points, Zone of Control, dan bangunan ekonomi
// di luar kota; kampanye tanpa s.geo tetap memakai aturan lama per provinsi. Hitungan peta dikerjakan mesin Rust yang dipasang
// lewat setEngine() (game/src/campaign3d/engine.js), jadi berkas ini tetap bisa dimuat tanpa WebAssembly.
import { MAP } from '../data/map.js';
import { MOVE, ZOC, SIGHT, NODES, NODE_KINDS, RAID } from '../data/geo.js';
import { BUILDINGS, RESOURCES, TERRAIN } from '../data/buildings.js';
import { FLEET } from '../data/naval.js';
import { FACTIONS } from '../data/factions.js';
import { UNITS } from '../data/units.js';
import { PROV, PROV_IDS } from './world.js';
import { hashStr } from './util.js';
import { addMem } from './state.js';
import * as R from './rules.js';
import { T, L, M, REFS } from '../i18n/index.js';

let engine = null;
export const setEngine = e => { engine = e; };
export const hasEngine = () => !!engine;

const { lonMin, lonMax, latMin, latMax } = MAP.lonlat, merc = lat => Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360));
// Bujur dan lintang ke satuan peta, proyeksi yang sama dengan tools/genmap.mjs.
export const project = ([lon, lat]) => [(lon - lonMin) / (lonMax - lonMin) * MAP.w, (merc(latMax) - merc(lat)) / (merc(latMax) - merc(latMin)) * MAP.h];

export const lonlat = (x, y) => [lonMin + x / MAP.w * (lonMax - lonMin), Math.atan(Math.sinh(merc(latMax) - y / MAP.h * (merc(latMax) - merc(latMin)))) * 180 / Math.PI];

// ---------- tempat ----------
const IDX = Object.fromEntries(MAP.provinces.map((p, i) => [p.id, i])), AT = MAP.provinces;
export const AP = MOVE.step; // satu langkah lama = 100 AP; sisa AP disimpan sebagai pecahan di army.moves
export const apOf = u => Math.max(0, Math.round((u.moves || 0) * AP));
export const LANDS = Object.keys(TERRAIN); // urutannya sama dengan enum Land di Rust
export const landAt = (x, y) => LANDS[engine.land_at(x, y)];
export const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// Pasukan berada di kota (di dalamnya, atau mengepungnya), bukan sekadar di wilayah provinsinya.
export const inCity = (s, a, pid) => a.prov === pid && (!s.geo || a.at === pid);
export const together = (s, a, b) => s.geo ? !a.sea && !b.sea && (a.at ? a.at === b.at : !b.at && gap(a, b) <= ZOC.join) : a.prov === b.prov;
const SETTLE = 9; // pasukan berkemah di luar tembok kotanya
const RING = [[1, 0], [0.71, 0.71], [0, 1], [-0.71, 0.71], [-1, 0], [-0.71, -0.71], [0, -1], [0.71, -0.71]];

export function place(s, a, x, y) {
  a.x = Math.round(x * 100) / 100; a.y = Math.round(y * 100) / 100; a.sea = engine.at_sea(x, y); a.at = null;
  const i = a.sea ? -1 : engine.province_at(x, y); if (i < 0) return;
  a.prov = AT[i].id; const P = AT[i]; if (Math.hypot(P.ax - x, P.ay - y) <= ZOC.city_reach && R.friendly(s, a.faction, s.provinces[a.prov].owner)) a.at = a.prov;
}
// Berdiri di samping balai kota, di tempat yang belum dipakai pasukan atau agen lain.
export function settle(s, a, pid) {
  const P = PROV[pid], used = [...Object.values(s.armies), ...Object.values(s.agents || {})].filter(u => u !== a && u.at === pid);
  let best = [P.ax, P.ay], top = -Infinity; const first = hashStr(a.id) % 8;
  for (let k = 0; k < 16; k++) {
    const [dx, dy] = RING[(first + k) % 8], far = k < 8 ? SETTLE : SETTLE * 0.6, x = P.ax + dx * far, y = P.ay + dy * far;
    if (engine && (engine.province_at(x, y) !== IDX[pid] || !engine.passable(x, y))) continue;
    const v = Math.min(9, ...used.map(u => Math.hypot(u.x - x, u.y - y))) - k * 0.01; if (v > top) { top = v; best = [x, y]; }
  }
  [a.x, a.y] = best.map(v => Math.round(v * 100) / 100); a.prov = pid; a.at = pid; a.sea = false; a.goal = null;
}
export function beside(s, a, b) {
  if (b.at) { settle(s, a, b.at); return; }
  const p = RING.map(([dx, dy]) => [b.x + dx * 6, b.y + dy * 6]).find(([x, y]) => engine.passable(x, y) && engine.at_sea(x, y) === !!b.sea && (b.sea || engine.province_at(x, y) === IDX[b.prov])) || [b.x, b.y]; place(s, a, ...p); a.at = null;
}
// Berkemah di depan tembok: tetap di tempat pasukan berhenti, tidak lebih jauh dari jangkauan kota.
export function encamp(s, a, pid) {
  const P = PROV[pid]; if (!(Math.hypot(P.ax - a.x, P.ay - a.y) <= ZOC.city + 3)) settle(s, a, pid);
  a.prov = pid; a.at = pid; a.sea = false; a.goal = null;
}
// Simpanan dibuka: beri tempat kepada yang belum punya, atau kembali ke aturan per provinsi bila mesin 3D tidak ada.
export function ready(s, on = true) {
  if (!on) { s.geo = false; return; }
  s.geo = true; for (const u of [...Object.values(s.armies), ...Object.values(s.agents || {})]) if (!Number.isFinite(u.x)) settle(s, u, u.prov);
}
export function leave(s) { s.geo = false; for (const u of [...Object.values(s.armies), ...Object.values(s.agents || {})]) { delete u.x; delete u.y; delete u.at; delete u.sea; delete u.goal; } R.touch(s); }

// ---------- gerak ----------
const gates = (s, f) => R.cached(s, 'gate:' + f, () => Uint8Array.from(AT, p => { if (p.wild) return 0; const o = s.provinces[p.id].owner; return o === f || R.canPass(s, f, o) ? 1 : R.atWar(s, f, o) ? 2 : 0; }));
const roads = s => R.cached(s, 'roads', () => Float32Array.from(AT, p => p.wild ? 1 : MOVE.road[Math.min(3, s.provinces[p.id].buildings.jalan || 0)]));
// Cincin penjagaan yang menahan f: pasukan musuh di darat, armadanya di laut (hanya menahan kapal), dan kota musuh yang bergarnisun. Dipakai mesin gerak dan digambar di peta.
export const zones = (s, f) => R.cached(s, 'zoc:' + f, () => {
  const out = []; for (const a of Object.values(s.armies)) if (R.atWar(s, f, a.faction)) out.push({ x: a.x, y: a.y, r: a.sea ? FLEET.zoc : ZOC.army, sea: !!a.sea, army: a.id, faction: a.faction });
  for (const p of PROV_IDS) { const o = s.provinces[p].owner; if (R.atWar(s, f, o) && R.garrisonUnits(s, p).length) out.push({ x: PROV[p].ax, y: PROV[p].ay, r: ZOC.city, city: p, faction: o }); }
  return out;
});
export function explore(s, u, budget, agent = false, until = NO_ZONES) {
  const f = u.faction, cul = FACTIONS[f]?.culture, horse = agent ? 0 : u.units.filter(x => UNITS[x.t]?.mount === 'horse').length / Math.max(1, u.units.length);
  const flags = (s.turn % 2 ? 1 : 0) | (agent ? 2 : 0) | (R.fmod(f, 'steppeStride') && horse >= 0.6 ? 4 : 0) | (MOVE.mudProof.includes(cul) ? 8 : 0) | (MOVE.snowProof.includes(cul) ? 16 : 0);
  const sea = agent ? 1 : 3 / (1 + R.seaRange(s, f, u.prov, u)) * (f !== 'rebels' && R.hasTech(s, f, 'armada') ? MOVE.armada : 1);
  engine.explore(u.x, u.y, budget, sea, flags, gates(s, f), roads(s), agent ? NO_ZONES : R.cached(s, 'zocf:' + f, () => Float32Array.from(zones(s, f).flatMap(z => [z.x, z.y, z.r, z.sea ? 1 : 0]))), until);
}
const NO_ZONES = new Float32Array();
const shutIn = (s, a) => { const sg = a.at && R.siegeOf(s, a.at); return sg && sg.by !== a.faction && R.atWar(s, a.faction, sg.by); };

// Semua yang terjangkau giliran ini: kota (bentuknya sama dengan reachable() lama), pasukan musuh, dan bangunan musuh.
export function survey(s, a) {
  const out = { cities: {}, foes: [], nodes: [] }, f = a.faction, ap = apOf(a); if (ap <= 0 || shutIn(s, a)) return out;
  explore(s, a, ap);
  for (const p of PROV_IDS) {
    const o = s.provinces[p].owner, foe = R.atWar(s, f, o) && o !== f;
    if (p !== a.at) { const c = engine.cost_at(PROV[p].ax, PROV[p].ay); if (c >= 0) out.cities[p] = { left: (ap - c) / AP, cost: c, steps: 1 + c / AP, path: [a.prov, p], route: [a.prov, p], sea: false, hostile: o !== f && !R.canPass(s, f, o) }; }
    if (foe) for (const n of nodesOf(s, p)) if (!n.left) { const c = engine.cost_at(n.x, n.y); if (c >= 0) out.nodes.push({ ...n, pid: p, cost: c }); }
  }
  for (const e of Object.values(s.armies)) if (!e.at && R.atWar(s, f, e.faction) && armySeen(s, f, e)) { const c = engine.cost_at(e.x, e.y); if (c >= 0) out.foes.push({ army: e, cost: c }); }
  return out;
}
// Berjalan menuju tujuan sejauh AP cukup. contact: sudah berhadapan dengan sasaran yang harus dilawan atau direbut.
export function advance(s, a, goal, agent = false) {
  const f = a.faction, ap = apOf(a), from = a.prov; if (!agent && shutIn(s, a)) return { error: T("Tidak bisa ke sana") };
  const foe = goal.foe && s.armies[goal.foe], node = goal.node && nodesOf(s, goal.node[0]).find(n => n.kind === goal.node[1]); if (goal.foe && !foe || goal.node && !node) return { error: T("Tidak bisa ke sana") };
  const to = goal.city ? { x: PROV[goal.city].ax, y: PROV[goal.city].ay } : foe || node || goal, o = goal.city && s.provinces[goal.city].owner;
  const fight = !agent && (foe || goal.city && (R.atWar(s, f, o) && o !== f || Object.values(s.armies).some(e => inCity(s, e, goal.city) && R.atWar(s, f, e.faction))));
  const slack = fight || node ? 7 : goal.city ? 4 : 6;
  const spot = new Float32Array([to.x, to.y]); explore(s, a, ap, agent, spot); let t = engine.trail(to.x, to.y, slack);
  if (!t.length) { explore(s, a, MOVE.far, agent, spot); t = engine.trail(to.x, to.y, slack); }
  if (!t.length) return { error: T("Tidak bisa ke sana") };
  const stop = fight ? (goal.city ? ZOC.city_reach + 2 : 8) : 0, path = []; let cost = 0, contact = false;
  for (let i = 0; i < t.length; i += 3) {
    if (t[i + 2] > ap) break;
    path.push([t[i], t[i + 1]]); cost = t[i + 2];
    if (fight && engine.at_sea(t[i], t[i + 1]) === !!foe?.sea && Math.hypot(t[i] - to.x, t[i + 1] - to.y) <= stop) { contact = true; break; }
  }
  if (foe?.sea) a.cameFrom = path[Math.max(0, path.length - 12)] || null; const done = contact || path.length * 3 === t.length, end = path[path.length - 1];
  if (path.length > 1) { place(s, a, ...end); a.moves = Math.round((a.moves - cost / AP) * 100) / 100; if (a.moves < 0.01) a.moves = 0; }
  if (contact) a.at = null; // di depan kota, belum di dalamnya
  if (done && goal.city && !fight) { contact = !agent; if (agent) settle(s, a, goal.city); }
  if (!agent) a.goal = done ? null : goal;
  R.touch(s); return { done, contact, path, from, cost };
}
// Pasukan yang masih punya tujuan berjalan lagi saat giliran diakhiri; ia berhenti sebelum bertempur.
export function marchOn(s, f, march) {
  for (const a of R.factionArmies(s, f)) {
    if (!a.goal || a.moves <= 0) continue; const g = a.goal, P = g.city && s.provinces[g.city];
    if (g.foe && !s.armies[g.foe] || P && P.owner !== f && !R.friendly(s, f, P.owner) || g.foe && closeTo(s, a, g)) { a.goal = null; continue; }
    march(s, a, g);
  }
}
const closeTo = (s, a, g) => gap(a, s.armies[g.foe]) < ZOC.army + 60;
// Yang kalah mundur menjauhi musuh, lebih suka ke tanah sendiri. Tanpa jalan keluar, pasukan menyerah (null).
export function retreat(s, a) {
  const f = a.faction, foes = Object.values(s.armies).filter(e => !e.sea === !a.sea && R.atWar(s, f, e.faction) && gap(a, e) < 90), was = { x: a.x, y: a.y };
  explore(s, a, 110); let best = null, top = -Infinity; const sea = !!a.sea;
  for (const [dx, dy] of RING) for (const r of [sea ? FLEET.retreat : ZOC.retreat, 23, 13]) {
    const x = a.x + dx * r, y = a.y + dy * r; if (!(engine.cost_at(x, y) > 0) || engine.at_sea(x, y) !== sea) continue;
    if (sea) { const v = Math.min(60, ...foes.map(e => Math.hypot(e.x - x, e.y - y))) + r * 0.2; if (v > top) { top = v; best = [x, y]; } continue; }
    const o = s.provinces[AT[engine.province_at(x, y)]?.id]?.owner; if (!o) continue;
    const v = Math.min(45, ...foes.map(e => Math.hypot(e.x - x, e.y - y))) + (o === f ? 14 : R.friendly(s, f, o) ? 7 : 0) + r * 0.2; if (v > top) { top = v; best = [x, y]; }
  }
  if (!best) return null;
  const t = engine.trail(...best, 1), path = []; for (let i = 0; i < t.length; i += 3) path.push([t[i], t[i + 1]]);
  place(s, a, ...best); a.at = a.at && (s.provinces[a.at].owner === f || R.friendly(s, f, s.provinces[a.at].owner)) ? a.at : null; a.goal = null;
  hooks.retreat?.(a, path.length > 1 ? path : [[was.x, was.y], best]); return a.prov;
}
export const hooks = { retreat: null };

// ---------- penglihatan ----------
const eyes = (s, f) => R.cached(s, 'eyexy:' + f, () => {
  const out = [], far = a => SIGHT[a.kind === 'telik' ? 'spy' : a.kind ? 'agent' : 'army'];
  for (const p of PROV_IDS) if (R.friendly(s, f, s.provinces[p].owner)) out.push([PROV[p].ax, PROV[p].ay, SIGHT.city]);
  for (const u of [...Object.values(s.armies), ...Object.values(s.agents || {})]) if (u.faction === f) out.push([u.x, u.y, far(u)]);
  return out;
});
export const sights = eyes;
export function seesPoint(s, f, x, y, share = 1) { for (const [ex, ey, r] of eyes(s, f)) if ((ex - x) ** 2 + (ey - y) ** 2 < (r * share) ** 2) return true; return false; }
const stood = (s, f) => R.cached(s, 'stood:' + f, () => new Set([...Object.values(s.armies), ...Object.values(s.agents || {})].filter(u => u.faction === f).map(u => u.prov)));
export const knows = (s, f, p) => R.friendly(s, f, s.provinces[p].owner) || stood(s, f).has(p) || seesPoint(s, f, PROV[p].ax, PROV[p].ay);
// Kenangan pemain: provinsi dan tempat yang pernah dilihat tetap terbuka di peta, walau sekarang tidak terpantau.
export function remember(s) {
  const K = s.known ||= { prov: {}, at: {} }, f = s.player; for (const p of PROV_IDS) if (!K.prov[p] && knows(s, f, p)) K.prov[p] = 1;
  for (const [x, y, r] of eyes(s, f)) { const k = Math.round(x / 24) + '|' + Math.round(y / 24); if (!(K.at[k] >= r)) K.at[k] = r; }
}
// Pasukan di hutan negeri lain baru terlihat dari dekat.
export function armySeen(s, f, a) {
  if (R.friendly(s, f, a.faction)) return true; if (!a.sea && R.friendly(s, f, s.provinces[a.prov].owner)) return true;
  return seesPoint(s, f, a.x, a.y, !a.sea && !a.at && landAt(a.x, a.y) === 'hutan' ? SIGHT.ambush : 1);
}

// ---------- bangunan di luar kota ----------
// Armada musuh yang menutup pelabuhan pid dari laut, atau null. Armada kawan yang ada di perairan yang sama membukanya lagi.
const fleets = s => R.cached(s, 'fleets', () => Object.values(s.armies).filter(a => a.sea));
export function portClosed(s, pid) {
  if (!s.geo || !engine) return null; const L0 = fleets(s); if (!L0.length || !PROV[pid].coastal) return null; const [x, y] = siteXY(pid, 'pelabuhan') || [PROV[pid].ax, PROV[pid].ay], o = s.provinces[pid].owner, near = L0.filter(a => Math.hypot(a.x - x, a.y - y) <= FLEET.blockade);
  return near.some(a => R.friendly(s, a.faction, o)) ? null : near.find(a => R.atWar(s, a.faction, o)) || null;
}
// Titik laut di depan pelabuhan pid yang terjangkau giliran ini, untuk memblokade. Dipanggil sesudah survey() pasukan yang sama.
export function offshore(s, pid) {
  const at = PROV[pid].coastal && siteXY(pid, 'pelabuhan'); if (!at) return null; let best = null, low = Infinity;
  for (const [dx, dy] of RING) for (const r of [FLEET.blockade * 0.4, FLEET.blockade * 0.75]) { const x = at[0] + dx * r, y = at[1] + dy * r, c = engine.passable(x, y) && engine.at_sea(x, y) ? engine.cost_at(x, y) : -1; if (c >= 0 && c < low) { low = c; best = { x, y, cost: c }; } }
  return best;
}
const siteXY = (pid, kind) => { const v = (engine.siteList ??= engine.sites()), i = (IDX[pid] * NODE_KINDS.length + NODE_KINDS.indexOf(kind)) * 2; return Number.isNaN(v[i]) ? null : [v[i], v[i + 1]]; };
export const idleNode = (s, pid, kind) => !!s.geo && (s.provinces[pid].raid?.[kind]?.left || 0) > 0;
export const raidedNodes = (s, pid) => s.geo && s.provinces[pid].raid ? Object.values(s.provinces[pid].raid).filter(r => r.left > 0).length : 0;
export function nodeLevel(s, pid, kind) { const N = NODES[kind]; return N.mineral ? (N.mineral.includes(PROV[pid].res) ? 1 : 0) : s.provinces[pid].buildings[N.bld] || 0; }
// Emas per giliran yang dihasilkan bangunan ini.
export function nodeWorth(s, pid, kind) { const N = NODES[kind], v = nodeLevel(s, pid, kind); return !v ? 0 : N.mineral ? RESOURCES[PROV[pid].res].value : kind === 'ibadah' ? RAID.temple * v : BUILDINGS[N.bld].income[v - 1]; }
// left: sisa giliran bangunan ini berhenti bekerja. Yang dibakar tetap tampak hangus sampai dibangun lagi.
export function nodesOf(s, pid) {
  const out = []; for (const kind of NODE_KINDS) { const level = nodeLevel(s, pid, kind), r = s.provinces[pid].raid?.[kind], at = (level || r) && siteXY(pid, kind); if (at) out.push({ kind, level, x: at[0], y: at[1], left: r?.left || 0, burnt: !!r?.burnt }); }
  return out;
}
export function raidBlock(s, a, pid, kind) {
  const n = nodesOf(s, pid).find(x => x.kind === kind), o = s.provinces[pid].owner;
  if (!n || n.left || !n.level) return T("Tidak ada lagi yang bisa diambil di sini"); if (o === a.faction || !R.atWar(s, a.faction, o)) return T("Hanya milik musuh yang bisa dijarah");
  if (a.moves <= 0) return T("Pasukan ini sudah tidak punya langkah giliran ini."); if (a.sea || Math.hypot(n.x - a.x, n.y - a.y) > RAID.reach) return T("Pasukan harus berada di dekatnya");
  return '';
}
export function raid(s, a, pid, kind, how) {
  const reason = raidBlock(s, a, pid, kind); if (reason) return { error: reason };
  const K = RAID[how], P = s.provinces[pid], o = P.owner, N = NODES[kind], gold = Math.round((RAID.base + nodeWorth(s, pid, kind) * K.gold) / 5) * 5;
  s.factions[a.faction].gold += gold; (P.raid ||= {})[kind] = { left: K.turns, burnt: how === 'burn' };
  if (how === 'burn' && N.bld) P.buildings[N.bld]--;
  a.moves = 0; a.goal = null; if (s.factions[o]) addMem(s, o, a.faction, 'jarah', 'Menjarah tanah kami', K.memory);
  s.log.push({ turn: s.turn, msg: M(how === 'burn' ? '{0} membakar {1} di {2} dan membawa {3} emas.' : '{0} menjarah {1} di {2} dan membawa {3} emas.', { fac: a.faction }, { node: kind }, { prov: pid }, gold), fac: [a.faction, o], type: o === s.player ? 'bad' : 'war', prov: pid });
  R.touch(s); return { gold };
}
REFS.node = v => L(NODES[v.node].name);
export const repairCost = (s, pid, kind) => RAID.repair * (s.provinces[pid].raid?.[kind]?.left || 0);
export function repair(s, pid, kind) {
  const P = s.provinces[pid], c = repairCost(s, pid, kind), fs = s.factions[P.owner]; if (!c || fs.gold < c || threatened(s, pid, kind)) return false;
  fs.gold -= c; delete P.raid[kind]; R.touch(s); return true;
}
const threatened = (s, pid, kind) => { const at = siteXY(pid, kind); return !!at && Object.values(s.armies).some(e => !e.sea && R.atWar(s, s.provinces[pid].owner, e.faction) && Math.hypot(e.x - at[0], e.y - at[1]) <= RAID.reach); };
// Akhir giliran: bangunan pulih sendiri selama musuh tidak berdiri di sana.
export function geoTurn(s) {
  remember(s);
  for (const pid of PROV_IDS) { const r = s.provinces[pid].raid; if (!r) continue; for (const k in r) if (!threatened(s, pid, k) && --r[k].left <= 0) delete r[k]; if (!Object.keys(r).length) delete s.provinces[pid].raid; }
}
