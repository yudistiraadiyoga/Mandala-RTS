// Mencetak angka yang benar-benar dipakai kode, untuk dicocokkan dengan docs/design/GDD.md, README.md, dan BACA-SAYA.txt.
// Pakai: node .claude/skills/gdd-maintainer/scripts/fakta-kode.mjs [kata]   (kata = saring baris, mis. "unit")
import fs from 'node:fs';
globalThis.localStorage = { getItem: () => 'id', setItem() {} }; // nama Indonesia, seperti di GDD
const root = new URL('../../../../', import.meta.url), load = p => import(new URL('game/src/' + p, root));
const baca = p => fs.readFileSync(new URL(p, root), 'utf8');
const [U, F, G, Rg, B, W, Tr, St, Tn, Ut, Rl, Ter] = await Promise.all(['data/units.js', 'data/factions.js', 'data/figures.js', 'data/regions.js', 'data/buildings.js', 'core/world.js', 'data/traits.js', 'core/state.js', 'core/turn.js', 'core/util.js', 'core/rules.js', 'battle/terrain.js'].map(load));
const units = Object.values(U.UNITS), fac = Object.values(F.FACTIONS), n = x => Object.keys(x).length;
const cari = (p, re) => baca(p).match(re)?.[1]?.trim() ?? 'TIDAK DITEMUKAN: pola di skrip ini perlu diperbarui';
const { MAP } = await load('data/map.js');
const fakta = [
  ['versi', `package.json ${JSON.parse(baca('package.json')).version}, core/util.js ${Ut.VERSION}, format save ${St.SAVE_VERSION}`],
  ['provinsi', `${MAP.provinces.length} di peta, ${W.PROV_IDS.length} bisa dikuasai`],
  ['wilayah rekrutmen', n(Rg.REGIONS)],
  ['unit', `${units.length} total: ${units.filter(u => u.region).length} khas wilayah, ${units.filter(u => !u.region && !u.general).length} inti budaya, ${units.filter(u => u.general).length} pengawal panglima`],
  ['faksi', `${fac.length} total: ${fac.filter(f => f.playable).length} bisa dimainkan, ${fac.filter(f => f.event).length} dari peristiwa, ${fac.filter(f => f.minor).length} kecil`],
  ['trait', `${n(F.FACTION_TRAITS)} faksi, ${n(Tr.GEN_TRAITS)} panglima (${n(Tr.FIG_SIGNATURE)} khas tokoh), ${n(Tr.FX)} jenis efek`],
  ['tokoh', `${n(G.FIG)} dari ${n(G.FIGURES)} kerajaan`],
  ['budaya / kepercayaan', `${n(F.CULTURES)} / ${n(F.RELIGIONS)}`],
  ['bangunan', Object.entries(B.BUILDINGS).map(([k, b]) => `${k} ${b.max ?? b.levels?.length ?? b.names?.length ?? '?'}`).join(', ')],
  ['teknologi', `${n(B.TECHS)} di ${n(B.TECH_TREES)} pohon`],
  ['sumber daya / medan', `${n(B.RESOURCES)} / ${n(B.TERRAIN)}`],
  ['unit per pasukan', `${Rl.MAX_UNITS}`],
  ['kemenangan', cari('game/src/core/turn.js', /export const VICTORY = (\{[\s\S]*?\n\});/).replace(/\s+/g, ' ')],
  ['medan tempur', `${Ter.BW} x ${Ter.BH}`],
  ['batas waktu tempur', `${cari('game/src/battle/sim.js', /timeLimit = ([^;]+);/)} (detik)`],
  ['peluang kena (jarak dekat)', cari('game/src/battle/combat-math.js', /export const HIT = ([^;]+);/)],
  ['korupsi inti / tengah / luar', cari('game/src/core/rules.js', /(\[0, ?0\.\d+, ?0\.\d+\])/)],
  ['batas kas AI', cari('game/src/core/ai.js', /treasuryCap = ([^;]+);/)],
];
const saring = (process.argv[2] || '').toLowerCase(), hasil = fakta.filter(([k, v]) => `${k} ${v}`.toLowerCase().includes(saring));
for (const [k, v] of hasil) console.log(`${k}: ${v}`);
if (hasil.some(([, v]) => String(v).includes('TIDAK DITEMUKAN'))) process.exitCode = 1;
