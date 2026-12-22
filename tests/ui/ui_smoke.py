import asyncio, sys
from playwright.async_api import async_playwright
URL = 'http://127.0.0.1:8765/index.html'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1600, 'height': 900})
        await pg.add_init_script("localStorage.setItem('mandala.lang','id')")
        errs = []
        pg.on('console', lambda m: errs.append(f'[{m.type}] {m.text}') if m.type in ('error', 'warning') else None)
        pg.on('pageerror', lambda e: errs.append(f'[pageerror] {e}'))
        await pg.goto(URL); await pg.wait_for_timeout(1500)
        await pg.screenshot(path='shots/01_menu.png')
        await pg.click('text=Kampanye Baru'); await pg.wait_for_timeout(500)
        await pg.screenshot(path='shots/02_factions.png')
        await pg.click('text=Mulai sebagai Majapahit'); await pg.wait_for_timeout(2000)
        await pg.screenshot(path='shots/03_campaign_intro.png')
        print('\n'.join(errs) or 'no errors')
        await b.close()
asyncio.run(main())
