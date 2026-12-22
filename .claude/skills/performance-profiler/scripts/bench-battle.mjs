// Mengukur biaya pertempuran 20 lawan 20 (sekitar 3.700 prajurit): simulasi di Node, dan render di Chromium jika Playwright ada.
// Pakai: node .claude/skills/performance-profiler/scripts/bench-battle.mjs [--detik 120] [--tampilan] [--json]
//        Titik panas: node --cpu-prof --cpu-prof-dir=/tmp/prof <skrip ini>, lalu buka hasilnya di Chrome DevTools > Performance.
// Bandingkan angka sebelum dan sesudah perubahan di mesin yang sama; angka antarmesin tidak bisa dibandingkan.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const { values: o } = parseArgs({ options: { detik: { type: 'string', default: '120' }, tampilan: { type: 'boolean' }, json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } } });
if (o.help) { console.log('Opsi: --detik N (lama simulasi, detik permainan)  --tampilan (ukur juga render di Chromium)  --json'); process.exit(0); }
const load = p => import(new URL('../../../../game/src/' + p, import.meta.url));
const { BattleSim, DT } = await load('battle/sim.js');
const { generateTerrain } = await load('battle/terrain.js');
const { UNITS, GENERAL_UNIT } = await load('data/units.js');

const maj = ['nus_bhayangkara', 'nus_tombak', 'nus_tombak', 'nus_tombak', 'nus_keris', 'nus_keris', 'nus_pemanah', 'nus_pemanah', 'nus_cetbang', 'nus_kav'];
const ayu = ['ten_gajah', 'ten_gajah', 'ten_tombak', 'ten_tombak', 'ten_tombak', 'ten_pedangganda', 'ten_pedangganda', 'ten_pemanah', 'ten_pemanah', 'ten_busursilang'];
const side = (faction, culture, ids, color, isPlayer) => ({ name: faction, faction, color, isPlayer, techs: [], units: [
  { t: GENERAL_UNIT[culture].id, men: GENERAL_UNIT[culture].men, general: true, army: 'x', idx: -1 }, ...ids.map((t, i) => ({ t, men: UNITS[t].men, army: 'x', idx: i }))] });
const sides = () => [side('majapahit', 'nusantara', [...maj, ...maj], '#b33a2b', true), side('ayutthaya', 'tenggara', [...ayu, ...ayu], '#2b6ab3', false)];
const statistik = a => { a = Float64Array.from(a).sort(); return { rata: a.reduce((t, x) => t + x, 0) / a.length, p95: a[Math.floor(a.length * 0.95)], maks: a[a.length - 1] }; };

const sim = new BattleSim({ T: generateTerrain({ terrain: 'dataran', seed: 1 }), seed: 1, sides: sides() });
sim.begin();
const ms = new Float64Array(Math.round(+o.detik / DT)); let n = 0, alokasi = 0, heap = process.memoryUsage().heapUsed;
const prajurit = sim.stats(0).men + sim.stats(1).men;
while (n < ms.length && !sim.over) {
  const t = performance.now(); sim.step(); ms[n++] = performance.now() - t;
  if (n % 20 === 0) { const h = process.memoryUsage().heapUsed; if (h > heap) alokasi += h - heap; heap = h; }
}
const hasil = { prajurit, simulasi: { langkah: n, msPerLangkah: statistik(ms.subarray(0, n)), kBPerLangkah: alokasi / n / 1024 } };
if (o.tampilan) hasil.tampilan = await tampilan();
if (o.json) console.log(JSON.stringify(hasil, null, 1));
else {
  const f = x => `rata-rata ${x.rata.toFixed(2)} ms, p95 ${x.p95.toFixed(2)} ms, maks ${x.maks.toFixed(1)} ms`;
  console.log(`${prajurit} prajurit, ${n} langkah\nsimulasi per langkah: ${f(hasil.simulasi.msPerLangkah)}, alokasi sekitar ${hasil.simulasi.kBPerLangkah.toFixed(0)} kB`);
  for (const [z, x] of Object.entries(hasil.tampilan || {})) console.log(`render zoom ${z}: ${f(x)} (anggaran 60 FPS: 16,7 ms untuk simulasi + render); ${x.panggil.drawImage} salinan sprite + ${x.panggil.bentuk} bentuk vektor per frame`);
}

async function tampilan() {
  let chromium;
  try { ({ chromium } = createRequire(import.meta.url)('playwright')); }
  catch { console.error('Playwright tidak terpasang: ukur render lewat DevTools seperti di SKILL.md.'); process.exit(2); }
  const port = 8900 + Math.floor(process.pid % 90);
  const srv = spawn(process.execPath, [fileURLToPath(new URL('../../../../tools/dev.mjs', import.meta.url)), String(port)], { stdio: ['ignore', 'pipe', 'inherit'] });
  let browser;
  try {
    await new Promise((ok, gagal) => { srv.stdout.once('data', ok); srv.once('exit', () => gagal(new Error('server pengembangan gagal jalan'))); });
    browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
    page.on('pageerror', e => { throw e; });
    await page.goto(`http://127.0.0.1:${port}/index.html`); await page.waitForFunction(() => window.app?.menu);
    return await page.evaluate(async sides => {
      app.runCustomBattle({ seed: 1, title: 'bench', terrainOpts: { terrain: 'dataran', walls: 0, seed: 1 }, sides });
      while (!app.battle) await new Promise(r => setTimeout(r, 50));
      const v = app.battle; v.begin(); v.setSpeed(0); // jeda; langkah simulasi dijalankan sendiri di bawah
      for (let i = 0; i < 1200; i++) v.sim.step(); // 60 detik permainan: kedua pasukan sudah bertemu
      const ready = v.sim.units.filter(u => u.state === 'ready'), hasil = {};
      for (const z of [0.5, 1, 2]) {
        const u = ready.find(u => u.engaged.length) || ready[0];
        for (const c of [v.cam, v.camT]) if (c) { c.x = u.x; c.y = u.y; c.z = z; }
        const a = [];
        for (let i = 0; i < 90; i++) {
          v.sim.step(); const t = performance.now(); v.render(1 / 60);
          v.ctx.getImageData(0, 0, 1, 1); // paksa kanvas benar-benar digambar
          if (i >= 30) a.push(performance.now() - t); // 30 frame pertama mengisi cache sprite
          if (i % 10 === 0) await new Promise(r => setTimeout(r));
        }
        // satu frame lagi untuk menghitung panggilan gambar (salinan sprite vs bentuk vektor); tidak ikut diukur waktunya
        const C = Object.getPrototypeOf(v.ctx), asli = {}, panggil = { drawImage: 0, bentuk: 0 };
        for (const k of ['drawImage', 'fill', 'stroke', 'fillRect', 'strokeRect', 'fillText', 'strokeText']) {
          asli[k] = C[k];
          C[k] = function (...x) { if (this === v.ctx) panggil[k === 'drawImage' ? k : 'bentuk']++; return asli[k].apply(this, x); };
        }
        v.render(1 / 60); Object.assign(C, asli);
        a.sort((x, y) => x - y);
        hasil[z.toFixed(1)] = { panggil, rata: a.reduce((t, x) => t + x, 0) / a.length, p95: a[Math.floor(a.length * 0.95)], maks: a.at(-1) };
      }
      return hasil;
    }, sides());
  } finally { await browser?.close(); srv.kill(); }
}
