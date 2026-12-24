// Potret tokoh di panel. Bila bagian 3D tersedia, huruf awal diganti wajah 3D yang hidup.
import { el } from '../core/util.js';
import { FACTIONS } from '../data/factions.js';
import { faceOf, hash } from '../data/portraits.js';

let engine = null, broken = false;
const initial = name => name.replace(/^(Ashikaga|Hosokawa|Hatakeyama|Akamatsu|Yamana) /, '')[0];

// person: { name, faction, fig, kind } — `fig` id tokoh sejarah, `kind` jenis agen, `culture` budaya pasukan pemberontak. Selalu mengembalikan elemen, jadi panel tidak menunggu.
export function portrait({ name, faction, fig = null, kind = null, culture = null }, { size = 46, mood = null, strength } = {}) {
  const { color } = FACTIONS[faction], box = el('span', { class: 'fig-av', style: { '--c': color, '--s': size + 'px' } }, initial(name)); if (broken) return box;
  const px = Math.round(size * Math.min(devicePixelRatio || 1, 2)), canvas = el('canvas', { width: px, height: px, role: 'img', 'aria-label': name });
  engine ||= import('../render3d/portrait.js');
  engine.then(m => m.show(canvas, faceOf({ name, faction, fig, kind, culture }), { color, seed: (hash(name) % 997) / 997, mood, strength }))
    .then(ok => { if (ok) { box.replaceChildren(canvas); box.classList.add('live'); } })
    .catch(e => { broken = true; console.warn('Potret 3D tidak tersedia:', e.message); }); // tanpa WebGL atau tanpa berkas 3D, huruf awal tetap tampil
  return box;
}
