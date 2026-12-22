import asyncio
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
        pg.on('console', lambda m: errs.append(f'[{m.type}] {m.text}') if m.type in ('error', 'warning') and 'api/ping' not in m.text and '404' not in m.text else None)
        pg.on('pageerror', lambda e: errs.append(f'[pageerror] {e}'))
        await pg.goto(URL); await pg.wait_for_timeout(1000)
        await pg.click('.menu-list >> text=Kampanye baru'); await pg.wait_for_timeout(500)
        await pg.click('.fac-card >> text=Ava'); await pg.wait_for_timeout(300)
        await pg.click('text=Mulai sebagai Ava'); await pg.wait_for_timeout(1500)
        await closeall(pg)
        await pg.evaluate("const c=app.campaign; c.s.factions[c.me].research={id:'formasi',progress:0}; c.refresh()")
        for turn in range(4):
            await pg.evaluate("setTimeout(()=>app.campaign.doEndTurn(),0)")
            await pg.wait_for_timeout(400)
            if turn == 0: await pg.screenshot(path='shots/v2_30_busy.png')
            for i in range(80):
                await pg.wait_for_timeout(400)
                m = await pg.query_selector('.modal-back')
                if m:
                    btn = await pg.query_selector('.modal-buttons button:has-text("Hasil otomatis")')
                    if btn: await btn.click(); await pg.wait_for_timeout(300); continue
                    await closeall(pg, 1)
                busy = await pg.evaluate("app.campaign && app.campaign.busy")
                if not busy and not await pg.query_selector('.modal-back'): break
            await pg.wait_for_timeout(150)
            if turn == 0:
                await pg.evaluate("app.campaign.map.camT.z=0.55; app.campaign.map.clampCam(app.campaign.map.camT)")
                await pg.wait_for_timeout(300)
                await pg.screenshot(path='shots/v2_31_marches.png')
            await pg.wait_for_timeout(1500)
        await pg.screenshot(path='shots/v2_32_turn4.png')
        print('turn', await pg.evaluate("app.campaign.s.turn"))
        # manual battle from campaign: find an enemy-adjacent attack
        print('ERRORS:\n' + ('\n'.join(errs) or 'none'))
        await b.close()
asyncio.run(main())
