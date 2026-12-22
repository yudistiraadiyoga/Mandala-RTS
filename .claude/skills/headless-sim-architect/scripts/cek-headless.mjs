// Menjaga batas simulasi headless: arah import, API browser, sumber acak/waktu, dan determinisme.
// Pakai: node .claude/skills/headless-sim-architect/scripts/cek-headless.mjs   (sekitar 5 detik; kode keluar 1 jika ada pelanggaran)
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const JS = fileURLToPath(new URL('../../../../game/src/', import.meta.url));
const load = p => import(new URL('../../../../game/src/' + p, import.meta.url));
const salah = [];

// Pengecualian yang sudah ada. Jangan menambah baris di sini tanpa ADR; pindahkan kodenya ke lapisan tampilan.
const BOLEH = {
  'core/util.js': /export function el\(|createElement|createTextNode|instanceof Node|rng = Math\.random/, // el() dipakai ui/, shuffle() menerima rng
  'core/state.js': /opts\.seed \?\?/,                                             // seed awal kampanye baru
  'battle/terrain.js': /createElement\('canvas'\)/,                               // renderTerrain() milik tampilan
};
const TERLARANG = /\b(?:document|window|localStorage|sessionStorage|navigator|requestAnimationFrame|OffscreenCanvas|Image|Math\.random|Date\.now|performance\.now|new Date)\b/;

// 1. Semua modul yang ikut termuat dari core/ dan battle/sim.js
const antre = [...fs.readdirSync(path.join(JS, 'core')).map(f => 'core/' + f), 'battle/sim.js'], modul = new Set();
while (antre.length) {
  const f = antre.pop(); if (modul.has(f)) continue; modul.add(f);
  const src = fs.readFileSync(path.join(JS, f), 'utf8');
  for (const m of src.matchAll(/(?:import|export)\s[^'"]*?from\s*['"](\.[^'"]+)['"]|import\s*['"](\.[^'"]+)['"]|import\(\s*['"](\.[^'"]+)['"]/g)) {
    const t = path.posix.join(path.posix.dirname(f), m[1] || m[2] || m[3]);
    if (/^ui\/|^battle\/(view|sprites)\.js$|^(main|audio|storage)\.js$/.test(t)) salah.push(`${f} mengimpor lapisan tampilan ${t}`);
    else antre.push(t);
  }
  // 2. API browser dan sumber acak/waktu
  if (/^(core|battle)\//.test(f)) src.split('\n').forEach((b, i) => {
    const kode = b.replace(/\/\/.*$/, '');
    if (TERLARANG.test(kode) && !BOLEH[f]?.test(kode)) salah.push(`${f}:${i + 1}: ${b.trim().slice(0, 110)}`);
  });
}

// 3. Seed yang sama harus memberi hasil yang sama persis
const hash = x => createHash('sha1').update(JSON.stringify(x)).digest('hex').slice(0, 12);
const { BattleSim } = await load('battle/sim.js');
const { generateTerrain } = await load('battle/terrain.js');
const { UNITS, GENERAL_UNIT } = await load('data/units.js');
function tempur() {
  const side = c => ({ name: c, faction: 'rebels', color: '#f00', techs: [], units: [{ t: GENERAL_UNIT[c].id, men: GENERAL_UNIT[c].men, general: true, army: 'x', idx: -1 },
    ...Object.values(UNITS).filter(u => u.culture === c && !u.region && !u.general).slice(0, 7).map((u, i) => ({ t: u.id, men: u.men, army: 'x', idx: i }))] });
  const sim = new BattleSim({ T: generateTerrain({ terrain: 'sawah', seed: 7, season: 'barat' }), seed: 7, sides: [side('tenggara'), side('persia')] });
  sim.begin(); for (let i = 0; i < 4000 && !sim.over; i++) sim.step();
  return hash([sim.time, sim.winner, sim.units.map(u => [u.x, u.y, u.men, u.morale, u.fatigue])]);
}
if (tempur() !== tempur()) salah.push('pertempuran dengan seed sama memberi hasil berbeda');

const { newGame, serialize, deserialize, SAVE_VERSION } = await load('core/state.js');
const { endTurn } = await load('core/turn.js');
const { aiTurn } = await load('core/ai.js');
const { autoResolve } = await load('core/military.js');
async function kampanye(muatDi) {
  let s = newGame('majapahit', { seed: 99 });
  for (let t = 0; t < 12; t++) {
    if (t === muatDi) s = deserialize(serialize(s)); // simpan dan muat di tengah kampanye tidak boleh mengubah kelanjutannya
    s.popups = []; s.offers = [];
    const hooks = { battle: async b => autoResolve(s, b) };
    await aiTurn(s, 'majapahit', hooks); await endTurn(s, hooks);
  }
  return hash(JSON.parse(serialize(s)));
}
const acuan = await kampanye(-1);
if (await kampanye(-1) !== acuan) salah.push('kampanye dengan seed sama memberi hasil berbeda');
if (await kampanye(6) !== acuan) salah.push('simpan lalu muat di giliran 6 mengubah kelanjutan kampanye');

if (salah.length) { console.error(salah.join('\n')); console.error(`\ncek-headless: ${salah.length} pelanggaran`); process.exit(1); }
console.log(`cek-headless ok: ${modul.size} modul bersih, pertempuran dan kampanye deterministik, save versi ${SAVE_VERSION} bolak-balik identik`);
