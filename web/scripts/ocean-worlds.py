"""All eighteen worlds by two touches from the water, a song chosen by hand, the way back, and a reload.
Run against Vite: python scripts/ocean-worlds.py http://localhost:5173
"""
import shutil
import sys
from playwright.sync_api import sync_playwright

url = sys.argv[1].rstrip('/') if len(sys.argv) > 1 else 'http://localhost:5173'
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport=dict(width=375, height=667), has_touch=True, is_mobile=True, reduced_motion='reduce')
    page.set_default_timeout(120000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))

    def ready():
        page.wait_for_function('!!window.lullWorld?.ride?.there')
        page.evaluate('lullWorld.stop()')
        page.evaluate("""async () => {
          const active = path => performance.getEntriesByType('resource').find(r => r.name.includes(path)).name
          window.music = await import(active('/src/state/session.ts'))
          window.ticks = (await import(active('/src/world/pace.ts'))).everyFrame
          window.advance = dt => { lullWorld.ride.later(dt, true); for (const t of ticks) t(performance.now())
            return [lullWorld.ride.at, music.getSession().modeId, lullWorld.ride.mine] }
        }""")

    def two_touches(world):
        page.locator('.lamp').tap(force=True)                                  # one
        page.wait_for_selector('.ocean-five[data-on]')
        orb = page.locator(f'.world-row .world-orb[data-world="{world}"]')
        orb.scroll_into_view_if_needed()                                       # the thumb's swipe
        hit = orb.evaluate('b => { const r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x+r.width/2, r.y+r.height/2)) && r.width >= 44 && r.height >= 44 }')
        assert hit, ('covered or small', world)
        orb.tap()                                                             # two
        page.wait_for_function('id => advance(.3)[0] === id', arg=world, polling=100)
        for _ in range(12):
            page.evaluate('advance(.3)')

    page.goto(url + '/?ocean&lv=3&mode=focus')
    ready()
    page.touchscreen.tap(187, 300)
    page.wait_for_function('music.getSession().playing')
    mount = page.evaluate('advance(.3)')[2]
    worlds = page.locator('.world-row .world-orb').evaluate_all('all => all.map(b => b.dataset.world)')
    assert len(worlds) == 18, worlds
    for world in worlds[1:] + worlds[:1]:
        two_touches(world)
        at, song, mine = page.evaluate('advance(.3)')
        # Over the clouds a bird carries you; in the water it is your own animal again.
        assert at == world and song == world and mine == ('albatross' if world in ('ocean', 'skipping', 'wake', 'move') else mount), (world, at, song, mine, mount)
        # A song by hand changes the music and nothing else.
        other = 'lullaby' if world != 'lullaby' else 'rain'
        page.evaluate('id => music.selectMode(id)', other)
        page.wait_for_function('id => music.getSession().modeId === id', arg=other)
        assert page.evaluate('advance(1)') == [world, other, mine], world
        back = page.locator('.ocean-own')
        back.wait_for()
        back.tap()
        page.wait_for_function('id => music.getSession().modeId === id', arg=world)
        back.wait_for(state='detached')
        print(world, 'ok', flush=True)
    page.evaluate("music.selectMode('rain')")
    page.wait_for_function("music.getSession().modeId === 'rain'")
    here = page.evaluate('advance(.3)')
    page.reload(wait_until='load')
    ready()
    assert page.evaluate('advance(1)') == here, (page.evaluate('advance(0.1)'), here)
    page.touchscreen.tap(187, 300)
    page.wait_for_function('music.getSession().playing')
    assert page.evaluate('advance(1)') == here
    # And back again after the reload.
    two_touches('study')
    assert page.evaluate('advance(.3)')[:2] == ['study', 'study']
    assert not errors, errors
    print('18 worlds in two touches, manual song, way back, reload passed')
    browser.close()
