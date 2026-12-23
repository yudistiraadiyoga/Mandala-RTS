"""Peta kampanye 3D di permainan sungguhan: berjalan bebas, menjarah, bertempur di lapangan, akhir giliran, simpan-muat, dan pindah peta.
Pakai: python tests/ui/ui_peta3d.py [folder tangkapan layar]. Butuh Chrome dan hasil `npm run build:wasm` serta `npm run vendor`."""
import os
import subprocess
import sys
from playwright.sync_api import sync_playwright

OUT = sys.argv[1] if len(sys.argv) > 1 else None
PORT = os.environ.get('PORT', '8141')
fails, logs = [], []


def check(name, ok, info=''):
    print(('ok    ' if ok else 'GAGAL ') + name, info)
    if not ok:
        fails.append(name)


# Menjawab dialog yang muncul: tombol "otomatis" untuk pertempuran, selain itu tombol terakhir.
ANSWER = """() => { window.answer = setInterval(() => document.querySelectorAll('.modal-back').forEach(e => { const b = [...e.querySelectorAll('button')], auto = b.find(x => /otomatis|auto/i.test(x.innerText)); (auto || b.at(-1))?.click(); }), 200); }"""

srv = subprocess.Popen(['node', 'tools/dev.mjs', PORT], stdout=subprocess.PIPE)
srv.stdout.readline()
try:
    with sync_playwright() as p:
        b = p.chromium.launch(channel='chrome', headless=True, args=['--force_high_performance_gpu'])
        pg = b.new_page(viewport={'width': 1600, 'height': 900})
        pg.on('console', lambda m: logs.append(m.text) if m.type == 'error' and '404' not in m.text else None)
        pg.on('pageerror', lambda e: logs.append(str(e)))
        run = lambda js: pg.evaluate('async () => { const ui = app.campaign, m = ui.map, s = ui.state; ' + js + ' }')
        shot = lambda n: OUT and pg.screenshot(path=f'{OUT}/{n}.png')
        pg.goto(f'http://localhost:{PORT}/')
        pg.wait_for_function('window.app')
        pg.evaluate("app.newCampaign('majapahit', 'normal', '3d')")
        pg.wait_for_function('app.campaign?.map?.painted', timeout=60000)
        check('peta 3D terbuka', run('return ui.is3d && s.geo'))
        pg.evaluate(ANSWER)
        pg.wait_for_timeout(1500)
        shot('peta')

        r = run("""s.factions[ui.me].research = { id: 'formasi', progress: 0 };
          const a = window.mine = Object.values(s.armies).filter(a => a.faction === ui.me).sort((x, y) => y.units.length - x.units.length)[0]; ui.selectArmy(a.id); const from = [a.x, a.y], moves = a.moves;
          await ui.rightClickPoint({ pid: s.factions[ui.me].capital, x: a.x - 14, y: a.y + 6 }); return { d: Math.hypot(a.x - from[0], a.y - from[1]), ap: moves - a.moves };""")
        check('berjalan ke titik bebas memakai AP', r['d'] > 5 and 0 < r['ap'] < 1, r)

        r = run("""const G = await import('/src/core/geo.js'), D = await import('/src/core/diplomacy.js'), a = window.mine, n = G.nodesOf(s, 'sunda').find(n => n.kind === 'dagang'); D.declareWar(s, ui.me, s.provinces.sunda.owner);
          const old = [a.x, a.y, a.prov, a.at]; Object.assign(a, { x: n.x + 1, y: n.y + 1, prov: 'sunda', at: null, moves: 2 }); s.rev++; ui.selectArmy(a.id); const gold = s.factions[ui.me].gold, b = [...document.querySelectorAll('.btn-danger')].find(b => /Bakar|Burn/.test(b.innerText)); b?.click();
          m.lookAt(a.x, a.y, 3, true); return { tombol: !!b, emas: s.factions[ui.me].gold - gold, raid: s.provinces.sunda.raid, old };""")
        check('membakar pos dagang tanpa merebut kota', r['tombol'] and r['emas'] > 0 and r['raid']['dagang']['burnt'], r)
        pg.wait_for_timeout(1200)
        shot('bakar')

        r = run(f"""const a = window.mine, f = Object.values(s.armies).find(a => a.faction === 'rebels'), men = f.units.reduce((n, u) => n + u.men, 0); Object.assign(a, {{ x: f.x - 9, y: f.y - 1, prov: f.prov, at: null, moves: 2 }}); s.rev++; ui.selectArmy(a.id);
          await Promise.race([ui.rightClickPoint({{ army: f, pid: f.prov, x: f.x, y: f.y }}), new Promise(r => setTimeout(r, 15000))]); const g = s.armies[f.id]; return {{ sebelum: men, sesudah: g ? g.units.reduce((n, u) => n + u.men, 0) : 0 }};""")
        check('menyerang pasukan di lapangan', r['sesudah'] < r['sebelum'], r)

        r = run("""const t = performance.now(); ui.busy = false; ui.doEndTurn(); await new Promise(r => { let n = 0; const k = setInterval(() => { if ((!ui.busy && s.turn > 0) || ++n > 110) { clearInterval(k); r(); } }, 200); }); return { turn: s.turn, sibuk: ui.busy, ms: Math.round(performance.now() - t) };""")
        check('akhir giliran', r['turn'] == 1 and not r['sibuk'], r)
        run('m.lookAt(1960, 2425, 2, true);')
        pg.wait_for_timeout(3500)
        shot('monsun')

        r = run("""const { serialize, deserialize } = await import('/src/core/state.js'), y = deserialize(serialize(s)); return { geo: y.geo, dikenal: Object.keys(y.known.prov).length, sama: Object.keys(y.known.prov).length === Object.keys(s.known.prov).length };""")
        check('simpan dan muat menyimpan kabut', r['geo'] and r['sama'], r)
        check('pindah ke peta 2.5D', run('await app.switchMap(false); return !app.campaign.is3d && !s.geo'))
        check('kembali ke peta 3D', run('await app.switchMap(true); return app.campaign.is3d && !!s.geo'))
        pg.wait_for_timeout(800)
        check('konsol bersih', not logs, logs[:4])
        b.close()
finally:
    srv.kill()
sys.exit(1 if fails else 0)
