// Sapuan keseimbangan: banyak kampanye AI lawan AI 300 giliran dan laga cermin dengan banyak benih, dibagi ke semua inti prosesor, lalu
// diringkas menjadi tabel. Berat (sekitar 80 detik inti per kampanye), jadi dijalankan di Google Colab: Job D di tools/colab/.
// Pakai: npm run sweep [-- --giliran 300 --benih 16 --mulai 1 --laga 12 --inti 8 --keluar hasil-sapuan]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { FACTIONS } from '../game/src/data/factions.js';

const S = { type: 'string' }, { values: o } = parseArgs({ options: { giliran: { ...S, default: '300' }, benih: { ...S, default: '16' }, mulai: { ...S, default: '1' }, laga: { ...S, default: '12' }, inti: { ...S, default: String(Math.max(1, os.cpus().length)) }, keluar: { ...S, default: 'hasil-sapuan' } } });
const root = fileURLToPath(new URL('..', import.meta.url)), out = path.resolve(o.keluar), raw = path.join(out, 'mentah'), turns = +o.giliran, seeds = Array.from({ length: +o.benih }, (_, i) => +o.mulai + i), jobs = []; fs.rmSync(raw, { recursive: true, force: true }); fs.mkdirSync(raw, { recursive: true });
// Kerajaan "pemain" juga dijalankan AI, tetapi digilir supaya hasilnya tidak bergantung pada satu kerajaan.
const LEADS = ['majapahit', 'ming', 'ayutthaya', 'timuriyah', 'mongol', 'ashikaga', 'joseon', 'vijayanagara'].filter(f => FACTIONS[f]);
for (const s of seeds) { const file = path.join(raw, `kampanye-${s}.json`); jobs.push({ name: `kampanye benih ${s}`, file, args: ['tests/sim3d/stress.mjs', LEADS[(s - 1) % LEADS.length], turns, s, 0, `--json=${file}`] }); }
for (let s = 1; s <= +o.laga; s += 2) { const file = path.join(raw, `laga-${s}.json`); jobs.push({ name: `laga benih ${s}-${Math.min(s + 1, +o.laga)}`, file, args: ['tests/sim/sim_battle.mjs', s, Math.min(s + 1, +o.laga), `--json=${file}`] }); }
jobs.push({ name: 'test_siege', args: ['tests/sim/test_siege.mjs'] });

const t0 = Date.now(), clock = () => `${((Date.now() - t0) / 1000).toFixed(0)} detik`, bad = []; let next = 0, done = 0;
const work = async () => { while (next < jobs.length) {
  const j = jobs[next++], text = await new Promise(res => { let t = ''; const p = spawn(process.execPath, j.args.map(String), { cwd: root }); p.stdout.on('data', d => { t += d; }); p.stderr.on('data', d => { t += d; }); p.on('close', code => { j.code = code; res(t); }); });
  fs.writeFileSync(path.join(raw, j.name.replace(/\W+/g, '-') + '.txt'), text); if (j.code) bad.push([j.name, text.trim().split('\n').slice(-6).join('\n')]); console.log(`${j.code ? 'GAGAL' : 'selesai'} ${++done}/${jobs.length}: ${j.name} (${clock()})`);
} };
await Promise.all(Array.from({ length: Math.min(+o.inti, jobs.length) }, work));

