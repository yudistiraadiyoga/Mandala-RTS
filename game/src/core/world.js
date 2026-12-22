// Static world graph derived from the generated map.
import { MAP } from '../data/map.js';
import { LANG, REFS } from '../i18n/index.js';
import { PROV_EN } from '../i18n/en_data.js';
if (LANG === 'en') for (const p of MAP.provinces) if (PROV_EN[p.id]) p.name = PROV_EN[p.id];

export const PROV = {};
export const PROV_IDS = [];
for (const p of MAP.provinces) { PROV[p.id] = p; if (!p.wild) PROV_IDS.push(p.id); }
REFS.prov = v => PROV[v.prov]?.name || '';

export const NB = {}; // land neighbours (passable only)
export const SEA = {}; // sea neighbours
for (const id in PROV) { NB[id] = []; SEA[id] = []; }
for (const [a, b] of MAP.adj) { if (PROV[a].wild || PROV[b].wild) continue; NB[a].push(b); NB[b].push(a); }
for (const [a, b] of MAP.sea) { if (PROV[a].wild || PROV[b].wild) continue; SEA[a].push(b); SEA[b].push(a); }

export const WORLD_W = MAP.w, WORLD_H = MAP.h;

export function dist(a, b) { return Math.hypot(PROV[a].ax - PROV[b].ax, PROV[a].ay - PROV[b].ay); }

// lon of a province anchor (for monsoon direction); x grows eastward
export function isEastOf(a, b) { return PROV[a].ax > PROV[b].ax; }

export const pairKey = (a, b) => a < b ? a + '|' + b : b + '|' + a;
