// Merakit prajurit dan bangunan persis seperti permainan (resep look3d.js, sikap dari gerak.bin), lalu menulisnya sebagai adegan sederhana
// untuk difoto tools/blender/qa_render.py. Bagian dari Job B di tools/colab/.
// Pakai: node scripts/qa-scene.mjs <folder keluaran> [--putar 12]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FACTIONS } from '../game/src/data/factions.js';
import { REGIONS, look3d } from '../game/src/data/look3d.js';
import { SHIPS } from '../game/src/data/naval.js';
import { GENERAL_UNIT, UNITS, UNITS_BY_CULTURE } from '../game/src/data/units.js';
import { unpack } from '../game/src/render3d/glb.js';
import { parseGlb, smoothNormals } from '../game/src/render3d/kit.js';

const args = process.argv.slice(2), out = args[0], spin = args.includes('--putar') ? +args[args.indexOf('--putar') + 1] : 0; if (!out) { console.error('Folder keluaran belum disebut.'); process.exit(1); }
const dir = fileURLToPath(new URL('../game/assets/models/', import.meta.url)), load = async f => { const b = fs.readFileSync(path.join(dir, f)); return unpack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const kit = parseGlb(await load('prajurit.glb')), heads = parseGlb(await load('kepala.glb')), parts = new Map([...kit.meshes, ...heads.meshes]), FACES = heads.info.wajah, FRAMES = 16;
const motion = (b => new Uint16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)))(fs.readFileSync(path.join(dir, 'gerak.bin')));
const half = h => { const e = h >> 10 & 31, m = h & 1023, v = e ? 2 ** (e - 15) * (1 + m / 1024) : 2 ** -14 * m / 1024; return h & 0x8000 ? -v : v; };
const CULTURES = { nusantara: 'majapahit', tenggara: 'ayutthaya', tiongkok: 'ming', korea: 'joseon', jepang: 'ashikaga', india: 'vijayanagara', persia: 'timuriyah', stepa: 'mongol', portugal: 'portugis' };
const rgb = hex => [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2), color = c => FACTIONS[CULTURES[c]]?.color || '#b3261e';

const meshes = [], blobs = []; let at = 0;
const add = (name, region, data) => { const m = { name, region }; for (const [k, a] of Object.entries(data)) { m[k] = [at, a.length]; const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength); blobs.push(b); at += b.length; } meshes.push(m); return name; };

// Satu prajurit, hewan, atau alat dalam sikap diam. `face` = nomor wajahnya.
function figure(name, look, team, face, clip = 0, frame = 3) {
  const set = kit.info.gerak[look.set], names = [...(look.head ? ['kepala_0'] : []), ...look.parts.map(p => `${p}_0`)], list = names.map(n => { const m = parts.get(n); if (!m) throw new Error(`potongan "${n}" tidak ada`); return m; }), n = list.reduce((s, m) => s + m.pos.length / 3, 0), tint = rgb(team);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), warna = new Float32Array(n * 3), lapis = new Float32Array(n), index = []; let base = 0, row = clip * FRAMES + frame;
  const bone = (b, k) => { const i = (set.mulai + (row * set.jumlah + b - set.tulang) * 3 + k) * 4; return [half(motion[i]), half(motion[i + 1]), half(motion[i + 2]), half(motion[i + 3])]; }, cache = new Map(), of = b => { if (!cache.has(b)) cache.set(b, [0, 1, 2].map(k => bone(b, k))); return cache.get(b); };
  for (const m of list) {
    const c = m.pos.length / 3, own = look.head && m === list[0], P = own ? m.morph(`${look.region}_${String(face).padStart(2, '0')}`) : m.pos, N = own ? smoothNormals(P, m.index) : null;
    for (let i = 0; i < c; i++) {
      const o = base + i, w = m.tulang[i * 4 + 2] / 255, A = of(m.tulang[i * 4]), B = w < 0.99 ? of(m.tulang[i * 4 + 1]) : A, x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], nx = N ? N[i * 3] : m.nor[i * 4], ny = N ? N[i * 3 + 1] : m.nor[i * 4 + 1], nz = N ? N[i * 3 + 2] : m.nor[i * 4 + 2];
      for (let k = 0; k < 3; k++) { const r = [0, 1, 2, 3].map(q => A[k][q] * w + B[k][q] * (1 - w)); pos[o * 3 + k] = r[0] * x + r[1] * y + r[2] * z + r[3]; nor[o * 3 + k] = r[0] * nx + r[1] * ny + r[2] * nz; }
      const l = Math.hypot(nor[o * 3], nor[o * 3 + 1], nor[o * 3 + 2]) || 1; for (let k = 0; k < 3; k++) nor[o * 3 + k] /= l;
      const skin = m.rupa[i * 4] === 0, t = m.warna[i * 4 + 3] / 255, coat = m.rupa[i * 4 + 2] === 1 ? [0.30, 0.13, 0.055] : [1, 1, 1]; uv[o * 2] = m.uv[i * 2] / 1024; uv[o * 2 + 1] = m.uv[i * 2 + 1] / 1024; lapis[o] = skin ? -1 - (face + m.rupa[i * 4 + 2]) % FACES : m.rupa[i * 4] - 1;
      for (let k = 0; k < 3; k++) warna[o * 3 + k] = (m.warna[i * 4 + k] / 255) ** 2.2 * (1 - t + t * tint[k]) * coat[k];
    }
    for (const i of m.index) index.push(base + i); base += c;
  }
  return add(name, look.region, { pos, nor, uv, warna, lapis, index: Uint32Array.from(index) });
}
const box = name => { const m = meshes.find(q => q.name === name), blob = Buffer.concat(blobs), p = new Float32Array(blob.buffer.slice(blob.byteOffset + m.pos[0], blob.byteOffset + m.pos[0] + m.pos[1] * 4)), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < p.length; i++) { lo[i % 3] = Math.min(lo[i % 3], p[i]); hi[i % 3] = Math.max(hi[i % 3], p[i]); } return { lo, hi }; };
const boxes = new Map(), boxOf = n => { if (!boxes.has(n)) boxes.set(n, box(n)); return boxes.get(n); };

