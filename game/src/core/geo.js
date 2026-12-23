// Peta kontinu di aturan kampanye. Kampanye dengan s.geo memakai posisi, Action Points, Zone of Control, dan bangunan ekonomi
// di luar kota; kampanye tanpa s.geo tetap memakai aturan lama per provinsi. Hitungan peta dikerjakan mesin Rust yang dipasang
// lewat setEngine() (game/src/campaign3d/engine.js), jadi berkas ini tetap bisa dimuat tanpa WebAssembly.
import { MAP } from '../data/map.js';

let engine = null;
export const setEngine = e => { engine = e; };
export const hasEngine = () => !!engine;
export const on = s => !!s.geo;

const { lonMin, lonMax, latMin, latMax } = MAP.lonlat, merc = lat => Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360));
// Bujur dan lintang ke satuan peta, proyeksi yang sama dengan tools/genmap.mjs.
export const project = ([lon, lat]) => [(lon - lonMin) / (lonMax - lonMin) * MAP.w, (merc(latMax) - merc(lat)) / (merc(latMax) - merc(latMin)) * MAP.h];
