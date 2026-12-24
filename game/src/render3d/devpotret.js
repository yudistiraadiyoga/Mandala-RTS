// Galeri semua tokoh untuk memeriksa wajah: 3d.html?potret=majapahit,ming atau ?potret=semua. &ukuran=180 &mood=shout
import { FIGURES } from '../data/figures.js';
import { FACTIONS } from '../data/factions.js';
import { AGENTS, AGENT_NAMES } from '../data/agents.js';
import { portrait } from '../ui/portrait-ui.js';

const q = new URLSearchParams(location.search), want = q.get('potret') || 'semua', size = +q.get('ukuran') || 150, kinds = Object.keys(AGENTS);
const people = want === 'agen' ? Object.keys(AGENT_NAMES).flatMap(c => { const faction = Object.keys(FACTIONS).find(f => FACTIONS[f].culture === c); return AGENT_NAMES[c].slice(0, 7).map((name, i) => ({ name, faction, kind: kinds[i] })); })
  : Object.entries(FIGURES).filter(([f]) => want === 'semua' || want.split(',').includes(f)).flatMap(([faction, l]) => l.map(x => ({ name: x.name, faction, fig: x.id })));
document.body.style.cssText = 'overflow:auto;display:flex;flex-wrap:wrap;gap:8px;padding:10px;color:#f3e6c8;font:12px system-ui,sans-serif';
const style = document.createElement('style'); style.textContent = '.fig-av{display:block;width:var(--s);height:var(--s);border-radius:8px;overflow:hidden;background:radial-gradient(circle at 50% 35%,color-mix(in srgb,var(--c) 45%,#d8cba8),color-mix(in srgb,var(--c) 55%,#1d2236) 75%)}.fig-av canvas{width:100%;height:100%;display:block}figure{margin:0;width:' + size + 'px}'; document.head.append(style);
document.getElementById('hud').remove();
for (const p of people) { const f = document.createElement('figure'), c = document.createElement('figcaption'); c.textContent = `${p.name} · ${FACTIONS[p.faction].name}`; f.append(portrait(p, { size, mood: q.get('mood') }), c); document.body.append(f); }
const wait = setInterval(async () => { if (document.querySelectorAll('.fig-av.live').length < people.length) return; clearInterval(wait); window.mandala3d = { stats: (await import('./portrait.js')).stats() }; }, 100);