// Foto: { id, benda: [[nama, x, putaran derajat]], tengah: [x, y, z], lebar (meter yang masuk gambar), arah, naik (derajat), ukuran: [px, px] }.
const photos = [], sheets = [], shoot = (id, benda, tengah, lebar, arah, naik, ukuran) => { photos.push({ id, benda, tengah, lebar, arah, naik, ukuran }); return id; };
const whole = (id, name, turn, up, px) => { const { lo, hi } = boxOf(name), r = Math.max(Math.hypot(hi[0] - lo[0], hi[2] - lo[2]) * (px[1] / px[0]) ** 0.5, (hi[1] - lo[1]) * px[0] / px[1]); return shoot(id, [[name, 0, 0]], [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2], r * 1.12, turn, up, px); };
const RANK = ['Tier 1', 'Tier 2', 'Tier 3', 'Panglima'];
for (const c of Object.keys(CULTURES)) {
  const list = UNITS_BY_CULTURE[c].filter(u => !u.naval), pick = t => list.find(u => (u.tier || 1) === t && !u.mount?.match(/horse|ele|gun/) && u.shield && /spear|sword/.test(u.cls)) || list.find(u => (u.tier || 1) === t && u.mount !== 'ele' && u.mount !== 'gun' && /spear|sword/.test(u.cls)) || list.find(u => (u.tier || 1) === t && u.mount !== 'ele' && u.mount !== 'gun');
  const units = [...[1, 2, 3].map(pick), GENERAL_UNIT[c]], men = units.map((u, i) => u && figure(`${c}_${i}`, look3d(u).man, color(c), (i * 5 + 1) % FACES)), lofty = units.map(u => u?.mount === 'ele'), row = men.map((n, i) => n && !lofty[i] && [n, (i - 1.5) * 2.1, 0]).filter(Boolean); // panglima di atas gajah difoto sendiri, supaya tidak terpotong
  const line = (id, turn, up) => lofty.some(Boolean) ? [shoot(`${c}_${id}`, row.map(([n, x]) => [n, x, turn]), [-1.05, 1.25, 0], 6.45, 0, up, [1080, 520]), ...men.filter((n, i) => lofty[i]).map(n => whole(`${c}_${id}_gajah`, n, -turn, up, [440, 520]))] : [shoot(`${c}_${id}`, row.map(([n, x]) => [n, x, turn]), [0, 1.25, 0], 8.6, 0, up, [1440, 520])];
  const sheet = { nama: `pasukan_${c}`, judul: `${c}: ${units.map((u, i) => u ? `${RANK[i]} ${u.name}` : `${RANK[i]} tidak ada`).join(' | ')}`, baris: [line('depan', 0, 4), line('serong', 45, 6)] }; sheets.push(sheet);
  const near = [0, 45].map(turn => men.map((n, i) => { if (!n) return null; const { hi } = boxOf(n), look = look3d(units[i]).man, i0 = meshes.find(q => q.name === n), blob = Buffer.concat(blobs), count = parts.get('kepala_0').pos.length / 3, p = new Float32Array(blob.buffer.slice(blob.byteOffset + i0.pos[0], blob.byteOffset + i0.pos[0] + count * 12)); let mx = 0, my = 0, mz = 0; for (let k = 0; k < count; k++) { mx += p[k * 3] / count; my += p[k * 3 + 1] / count; mz += p[k * 3 + 2] / count; } return look.head && hi ? shoot(`${c}_muka${i}_${turn}`, [[n, 0, 0]], [mx, my + 0.02, mz], 0.46, turn, 2, [360, 360]) : null; }).filter(Boolean));
  sheets.push({ nama: `wajah_${c}`, judul: `Wajah ${c}: depan dan 45 derajat (${RANK.join(', ')})`, baris: near });
  if (spin) sheets.push({ nama: `putar_${c}`, judul: `Meja putar ${c}`, gerak: Array.from({ length: spin }, (_, k) => shoot(`${c}_putar${String(k).padStart(2, '0')}`, row.map(([n, x]) => [n, x, k * 360 / spin]), [0, 1.25, 0], 8.6, 0, 5, [960, 350])) });
}
// Badan yang tidak dipakai contoh di atas: Dayak dan Maluku, pesisir, dan biksu.
{
  const pilih = ['reg_kal_dayak', 'reg_mlk_cakalele', 'reg_mly_hulubalang', 'reg_fil_kampilan'].map(id => UNITS[id]).filter(Boolean), orang = pilih.map((u, i) => figure(`daerah_${i}`, look3d(u).man, color(u.culture), (i * 5 + 3) % FACES)), baris = orang.map((n, i) => [n, (i - 1.5) * 2.1, 0]);
  sheets.push({ nama: 'pasukan_daerah', judul: `Daerah: ${pilih.map(u => u.name).join(' | ')}`, baris: [0, 45].map(t => [shoot(`daerah_${t}`, baris.map(([n, x]) => [n, x, t]), [0, 1.25, 0], 8.6, 0, 5, [1440, 520])]) });
}
// Alat perang dan gajah dari prajurit.glb.
const first = new Map(); for (const u of Object.values(UNITS)) { const l = look3d(u); if (l.machine && !first.has(l.machine.parts[0])) first.set(l.machine.parts[0], [u, l.machine]); if (u.mount === 'ele' && !first.has(l.man.parts[2])) first.set(l.man.parts[2], [u, l.man]); }
const gear = [...first].map(([key, [u, look]]) => whole(`alat_${key}`, figure(key, look, color(u.culture), 2), 35, 14, [420, 340])), grid = (ids, wide) => Array.from({ length: Math.ceil(ids.length / wide) }, (_, i) => ids.slice(i * wide, i * wide + wide));
sheets.push({ nama: 'alat_perang', judul: `Alat perang dan gajah: ${[...first.keys()].join(', ')}`, baris: grid(gear, 5) });
// Bangunan, alat kepung, dan kapal dari peta.glb. Bentuk baru yang namanya berawalan sama ikut difoto sendiri.
{
  const file = await load('peta.glb'), v = new DataView(file), n = v.getUint32(12, true), doc = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, n))), T = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  const get = k => { const a = doc.accessors[k], w = doc.bufferViews[a.bufferView], A = T[a.componentType], raw = new A(file.slice(28 + n + (w.byteOffset || 0), 28 + n + (w.byteOffset || 0) + w.byteLength)), size = SIZE[a.type], wide = (w.byteStride || size * A.BYTES_PER_ELEMENT) / A.BYTES_PER_ELEMENT, top = a.normalized ? { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[a.componentType] : 1; return { count: a.count, at: (i, c) => raw[i * wide + c] / top }; };
  const names = doc.nodes.map(q => q.name), take = name => {
    const node = doc.nodes.find(q => q.name === name), p = doc.meshes[node.mesh].primitives[0], [P, N, C, U, L, I] = [p.attributes.POSITION, p.attributes.NORMAL, p.attributes.COLOR_0, p.attributes.TEXCOORD_0, p.attributes._BAHAN, p.indices].map(get), c = P.count, s = node.scale?.[0] ?? 1, tint = rgb(color(name.split('_').pop()));
    const pos = new Float32Array(c * 3), nor = new Float32Array(c * 3), uv = new Float32Array(c * 2), warna = new Float32Array(c * 3), lapis = new Float32Array(c); for (let i = 0; i < c; i++) { const b = L.at(i, 0), t = b < 0 ? 0 : Math.min(1, (b - Math.floor(b + 0.01)) / 0.9); for (let k = 0; k < 3; k++) { pos[i * 3 + k] = P.at(i, k) * s; nor[i * 3 + k] = N.at(i, k); warna[i * 3 + k] = C.at(i, k) ** 2.2 * (1 - t + t * tint[k]); } uv[i * 2] = U.at(i, 0); uv[i * 2 + 1] = U.at(i, 1); }
    return add('peta_' + name, 'kota', { pos, nor, uv, warna, lapis, index: Uint32Array.from({ length: I.count }, (_, i) => I.at(i, 0)) });
  };
  const snap = name => whole('foto_' + name, take(name), 32, 16, [420, 340]);
  for (const c of Object.keys(CULTURES)) sheets.push({ nama: `benteng_${c}`, judul: `Benteng dan kota ${c}`, baris: grid(names.filter(q => new RegExp(`^(dinding|gerbang|menara|istana|rumah2?|benteng|kepung).*_${c}$`).test(q)).map(snap), 3) });
  sheets.push({ nama: 'alat_kepung', judul: 'Alat kepung dan puing', baris: grid(names.filter(q => /^(menara_kepung|pelontar|puing|jembatan|pagar|tenda|tangga|pendobrak|parit)/.test(q)).map(snap), 3) }, { nama: 'kapal', judul: 'Kapal', baris: grid(names.filter(q => q.startsWith('kapal')).map(snap), 3) });
}
// Benteng dan alat kepung skala medan laga dari benteng.glb, bersama prajurit budayanya sebagai pembanding ukuran.
{
  const fort = parseGlb(await load('benteng.glb')), take = (name, team) => {
    const m = fort.meshes.get(name), n = m.pos.length / 3, nor = new Float32Array(n * 3), uv = Float32Array.from(m.uv, v => v / 1024), warna = new Float32Array(n * 3), lapis = new Float32Array(n);
    for (let i = 0; i < n; i++) { const t = m.warna[i * 4 + 3] / 255; lapis[i] = m.rupa[i * 4] - 1; for (let k = 0; k < 3; k++) { nor[i * 3 + k] = m.nor[i * 4 + k] / 127; warna[i * 3 + k] = (m.warna[i * 4 + k] / 255) ** 2.2 * (1 - t + t * team[k]); } }
    return add('laga_' + name, 'benteng', { pos: Float32Array.from(m.pos), nor, uv, warna, lapis, index: Uint32Array.from(m.index) });
  };
  for (const c of Object.keys(CULTURES)) {
    const have = n => fort.meshes.has(`${n}_${c}`), one = Object.fromEntries(['dinding0', 'dinding1', 'dinding2', 'dinding3', 'menara', 'menara3', 'gerbang', 'daun0', 'daun1', 'daun2', 'gerbang3'].filter(have).map(n => [n, take(`${n}_${c}`, rgb(color(c)))])), put = (n, x, z = 0, s = 1) => one[n] && [one[n], x, 0, z, s];
    const men = [-5, -2.2, 2.4, 5.6].map((x, i) => [`${c}_${i % 3}`, x, i * 40 - 60, 7 + i % 2]).filter(q => meshes.some(m => m.name === q[0])), wall = xs => xs.map(([n, x]) => put(n, x)), scene = (id, list, wide, turn, up, size, y = 4.6) => shoot(`laga_${c}_${id}`, [...list.filter(Boolean), ...men], [0, y, 0], wide, turn, up, size);
    const gate = d => one.gerbang ? [put('gerbang', 0), put(d, 0), put('menara', -9.7, 0, 0.82), put('menara', 9.7, 0, 0.82), ...wall([['dinding0', -12], ['dinding1', -16], ['dinding0', -20], ['dinding0', 12], ['dinding2', 16], ['dinding0', 20]])] : wall([-10, -6, -2, 2, 6, 10].map((x, i) => [`dinding${i % 3}`, x]));
    const fallen = one.gerbang3 ? [put('gerbang3', -9), put('menara3', -20), put('dinding3', 10)] : [put('dinding3', 0)], close = [put('dinding0', -6), put('dinding1', -2), put('dinding2', 2), put('dinding0', 6)];
    sheets.push({ nama: `laga_${c}`, judul: `Benteng medan laga ${c}: utuh, daun pintu pecah, ruas tembok utuh/retak/rusak, dan runtuh`, baris: [[scene('utuh', gate('daun0'), 44, 24, 9, [1440, 660], 6.4)], [scene('dekat', close, 17, -18, 6, [716, 460]), scene('pecah', gate('daun1'), 25, -14, 5, [716, 460], 6)], [scene('runtuh', fallen, 40, 16, 14, [1440, 480])]] });
  }
  const team = rgb(color('tiongkok')), snap = (name, turn, up, size) => whole(`laga_${name}_${turn}`, meshes.some(m => m.name === 'laga_' + name) ? 'laga_' + name : take(name, team), turn, up, size);
  sheets.push({ nama: 'laga_alat_kepung', judul: 'Alat kepung medan laga: menara kepung, pendobrak, tangga', baris: [[['menara_kepung', 30], ['menara_kepung_sandar', 60], ['menara_kepung', 205]].map(([n, t]) => snap(n, t, 8, [474, 620])), [['pendobrak', 35], ['pendobrak', 100], ['tangga', 50]].map(([n, t]) => snap(n, t, 10, [474, 400]))] });
}
// Kapal perang dari kapal.glb, dengan layarnya terkembang.
{
  const fleet = parseGlb(await load('kapal.glb')), team = rgb('#a5352a'), ship = k => {
    const I = fleet.info.kapal[k], list = [[fleet.meshes.get(`kapal_${k}`), [0, 0, 0], 0], ...I.tiang.map((T, i) => [fleet.meshes.get(`layar${i}_${k}`), T, 1])], n = list.reduce((t, [m]) => t + m.pos.length / 3, 0);
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), warna = new Float32Array(n * 3), lapis = new Float32Array(n), index = []; let base = 0;
    for (const [m, T, sail] of list) { // layar menghadap haluan: diputar seperempat lingkaran, seperti battle3d/ships.js saat angin dari buritan
      const c = m.pos.length / 3; for (let i = 0; i < c; i++) { const o = base + i, t = m.warna[i * 4 + 3] / 255, [x, y, z] = m.pos.subarray(i * 3, i * 3 + 3), [a, b, d] = m.nor.subarray(i * 4, i * 4 + 3); pos.set(sail ? [T[0] - z, T[1] + y, T[2] + x] : [x, y, z], o * 3); nor.set((sail ? [-d, b, a] : [a, b, d]).map(v => v / 127), o * 3); uv[o * 2] = m.uv[i * 2] / 1024; uv[o * 2 + 1] = m.uv[i * 2 + 1] / 1024; lapis[o] = m.rupa[i * 4] - 1; for (let q = 0; q < 3; q++) warna[o * 3 + q] = (m.warna[i * 4 + q] / 255) ** 2.2 * (1 - t + t * team[q]); }
      for (const i of m.index) index.push(base + i); base += c;
    }
    return whole('armada_' + k, add('armada_' + k, 'benteng', { pos, nor, uv, warna, lapis, index: Uint32Array.from(index) }), 52, 12, [474, 400]);
  };
  sheets.push({ nama: 'armada', judul: `Kapal pertempuran laut: ${Object.keys(SHIPS).join(', ')}`, baris: grid(Object.keys(SHIPS).map(ship), 3) });
}
fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, 'adegan.bin'), Buffer.concat(blobs)); fs.writeFileSync(path.join(out, 'adegan.json'), JSON.stringify({ benda: meshes, foto: photos, lembar: sheets, kawasan: REGIONS, wajah: FACES, tekstur: dir }));
console.log(`${meshes.length} benda, ${photos.length} foto, ${sheets.length} lembar`);
