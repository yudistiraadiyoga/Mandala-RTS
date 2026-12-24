// Buildings and technologies.
import { LANG, localize, REFS } from '../i18n/index.js';
import { BUILDINGS_EN, WALLS_EN, TECHS_EN, TREES_EN, RES_EN, TERRAIN_EN } from '../i18n/en_data.js';
export const BUILDINGS = {
  pemerintahan: { name: 'Pemerintahan', icon: '🏛', max: 3, cost: [500, 1100, 2200], turns: [2, 3, 4], desc: 'Pendapatan +10% per tingkat, ketertiban +1, garnisun +1 unit, riset +1. Membuka tingkat bangunan lain.' },
  barak: { name: 'Barak', icon: '⚔', max: 3, cost: [300, 700, 1400], turns: [1, 2, 3], desc: 'Merekrut infanteri jarak dekat. Tingkat 2: reguler, tingkat 3: elite. Mempercepat pemulihan pasukan.' },
  panahan: { name: 'Lapangan Panah', icon: '🏹', max: 3, cost: [300, 700, 1400], turns: [1, 2, 3], desc: 'Merekrut pemanah dan busur silang.' },
  istal: { name: 'Istal & Kandang', icon: '🐎', max: 3, cost: [400, 900, 1800], turns: [1, 2, 3], desc: 'Merekrut kavaleri dan gajah perang (butuh sumber daya kuda atau gajah).' },
  bengkel: { name: 'Bengkel Senjata', icon: '💥', max: 2, cost: [600, 1400], turns: [2, 3], techFor: [null, 'meriam'], desc: 'Merekrut senjata mesiu dan mesin pengepung. Tingkat 2 butuh teknologi Meriam.' },
  pasar: { name: 'Pasar', icon: '⚖', max: 3, cost: [300, 800, 1600], turns: [1, 2, 3], income: [50, 120, 220], desc: 'Menambah pendapatan emas.' },
  pelabuhan: { name: 'Pelabuhan', icon: '⚓', max: 3, cost: [400, 900, 1800], turns: [1, 2, 3], income: [60, 140, 250], coastal: true, desc: 'Pendapatan dagang laut; tingkat 2 ke atas menambah jangkauan pelayaran +1.' },
  pertanian: { name: 'Sawah & Ladang', icon: '🌾', max: 3, cost: [250, 600, 1200], turns: [1, 2, 3], income: [25, 60, 110], growth: [1, 2, 3], desc: 'Pertumbuhan penduduk dan pendapatan.' },
  ibadah: { name: 'Tempat Ibadah', icon: '⛩', max: 3, cost: [300, 700, 1400], turns: [1, 2, 3], order: [2, 4, 6], desc: 'Ketertiban +2 per tingkat. Mempercepat pembauran budaya.' },
  tembok: { name: 'Tembok', icon: '🧱', max: 3, cost: [400, 900, 2000], turns: [2, 3, 4], desc: 'Tembok kota dalam pertempuran dan garnisun +2 unit per tingkat.' },
  jalan: { name: 'Jalan Raya', icon: '🛤', max: 3, cost: [250, 650, 1300], turns: [2, 3, 4], geo: true, desc: 'Pasukan dan agen bergerak lebih jauh di jalan provinsi ini: biaya jalan turun dari 0,72 menjadi 0,60, 0,50, dan 0,42.' },
};
export const BUILDING_ORDER = ['pemerintahan', 'barak', 'panahan', 'istal', 'bengkel', 'pasar', 'pelabuhan', 'pertanian', 'ibadah', 'tembok', 'jalan'];
export const WALL_NAMES = ['Tanpa tembok', 'Pagar kayu', 'Tembok batu', 'Benteng'];

