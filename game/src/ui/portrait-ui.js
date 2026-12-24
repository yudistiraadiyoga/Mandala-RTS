// Potret tokoh di panel. Bila bagian 3D tersedia dan faksinya sudah punya model, huruf awal diganti wajah 3D yang hidup.
import { el } from '../core/util.js';
import { FACTIONS } from '../data/factions.js';

const MODELS = { majapahit: 6, ashikaga: 6 }; // faksi yang sudah punya wajah 3D, dan jumlah wajah panglima umum
let engine = null, broken = false;

const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const initial = name => name.replace(/^(Ashikaga|Hosokawa|Hatakeyama|Akamatsu|Yamana) /, '')[0];

// person: { name, faction, fig } — `fig` id tokoh sejarah bila ada. Selalu mengembalikan elemen, jadi panel tidak menunggu.
export function portrait({ name, faction, fig = null }, { size = 46, mood = null, strength } = {}) {
  const box = el('span', { class: 'fig-av', style: { '--c': FACTIONS[faction].color, '--s': size + 'px' } }, initial(name));
  const count = MODELS[faction]; if (!count || broken) return box;
  const h = hash(name), px = Math.round(size * Math.min(devicePixelRatio || 1, 2)), canvas = el('canvas', { width: px, height: px, role: 'img', 'aria-label': name });
  engine ||= import('../render3d/portrait.js');
  engine.then(m => m.show(canvas, { model: faction, key: fig || `umum_${h % count}`, color: FACTIONS[faction].color, seed: (h % 997) / 997, mood, strength }))
    .then(ok => { if (ok) { box.replaceChildren(canvas); box.classList.add('live'); } })
    .catch(e => { broken = true; console.warn('Potret 3D tidak tersedia:', e.message); }); // tanpa WebGL atau tanpa berkas 3D, huruf awal tetap tampil
  return box;
}
export const has3dPortrait = faction => !!MODELS[faction] && !broken;
