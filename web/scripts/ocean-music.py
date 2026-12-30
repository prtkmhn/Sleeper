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
      const session = await import(active('/src/state/session.ts'))
      window.sessionState = session.getSession
      window.selectSong = session.selectMode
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
    # One that is not playing now, so that there is something to start.
    other = 'focus' if p.evaluate('sessionState().modeId') == 'study' else 'study'
    select.select_option(other)
    p.wait_for_function('id => sessionState().modeId === id', arg=other, timeout=15000)
    assert p.evaluate('events.songs.length') == 2
    assert before == p.evaluate('scene()')
    # The central title and an upward pull both open the same library.
    # A vertical swipe must never turn the song wheel.
    def swipe_y(start, end):
        for kind, yy in [('Start', start), ('Move', (start+end)/2), ('Move', end), ('End', None)]:
            cdp.send('Input.dispatchTouchEvent', dict(type='touch' + kind,
                     touchPoints=[] if yy is None else [dict(x=188, y=yy)]))
    library = p.locator('.music-library')
    p.touchscreen.tap(188, y)
    library.wait_for()
    # However many songs there are, the list holds every one the filter says it holds.
    total = int(p.get_by_role('button', name='All, ').get_attribute('aria-label').split()[1])
    assert total > 103 and library.locator('li').count() == total, (total, library.locator('li').count())
    library.locator('li').first.scroll_into_view_if_needed()
    p.keyboard.press('Escape')
    track.wait_for()
    swipe_y(y, y-100)
    library.wait_for()
    assert p.evaluate('events.ticks') == 21, p.evaluate('events')
    library.evaluate('(list) => {list.scrollTop = 0}')
    p.wait_for_timeout(300)
    swipe_y(175, 280)
    track.wait_for()
    assert p.evaluate('events.songs.length') == 2

    # A deliberate choice followed by an immediate water tap still plays.
    p.touchscreen.tap(188, y)
    library.wait_for()
    row = library.get_by_role('button', name='Parrotfish Morning', exact=True)
    row.tap()
    track.wait_for()
    p.touchscreen.tap(170, 204)
    track.wait_for(state='hidden')
    p.wait_for_function('events.songs.length === 3', timeout=15000)
    assert before == p.evaluate('scene()')

    # A later explicit song wins, including while a dismissed wheel settles.
    p.evaluate("lullPage('music')")
    track.wait_for()
    p.wait_for_timeout(360)
    p.touchscreen.tap(344, y)
    p.touchscreen.tap(170, 204)
    # Send the new choice during the pending half second. On a slow
    # renderer, waiting for the closing animation first would miss it.
    p.evaluate("selectSong('lullaby')")
    track.wait_for(state='hidden')
    p.wait_for_function("sessionState().modeId === 'lullaby'")
    p.wait_for_timeout(1250)
    assert p.evaluate('events.songs.length') == 4
    assert p.evaluate("sessionState().modeId === 'lullaby'")
    assert before == p.evaluate('scene()')
    print(total, 'library songs, axis lock, delayed dismissal, superseded choice passed')
    browser.close()
