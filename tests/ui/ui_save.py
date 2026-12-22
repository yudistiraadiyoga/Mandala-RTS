import asyncio
from playwright.async_api import async_playwright
URL = 'http://127.0.0.1:8899/index.html'
async def closeall(pg):
    for i in range(6):
        b = await pg.query_selector('.modal-buttons .btn-primary')
        if not b: break
        await b.click(); await pg.wait_for_timeout(250)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1600, 'height': 900})
        await pg.add_init_script("localStorage.setItem('mandala.lang','id')")
        errs = []
        pg.on('console', lambda m: errs.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
        pg.on('pageerror', lambda e: errs.append(f'[pageerror] {e}'))
        await pg.goto(URL); await pg.wait_for_timeout(800)
        await pg.click('.menu-list >> text=Kampanye baru'); await pg.wait_for_timeout(300)
        await pg.click('.fac-card >> text=Ayutthaya'); await pg.click('text=Mulai sebagai Ayutthaya'); await pg.wait_for_timeout(1200)
        await closeall(pg)
        # play 3 turns with auto-resolve
        for t in range(3):
            await pg.keyboard.press('Control+Enter'); await pg.wait_for_timeout(500)
            for i in range(40):
                x = await pg.query_selector('text=Akhiri saja')
                if x: await x.click()
                h = await pg.query_selector('text=Hasil otomatis')
                if h: await h.click()
                busy = await pg.evaluate("!document.querySelector('.busy') || document.querySelector('.busy').classList.contains('hidden')")
                if busy and not await pg.query_selector('.modal-back'): break
                await closeall(pg)
                await pg.wait_for_timeout(400)
        turn = await pg.evaluate("app.campaign.state.turn")
        print('turn after play', turn)
        await pg.click('.tb-btns button[title="Simpan permainan"]'); await pg.wait_for_timeout(300)
        await pg.fill('.modal input', 'uji-simpan'); await pg.click('.modal-buttons >> text=Simpan'); await pg.wait_for_timeout(800)
        await pg.evaluate("app.showMenu()"); await pg.wait_for_timeout(600)
        await pg.screenshot(path='shots/30_menu_continue.png')
        await pg.click('.menu-list >> text=Muat permainan'); await pg.wait_for_timeout(600)
        await pg.screenshot(path='shots/31_load.png')
        rows = await pg.query_selector_all('.save-row')
        print('save rows', len(rows))
        await pg.click('.save-row:has-text("uji-simpan") >> text=Muat'); await pg.wait_for_timeout(1200)
        print('loaded turn', await pg.evaluate("app.campaign.state.turn"), 'player', await pg.evaluate("app.campaign.state.player"))
        await pg.screenshot(path='shots/32_loaded.png')
        print('\n'.join(errs) or 'no errors')
        await b.close()
asyncio.run(main())
