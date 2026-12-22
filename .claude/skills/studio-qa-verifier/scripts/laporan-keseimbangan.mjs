// Telemetri keseimbangan: pertempuran cermin dan kampanye AI lawan AI, dijalankan paralel.
// Pakai: node .claude/skills/studio-qa-verifier/scripts/laporan-keseimbangan.mjs [--giliran 300] [--faksi majapahit,ming] [--seed 12345,777]
//        [--cermin 6] [--json]     Bawaan selesai sekitar 1 menit di 4 inti. Untuk menilai satu budaya pakai --cermin 24 atau lebih.
// Keluar dengan kode 1 jika ada temuan BLOCKING (crash, invarian rusak, kampanye tidak selesai). Keseimbangan hanya ADVISORY.
import os from 'node:os';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const JS = new URL('../../../../game/src/', import.meta.url);
const load = p => import(new URL(p, JS));

if (isMainThread) await main();
else parentPort.on('message', async job => {
  try { parentPort.postMessage({ job, res: job.jenis === 'cermin' ? await cermin(job) : await kampanye(job) }); }
  catch (e) { parentPort.postMessage({ job, err: String(e?.stack || e) }); }
});

// Dua pasukan identik; sisi 0 menyerang. Pemenang seharusnya tidak ditentukan oleh sisi.
async function cermin({ budaya, seed }) {
  const { BattleSim } = await load('battle/sim.js');
  const { generateTerrain } = await load('battle/terrain.js');
  const { UNITS_BY_CULTURE, GENERAL_UNIT } = await load('data/units.js');
  const pool = UNITS_BY_CULTURE[budaya].map(u => u.id ? u : null).filter(u => u && u.tier <= 2);
  const pick = (cls, n) => { const u = pool.filter(x => cls.includes(x.cls)); return u.length ? Array.from({ length: n }, (_, i) => u[i % u.length]) : []; };
  const list = [...pick(['spear', 'sword'], 4), ...pick(['archer', 'xbow'], 2), ...pick(['cav', 'hcav', 'harcher'], 2)];
  const g = GENERAL_UNIT[budaya];
  const side = name => ({ name, faction: 'rebels', color: '#f00', techs: [], units: [{ t: g.id, men: g.men, general: true, army: 'x', idx: -1 }, ...list.map((u, i) => ({ t: u.id, men: u.men, army: 'x', idx: i }))] });
  const sim = new BattleSim({ T: generateTerrain({ terrain: 'dataran', seed }), seed, sides: [side('A'), side('B')] });
  sim.begin();
  let n = 0; while (!sim.over && n < 40000) { sim.step(); n++; }
  if (!sim.over) throw new Error(`pertempuran cermin ${budaya} seed ${seed} tidak pernah selesai`);
  return { menang: sim.winner, detik: sim.time };
}

