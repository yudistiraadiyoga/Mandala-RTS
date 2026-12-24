// Pertempuran resmi tanpa menu: 3d.html?laga=dataran atau ?laga=kota, dengan &unit=17 (unit tiap pihak), &a=nusantara&b=tiongkok, &seed=5.
// &bench=1 mengukur empat jarak pandang lalu mengirim hasilnya ke tools/bench-3d.mjs --laga.
import { FACTIONS } from '../data/factions.js';
import { GENERAL_UNIT, UNITS, UNITS_BY_CULTURE } from '../data/units.js';
import { audio } from '../audio.js';
import { loadBattle3D } from './load.js';

const q = new URLSearchParams(location.search), num = (k, d) => q.has(k) ? +q.get(k) : d, town = q.get('laga') === 'kota', hud = document.getElementById('hud');
const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'styles/style.css'; document.head.append(css); await new Promise(r => { css.onload = r; });
const LEAD = { nusantara: 'majapahit', jepang: 'ashikaga', stepa: 'mongol', tiongkok: 'ming', tenggara: 'ayutthaya', korea: 'joseon', india: 'delhi', persia: 'timurid' };
const army = (culture, color, isPlayer, n) => { const f = LEAD[culture], g = GENERAL_UNIT[culture], list = UNITS_BY_CULTURE[culture].filter(u => !u.naval); return { name: FACTIONS[f]?.name || culture, faction: f, color, isPlayer, techs: ['formasi'], units: [{ t: g.id, men: g.men, general: true, army: 'c', idx: -1, faction: f }, ...Array.from({ length: n }, (_, i) => { const u = list[i % list.length]; return { t: u.id, men: UNITS[u.id].men, army: 'c', idx: i, faction: f }; })] }; };
const a = q.get('a') || 'nusantara', b = q.get('b') || (town ? 'tenggara' : 'tiongkok'), n = num('unit', town ? 10 : 17), seed = num('seed', 5);
const setup = { seed, title: 'Uji', siege: town ? { stage: 1, gear: { ram: 1, ladder: 1, tower: 1 } } : undefined, terrainOpts: { terrain: q.get('medan') || (town ? 'sawah' : 'dataran'), walls: town ? 3 : 0, season: q.get('musim') || 'timur', culture: b, religion: FACTIONS[LEAD[b]]?.religion, seed }, sides: [army(a, '#b3261e', true, n), army(b, '#2a5caa', false, n)] };
audio.settings.master = 0; if (q.has('gore')) audio.settings.gore = q.get('gore');
const t0 = performance.now(), kit = await loadBattle3D(setup), host = document.body.appendChild(document.createElement('div')); host.className = 'battle-host';
const view = window.laga = new kit.View(host, setup, { title: 'Uji', settings() {}, confirm() {}, onEnd() {} }, kit), S = view.sim; hud.style.display = 'none';
const skip = steps => { for (let i = 0; i < steps && !S.over; i++) { S.step(); view.scene.stepped(); if (i % 10 === 9) { S.events.length = 0; kit.bridge.drained(); } } };
view.look = (x, y, d, yaw = view.yaw) => { Object.assign(view.cam, { x, y, z: view.zoomOf(d) }); Object.assign(view.camT, view.cam); view.yaw = view.yawT = yaw; view.settle(); };
// Titik bentrokan teramai.
view.fight = () => { let best = null, top = -1; for (const u of S.units) if (u.state === 'ready' && u.engaged.length) { const m = S.units.reduce((s, o) => s + (o.state === 'ready' && Math.hypot(o.x - u.x, o.y - u.y) < 240 ? o.men : 0), 0); if (m > top) { top = m; best = u; } } const u = best || S.units[0]; return [u.x + Math.cos(u.a) * u.d / 2, u.y + Math.sin(u.a) * u.d / 2]; };
view.skip = skip; view.start = () => { view.begin(); for (const u of S.units) if (u.side === 0 && !u.isGen) { const gate = town && view.T.parts.find(p => p.kind === 'gate' && p.ny > 0); if (!gate || !S.orderPart(u, gate, true)) { const foe = S.units.filter(o => o.side === 1).sort((x, y) => Math.abs(x.x - u.x) - Math.abs(y.x - u.x))[0]; if (!town) S.orderAttack(u, foe, true); } } };
window.siap = true;

