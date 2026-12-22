import asyncio, sys, re
from playwright.async_api import async_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8765/index.html'
# Indonesian words that should not appear on screen in English mode
ID_WORDS = re.compile(r'\b(dan|yang|tidak|pasukan|kerajaan|giliran|ketertiban|tingkat|dengan|untuk|sudah|belum|butuh|perang|emas|provinsi|tahun|musim|bangun|rekrut|pajak|pendapatan)\b', re.I)

async def closeall(pg, n=8):
    for i in range(n):
        b = await pg.query_selector('.modal-buttons .btn-primary')
        if not b: break
        await b.click(); await pg.wait_for_timeout(300)

async def leftover(pg, tag, found):
    txt = await pg.evaluate("document.body.innerText")
    for line in txt.split('\n'):
        if ID_WORDS.search(line) and len(line) < 300:
            found.append(f'{tag}: {line.strip()[:160]}')

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
        ctx = await b.new_context(viewport={'width': 1600, 'height': 900})
        pg = await ctx.new_page()
        errs, left = [], []
        pg.on('console', lambda m: errs.append(f'[{m.type}] {m.text}') if m.type in ('error', 'warning') else None)
        pg.on('pageerror', lambda e: errs.append(f'[pageerror] {e}'))
        await pg.goto(URL); await pg.wait_for_timeout(1500)
        await pg.screenshot(path='shots/v3_01_menu_en.png'); await leftover(pg, 'menu', left)
        await pg.click('.menu-list >> text=New campaign'); await pg.wait_for_timeout(900)
        await pg.click('.fac-card >> text=Ming'); await pg.wait_for_timeout(900)
        await pg.screenshot(path='shots/v3_02_faction_en.png'); await leftover(pg, 'faction', left)
        await pg.click('.fac-card >> text=Majapahit'); await pg.wait_for_timeout(600)
        await pg.click('text=Begin as Majapahit'); await pg.wait_for_timeout(1800)
        await pg.screenshot(path='shots/v3_03_intro_en.png'); await leftover(pg, 'intro', left)
        await closeall(pg); await pg.wait_for_timeout(600)
        await pg.screenshot(path='shots/v3_04_campaign_en.png'); await leftover(pg, 'campaign', left)
        await pg.evaluate("const c=app.campaign; c.selectProvince(c.s.factions[c.me].capital)"); await pg.wait_for_timeout(500)
        await leftover(pg, 'province', left)
        await pg.click('.tabs >> text=Build'); await pg.wait_for_timeout(300); await leftover(pg, 'build', left)
        await pg.click('.tabs >> text=Recruit'); await pg.wait_for_timeout(300)
        await pg.screenshot(path='shots/v3_05_recruit_en.png'); await leftover(pg, 'recruit', left)
        # conquered-region recruiting: give Majapahit a Sumatra province and check its recruit list
        reg = await pg.evaluate("""(()=>{const c=app.campaign, s=c.s; const pid=Object.keys(s.provinces).find(p=>s.provinces[p].owner!==c.me && s.provinces[p].owner!=='wild' && window.__regionOf && 0)||null; return pid;})()""")
        await pg.evaluate("const c=app.campaign; const a=Object.values(c.s.armies).find(a=>a.faction===c.me); c.selectArmy(a.id); c.map.centerOn(a.prov, 1.2)"); await pg.wait_for_timeout(900)
        await pg.screenshot(path='shots/v3_06_army_en.png'); await leftover(pg, 'army', left)
        await pg.keyboard.press('k'); await pg.wait_for_timeout(600)
        await pg.screenshot(path='shots/v3_07_kingdom_en.png'); await leftover(pg, 'kingdom', left)
        await pg.evaluate("document.querySelector('.modal .court, .modal .fig-grid')?.scrollIntoView()"); await pg.wait_for_timeout(300)
        await pg.screenshot(path='shots/v3_08_court_en.png')
        await closeall(pg)
        await pg.keyboard.press('q'); await pg.wait_for_timeout(600)
        await pg.screenshot(path='shots/v3_09_diplo_en.png'); await leftover(pg, 'diplomacy', left)
        await closeall(pg)
        await pg.keyboard.press('t'); await pg.wait_for_timeout(500); await leftover(pg, 'tech', left)
        await closeall(pg)
        await pg.click('.mapmodes >> text=Region'); await pg.wait_for_timeout(700)
        await pg.screenshot(path='shots/v3_10_regions_en.png')
        await pg.evaluate("setTimeout(()=>app.campaign.doEndTurn(),0)"); await pg.wait_for_timeout(500)
        anyway = await pg.query_selector('.modal-buttons >> text=End turn anyway')
        if anyway: await anyway.click(); await pg.wait_for_timeout(300)
        for i in range(40):
            await pg.wait_for_timeout(500)
            busy = await pg.evaluate("app.campaign && app.campaign.busy")
            if not busy: break
            auto = await pg.query_selector('.modal-buttons >> text=Auto-resolve')
            if auto: await auto.click(); await pg.wait_for_timeout(300); continue
            await closeall(pg, 2)
        await pg.wait_for_timeout(400)
        await leftover(pg, 'after turn', left)
        await pg.screenshot(path='shots/v3_11_after_turn_en.png')
        await closeall(pg)
        turn_before = await pg.evaluate("app.campaign.s.turn")
        # switch to Indonesian through settings; campaign should come back
        await pg.click('.tb-btns button[title="Sound settings"]'); await pg.wait_for_timeout(400)
        await pg.screenshot(path='shots/v3_12_settings_en.png')
        await pg.select_option('.modal select.lang-sel, .modal select[data-k="lang"]', 'id')
        await pg.wait_for_timeout(3500)
        turn_after = await pg.evaluate("app.campaign && app.campaign.s.turn")
        lang = await pg.evaluate("localStorage.getItem('mandala.lang')")
        await closeall(pg)
        await pg.screenshot(path='shots/v3_13_campaign_id.png')
        topbar = await pg.evaluate("document.querySelector('.tb-btns').innerText")
        print('LANG', lang, 'turn', turn_before, '->', turn_after, '| topbar:', topbar.replace('\n', ' '))
        await pg.evaluate("const c=app.campaign; c.selectProvince(c.s.factions[c.me].capital)"); await pg.wait_for_timeout(400)
        await pg.click('.tabs >> text=Rekrut'); await pg.wait_for_timeout(300)
        await pg.screenshot(path='shots/v3_14_recruit_id.png')
        # back to the menu, switch to English on the menu buttons
        await pg.evaluate("localStorage.setItem('mandala.lang','en'); sessionStorage.removeItem('mandala.resume')")
        await pg.goto(URL); await pg.wait_for_timeout(1200)
        await pg.click('.lang-switch >> text=Bahasa Indonesia'); await pg.wait_for_timeout(2500)
        await pg.screenshot(path='shots/v3_15_menu_id.png')
        menu = await pg.evaluate("document.querySelector('.menu-list').innerText")
        print('MENU after switch:', menu.replace('\n', ' | '))
        await pg.evaluate("localStorage.setItem('mandala.lang','en')")
        print('LEFTOVER INDONESIAN IN ENGLISH MODE:')
        seen = set()
        for l in left:
            k = l.split(': ', 1)[1]
            if k in seen: continue
            seen.add(k); print('  ', l)
        print('ERRORS:\n' + ('\n'.join(errs) or 'none'))
        await b.close()
asyncio.run(main())
