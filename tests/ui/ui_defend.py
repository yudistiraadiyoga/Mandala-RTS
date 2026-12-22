import asyncio
from playwright.async_api import async_playwright
URL = 'http://127.0.0.1:8765/index.html'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1600, 'height': 900})
        await pg.add_init_script("localStorage.setItem('mandala.lang','id')")
        errs = []
        pg.on('console', lambda m: errs.append(f'[{m.type}] {m.text}') if m.type == 'error' and '404' not in m.text else None)
        pg.on('pageerror', lambda e: errs.append(f'[pageerror] {e}'))
        await pg.goto(URL); await pg.wait_for_timeout(800)
        await pg.click('text=Kampanye Baru'); await pg.wait_for_timeout(300)
        await pg.click('.fac-card >> text=Đại Việt'); await pg.click('text=Mulai sebagai Đại Việt'); await pg.wait_for_timeout(1200)
        manual_done = 0; shots = 0
        for step in range(1400):
            await pg.wait_for_timeout(250)
            if await pg.query_selector('.deploy-box'):
                await pg.screenshot(path=f'shots/40_defend_deploy.png')
                await pg.click('.deploy-box >> text=Mulai Pertempuran')
                await pg.evaluate("""(async()=>{const {BattleAI}=await import('./src/battle/sim.js'); const v=app.battle; const p=v.player; v.sim.sides[p].aiCtl=new BattleAI(v.sim,p); v.setSpeed(3);})()""")
                await pg.wait_for_timeout(6000)
                await pg.screenshot(path='shots/41_defend_fight.png')
                continue
            endbtn = await pg.query_selector('.modal-buttons >> text=Kembali ke peta')
            if endbtn:
                await pg.screenshot(path='shots/43_defend_result.png'); await endbtn.click(); continue
            if app_battle := await pg.evaluate("!!app.battle"):
                t = await pg.evaluate("app.battle.sim.time")
                if t > 400:
                    info = await pg.evaluate("""(()=>{const S=app.battle.sim; return S.units.filter(u=>u.state==='ready').map(u=>({side:u.side,cls:u.cls,x:Math.round(u.x),y:Math.round(u.y),path:u.path.map(p=>p.map(Math.round)),order:u.order?.type, tgt:u.order?.target?.cls, eng:u.engaged.length, men:u.men, stuck:u.stuck, blocked:S.T.grid ? 0:1, panic:u.panicT}))})()""")
                    print('STUCK?', info)
                    mode = await pg.evaluate("app.battle.sim.sides.map(s=>s.aiCtl&&s.aiCtl.mode)")
                    print('modes', mode)
                    break
                continue
            pim = await pg.query_selector('text=Pimpin Langsung')
            if pim:
                if manual_done == 0:
                    await pg.screenshot(path='shots/39_attacked.png')
                    await pim.click(); manual_done += 1; await pg.wait_for_timeout(1200); continue
                else:
                    await pg.click('text=Hasil Otomatis'); continue
            x = await pg.query_selector('text=Akhiri saja')
            if x: await x.click(); continue
            btn = await pg.query_selector('.modal-buttons .btn-primary')
            if btn: await btn.click(); continue
            busy = await pg.evaluate("document.querySelector('.busy') && !document.querySelector('.busy').classList.contains('hidden')")
            if busy: continue
            turn = await pg.evaluate("app.campaign ? app.campaign.state.turn : -1")
            if turn >= 8: break
            await pg.keyboard.press('Control+Enter')
        st = await pg.evaluate("(()=>{const s=app.campaign.state; return {turn:s.turn, prov:Object.values(s.provinces).filter(p=>p.owner==='daiviet').length, won:s.stats.battlesWon, lost:s.stats.battlesLost, wars:Object.keys(s.wars).filter(k=>k.includes('daiviet'))}})()")
        print(st, 'manual battles', manual_done)
        await pg.screenshot(path='shots/42_after_defense.png')
        print('\n'.join(errs) or 'no errors')
        await b.close()
asyncio.run(main())
