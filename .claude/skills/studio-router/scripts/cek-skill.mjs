// Memeriksa .claude/skills/, .claude/agents/, dan CLAUDE.md: format, panjang, bagian wajib, path, nama fungsi, dan indeks.
// Pakai: node .claude/skills/studio-router/scripts/cek-skill.mjs   (kode keluar 1 jika ada masalah)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const ada = p => fs.existsSync(path.join(ROOT, p)), baca = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const BAGIAN = ['Trigger/Kapan dipakai', 'File Kunci Proyek', 'Langkah Kerja Wajib', 'Anti-Pattern yang Dilarang', 'Checklist Verifikasi'];
// Path yang disebut skill tetapi memang belum ada. Hapus dari sini begitu dibuat.
const BELUM_ADA = new Set(['docs/adr/NNN-judul-singkat.md', 'launcher/game/', 'dist/', 'dist/Mandala.exe', 'dist/mandala-linux', 'game/wasm/', 'game/vendor/']);
const salah = [];

const semua = (dir, akhir) => fs.readdirSync(path.join(ROOT, dir), { recursive: true }).map(String).filter(f => f.endsWith(akhir) && !f.endsWith('map.js')).map(f => baca(dir + '/' + f)).join('\n');
const kode = semua('game/src', '.js') + semua('crates', '.rs');
const kepala = (f, isi) => {
  const m = isi.match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) { salah.push(`${f}: frontmatter tidak ada`); return {}; }
  const o = {};
  for (const b of m[1].split('\n')) {
    const k = b.match(/^([a-zA-Z-]+): ?(.*)$/);
    if (!k) { if (!/^\s+- /.test(b)) salah.push(`${f}: baris frontmatter tidak dikenali: ${b.slice(0, 60)}`); continue; }
    if (/: | #/.test(k[2]) && !/^["'>|]/.test(k[2])) salah.push(`${f}: nilai "${k[1]}" memuat ": " atau " #", YAML akan salah baca`);
    o[k[1]] = k[2];
  }
  return o;
};
const skills = fs.readdirSync(path.join(ROOT, '.claude/skills')), agents = fs.readdirSync(path.join(ROOT, '.claude/agents')).map(f => f.replace(/\.md$/, ''));

function isiBenar(f, isi, dir) {
  const tubuh = isi.replace(/^---\n[\s\S]*?\n---\n/, '');
  for (const m of tubuh.matchAll(/\]\((?!https?:|#)([^)#]+)[^)]*\)/g)) if (!fs.existsSync(path.join(ROOT, dir, m[1]))) salah.push(`${f}: tautan mati ${m[1]}`);
  for (const m of tubuh.matchAll(/`((?:\.claude|\.github|crates|docs|game|launcher|scripts|tests|tools|dist)\/[^`\s]*)`/g)) {
    const p = m[1].replace(/[:#].*$/, '');
    if (BELUM_ADA.has(p) || /[<*…]/.test(p)) continue;
    if (!ada(p)) salah.push(`${f}: path tidak ada ${p}`);
  }
  // `nama()` harus ada di game/src atau crates; nama yang masih rencana tidak ditulis dengan tanda kurung
  for (const m of tubuh.matchAll(/`([A-Za-z_]\w*)\(\)`/g)) if (!new RegExp(`\\b${m[1]}\\b`).test(kode)) salah.push(`${f}: fungsi tidak ada di game/src atau crates: ${m[1]}()`);
  for (const m of tubuh.matchAll(/(?:pakai|lewat|lihat|bersama|ke) `([a-z0-9]+(?:-[a-z0-9]+)+)`/g)) if (!skills.includes(m[1]) && !agents.includes(m[1])) salah.push(`${f}: skill atau agent tidak dikenal ${m[1]}`);
}

let teksDeskripsi = 0;
for (const s of skills) {
  const f = `.claude/skills/${s}/SKILL.md`;
  if (!ada(f)) { salah.push(`${f}: tidak ada`); continue; }
  const isi = baca(f), k = kepala(f, isi), n = isi.trimEnd().split('\n').length, d = k.description || '';
  teksDeskripsi += d.length;
  if (k.name !== s || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s) || s.length > 64) salah.push(`${f}: name harus sama dengan nama folder`);
  if (d.length < 200 || d.length > 1024) salah.push(`${f}: description ${d.length} karakter (200–1024)`);
  if (/[<>]/.test(d)) salah.push(`${f}: description memuat tanda kurung sudut`);
  if (!d.includes('Bukan untuk')) salah.push(`${f}: description tanpa batas "Bukan untuk …"`);
  for (const m of d.matchAll(/pakai ([a-z0-9]+(?:-[a-z0-9]+)+)/g)) if (!skills.includes(m[1])) salah.push(`${f}: description menunjuk skill yang tidak ada: ${m[1]}`);
  if (n < 50 || n > 120) salah.push(`${f}: ${n} baris (50–120)`);
  const judul = [...isi.matchAll(/^## (.+)$/gm)].map(m => m[1]);
  let i = -1; for (const b of BAGIAN) { const j = judul.indexOf(b); if (j < 0) salah.push(`${f}: bagian "${b}" tidak ada`); else if (j < i) salah.push(`${f}: bagian "${b}" salah urutan`); else i = j; }
  isiBenar(f, isi, `.claude/skills/${s}`);
  for (const sub of ['references', 'templates', 'scripts']) if (ada(`.claude/skills/${s}/${sub}`)) for (const x of fs.readdirSync(path.join(ROOT, `.claude/skills/${s}/${sub}`))) {
    if (!isi.includes(x)) salah.push(`${f}: ${sub}/${x} tidak pernah disebut, jadi tidak akan pernah dibaca`);
    if (x.endsWith('.md') && sub === 'references') isiBenar(`.claude/skills/${s}/${sub}/${x}`, baca(`.claude/skills/${s}/${sub}/${x}`), `.claude/skills/${s}/${sub}`);
  }
}
for (const a of agents) {
  const f = `.claude/agents/${a}.md`, isi = baca(f), k = kepala(f, isi);
  if (k.name !== a) salah.push(`${f}: name harus sama dengan nama berkas`);
  if (!k.description) salah.push(`${f}: description tidak ada`);
  for (const m of isi.match(/^---\n[\s\S]*?\n---/)[0].matchAll(/^\s+- ([a-z0-9-]+)$/gm)) if (!skills.includes(m[1])) salah.push(`${f}: skills memuat ${m[1]} yang tidak ada`);
  isiBenar(f, isi, '.claude/agents');
}
const indeks = 'docs/claude-skills-guide.md', teks = ada(indeks) ? baca(indeks) : '', router = baca('.claude/skills/studio-router/SKILL.md');
for (const x of [...skills, ...agents]) {
  if (!teks.includes('`' + x + '`')) salah.push(`${indeks}: ${x} belum ada di indeks`);
  if (x !== 'studio-router' && !router.includes('`' + x + '`')) salah.push(`studio-router: ${x} belum ada di tabel rute`);
}
if (teks) isiBenar(indeks, teks, 'docs');
// CLAUDE.md dibaca di setiap sesi, jadi path di dalamnya juga harus benar
isiBenar('CLAUDE.md', baca('CLAUDE.md'), '.');

if (salah.length) { console.error(salah.join('\n')); console.error(`\ncek-skill: ${salah.length} masalah`); process.exit(1); }
console.log(`cek-skill ok: ${skills.length} skill, ${agents.length} agent, deskripsi skill total ${teksDeskripsi} karakter`);
