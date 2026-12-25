// Memeriksa isi berkas dari Blender tanpa layar: potongan untuk 166 unit, anggaran segitiga, wajah, himpunan gerak, kapal, dan potret 167 tokoh.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { unpack } from '../../game/src/render3d/glb.js';
import { reorder, vertexCost } from '../../game/src/render3d/mesh-order.js';
import { FIGURES } from '../../game/src/data/figures.js';
import { FACTIONS } from '../../game/src/data/factions.js';
import { AGENTS, AGENT_NAMES } from '../../game/src/data/agents.js';
import { UNITS, GENERAL_UNIT } from '../../game/src/data/units.js';
import { REGIONS, SETS, look3d } from '../../game/src/data/look3d.js';
import { FORTS, FORT_OF } from '../../game/src/data/siege.js';
import { SHIPS, FLEETS } from '../../game/src/data/naval.js';
import { allFaces, faceOf } from '../../game/src/data/portraits.js';

const dir = new URL('../../game/assets/models/', import.meta.url), read = f => fs.readFileSync(new URL(f, dir));
async function glb(name) {
  const file = read(name), b = Buffer.from(await unpack(file.buffer.slice(file.byteOffset, file.byteOffset + file.length))); assert.equal(b.toString('latin1', 0, 4), 'glTF', name);
  const n = b.readUInt32LE(12), g = JSON.parse(b.toString('utf8', 20, 20 + n)), mesh = new Map(g.nodes.map(q => [q.name, g.meshes[q.mesh]]));
  const index = m => { const a = g.accessors[m.primitives[0].indices], o = 28 + n + (g.bufferViews[a.bufferView].byteOffset || 0); return Array.from({ length: a.count }, (_, i) => b.readUInt16LE(o + i * 2)); };
  return { info: g.scenes[0].extras, mesh, index, tris: name => { const m = mesh.get(name); return m ? g.accessors[m.primitives[0].indices].count / 3 : null; } };
}
const strip = name => { // ukuran gambar WebP (VP8, VP8L, atau VP8X)
  const b = read(name), kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (kind === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  const v = b.readUInt32LE(21); return [(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1];
};

// Mutu baku, atau dua kali lebih tajam (MANDALA_MUTU=2). Semua berkas sejenis harus semutu.
let mutu = 0; const same = ([w, h], base, n, name) => { const q = mutu ||= w / base; assert.ok(q === 1 || q === 2, `${name}: lebar ${w}`); assert.deepEqual([w, h], [base * q, base * q * n], name); };

// ---------- pasukan ----------
const kit = await glb('prajurit.glb'), heads = await glb('kepala.glb'), all = [...Object.values(UNITS), ...Object.values(GENERAL_UNIT)], most = {};
const LIMIT = { kaki: [7000, 1000, 200], kuda: [10000, 2000, 650], gajah: [5000, 1600, 520], mesin: [1400, 450, 150] };
assert.equal(Object.keys(UNITS).length, 166);
for (const d of all) for (const look of Object.values(look3d(d))) {
  assert.ok(REGIONS.includes(look.region) && SETS.includes(look.set) && kit.info.gerak[look.set], d.id);
  const kind = look.set === 'gajah' ? 'gajah' : look.parts.includes('hewan_kuda') ? 'kuda' : look.head ? 'kaki' : 'mesin';
  for (const lod of [0, 1, 2]) {
    let n = 0; for (const p of look.parts) { const t = kit.tris(`${p}_${lod}`); assert.ok(t !== null || lod > 0, `${d.id}: ${p} tidak ada`); n += t || 0; }
    if (look.head) { const t = heads.tris(lod ? `kepala_${look.region}_${lod}` : 'kepala_0'); assert.ok(t, `${d.id}: tanpa kepala di LOD${lod}`); n += t; }
    assert.ok(n <= LIMIT[kind][lod], `${d.id} LOD${lod}: ${n} segitiga`); (most[kind] ||= [0, 0, 0])[lod] = Math.max(most[kind][lod], n);
  }
}
for (const r of REGIONS) { assert.equal(heads.mesh.get('kepala_0').extras.targetNames.filter(t => t.startsWith(r)).length, heads.info.wajah); same(strip(`wajah-${r}.webp`), 256, heads.info.wajah, r); }
for (const e of ['shout', 'pain', 'panic', 'dead']) assert.ok(heads.mesh.get('kepala_0').extras.targetNames.includes('ekspresi_' + e));
assert.equal(read('gerak.bin').length, Object.values(kit.info.gerak).reduce((n, s) => n + s.jumlah, 0) * 12 * 16 * 3 * 4 * 2, 'gerak.bin tidak cocok dengan prajurit.glb');

// Pengurut segitiga: segitiga dan arah yang sama persis, titik lebih hemat.
const key = ix => { const t = []; for (let i = 0; i < ix.length; i += 3) { const k = ix.slice(i, i + 3), m = k.indexOf(Math.min(...k)); t.push([...k.slice(m), ...k.slice(0, m)].join()); } return t.sort(); };
for (const n of ['badan_nusantara_3_0', 'hewan_kuda_1', 'badan_jepang_3_2']) { const ix = kit.index(kit.mesh.get(n)), r = reorder(ix); assert.deepEqual(key(r), key(ix), n); assert.ok(vertexCost(r) <= vertexCost(ix), `${n}: urutan lebih boros`); }

// ---------- benteng dan alat kepung ----------
const fort = await glb('benteng.glb'), CULTURES = ['nusantara', 'tenggara', 'tiongkok', 'korea', 'jepang', 'india', 'persia', 'stepa', 'portugal'], GATED = CULTURES.filter(c => FORTS[FORT_OF[c]].gates);
const TOP = { dinding: [1000, 210], runtuhan: [1700, 400], menara: [1500, 530], gerbang: [2400, 1140], alat: [1900, 520] }, peak = {}, piece = (kind, ...names) => ['', '_jauh'].forEach((far, i) => {
  let n = 0; for (const name of names) { const t = fort.tris(name + far); assert.ok(t, `benteng.glb: ${name + far} tidak ada`); n += t; } assert.ok(n <= TOP[kind][i], `${names.join(' + ') + far}: ${n} segitiga`); (peak[kind] ||= [0, 0])[i] = Math.max(peak[kind][i], n);
});
for (const c of CULTURES) { for (const k of [0, 1, 2]) piece('dinding', `dinding${k}_${c}`); piece('runtuhan', `dinding3_${c}`); }
for (const c of GATED) { piece('menara', 'menara_' + c); piece('runtuhan', 'menara3_' + c); piece('runtuhan', 'gerbang3_' + c); for (const k of [0, 1, 2]) piece('gerbang', 'gerbang_' + c, `daun${k}_${c}`); }
for (const n of ['pendobrak', 'menara_kepung', 'menara_kepung_sandar', 'tangga', 'tangga_usung']) piece('alat', n);
same(strip('benteng-warna.webp'), 256, 14, 'benteng-warna'); same(strip('benteng-detail.webp'), 256, 14, 'benteng-detail');
console.log(`benteng ok: ${CULTURES.length} budaya, ${fort.mesh.size} bentuk, segitiga terbanyak dekat/jauh: ${Object.entries(peak).map(([k, v]) => `${k} ${v.join('/')}`).join(', ')}`);

// ---------- kapal ----------
{
  const fleet = await glb('kapal.glb'), TOP = { kapal: [5200, 1500], layar: [700, 190] }, peak = { kapal: [0, 0], layar: [0, 0] };
  for (const list of Object.values(FLEETS)) for (const k of list) assert.ok(SHIPS[k], k);
  for (const [k, S] of Object.entries(SHIPS)) {
    const I = fleet.info.kapal[k]; assert.ok(I, `kapal.glb: ${k} tidak ada`); assert.deepEqual([I.panjang, I.lebar], [S.len, S.beam], `${k}: ukuran gambar berbeda dari data/naval.js`); assert.ok(I.geladak.length > 4, k); assert.equal(I.dayung.length > 0, S.rig === 'dayung', `${k}: dayung`);
    if (S.rig === 'layar') assert.ok(I.tiang.length > 0, `${k}: tanpa layar`);
    ['', '_jauh'].forEach((far, i) => { for (const [kind, name] of [['kapal', `kapal_${k}`], ...I.tiang.map((_, j) => ['layar', `layar${j}_${k}`])]) { const n = fleet.tris(name + far); assert.ok(n, `kapal.glb: ${name + far} tidak ada`); assert.ok(n <= TOP[kind][i], `${name + far}: ${n} segitiga`); peak[kind][i] = Math.max(peak[kind][i], n); } });
  }
  console.log(`kapal ok: ${Object.keys(SHIPS).length} kapal, segitiga terbanyak dekat/jauh: ${Object.entries(peak).map(([k, v]) => `${k} ${v.join('/')}`).join(', ')}`);
  const map = await glb('peta.glb'); for (const c of Object.keys(FLEETS)) for (const n of [`jenderal_${c}`, `pasukan_${c}`, `agen_duta_${c}`, `istana_${c}`]) assert.ok(map.tris(n), `peta.glb: ${n} tidak ada`); assert.ok(strip('peta-wajah.webp')[1] <= 8192, 'peta-wajah.webp melebihi batas tekstur kartu lama');
}

// ---------- potret ----------
const pot = await glb('potret.glb'), ways = pot.mesh.get('kepala').extras.targetNames.filter(t => t.startsWith('arah')).length, faces = allFaces(), rows = new Map();
for (const p of faces) { assert.equal(pot.info.orang[p.key]?.length, ways, `${p.key}: bentuk kepala`); rows.set(p.strip, (rows.get(p.strip) || 0) + 1); }
for (const [s, n] of rows) assert.deepEqual(strip(s + '.webp'), [512, 512 * n], s);
const whole = (look, who) => { assert.ok(pot.info.orang[look.key], who); assert.ok(look.index < rows.get(look.strip), who); for (const part of ['topi_' + look.hat, 'badan_' + look.body, ...(look.beard ? ['janggut_' + look.beard] : [])]) assert.ok(pot.mesh.has(part), `${who}: ${part}`); };
let known = 0; for (const [faction, list] of Object.entries(FIGURES)) list.forEach((x, i) => { const look = faceOf({ name: x.name, faction, fig: x.id }); whole(look, x.id); assert.equal(look.key, x.id); assert.equal(look.index, i); known++; });
assert.equal(known, 167);
assert.equal(new Set(Object.values(pot.info.orang).map(c => c.map(v => v.toFixed(5)).join())).size, faces.length, 'ada dua orang dengan kepala yang sama');
for (const faction in FACTIONS) for (const culture of FACTIONS[faction].culture ? [FACTIONS[faction].culture] : [null, ...Object.keys(AGENT_NAMES)]) for (const kind of [null, ...Object.keys(AGENTS)]) for (const name of [...(AGENT_NAMES[culture] || []), 'Tanpa Nama']) whole(faceOf({ name, faction, kind, culture }), `${faction} ${kind} ${name}`);
assert.ok(pot.mesh.get('kepala').extras.targetNames.includes('ekspresi_blink'));

let bytes = 0; for (const f of fs.readdirSync(dir)) bytes += fs.statSync(new URL(f, dir)).size;
assert.ok(bytes < 24e6, `aset 3D terlalu besar: ${bytes}`);
console.log(`model ok: ${all.length} jenis pasukan, segitiga terbanyak ${Object.entries(most).map(([k, v]) => `${k} ${v.join('/')}`).join(', ')}; ${known} tokoh + ${faces.length - known} wajah umum; ${(bytes / 1e6).toFixed(1)} MB`);
