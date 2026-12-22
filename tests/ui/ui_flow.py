import asyncio, json
from playwright.async_api import async_playwright
URL = 'http://127.0.0.1:8765/index.html'
async def scr(pg, wx_wy_js):
    return await pg.evaluate(f"(() => {{ const m = app.campaign.map; const P = {wx_wy_js}; return m.toScreen(P.ax, P.ay); }})()")
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1600, 'height': 900})
        await pg.add_init_script("localStorage.setItem('mandala.lang','id')")
        errs = []
        pg.on('console', lambda m: errs.append(f'[{m.type}] {m.text}') if m.type in ('error',) and '404' not in m.text else None)
        pg.on('pageerror', lambda e: errs.append(f'[pageerror] {e}'))
        await pg.goto(URL); await pg.wait_for_timeout(1000)
        await pg.click('.menu-list >> text=Kampanye baru'); await pg.wait_for_timeout(300)
        await pg.click('text=Mulai sebagai Majapahit'); await pg.wait_for_timeout(1200)
        await pg.click('text=Mulai memerintah'); await pg.wait_for_timeout(400)
        # popups (Paregreg)
        for i in range(3):
            btn = await pg.query_selector('.modal-buttons .btn-primary')
            if btn: await btn.click(); await pg.wait_for_timeout(300)
        await pg.screenshot(path='shots/04_campaign.png')
        # click Trowulan
        mod = "(await import('./src/core/world.js')).PROV"
        xy = await pg.evaluate("(async()=>{const {PROV}=await import('./src/core/world.js'); const m=app.campaign.map; return m.toScreen(PROV.trowulan.ax+0, PROV.trowulan.ay+8);})()")
        await pg.mouse.click(xy[0], xy[1]); await pg.wait_for_timeout(400)
        await pg.screenshot(path='shots/05_province.png')
        await pg.click('.tabs >> text=Bangun'); await pg.wait_for_timeout(300)
        await pg.screenshot(path='shots/06_build.png')
        await pg.click('.tabs >> text=Rekrut'); await pg.wait_for_timeout(300)
        await pg.screenshot(path='shots/07_recruit.png')
        # select the army in trowulan via side panel
        await pg.click('.sp-armies .army-row >> nth=0'); await pg.wait_for_timeout(400)
        await pg.screenshot(path='shots/08_army.png')
        # right-click Blambangan to attack rebels
        await pg.evaluate("(()=>{const m=app.campaign.map; m.cam.z=2.4; if(m.camT) m.camT.z=2.4; m.centerOn('blambangan');})()"); await pg.wait_for_timeout(1200)
        xy = await pg.evaluate("(async()=>{const {PROV}=await import('./src/core/world.js'); const m=app.campaign.map; return m.toScreen(PROV.blambangan.ax, PROV.blambangan.ay+6);})()")
        await pg.mouse.move(xy[0], xy[1]); await pg.wait_for_timeout(200)
        await pg.screenshot(path='shots/09_hover_attack.png')
        await pg.mouse.click(xy[0], xy[1], button='right'); await pg.wait_for_timeout(600)
        await pg.screenshot(path='shots/10_battle_prompt.png')
        await pg.click('text=Pimpin langsung'); await pg.wait_for_timeout(1500)
        await pg.screenshot(path='shots/11_battle_deploy.png')
        await pg.click('.deploy-box .btn-primary'); await pg.wait_for_timeout(300)
        await pg.keyboard.press('Control+a')
        xy = await pg.evaluate("(()=>{const v=app.battle; const e=v.sim.units.find(u=>u.side===1&&u.state==='ready'); return v.toScreen(e.x,e.y);})()")
        await pg.evaluate("(()=>{const v=app.battle; const e=v.sim.units.find(u=>u.side===1&&u.state==='ready'); for(const u of v.sim.units) if(u.side===0&&u.selected) v.sim.orderAttack(u,e,true);})()")
        await pg.keyboard.press('3')
        await pg.wait_for_timeout(9000)
        await pg.screenshot(path='shots/12_battle_fight.png')
        # zoom in on the fight
        await pg.evaluate("(()=>{const v=app.battle; const en=v.sim.units.filter(u=>u.engaged.length); if(en.length){v.cam.x=en[0].x; v.cam.y=en[0].y;} v.cam.z=1.8;})()")
        await pg.wait_for_timeout(500)
        await pg.screenshot(path='shots/13_battle_zoom.png')
        for i in range(90):
            if await pg.query_selector('.modal-buttons .btn-primary'): break
            if i == 20: await pg.screenshot(path='shots/13b_battle_mid.png')
            await pg.wait_for_timeout(1000)
        await pg.screenshot(path='shots/14_battle_end.png')
        btn = await pg.query_selector('.modal-buttons .btn-primary')
        if btn: await btn.click(); await pg.wait_for_timeout(800)
        btn = await pg.query_selector('.modal-buttons .btn-primary')
        if btn: await pg.screenshot(path='shots/15_summary.png'); await btn.click(); await pg.wait_for_timeout(500)
        await pg.screenshot(path='shots/16_after.png')
        # end turn
        await pg.keyboard.press('Control+Enter'); await pg.wait_for_timeout(800)
        btn = await pg.query_selector('text=Akhiri saja')
        if btn: await btn.click()
        for i in range(30):
            await pg.wait_for_timeout(1000)
            hidden = await pg.evaluate("document.querySelector('.busy').classList.contains('hidden')")
            m = await pg.query_selector('.modal-back')
            if hidden or m: break
        await pg.screenshot(path='shots/17_turn2.png')
        print('turn', await pg.evaluate("app.campaign.state.turn"))
        print('\n'.join(errs) or 'no errors')
        await b.close()
asyncio.run(main())
