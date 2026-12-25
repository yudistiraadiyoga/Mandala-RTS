// Pertempuran laut tanpa menu: 3d.html?laut=3d atau ?laut=2.5d, dengan &a=nusantara&b=tiongkok, &kapal=9 (kapal tiap pihak), &musim=barat, &angin=0 (radian), &seed=5.
// &bench=1 mengukur empat jarak pandang lalu mengirim hasilnya ke tools/bench-3d.mjs --laut.
import { FACTIONS } from '../data/factions.js';
import { GENERAL_UNIT, UNITS, UNITS_BY_CULTURE } from '../data/units.js';
import { NavalView } from '../battle/naval-view.js';
import { audio } from '../audio.js';
import { loadSea3D } from './load.js';

const q = new URLSearchParams(location.search), num = (k, d) => q.has(k) ? +q.get(k) : d, hud = document.getElementById('hud'), css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'styles/style.css'; document.head.append(css); await new Promise(r => { css.onload = r; });
const LEAD = { nusantara: 'majapahit', jepang: 'ashikaga', stepa: 'mongol', tiongkok: 'ming', tenggara: 'ayutthaya', korea: 'joseon', india: 'gujarat', persia: 'timuriyah', portugal: 'portugis' }, WANT = ['spear', 'archer', 'sword', 'archer', 'spear', 'art', 'sword', 'xbow', 'gun', 'spear'];
const fleet = (c, color, isPlayer, n) => { const f = LEAD[c], g = GENERAL_UNIT[c], all = UNITS_BY_CULTURE[c], pick = i => { const l = all.filter(u => u.cls === WANT[i % WANT.length]); return l.length ? l[i % l.length] : all[i % all.length]; }; return { name: FACTIONS[f]?.name || c, faction: f, color, isPlayer, sea: 3, techs: ['formasi', 'mesiu'], units: [{ t: g.id, men: g.men, general: true, army: 'c', idx: -1, faction: f, culture: c }, ...Array.from({ length: n }, (_, i) => { const u = pick(i); return { t: u.id, men: UNITS[u.id].men, army: 'c', idx: i, faction: f, culture: c }; })] }; };
const tint = c => FACTIONS[LEAD[c]].color, n = num('kapal', 9), season = q.get('musim') || 'timur', setup = { seed: num('seed', 5), title: 'Uji', naval: { wind: { a: num('angin', -0.6), v: 1 }, rain: season === 'barat', season }, sides: [fleet(q.get('a') || 'nusantara', tint(q.get('a') || 'nusantara'), true, n), fleet(q.get('b') || 'tiongkok', tint(q.get('b') || 'tiongkok'), false, n)] };
audio.settings.master = 0; const kit = q.get('laut') === '2.5d' ? null : await loadSea3D(setup), host = document.body.appendChild(document.createElement('div')); host.className = 'battle-host'; const view = window.laut = new NavalView(host, setup, { title: 'Uji', settings() {}, confirm() {}, onEnd(r) { window.hasil = r; } }, kit), S = view.sim; hud.style.display = 'none';
view.start = () => { view.begin(); for (const s of S.ships) if (s.side === 0) { const foe = S.ships.filter(o => o.side === 1).sort((x, y) => Math.abs(x.x - s.x) - Math.abs(y.x - s.x))[0]; S.orderAttack(s, foe); } };
view.skip = secs => { for (let i = 0; i < secs * 10 && !S.over; i++) { S.step(); if (i < secs * 10 - 12) S.events.length = 0; for (const s of S.ships) if (s.side === 0 && s.state === 'ready' && !s.order) S.orderAttack(s, S.nearest(s) || s); } };
view.look = (x, y, d, yaw, tilt = 0) => { const c = view.scene; if (c.cam.d) { c.cam.d = c.to.d = d; c.yaw = c.yawT = yaw ?? c.yaw; c.tilt = tilt; } else c.cam.z = c.to.z = view.H / (0.728 * d); c.lookAt(x, y, true); }; view.fight = () => { const l = S.links[0]; if (l) return [(l.a.x + l.b.x) / 2, (l.a.y + l.b.y) / 2]; const s = S.ships.find(o => o.state === 'ready'); return [s.x, s.y]; };
window.siap = true;

if (q.has('bench')) {
  const c = view.scene, gl = c.renderer.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info'), wait = f => new Promise(r => { let k = 0; const go = () => ++k > f ? r() : requestAnimationFrame(go); requestAnimationFrame(go); }), adegan = {};
  const measure = async () => { await wait(90); const gaps = []; let last = 0; await new Promise(r => { const tick = t => { if (last) gaps.push(t - last); last = t; gaps.length < 240 ? requestAnimationFrame(tick) : r(); }; requestAnimationFrame(tick); }); return { fps: +(gaps.length * 1000 / gaps.reduce((s, v) => s + v, 0)).toFixed(1), telat: gaps.filter(g => g > 22).length, ...c.stats, ketajaman: c.sharp }; };
  const shot = async (name, ...a) => { view.look(...a); adegan[name] = await measure(); }; await shot('barisan', 750, 800, 260); view.start(); view.skip(60); await shot('seluruh', 750, 550, 620); await shot('bentrok', ...view.fight(), 130, 0.6); await shot('dekat', ...view.fight(), 34, 0.9);
  await fetch('/bench-result', { method: 'POST', body: JSON.stringify({ galatSkrip: window.galatSkrip, gpu: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '?', laga: 'laut', galatGL: gl.getError(), adegan }) });
}