async function kampanye({ faksi, seed, giliran }) {
  const { newGame, serialize, deserialize } = await load('core/state.js');
  const { endTurn } = await load('core/turn.js');
  const { aiTurn, treasuryCap } = await load('core/ai.js');
  const { autoResolve } = await load('core/military.js');
  const { runEvents } = await load('core/events.js');
  const { PROV_IDS } = await load('core/world.js');
  const R = await load('core/rules.js');
  const s = newGame(faksi, { seed }); runEvents(s);
  const rusak = new Set(), kurva = []; let maxMs = 0, tempur = 0, kalah = 0;
  const hooks = { battle: async b => { tempur++; return autoResolve(s, b); } };
  for (let t = 0; t < giliran; t++) {
    s.popups = []; s.offers = [];
    const t0 = performance.now();
    await aiTurn(s, s.player, hooks);
    await endTurn(s, hooks);
    maxMs = Math.max(maxMs, performance.now() - t0);
    if (s.defeated) { // endTurn berhenti begitu "pemain" kalah: alihkan peran itu ke kerajaan terbesar agar kampanye tetap berjalan
      kalah ||= s.turn;
      const lain = Object.keys(s.factions).filter(f => f !== 'rebels' && s.factions[f].alive);
      if (!lain.length) break;
      s.player = lain.sort((a, b) => R.ownedProvinces(s, b).length - R.ownedProvinces(s, a).length)[0]; s.defeated = false; t--;
      continue;
    }
    for (const f in s.factions) if (!Number.isFinite(s.factions[f].gold) || !Number.isFinite(s.factions[f].wibawa)) rusak.add(`giliran ${s.turn}: emas/wibawa ${f} bukan angka`);
    for (const a of Object.values(s.armies)) {
      if (a.units.length > R.MAX_UNITS) rusak.add(`giliran ${s.turn}: pasukan ${a.id} berisi ${a.units.length} unit`);
      if (!s.factions[a.faction]?.alive && a.faction !== 'rebels') rusak.add(`giliran ${s.turn}: pasukan ${a.id} milik kerajaan mati ${a.faction}`);
    }
    if (s.turn % 50 === 0 || t === giliran - 1) {
      const hidup = Object.keys(s.factions).filter(f => f !== 'rebels' && s.factions[f].alive);
      const urut = hidup.map(f => [f, R.ownedProvinces(s, f).length]).sort((a, b) => b[1] - a[1]);
      const kas = hidup.map(f => { const i = R.factionIncome(s, f); return [f, s.factions[f].gold / (treasuryCap(i) + Math.max(0, i.net))]; }).sort((a, b) => b[1] - a[1]);
      kurva.push({ giliran: s.turn, hidup: hidup.length, puncak: urut.slice(0, 3), emas: hidup.reduce((t, f) => t + s.factions[f].gold, 0), kas: kas[0], utang: hidup.filter(f => s.factions[f].gold < 0).length });
    }
  }
  if (s.turn < giliran) rusak.add(`berhenti di giliran ${s.turn} dari ${giliran}`);
  if (serialize(deserialize(serialize(s))) !== serialize(s)) rusak.add('save lalu load mengubah state');
  return { kurva, kalah, tempur, maxMs, provinsi: PROV_IDS.length, rusak: [...rusak] };
}

