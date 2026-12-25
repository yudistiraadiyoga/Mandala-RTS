// Tolok ukur 3D di Chrome dan kartu grafis asli komputer ini. Tidak butuh paket tambahan.
// Pakai: node tools/bench-3d.mjs [--gpu hemat|kencang] [--jendela] [--ukuran 1920x1080] [--query "units=20&men=100"] [--json]
//   --peta     mengukur peta kampanye.
//   --laga dataran|kota   mengukur pertempuran resmi dengan antarmukanya: 2 × 17 unit di dataran, atau pengepungan kota.
//   --laut     mengukur pertempuran laut 3D: 2 × 9 kapal di musim barat.
//   --jendela  membuka jendela Chrome sungguhan (jangan ditutupi selama sekitar 30 detik); tanpa itu Chrome berjalan tersembunyi.
// Keluar 1 bila ada adegan di bawah 60 FPS (toleransi 1 frame per detik).
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { parseArgs } from 'node:util';
import { serveGame } from './dev.mjs';

const { values: o } = parseArgs({ options: { gpu: { type: 'string', default: 'kencang' }, jendela: { type: 'boolean' }, ukuran: { type: 'string', default: '1920x1080' }, query: { type: 'string', default: '' }, json: { type: 'boolean' }, peta: { type: 'boolean' }, laga: { type: 'string' }, laut: { type: 'boolean' } } });
const chrome = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/opt/pw-browsers/chromium'].find(p => p && fs.existsSync(p));
if (!chrome) { console.error('Chrome atau Edge tidak ditemukan. Isi variabel CHROME dengan lokasinya.'); process.exit(2); }

let done; const result = new Promise(r => { done = r; });
const srv = http.createServer((req, res) => {
  if (req.method !== 'POST' || req.url !== '/bench-result') return serveGame(req, res);
  let body = ''; req.on('data', d => { body += d; }); req.on('end', () => { res.end(); done(JSON.parse(body)); });
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'mandala-bench-'));
const args = [`--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  `--window-size=${o.ukuran.replace('x', ',')}`, o.gpu === 'kencang' ? '--force_high_performance_gpu' : '--force_low_power_gpu', ...(o.jendela ? ['--start-fullscreen'] : ['--headless=new']),
  `http://127.0.0.1:${srv.address().port}/3d.html?bench=1&${o.peta ? 'peta=1&buka=1&' : o.laga ? `laga=${o.laga}&` : o.laut ? 'laut=3d&musim=barat&' : ''}${o.query}`];
const proc = spawn(chrome, args, { stdio: 'ignore' });
const r = await Promise.race([result, new Promise(res => setTimeout(res, 80000, null))]);
proc.kill(); srv.close(); srv.closeAllConnections();
await new Promise(res => setTimeout(res, 500));
try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { /* folder sementara, dibersihkan Windows nanti */ }
if (!r) { console.error('Tidak ada hasil dalam 80 detik. Buka 3d.html lewat npm run dev dan periksa konsolnya.'); process.exit(2); }

if (o.json) console.log(JSON.stringify(r, null, 1));
else if (o.peta) {
  console.log(`${r.gpu}\n${r.ukuran.join('×')}, peta siap dalam ${r.muatMs} ms, galat WebGL ${r.glError}`);
  for (const [k, s] of Object.entries(r.adegan)) console.log(`${k.padEnd(11)} ${String(s.fps).padStart(5)} FPS, ${s.telat} dari 180 frame telat | CPU ${s.cpuMs.median} ms (p95 ${s.cpuMs.p95}) | GPU ${s.gpuMs ? `${s.gpuMs.median} ms (p95 ${s.gpuMs.p95})` : 'tidak terukur'} | ${(s.segitiga / 1e6).toFixed(2)} juta segitiga, ${s.panggilan} panggilan, ${s.pohon} pohon`);
} else if (o.laut) {
  console.log(`${r.gpu}\nlaga laut, galat WebGL ${r.galatGL}`); for (const [k, s] of Object.entries(r.adegan)) console.log(`${k.padEnd(8)} ${String(s.fps).padStart(5)} FPS`);
} else if (o.laga) {
  console.log(`${r.gpu}\n${r.ukuran.join('×')}, laga ${r.laga}, siap dalam ${r.muatMs} ms, galat WebGL ${r.galatGL}`);
  for (const [k, s] of Object.entries(r.adegan)) console.log(`${k.padEnd(8)} ${String(s.fps).padStart(5)} FPS, ${s.telat} dari 240 telat | ${s.prajurit} prajurit, ${s.duel} berduel | GPU ${s.gpuMs ? `${s.gpuMs.median} ms (p95 ${s.gpuMs.p95})` : '?'} | kerja ${s.kerjaMs.median} (p95 ${s.kerjaMs.p95}): aturan ${s.aturanMs?.median}/${s.aturanMs?.p95}, panggung ${s.panggungMs?.median}/${s.panggungMs?.p95}, susun ${s.susunMs.median}, unggah ${s.unggahMs.median}, gambar ${s.gambarMs.median} | ${(s.segitiga / 1e6).toFixed(2)} juta segitiga, ${s.panggilan} panggilan, jatah ${s.jatah}, tajam ${s.ketajaman}`);
} else {
  console.log(`${r.gpu}\n${r.ukuran.join('×')}, ${r.prajurit} prajurit, ${r.bertempur} berhadapan, gore ${r.gore}, galat WebGL ${r.galatGL}`);
  for (const [k, s] of Object.entries(r.adegan)) console.log(`${k.padEnd(7)} ${String(s.fps).padStart(5)} FPS, ${s.telat} dari 300 frame telat | kerja ${s.kerjaMs.median} ms (p95 ${s.kerjaMs.p95}) | GPU ${s.gpuMs ? `${s.gpuMs.median} ms (p95 ${s.gpuMs.p95})` : 'tidak terukur'} | WASM ${s.wasmMs.median} ms | LOD ${s.lod.join('/')} | ${(s.segitiga / 1e6).toFixed(2)} juta segitiga, ${s.panggilan} panggilan`);
}
// Skrip yang berhenti karena galat tetap terbaca 60 FPS, sebab layarnya diam. Jadi galat apa pun menggagalkan benchmark.
if (r.galatSkrip?.length) console.error(`GALAT SKRIP, angka di atas tidak sah: ${[...new Set(r.galatSkrip)].slice(0, 5).join(' | ')}`);
process.exit(!r.galatSkrip?.length && Object.values(r.adegan).every(s => s.fps >= 59) && !(r.galatGL ?? r.glError) ? 0 : 1);