// ---------- tabel kampanye ----------
const read = kind => jobs.filter(j => j.file?.includes(kind) && !j.code).map(j => JSON.parse(fs.readFileSync(j.file, 'utf8'))), runs = read('kampanye-'), duels = read('laga-').flat(), mean = l => l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0, mid = l => [...l].sort((a, b) => a - b)[l.length >> 1] ?? 0;
const rows = Object.keys(FACTIONS).filter(f => f !== 'rebels' && runs.some(r => r.catatan[0].kerajaan[f])).map(f => {
  const start = mean(runs.map(r => r.catatan[0].kerajaan[f]?.[0] || 0)), ends = runs.map(r => r.catatan.at(-1).kerajaan[f]), alive = ends.filter(Boolean), peak = Math.max(...runs.flatMap(r => r.catatan.map(c => c.kerajaan[f]?.[0] || 0)));
  const fell = runs.filter((r, i) => !ends[i]).map(r => r.catatan.find(c => !c.kerajaan[f]).giliran), top = runs.filter(r => { const e = Object.entries(r.catatan.at(-1).kerajaan).sort((a, b) => b[1][0] - a[1][0]); return e[0][0] === f; }).length;
  return { id: f, nama: FACTIONS[f].name, budaya: FACTIONS[f].culture, awal: start, hidup: alive.length / runs.length, rata: mean(ends.map(e => e?.[0] || 0)), tengah: mid(ends.map(e => e?.[0] || 0)), puncak: peak, runtuh: fell.length ? mean(fell) : null, terbesar: top / runs.length, emas: alive.length ? mean(alive.map(e => e[1])) : 0 };
}).sort((a, b) => b.rata - a.rata);
const pct = v => `${Math.round(v * 100)}%`, one = v => v.toFixed(1), health = r => r.hidup < 0.25 ? 'rapuh' : r.terbesar > 0.4 ? 'terlalu kuat' : r.rata > r.awal * 5 && r.rata > 25 ? 'cenderung melaju' : 'wajar';
const csv = (head, list) => [head, ...list].map(l => l.map(v => { const t = String(v ?? ''); return /[",\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t; }).join(',')).join('\n') + '\n', table = (head, list) => [`| ${head.join(' | ')} |`, `|${head.map(() => ' --- |').join('')}`, ...list.map(l => `| ${l.join(' | ')} |`)].join('\n');
fs.writeFileSync(path.join(out, 'kesehatan-kerajaan.csv'), csv(['id', 'nama', 'budaya', 'provinsi_awal', 'peluang_bertahan', 'provinsi_akhir_rata', 'provinsi_akhir_median', 'provinsi_puncak', 'giliran_runtuh_rata', 'peluang_terbesar', 'emas_akhir_rata', 'penilaian'], rows.map(r => [r.id, r.nama, r.budaya, one(r.awal), r.hidup.toFixed(3), one(r.rata), r.tengah, r.puncak, r.runtuh === null ? '' : Math.round(r.runtuh), r.terbesar.toFixed(3), Math.round(r.emas), health(r)])));
fs.writeFileSync(path.join(out, 'riwayat-wilayah.csv'), csv(['benih', 'pemain', 'giliran', 'kerajaan', 'provinsi', 'emas'], runs.flatMap(r => r.catatan.flatMap(c => Object.entries(c.kerajaan).map(([f, [p, g]]) => [r.benih, r.pemain, c.giliran, f, p, g])))));
// ---------- tabel laga ----------
const kinds = [...new Set(duels.map(d => d.laga))].map(k => { const l = duels.filter(d => d.laga === k), att = l.filter(d => d.menang === 0).length, loss = i => mean(l.map(d => 1 - d.sisa[i] / d.awal[i])); return [k, l.length, pct(att / l.length), one(mean(l.map(d => d.detik))), pct(loss(0)), pct(loss(1))]; });
fs.writeFileSync(path.join(out, 'laga.csv'), csv(['laga', 'benih', 'menang_pihak_pertama', 'detik_rata', 'korban_pihak_pertama', 'korban_pihak_kedua'], kinds));
const big = runs.map(r => { const [f, [p]] = Object.entries(r.catatan.at(-1).kerajaan).sort((a, b) => b[1][0] - a[1][0])[0]; return [r.benih, FACTIONS[r.pemain].name, Object.keys(r.catatan.at(-1).kerajaan).length, `${FACTIONS[f]?.name || f} (${p}/${r.provinsi})`, r.pertempuran, r.msPerGiliran]; });
const report = `# Sapuan keseimbangan MANDALA

${runs.length} kampanye AI lawan AI sampai giliran ${turns} (benih ${seeds[0]}-${seeds.at(-1)}), ${duels.length} laga cermin dan antarbudaya, dan test_siege. Selesai dalam ${clock()} dengan ${o.inti} inti.

${bad.length ? `**${bad.length} pekerjaan gagal:**\n\n${bad.map(([n, t]) => `- ${n}\n\n\`\`\`\n${t}\n\`\`\``).join('\n')}` : 'Semua pekerjaan selesai tanpa galat: keadaan kampanye sah di setiap giliran, dan simpanan di tengah jalan berakhir di dunia yang sama.'}

## Kesehatan kerajaan

Rapuh = bertahan di bawah 25% kampanye. Terlalu kuat = menjadi yang terbesar di lebih dari 40% kampanye.

${table(['Kerajaan', 'Awal', 'Bertahan', 'Provinsi akhir (rata / median / puncak)', 'Runtuh rata-rata giliran', 'Jadi terbesar', 'Penilaian'], rows.map(r => [r.nama, one(r.awal), pct(r.hidup), `${one(r.rata)} / ${r.tengah} / ${r.puncak}`, r.runtuh === null ? '-' : Math.round(r.runtuh), pct(r.terbesar), health(r)]))}

## Tiap kampanye

${table(['Benih', 'Pemain (AI)', 'Kerajaan tersisa', 'Terbesar', 'Pertempuran', 'ms per giliran'], big)}

## Laga

${table(['Laga', 'Benih', 'Pihak pertama menang', 'Detik', 'Korban pihak pertama', 'Korban pihak kedua'], kinds)}
`;
fs.writeFileSync(path.join(out, 'laporan.md'), report); console.log('\n' + report); process.exit(bad.length ? 1 : 0);
