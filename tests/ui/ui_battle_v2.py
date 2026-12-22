import asyncio
from playwright.async_api import async_playwright
URL = 'http://127.0.0.1:8765/index.html'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
        pg = await b.new_page(viewport={'width': 1600, 'height': 900})
        await pg.add_init_script("localStorage.setItem('mandala.lang','id')")
        errs = []
        pg.on('console', lambda m: errs.append(f'[{m.type}] {m.text}') if m.type in ('error', 'warning') else None)
        pg.on('pageerror', lambda e: errs.append(f'[pageerror] {e}'))
        await pg.goto(URL); await pg.wait_for_timeout(1200)
        await pg.click('.menu-list >> text=Pertempuran kustom'); await pg.wait_for_timeout(500)
        sels = await pg.query_selector_all('.field select')
        await sels[1].select_option('ayutthaya'); await pg.wait_for_timeout(200)
        await pg.screenshot(path='shots/v2_20_custom.png')
        await pg.click('text=Mulai pertempuran'); await pg.wait_for_timeout(1500)
        await pg.screenshot(path='shots/v2_21_deploy.png')
        await pg.click('.deploy-box .btn-primary'); await pg.wait_for_timeout(300)
        # select all and attack nearest enemy
        await pg.keyboard.press('Control+a'); await pg.wait_for_timeout(200)
        await pg.evaluate("""(()=>{const v=app.battle,S=v.sim; const en=S.units.filter(u=>u.side!==v.player); for(const u of S.units.filter(u=>u.side===v.player&&!u.isGen)) S.orderAttack(u, en[Math.floor(Math.random()*en.length)]); })()""")
        await pg.evaluate("app.battle.setSpeed(3)")
        await pg.wait_for_timeout(9000)
        await pg.screenshot(path='shots/v2_22_wide.png')
        # zoom on the largest melee
        await pg.evaluate("""(()=>{const v=app.battle,S=v.sim; const u=S.units.find(u=>u.engaged.length&&u.state==='ready')||S.units.find(u=>u.state==='ready'); v.camT.x=u.x; v.camT.y=u.y; v.camT.z=2.2; v.setSpeed(1);})()""")
        await pg.wait_for_timeout(1500)
        await pg.screenshot(path='shots/v2_23_close.png')
        await pg.wait_for_timeout(300)
        await pg.screenshot(path='shots/v2_24_close2.png')
        await pg.evaluate("app.battle.setSpeed(3)")
        for i in range(60):
            await pg.wait_for_timeout(1000)
            if await pg.query_selector('.modal-back'): break
        await pg.wait_for_timeout(500)
        await pg.screenshot(path='shots/v2_25_end.png')
        print('ERRORS:\n' + ('\n'.join(errs) or 'none'))
        await b.close()
asyncio.run(main())
