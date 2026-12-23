// Pemeriksaan paritas EN/ID yang tidak dicakup tests/sim/test_i18n.mjs:
//   1. placeholder {0}, {1}, … sama di teks sumber dan terjemahan;
//   2. jumlah argumen di pemanggilan T(...) / M(...) cukup untuk placeholder-nya;
//   3. tag HTML di teks sumber dan terjemahan sama;
//   4. pasangan { id, en } di data/ terisi di kedua bahasa;
//   5. tabel terjemahan i18n/en_data.js dan i18n/en_units.js tidak menunjuk ID yang sudah tidak ada.
// Pakai: node scripts/check-i18n.mjs   (jalankan bersama: node tests/sim/test_i18n.mjs)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const JS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'game', 'src');
const load = p => import(new URL('../game/src/' + p, import.meta.url));
const salah = [];
const slots = t => [...new Set(t.match(/\{\d\}/g) || [])].sort().join('');
const tags = t => (t.match(/<\/?[a-z][a-z0-9]*/gi) || []).sort().join('');

const { EN_DICT } = await load('i18n/en.js');
for (const [id, en] of Object.entries(EN_DICT)) {
  if (typeof en !== 'string' || !en.trim()) { salah.push(`en.js: terjemahan kosong untuk "${id.slice(0, 70)}"`); continue; }
  if (slots(id) !== slots(en)) salah.push(`en.js: placeholder ${slots(id) || '(tidak ada)'} menjadi ${slots(en) || '(tidak ada)'} di "${id.slice(0, 70)}"`);
  if (tags(id) !== tags(en)) salah.push(`en.js: tag HTML berbeda di "${id.slice(0, 70)}"`);
}

// Argumen tingkat atas dari pemanggilan yang dimulai tepat setelah teks sumber, atau null jika memakai ...spread.
function hitungArgumen(src, i) {
  let depth = 0, n = 0, isi = false;
  for (; i < src.length; i++) {
    const c = src[i];
    if (c === '"' || c === "'") { isi = true; for (i++; src[i] !== c; i++) if (src[i] === '\\') i++; continue; }
    if (c === '`') { isi = true; i = lewatiTemplat(src, i); continue; }
    if (src.startsWith('...', i) && depth === 0) return null;
    if ('([{'.includes(c)) { depth++; isi = true; } else if (')]}'.includes(c)) { if (depth-- === 0) return n + (isi ? 1 : 0); }
    else if (c === ',' && depth === 0) { if (isi) n++; isi = false; } else if (!/\s/.test(c)) isi = true;
  }
  return null;
}
function lewatiTemplat(src, i) {
  for (i++; src[i] !== '`'; i++) {
    if (src[i] === '\\') { i++; continue; }
    if (src.startsWith('${', i)) for (let d = 1, j = (i += 2); d > 0; i = j++) { if (src[j] === '`') j = lewatiTemplat(src, j); else if (src[j] === '{') d++; else if (src[j] === '}') d--; }
  }
  return i;
}
let panggilan = 0;
for (const f of fs.readdirSync(JS, { recursive: true }).map(String).filter(f => f.endsWith('.js') && !/^i18n[\\/]en/.test(f))) {
  const src = fs.readFileSync(path.join(JS, f), 'utf8');
  for (const m of src.matchAll(/(?<![\w.])(?:T|M|Msg)\(\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g)) {
    const teks = new Function('return ' + m[1])(), butuh = Math.max(-1, ...(teks.match(/\{\d\}/g) || []).map(x => +x[1])) + 1;
    if (!butuh) continue;
    panggilan++;
    const punya = hitungArgumen(src, m.index + m[0].length);
    if (punya !== null && punya < butuh) salah.push(`${f}:${src.slice(0, m.index).split('\n').length}: butuh ${butuh} argumen, hanya ada ${punya} di "${teks.slice(0, 60)}"`);
  }
}

let pasangan = 0;
const D = Object.fromEntries(await Promise.all(['buildings', 'factions', 'figures', 'regions', 'traits', 'units', 'siege', 'population', 'diplomacy', 'agents', 'geo'].map(async n => [n, await load(`data/${n}.js`)])));
const seen = new Set();
(function jelajah(x, jalur) {
  if (!x || typeof x !== 'object' || seen.has(x)) return;
  seen.add(x);
  if (typeof x.id === 'string' && typeof x.en === 'string') {
    pasangan++;
    if (!x.id.trim() !== !x.en.trim()) salah.push(`${jalur}: hanya terisi di satu bahasa`);
    if (slots(x.id) !== slots(x.en)) salah.push(`${jalur}: placeholder id dan en berbeda`);
  }
  for (const k of Object.keys(x)) jelajah(x[k], `${jalur}.${k}`);
})(D, 'data');

const E = await load('i18n/en_data.js'), { UNIT_EN, GEN_EN } = await load('i18n/en_units.js');
const semua = { ...D.buildings, ...D.factions, ...D.regions };
for (const nama in E) {
  const asal = semua[nama.replace(/_EN$/, '')] || semua[nama.replace(/_EN$/, 'S')];
  if (asal) for (const k in E[nama]) if (!(k in asal)) salah.push(`en_data.js: ${nama}.${k} tidak ada di data/`);
}
for (const k in UNIT_EN) if (!(k in D.units.UNITS)) salah.push(`en_units.js: unit ${k} tidak ada di data/units.js`);
for (const u of Object.values(D.units.UNITS)) if (!u.en && !(u.id in UNIT_EN) && !(u.general && GEN_EN[u.culture])) salah.push(`en_units.js: unit ${u.id} belum punya nama Inggris`);

if (salah.length) { console.error(salah.join('\n')); console.error(`\ncheck-i18n: ${salah.length} masalah`); process.exit(1); }
console.log(`check-i18n ok: ${Object.keys(EN_DICT).length} entri kamus, ${panggilan} pemanggilan berparameter, ${pasangan} pasangan id/en`);