// tree: militer | pemerintahan | maritim
export const TECHS = {
  formasi: { name: 'Formasi Rapat', tree: 'militer', cost: 24, req: [], desc: 'Moral semua unit +5.' },
  zirah: { name: 'Zirah Besi', tree: 'militer', cost: 32, req: ['formasi'], desc: 'Zirah unit tingkat 2 dan 3 +8.' },
  mesiu: { name: 'Mesiu', tree: 'militer', cost: 40, req: ['formasi'], desc: 'Membuka unit senapan dan roket. Memasuki Era Mesiu.' },
  meriam: { name: 'Meriam', tree: 'militer', cost: 60, req: ['mesiu', 'zirah'], desc: 'Membuka Bengkel tingkat 2 dan meriam besar.' },
  irigasi: { name: 'Irigasi', tree: 'pemerintahan', cost: 22, req: [], desc: 'Pertumbuhan +1 dan pendapatan pertanian +25%.' },
  hukum: { name: 'Kitab Hukum', tree: 'pemerintahan', cost: 30, req: ['irigasi'], desc: 'Ketertiban +2 di semua provinsi.' },
  administrasi: { name: 'Administrasi Mandala', tree: 'pemerintahan', cost: 38, req: ['hukum'], desc: 'Lingkar Mandala meluas 1 langkah.' },
  birokrasi: { name: 'Birokrasi Kekaisaran', tree: 'pemerintahan', cost: 56, req: ['administrasi'], desc: 'Korupsi berkurang separuh.' },
  navigasi: { name: 'Navigasi Monsun', tree: 'maritim', cost: 22, req: [], desc: 'Jangkauan pelayaran +1.' },
  galangan: { name: 'Galangan Jung', tree: 'maritim', cost: 30, req: ['navigasi'], desc: 'Pendapatan pelabuhan +25%.' },
  jalurrempah: { name: 'Jalur Rempah', tree: 'maritim', cost: 36, req: ['galangan'], desc: 'Pendapatan perjanjian dagang +50%.' },
  armada: { name: 'Armada Besar', tree: 'maritim', cost: 50, req: ['jalurrempah'], desc: 'Pelayaran tidak menghabiskan seluruh langkah (sisa 1).' },
};
export const TECH_TREES = { militer: 'Militer', pemerintahan: 'Pemerintahan', maritim: 'Maritim' };

export const RESOURCES = {
  kuda: { name: 'Kuda', strategic: true, value: 25 },
  gajah: { name: 'Gajah', strategic: true, value: 25 },
  besi: { name: 'Besi', strategic: true, value: 25 },
  sendawa: { name: 'Sendawa', strategic: true, value: 25 },
  jati: { name: 'Kayu jati', strategic: true, value: 30 },
  sutra: { name: 'Sutra', value: 60 },
  porselen: { name: 'Porselen', value: 60 },
  teh: { name: 'Teh', value: 50 },
  rempah: { name: 'Rempah', value: 80 },
  lada: { name: 'Lada', value: 55 },
  kain: { name: 'Kain', value: 50 },
  emas: { name: 'Emas', value: 70 },
  berlian: { name: 'Berlian', value: 80 },
};

export const TERRAIN = {
  sawah: { name: 'Sawah', income: 1.2, growth: 1, color: '#9fbf6a' },
  dataran: { name: 'Dataran', income: 1.1, growth: 0, color: '#b9c47c' },
  rawa: { name: 'Rawa', income: 0.9, growth: 0, color: '#7fa27a' },
  bukit: { name: 'Perbukitan', income: 1.0, growth: 0, color: '#a8a670' },
  hutan: { name: 'Hutan', income: 0.85, growth: 0, color: '#6f9a5c' },
  gurun: { name: 'Gurun', income: 0.7, growth: -1, color: '#d8c48e' },
  stepa: { name: 'Stepa', income: 0.75, growth: 0, color: '#c4c07e' },
  gunung: { name: 'Pegunungan', income: 0.7, growth: -1, color: '#a39a86' },
};

if (LANG === 'en') {
  localize(BUILDINGS, BUILDINGS_EN); WALL_NAMES.splice(0, WALL_NAMES.length, ...WALLS_EN);
  localize(TECHS, TECHS_EN); Object.assign(TECH_TREES, TREES_EN);
  localize(RESOURCES, RES_EN); localize(TERRAIN, TERRAIN_EN);
}
REFS.tech = v => TECHS[v.tech]?.name || '';
