import asyncio, sys
from playwright.async_api import async_playwright
URL = 'http://127.0.0.1:8765/index.html'
async def closeall(pg, n=8):
    for i in range(n):
        b = await pg.query_selector('.modal-buttons .btn-primary')
        if not b: break
        await b.click(); await pg.wait_for_timeout(300)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
        pg = await b.new_page(viewport={'width': 1600, 'height': 900})
        await pg.add_init_script("localStorage.setItem('mandala.lang','id')")
        errs = []
        pg.on('console', lambda m: errs.append(f'[{m.type}] {m.text}') if m.type in ('error', 'warning') else None)
        pg.on('pageerror', lambda e: errs.append(f'[pageerror] {e}'))
        await pg.goto(URL); await pg.wait_for_timeout(1500)
        await pg.screenshot(path='shots/v2_01_menu.png')
        await pg.click('.menu-list >> text=Kampanye baru'); await pg.wait_for_timeout(900)
        await pg.screenshot(path='shots/v2_02_faction.png')
        await pg.click('.fac-card >> text=Ayutthaya'); await pg.wait_for_timeout(1200)
        await pg.screenshot(path='shots/v2_03_faction2.png')
        await pg.click('.fac-card >> text=Majapahit'); await pg.wait_for_timeout(600)
        await pg.click('text=Mulai sebagai Majapahit'); await pg.wait_for_timeout(1800)
        await pg.screenshot(path='shots/v2_04_intro.png')
        await closeall(pg)
        await pg.wait_for_timeout(600)
        await pg.screenshot(path='shots/v2_05_campaign.png')
        # select capital province
        await pg.evaluate("const c=app.campaign; c.selectProvince(c.s.factions[c.me].capital)"); await pg.wait_for_timeout(500)
        await pg.screenshot(path='shots/v2_06_province.png')
        await pg.click('.tabs >> text=Bangun'); await pg.wait_for_timeout(300)
        await pg.screenshot(path='shots/v2_07_build.png')
        await pg.click('.tabs >> text=Rekrut'); await pg.wait_for_timeout(300)
        await pg.screenshot(path='shots/v2_08_recruit.png')
        await pg.evaluate("const c=app.campaign; const a=Object.values(c.s.armies).find(a=>a.faction===c.me); c.selectArmy(a.id); c.map.centerOn(a.prov, 1.2)"); await pg.wait_for_timeout(900)
        await pg.screenshot(path='shots/v2_09_army.png')
        # move army to a reachable province
        moved = await pg.evaluate("""(()=>{const c=app.campaign; const a=c.s.armies[c.selArmy]; const r=c.reach; const k=Object.keys(r).find(p=>!r[p].hostile && r[p].route.length>2) || Object.keys(r).find(p=>!r[p].hostile); if(!k) return null; c.rightClickProvince(k); return k;})()""")
        await pg.wait_for_timeout(250)
        await pg.screenshot(path='shots/v2_10_marching.png')
        await pg.wait_for_timeout(1200)
        await pg.keyboard.press('q'); await pg.wait_for_timeout(600)
        await pg.screenshot(path='shots/v2_11_diplo.png')
        await closeall(pg)
        await pg.keyboard.press('t'); await pg.wait_for_timeout(500)
        await pg.screenshot(path='shots/v2_12_tech.png')
        await closeall(pg)
        await pg.click('.tb-btns button[title="Pengaturan suara"]'); await pg.wait_for_timeout(400)
        await pg.screenshot(path='shots/v2_13_settings.png')
        await closeall(pg)
        await pg.evaluate("setTimeout(()=>app.campaign.doEndTurn(),0)"); await pg.wait_for_timeout(300); b2 = await pg.query_selector("text=Akhiri saja"); await (b2.click() if b2 else asyncio.sleep(0)); await pg.wait_for_timeout(400)
        await pg.screenshot(path='shots/v2_14_endturn.png')
        for i in range(40):
            await pg.wait_for_timeout(500)
            busy = await pg.evaluate("app.campaign && app.campaign.busy")
            if not busy: break
            await closeall(pg, 2)
        await pg.wait_for_timeout(500)
        await pg.screenshot(path='shots/v2_15_after_turn.png')
        await closeall(pg)
        print('ERRORS:\n' + ('\n'.join(errs) or 'none'))
        await b.close()
asyncio.run(main())