if (q.has('bench')) {
  const gl = view.scene.renderer.getContext(), timer = gl.getExtension('EXT_disjoint_timer_query_webgl2'), dbg = gl.getExtension('WEBGL_debug_renderer_info'), ready = performance.now() - t0;
  const mid = list => { const s = [...list].sort((x, y) => x - y); return s.length ? { median: +s[s.length >> 1].toFixed(2), p95: +s[Math.floor(s.length * 0.95)].toFixed(2) } : null; }, wait = f => new Promise(r => { let k = 0; const go = () => ++k > f ? r() : requestAnimationFrame(go); requestAnimationFrame(go); });
  const parts = {}, clock = (o, name, key) => { const f = o[name].bind(o); o[name] = (...x) => { const t = performance.now(), r = f(...x); (parts[key] ||= { now: 0, all: [] }).now += performance.now() - t; return r; }; };
  clock(view, 'frame', 'kerja'); clock(S, 'step', 'aturan'); clock(kit.bridge, 'run', 'panggung'); clock(kit.bridge, 'frame', 'susun'); clock(view.scene.renderer, 'render', 'gambar'); clock(view.scene.crowd, 'update', 'unggah');
  const measure = async () => {
    await wait(90); const gaps = [], gpu = [], pending = []; let last = 0; for (const k in parts) parts[k].all.length = 0;
    const plain = view.scene.render.bind(view.scene); view.scene.render = (...x) => { const query = timer && gl.createQuery(); if (query) gl.beginQuery(timer.TIME_ELAPSED_EXT, query); plain(...x); if (query) { gl.endQuery(timer.TIME_ELAPSED_EXT); pending.push(query); } };
    await new Promise(r => { const tick = t => { if (last) gaps.push(t - last); last = t; for (const k in parts) { parts[k].all.push(parts[k].now); parts[k].now = 0; } while (pending.length && gl.getQueryParameter(pending[0], gl.QUERY_RESULT_AVAILABLE)) { const p = pending.shift(); gpu.push(gl.getQueryParameter(p, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(p); } gaps.length < 240 ? requestAnimationFrame(tick) : r(); }; requestAnimationFrame(tick); });
    delete view.scene.render; const i = view.scene.renderer.info, out = { fps: +(gaps.length * 1000 / gaps.reduce((s, v) => s + v, 0)).toFixed(1), telat: gaps.filter(g => g > 22).length, gpuMs: mid(gpu), segitiga: i.render.triangles, panggilan: i.render.calls, prajurit: S.units.reduce((s, u) => s + (u.state === 'gone' ? 0 : u.men), 0), duel: kit.bridge.sim.engaged(), ketajaman: view.scene.sharp, jatah: view.scene.pacer.quota }; for (const k in parts) out[k + 'Ms'] = mid(parts[k].all); return out;
  };
  const adegan = {}, shot = async (name, x, y, d, yaw) => { view.look(x, y, d, yaw); adegan[name] = await measure(); };
  const [cx, cy] = [1000, 700]; await shot('barisan', cx, 1000, 150); view.start(); skip(town ? 700 : 500);
  await shot('seluruh', cx, cy, 230); await shot('bentrok', ...view.fight(), 45, 0.5); await shot('dekat', ...view.fight(), 11, 0.9); await shot('muka', ...view.fight(), 6, 2.4);
  await fetch('/bench-result', { method: 'POST', body: JSON.stringify({ galatSkrip: window.galatSkrip, gpu: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '?', ukuran: [view.scene.frame.width, view.scene.frame.height], muatMs: Math.round(ready), laga: q.get('laga'), galatGL: gl.getError(), adegan }) });
}
