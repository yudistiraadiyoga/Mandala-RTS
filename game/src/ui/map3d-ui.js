// Perintah dan panel yang hanya ada di peta 3D: berjalan ke titik mana pun, menyerang pasukan di lapangan, menjarah dan membakar bangunan.
import * as G from '../core/geo.js';
import * as R from '../core/rules.js';
import * as M from '../core/military.js';
import * as A from '../core/agents.js';
import * as D from '../core/diplomacy.js';
import { PROV } from '../core/world.js';
import { FACTIONS } from '../data/factions.js';
import { NODES, RAID } from '../data/geo.js';
import { maxMoves } from '../core/state.js';
import { confirmBox, toast } from './modal.js';
import { uiIcon } from './icons.js';
import { markStep } from './steps.js';
import { audio } from '../audio.js';
import { el, fmt, clamp } from '../core/util.js';
import { T, L } from '../i18n/index.js';

const WebGL = () => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } };
let ready = null;
// Memuat Three.js, WASM, dan model sekali. Gagal memuat bukan masalah: permainan memakai peta 2.5D.
export function loadMap3D() {
  return ready ||= (async () => {
    if (!WebGL()) throw new Error('WebGL 2');
    const [{ loadMap }, { loadPieces }, { MapView3D }] = await Promise.all([import('../campaign3d/engine.js'), import('../campaign3d/pieces.js'), import('../campaign3d/view3d.js')]);
    const [engine, pieces] = await Promise.all([loadMap(), loadPieces()]); return { ...engine, pieces, MapView3D };
  })().catch(e => { ready = null; throw e; });
}
const KEY = 'mandala.map'; export const mapChoice = () => { try { return localStorage.getItem(KEY) || '3d'; } catch { return '3d'; } };
export const setMapChoice = v => { try { localStorage.setItem(KEY, v); } catch { /* tanpa penyimpanan */ } };

// Tampilan pertempuran dipilih terpisah dari peta. Mengembalikan null bila pemain memilih 2.5D atau komputer ini tidak sanggup.
export const battleChoice = () => { try { return localStorage.getItem('mandala.battle') || '3d'; } catch { return '3d'; } };
export const setBattleChoice = v => { try { localStorage.setItem('mandala.battle', v); } catch { /* tanpa penyimpanan */ } };
export async function openBattle3D(setup) {
  if (battleChoice() !== '3d') return null;
  const cover = el('div', { class: 'map-loading' }, el('div', {}, el('b', {}, setup.naval ? T('Armada mengangkat sauh') : T('Pasukan berbaris')), el('span', {}, setup.naval ? T('Kapal, layar, dan awaknya sedang disiapkan.') : T('Medan, kota, dan prajurit sedang disiapkan.')))); document.body.append(cover);
  await new Promise(r => requestAnimationFrame(() => setTimeout(r, 30)));
  try { if (!WebGL()) throw new Error('WebGL 2'); const L3 = await import('../battle3d/load.js'); return await (setup.naval ? L3.loadSea3D(setup) : L3.loadBattle3D(setup)); } catch (e) { console.warn('Pertempuran 3D tidak bisa dibuka:', e); toast(T('Pertempuran 3D tidak bisa dibuka di komputer ini. Laga memakai tampilan 2.5D.'), 'bad'); return null; } finally { cover.remove(); }
}

