// Kemudahan pakai: keterangan melayang, dialog dengan keyboard, urusan giliran, langkah pertama, ukuran antarmuka, dan panel yang keluar layar.
// Pakai: node tests/ui/ui_ramah.mjs [folder tangkapan layar]. Butuh Playwright; peta dan laga memakai 2.5D.
import http from 'node:http';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { serveGame } from '../../tools/dev.mjs';

const { chromium } = createRequire(import.meta.url)('playwright'), OUT = process.argv[2], fails = [], logs = [];
const check = (name, ok, info = '') => { console.log(`${ok ? 'ok    ' : 'GAGAL '}${name} ${ok ? '' : JSON.stringify(info)}`); if (!ok) fails.push(name); };
const srv = http.createServer((q, r) => q.url.startsWith('/api/') ? r.writeHead(404).end() : serveGame(q, r)); await new Promise(r => srv.listen(0, '127.0.0.1', r));
const b = await chromium.launch(), URL_ = `http://127.0.0.1:${srv.address().port}/`;
async function open(lang, w, h, ui = {}) {
  const c = await b.newContext({ viewport: { width: w, height: h } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on('console', m => { if (m.type() === 'error' && !/api\//.test(m.location().url)) logs.push(m.text()); }); p.on('pageerror', e => logs.push(e.message));
  await p.addInitScript(([l, u]) => { if (localStorage.getItem('mandala.lang')) return; localStorage.setItem('mandala.lang', l); localStorage.setItem('mandala.map', '2.5d'); localStorage.setItem('mandala.battle', '2.5d'); localStorage.setItem('mandala.ui', JSON.stringify(u)); }, [lang, ui]);
  await p.goto(URL_); await p.waitForFunction('window.app && app.menu'); return p;
}
const camp = async p => { await p.evaluate(() => app.newCampaign('majapahit', 'normal', '2.5d')); await p.waitForSelector('.modal-buttons .btn-primary'); for (let i = 0; i < 9 && await p.locator('.modal-back').count(); i++) { await p.waitForTimeout(80); await p.keyboard.press('Enter'); await p.waitForTimeout(60); } };
// Panel yang keluar dari layar, saling menutupi, atau memotong tulisannya sendiri.
const layout = (p, sel) => p.evaluate(sel => {
  const bad = [], seen = [...document.querySelectorAll(sel)].filter(e => e.offsetParent !== null || getComputedStyle(e).position === 'fixed').map(e => [e.className.split(' ')[0], e.getBoundingClientRect(), e]);
  for (const [n, r, e] of seen) { if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) bad.push(`${n} keluar layar`); if (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflowX !== 'visible') bad.push(`${n} terpotong ke samping`); }
  for (let i = 0; i < seen.length; i++) for (let j = i + 1; j < seen.length; j++) { const [a, r, x] = seen[i], [c, q, y] = seen[j]; if (!x.contains(y) && !y.contains(x) && Math.min(r.right, q.right) - Math.max(r.left, q.left) > 3 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 3) bad.push(`${a} menutupi ${c}`); }
  for (const e of document.querySelectorAll('button, .tile b, .tb-res b, h2')) if (e.offsetParent && e.scrollWidth > e.clientWidth + 3 && e.clientWidth && !e.closest('.ob-forms')) bad.push(`tulisan terpotong: ${e.textContent.slice(0, 30)}`);
  return bad;
}, sel);
const HUD = '.topbar, .mapbar, .leftcol, .sidepanel:not(.hidden), .armypanel:not(.hidden), .mapnav, .endturn', FIGHT = '.bhud-top, .bhud-time, .bhud-cards, .bhud-orders, .bhud-help:not(.hidden), .deploy-box, .minimap';
const only = process.env.BAGIAN || 'abc';

if (only.includes('a')) {
  const p = await open('id', 1366, 768); await camp(p); const ui = f => p.evaluate(f), top = () => p.locator('.modal-back').count();
  await p.hover('.tb-res'); await p.waitForTimeout(420); check('keterangan muncul cepat', await p.locator('.tooltip:not(.hidden)').count() === 1 && /Pemasukan/.test(await p.innerText('.tooltip')));
  await p.mouse.move(700, 400); await p.waitForTimeout(80); check('keterangan hilang saat kursor pergi', await p.locator('.tooltip:not(.hidden)').count() === 0);
  check('langkah pertama tampil', await p.locator('.lc-steps').count() === 1); check('angka urusan di segel', +(await p.innerText('.endturn .todo')) >= 2);
  await p.keyboard.press('Home'); check('Home membuka ibu kota dan mencentang langkahnya', await ui(() => app.campaign.selProv === app.campaign.s.factions.majapahit.capital) && await p.locator('.lc-step.ok').count() === 1);
  await p.click('.tabs >> text=Bangun'); await p.locator('.blist button.opt').first().click(); await p.click('.tabs >> text=Rekrut'); await p.locator('.rlist button.opt').first().click(); check('bangun dan rekrut tercentang', await p.locator('.lc-step.ok').count() === 3);
  await p.keyboard.press('Control+Enter'); await p.waitForSelector('.ask-list'); check('diingatkan bila riset kosong', await p.locator('.ask-list .lc-row').count() === 1); await p.keyboard.press('Escape'); check('Escape menutup dialog', await top() === 0); check('Escape tidak ikut menutup panel provinsi', await ui(() => !!app.campaign.selProv));
  // Enter pada tombol yang sedang difokus, bukan selalu tombol utama.
  ui(() => { import('/src/ui/modal.js').then(m => m.confirmBox('uji', 'uji', 'Ya').then(v => { window.jawab = v; })); }); await p.waitForSelector('.modal-buttons'); await p.waitForTimeout(60); await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Enter'); await p.waitForTimeout(60); check('Enter pada Batal berarti batal', await ui(() => window.jawab === false));
  ui(() => { import('/src/ui/modal.js').then(m => m.confirmDanger('uji', 'uji', 'Hapus').then(v => { window.jawab = 'x' + v; })); }); await p.waitForSelector('.modal-buttons'); await p.waitForTimeout(60); await p.keyboard.press('Enter'); await p.waitForTimeout(60); check('Enter tidak menjalankan tindakan berbahaya', await ui(() => window.jawab === 'xfalse'));
  ui(() => { import('/src/ui/modal.js').then(m => { m.alertBox('satu', 'a'); m.alertBox('dua', 'b'); }); }); await p.waitForFunction(() => document.querySelectorAll('.modal-back').length === 2); await p.keyboard.press('Escape'); check('Escape hanya menutup dialog teratas', await top() === 1); await p.keyboard.press('Escape');
  ui(() => { app.campaign.openMenu(); }); await p.waitForSelector('.as-list'); await p.waitForTimeout(60); const order = []; for (let i = 0; i < 8; i++) { order.push(await ui(() => !!document.activeElement.closest('.modal'))); await p.keyboard.press('Tab'); } check('Tab tetap di dalam dialog', order.every(Boolean)); await p.keyboard.press('Escape');
  await p.keyboard.press('Escape'); const seen = new Set(); for (let i = 0; i < 6; i++) { await p.keyboard.press('n'); await p.waitForTimeout(60); seen.add(await ui(() => document.querySelector('.modal-back') ? 'dialog' : `${app.campaign.selProv}|${app.campaign.selArmy}`)); if (await top()) await p.keyboard.press('Escape'); } check('N berkeliling ke urusan yang berbeda', seen.size >= 4, [...seen]);
  const z = await ui(() => app.campaign.map.camT?.z ?? app.campaign.map.cam.z); await p.click('.mapnav button >> nth=0'); check('tombol + memperbesar peta', await ui(() => app.campaign.map.camT?.z ?? app.campaign.map.cam.z) > z);
  await p.keyboard.press('k'); await p.waitForSelector('.kingdom'); for (const t of ['Provinsi', 'Istana', 'Kemenangan', 'Keuangan']) { await p.click(`.kingdom .tabs >> text=${t}`); check(`layar Kerajaan: ${t}`, await p.locator('.kingdom > *').count() > 1); } await p.click('.tax-opts button >> nth=2'); check('pajak bisa diganti tanpa menutup layar', await ui(() => app.campaign.s.factions.majapahit.tax === 'tinggi') && await top() === 1); await p.click('.kingdom .tabs >> text=Provinsi'); await p.click('.plink >> nth=2'); check('baris provinsi membuka provinsinya', await top() === 0 && await ui(() => !!app.campaign.selProv));
  await p.keyboard.press('Control+Enter'); await p.click('.ask-list .lc-row'); await p.click('.tcard.avail'); await p.keyboard.press('Escape'); check('pengingat mengantar ke layar riset', await ui(() => !!app.campaign.s.factions.majapahit.research));
  await p.keyboard.press('Control+Enter'); const fight = setInterval(() => p.evaluate(() => { if (app.campaign.busy) [...document.querySelectorAll('.modal-buttons button')].find(x => /otomatis/.test(x.textContent))?.click(); }).catch(() => {}), 300);
  await p.waitForFunction(() => app.campaign.s.turn === 1 && !app.campaign.busy, null, { timeout: 40000 }); clearInterval(fight); check('giliran berakhir tanpa ditanya lagi', true);
  for (let i = 0; i < 15 && await top(); i++) { await p.locator('.modal-buttons button').last().click(); await p.waitForTimeout(80); }
  await p.keyboard.press('F1'); await p.waitForSelector('.help-nav'); await p.click('.help-nav button >> nth=5'); check('panduan berpindah bab', (await p.innerText('.help-page h3')) === (await p.innerText('.help-nav .on'))); await p.context().close();
}
const every = [['id', 1280, 720, 1], ['en', 1280, 720, 1], ['id', 1366, 768, 1.3], ['en', 1366, 768, 1.15], ['id', 1920, 1080, 'auto'], ['en', 1920, 1080, 1.5], ['id', 2560, 1440, 'auto']];
const sizes = process.env.UKURAN ? every.filter((_, i) => process.env.UKURAN.includes(i)) : every;
if (/[bc]/.test(only)) await Promise.all([sizes.filter((_, i) => i % 2 === 0), sizes.filter((_, i) => i % 2)].map(async part => {
  for (const [lang, w, h, size] of part) {
    const tag = `${lang} ${w}×${h} ukuran ${size}`, p = await open(lang, w, h, { size }), shot = async n => { if (OUT) { fs.mkdirSync(OUT, { recursive: true }); await p.screenshot({ path: `${OUT}/${lang}-${w}-${size}-${n}.jpg`, type: 'jpeg', quality: 80 }); } };
    if (only.includes('b')) {
      await p.evaluate(() => app.menu.factionSelect()); await p.waitForTimeout(150); let bad = await layout(p, '.fac-foot'); check(`${tag}: pilih kerajaan`, !bad.length, bad); await shot('pilih');
      await camp(p); await p.waitForTimeout(150); bad = await layout(p, HUD); check(`${tag}: peta`, !bad.length, bad);
      await p.keyboard.press('Home'); await p.waitForTimeout(260); for (const t of ['bangun', 'rekrut', 'agen', 'ringkasan']) { await p.evaluate(t => { app.campaign.provTab = t; app.campaign.renderSide(); }, t); bad = await layout(p, HUD); check(`${tag}: provinsi ${t}`, !bad.length, bad); if (t === 'bangun') await shot('bangun'); }
      await p.keyboard.press('Tab'); await p.waitForTimeout(250); bad = await layout(p, HUD); check(`${tag}: pasukan`, !bad.length, bad); await shot('pasukan');
      for (const [n, f] of [['kerajaan', c => c.openKingdom('provinsi')], ['teknologi', c => c.openTech()], ['diplomasi', c => c.openDiplomacy()], ['panduan', c => c.openHelp()], ['menu', c => { c.openMenu(); }], ['simpan', c => { c.openSave(); }]]) { await p.evaluate(`(${f})(app.campaign)`); await p.waitForSelector('.modal'); await p.waitForTimeout(260); bad = await layout(p, '.modal'); check(`${tag}: ${n}`, !bad.length, bad); await shot(n); await p.keyboard.press('Escape'); await p.waitForSelector('.modal-back', { state: 'detached' }); }
      await p.click('.tb-btns button:nth-last-child(2)'); await p.waitForTimeout(260); bad = await layout(p, '.modal'); check(`${tag}: pengaturan`, !bad.length, bad); await shot('pengaturan');
    }
    if (only.includes('c')) { await p.reload(); await p.waitForFunction('window.app && app.menu');
      for (const sea of [false, true]) { await p.evaluate(() => app.menu.customBattle()); if (sea) await p.locator('.custom-box select').nth(2).selectOption('laut'); await p.locator('.custom-box .btn-primary').click(); await p.waitForSelector('.deploy-box'); await p.waitForTimeout(1200); let bad = await layout(p, FIGHT); check(`${tag}: ${sea ? 'laut' : 'darat'} mengatur`, !bad.length, bad); await shot(sea ? 'laut' : 'darat');
        await p.evaluate(() => { app.battle.destroy(); document.querySelector('.battle-host')?.remove(); app.battle = null; app.showMenu(); }); } }
    await p.context().close();
  }
}));
check('konsol bersih', !logs.length, [...new Set(logs)].slice(0, 5)); await b.close(); srv.close(); console.log(fails.length ? `\n${fails.length} GAGAL` : '\nsemua lolos'); process.exit(fails.length ? 1 : 0);
