"""Playwright and Chromium, against the Vite server. No audio judgement here."""
import shutil
import sys
from playwright.sync_api import sync_playwright

url = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:5173'
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'),
                                args=['--enable-unsafe-swiftshader'])
    p = browser.new_page(viewport=dict(width=375, height=667), has_touch=True, is_mobile=True)
    p.add_init_script('performance.setResourceTimingBufferSize(2000)')
    p.goto(url + '/?ocean&lv=3&mode=lullaby')
    p.wait_for_function('!!window.lullWorld && lullWorld.ride.there', timeout=150000)
    p.evaluate('lullWorld.stop()')
    p.touchscreen.tap(178, 328)
    p.wait_for_timeout(800)
    # Import the running instance, including the development server's revision.
    p.evaluate("""async () => {
      const active = path => performance.getEntriesByType('resource').find(r => r.name.includes(path)).name
      const { player } = await import(active('/src/audio/player.ts'))
      window.sessionState = (await import(active('/src/state/session.ts'))).getSession
      window.scene = () => {
        const { at, mine, place: { friends, ground } } = lullWorld.ride
        return { at, mine, friends, ground }
      }
      window.events = { ticks: 0, songs: [] }
      const tick = player.tickChoice.bind(player), mode = player.setMode.bind(player)
      player.tickChoice = () => { events.ticks++; tick() }
      player.setMode = (m, params) => { events.songs.push(m.id); mode(m, params) }
      lullPage('music')
    }""")
    before = p.evaluate('scene()')
    track = p.locator('.music-track')
    track.wait_for()
    p.wait_for_timeout(500)
    y = track.bounding_box()['y'] + 55
    cdp = p.context.new_cdp_session(p)
    for _ in range(20):
        for kind, x in [('Start', 237), ('Move', 190), ('Move', 137), ('End', None)]:
            cdp.send('Input.dispatchTouchEvent', dict(type='touch' + kind,
                     touchPoints=[] if x is None else [dict(x=x, y=y)]))
        p.wait_for_timeout(65)
    assert p.evaluate('events.ticks') == 20
    assert p.evaluate('events.songs') == []
    p.wait_for_function('events.songs.length > 0')
    p.wait_for_timeout(850)
    events = p.evaluate('events')
    assert events['songs'] == [p.evaluate('sessionState().modeId')], events
    assert before == p.evaluate('scene()')
    print(before, events)
    # Native keyboard selection takes the same delayed path as a swipe.
    select = p.get_by_label('Choose a song by name')
    select.focus()
    select.select_option('study')
    p.wait_for_function("sessionState().modeId === 'study'", timeout=15000)
    assert p.evaluate('events.songs.length') == 2
    assert before == p.evaluate('scene()')
    p.touchscreen.tap(170, 204)
    track.wait_for(state='hidden')
    browser.close()