// Izin perang sebelum masuk ke tanah orang. true: boleh lanjut.
async function openWay(ui, owner) {
  const s = ui.s; if (!owner || owner === ui.me || owner === 'rebels' || R.atWar(s, ui.me, owner) || R.canPass(s, ui.me, owner)) return true;
  const truce = D.truceUntil(s, ui.me, owner) > s.turn;
  if (!await confirmBox(T('Nyatakan perang?'), T('Wilayah ini milik <b>{0}</b>. Pasukan hanya bisa masuk jika kita berperang dengannya.{1}', FACTIONS[owner].name, truce ? T('<br><br><span class="neg">Masih ada gencatan senjata: melanggarnya menurunkan Wibawa dan hubungan dengan semua kerajaan.</span>') : ''), T('Nyatakan perang'))) return false;
  D.declareWar(s, ui.me, owner); ui.warSound(FACTIONS[owner].name); ui.refresh(); return true;
}
// Klik kanan di peta. t: { army, agent, city, node, pid, x, y } dari MapView3D.target().
export async function orderAt(ui, t) {
  if (ui.busy || t.x === undefined) return; const s = ui.s, ag = s.agents[ui.selAgent];
  if (ag) { if (ag.faction !== ui.me) return; const c = t.city && PROV[t.city]; if (!A.moveAgentTo(s, ag, c ? c.ax : t.x, c ? c.ay : t.y)) toast(T('Tidak terjangkau giliran ini.')); else { if (c && Math.hypot(ag.x - c.ax, ag.y - c.ay) < 6) G.settle(s, ag, t.city); audio.play('page'); } ui.selectAgent(ag.id); ui.refresh(); return; }
  const a = s.armies[ui.selArmy]; if (!a || a.faction !== ui.me) return; if (a.moves <= 0) { toast(T('Pasukan ini sudah tidak punya langkah giliran ini.')); return; }
  if (t.city && a.at === t.city) { if (ui.canStorm(a)) await ui.storm(a); return; }
  const foe = t.army && t.army !== a && t.army.faction !== ui.me ? t.army : null, owner = foe ? foe.faction : t.pid ? s.provinces[t.pid]?.owner : null; if (t.pid && PROV[t.pid].wild) { toast(T('Wilayah liar, tidak bisa dilalui')); return; }
  if (!await openWay(ui, owner)) return;
  const goal = foe ? foe.at ? { city: foe.at } : { foe: foe.id } : t.army && t.army !== a ? { x: t.army.x, y: t.army.y } : t.city ? { city: t.city } : t.node ? { node: [t.node.pid, t.node.kind] } : { x: t.x, y: t.y };
  const res = M.march(s, a, goal); if (res.error) { toast(res.error); return; } markStep(ui, 'gerak');
  audio.play(a.sea ? 'page' : 'march'); if (res.battle) { await Promise.race([ui.map.waitMoves(), new Promise(r => setTimeout(r, 2600))]); await ui.battleFlow(res.battle, true); } else if (!res.done && a.goal) toast(T('Perjalanan dilanjutkan saat giliran berakhir.'));
  if (s.armies[a.id]) ui.selectArmy(a.id); else ui.clearSelection(); ui.refresh(); ui.checkDefeat();
}
// Batang Action Points di kepala panel pasukan.
export function apBar(a) {
  const ap = G.apOf(a), max = Math.max(ap, (a.units ? maxMoves(a) : 3) * G.AP);
  return el('span', { class: 'ap-bar', title: T('Action Points: tiap langkah memakai AP menurut medan, jalan, dan musim.') }, el('b', {}, 'AP'), el('span', { class: 'meter' }, el('i', { style: { width: clamp(ap / max * 100, 0, 100) + '%' } })), el('span', {}, `${fmt(ap)}/${fmt(max)}`));
}
// Tombol jarah dan bakar untuk bangunan musuh di dekat pasukan, serta batal untuk perjalanan panjang.
export function raidButtons(ui, a) {
  const s = ui.s, out = [], at = R.atWar(s, ui.me, s.provinces[a.prov]?.owner) ? G.nodesOf(s, a.prov) : [];
  for (const n of at) {
    if (G.raidBlock(s, a, a.prov, n.kind)) continue; const worth = k => Math.round((RAID.base + G.nodeWorth(s, a.prov, n.kind) * RAID[k].gold) / 5) * 5, go = how => () => {
      const r = G.raid(s, a, a.prov, n.kind, how); if (r.error) { toast(r.error, 'bad'); return; } audio.play(how === 'burn' ? 'war_horn' : 'notify'); toast(T('Rampasan: {0} emas.', fmt(r.gold)), 'good'); ui.selectArmy(a.id); ui.refresh();
    };
    out.push(el('button', { class: 'btn-primary', title: T('Emas langsung; bangunan berhenti bekerja {0} giliran.', RAID.loot.turns), onclick: go('loot') }, T('Jarah {0} (+{1} emas)', L(NODES[n.kind].name), worth('loot'))), el('button', { class: 'btn-danger', title: T('Bangunan turun satu tingkat dan berhenti bekerja {0} giliran.', RAID.burn.turns), onclick: go('burn') }, T('Bakar (+{0} emas)', worth('burn'))));
  }
  if (a.goal) out.push(el('button', { onclick: () => { a.goal = null; ui.refresh(); } }, T('Batalkan perjalanan')));
  return out;
}
// Daftar bangunan ekonomi di panel provinsi, dengan tombol perbaikan untuk milik sendiri.
export function nodeList(ui, pid) {
  const s = ui.s, list = G.nodesOf(s, pid); if (!list.length) return null; const mine = s.provinces[pid].owner === ui.me;
  return el('div', {}, el('div', { class: 'sec' }, T('Bangunan di luar kota')), ...list.map(n => el('div', { class: 'kv node-row' }, el('span', {}, L(NODES[n.kind].name), n.level > 1 ? ` ${n.level}` : ''),
    n.left ? el('b', { class: 'neg' }, n.burnt ? T('Hangus, {0} giliran', n.left) : T('Dijarah, {0} giliran', n.left)) : el('b', { class: 'pos' }, T('Bekerja')),
    n.left && mine ? el('button', { class: 'small', disabled: s.factions[ui.me].gold < G.repairCost(s, pid, n.kind) ? '' : null, onclick: () => { if (G.repair(s, pid, n.kind)) { audio.play('build'); ui.refresh(); } else toast(T('Musuh masih berada di sana.'), 'bad'); }, html: uiIcon('gold', 14) + T('Perbaiki {0}', fmt(G.repairCost(s, pid, n.kind))) }) : null)));
}
export function nodeTip(ui, n) {
  const s = ui.s, o = s.provinces[n.pid].owner, foe = R.atWar(s, ui.me, o), worth = G.nodeWorth(s, n.pid, n.kind);
  return `<b>${L(NODES[n.kind].name)}</b> · ${PROV[n.pid].name}<br>${FACTIONS[o]?.name || ''}` + (n.left ? `<br><span class="neg">${n.burnt ? T('Hangus, {0} giliran', n.left) : T('Dijarah, {0} giliran', n.left)}</span>` : worth ? `<br>${T('Nilai {0} emas per giliran', fmt(worth))}` : '') + (foe && ui.selArmy && !n.left ? `<br><span class="neg">${T('Klik kanan: datangi untuk menjarah atau membakar')}</span>` : '');
}
export const planTip = (ui, text) => { const p = ui.map.plan; return p ? `<br><span class="pos">${text}</span> · ${T('{0} AP', fmt(p.cost))}${p.turns > 1 ? ', ' + T('{0} giliran', p.turns) : ''}` : ''; };