async function main() {
  const { values: o } = parseArgs({ options: {
    giliran: { type: 'string', default: '300' }, faksi: { type: 'string', default: 'majapahit,ming,ayutthaya' }, seed: { type: 'string', default: '12345' },
    cermin: { type: 'string', default: '6' }, json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } } });
  if (o.help) return console.log('Opsi: --giliran N  --faksi a,b  --seed 1,2  --cermin N (seed per budaya, 0 = lewati)  --json');
  const giliran = +o.giliran, nCermin = +o.cermin;
  const { FACTIONS, CULTURES } = await load('data/factions.js');
  const faksi = o.faksi.split(',').filter(Boolean), salah = faksi.filter(f => !FACTIONS[f]);
  if (salah.length || !(giliran > 0) || !(nCermin >= 0)) { console.error('Argumen salah: ' + (salah.join(', ') || 'angka tidak sah')); process.exit(2); }
  // kampanye dulu, karena paling lama
  const jobs = faksi.flatMap(f => o.seed.split(',').map(x => ({ jenis: 'kampanye', faksi: f, seed: +x, giliran })));
  for (const budaya in CULTURES) for (let seed = 1; seed <= nCermin; seed++) jobs.push({ jenis: 'cermin', budaya, seed });
  const out = await jalankan(jobs);
  const blocking = [], advisory = [];
  for (const { job, res, err } of out) {
    const nama = job.jenis === 'cermin' ? `cermin ${job.budaya} seed ${job.seed}` : `kampanye ${job.faksi} seed ${job.seed}`;
    if (err) blocking.push(`${nama}: ${err}`);
    for (const r of res?.rusak || []) blocking.push(`${nama}: ${r}`);
  }
  const cermin = {};
  for (const { job, res } of out) if (job.jenis === 'cermin' && res) { const c = (cermin[job.budaya] ||= { n: 0, serang: 0, detik: 0 }); c.n++; c.serang += res.menang === 0; c.detik += res.detik; }
  const tot = Object.values(cermin).reduce((a, c) => ({ n: a.n + c.n, serang: a.serang + c.serang }), { n: 0, serang: 0 });
  if (tot.n) { // simpangan baku binomial: di luar 2 SB berarti sisi memengaruhi hasil
    const z = (tot.serang / tot.n - 0.5) / Math.sqrt(0.25 / tot.n);
    if (Math.abs(z) > 2) advisory.push(`Pertempuran cermin berat sebelah: penyerang menang ${tot.serang}/${tot.n} (z=${z.toFixed(1)})`);
  }
  const kampanye = out.filter(x => x.job.jenis === 'kampanye' && x.res);
  for (const { job, res } of kampanye) {
    const k = res.kurva.at(-1), [f, n] = k.puncak[0] || ['-', 0];
    if (n > res.provinsi * 0.4) advisory.push(`${job.faksi}/${job.seed}: ${f} menguasai ${n} dari ${res.provinsi} provinsi`);
    if (k.kas?.[1] >= 1.5) advisory.push(`${job.faksi}/${job.seed}: ${k.kas[0]} menimbun ${k.kas[1].toFixed(1)}x batas kas`);
    if (k.utang > k.hidup / 4) advisory.push(`${job.faksi}/${job.seed}: ${k.utang} dari ${k.hidup} kerajaan berutang`);
    if (res.maxMs > 30000) advisory.push(`${job.faksi}/${job.seed}: giliran terlama ${(res.maxMs / 1000).toFixed(1)} detik (target < 30)`);
  }
  if (o.json) console.log(JSON.stringify({ blocking, advisory, cermin, kampanye }, null, 1));
  else {
    if (tot.n) console.log(`## Pertempuran cermin (${tot.n})\n\n| Budaya | Penyerang menang | Rata-rata detik |\n| --- | --- | --- |\n` + Object.entries(cermin).map(([b, c]) => `| ${b} | ${c.serang}/${c.n} | ${(c.detik / c.n).toFixed(0)} |`).join('\n'));
    for (const { job, res } of kampanye) {
      console.log(`\n## Kampanye ${job.faksi}, seed ${job.seed}\n\n${res.tempur} pertempuran, giliran terlama ${res.maxMs.toFixed(0)} ms${res.kalah ? `, faksi uji kalah di giliran ${res.kalah}` : ''}\n\n| Giliran | Hidup | Tiga terbesar | Total emas | Kas terpenuh | Berutang |\n| --- | --- | --- | --- | --- | --- |`);
      for (const k of res.kurva) console.log(`| ${k.giliran} | ${k.hidup} | ${k.puncak.map(p => p.join(' ')).join(', ')} | ${Math.round(k.emas)} | ${k.kas ? `${k.kas[0]} ${k.kas[1].toFixed(1)}x` : '-'} | ${k.utang} |`);
    }
    console.log(`\n## Temuan\n\nBLOCKING: ${blocking.length}\n${blocking.map(x => '- ' + x).join('\n')}\nADVISORY: ${advisory.length}\n${advisory.map(x => '- ' + x).join('\n')}`);
  }
  process.exitCode = blocking.length ? 1 : 0;
}

function jalankan(jobs) {
  const antre = [...jobs], out = [];
  const n = Math.min(jobs.length, Math.max(1, os.availableParallelism() - 1));
  return Promise.all(Array.from({ length: n }, () => new Promise((ok, gagal) => {
    const w = new Worker(fileURLToPath(import.meta.url));
    const lanjut = () => { const j = antre.shift(); if (j) w.postMessage(j); else { w.terminate(); ok(); } };
    w.on('message', m => { out.push(m); lanjut(); }); w.on('error', gagal);
    lanjut();
  }))).then(() => out);
}
