"""Run the first minute against Vite with Chromium and Python Playwright.

Stop the expensive scene after the models load. Keep browser timers, page
transitions, keyboard handling and the real touch that begins a visit.
"""
import shutil
import sys
from playwright.sync_api import sync_playwright


def check(page, origin):
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.set_default_timeout(120000)
    page.goto(origin + '/?ocean&mode=lullaby&lv=3')
    page.wait_for_function('window.lullWorld?.ride?.there')
    page.evaluate("""() => {
        lullWorld.stop();
        lullWorld.ride.later(4,true);
    }""")
    page.wait_for_function("() => {const r=lullWorld.ride; r.later(.05,true); return r.settled}", polling=150)
    page.evaluate('lullWorld.ride.later(6)')
    page.screenshot()
    page.evaluate("""() => {
      window.hints = [];
      const start = performance.now();
      const read = () => {
        const hint = document.querySelector('.ocean-finger')?.dataset.how;
        if (hint && hints.at(-1)?.[1] !== hint) hints.push([performance.now()-start, hint]);
      };
      new MutationObserver(read).observe(document.querySelector('.ride.ocean'), {childList:true,subtree:true});
    }""")
    page.touchscreen.tap(160, 332)
    cdp = page.context.new_cdp_session(page)

    def drag(x, y, to_x, to_y):
        for kind, f in [('Start', 0), ('Move', .25), ('Move', .6), ('Move', 1), ('End', None)]:
            cdp.send('Input.dispatchTouchEvent', dict(type='touch' + kind,
                     touchPoints=[] if f is None else [dict(x=x + (to_x - x) * f, y=y + (to_y - y) * f)]))

    keys = lambda: [key for _, key in page.evaluate('hints')]
    hand = page.locator('.ocean-finger')
    hand.wait_for(state='attached')
    # It waits for you: after a long while it is still the first move, never the next.
    page.wait_for_timeout(32000)
    assert keys() == ['ocean-swim'], keys()
    drag(90, 420, 260, 400)
    page.wait_for_function("hints.length === 2", timeout=60000)
    assert keys() == ['ocean-swim', 'ocean-pull'], keys()
    # A companion on the glass, slid upwards.
    page.wait_for_function("""() => { const r = lullWorld.ride; r.later(.05, true)
        window.animal = (r.labels ?? []).filter(t => t.on && t.who !== undefined).map(t => r.where(t.who))
          .find(p => p && Math.abs(p[0]) < .7 && p[1] > -.2 && p[1] < .4)
        return !!window.animal }""", polling=200, timeout=60000)
    x, y = page.evaluate('[(1 + animal[0]) * innerWidth / 2, (1 - animal[1]) * innerHeight / 2]')
    drag(x, y, x, y - 120)
    page.wait_for_function("hints.length === 3", timeout=60000)
    assert keys() == ['ocean-swim', 'ocean-pull', 'ocean-flow'], keys()
    tide = page.get_by_role('slider', name='Calm to Full')
    tide.press('End')
    assert tide.get_attribute('aria-valuetext') == 'Full'
    # Done once: it is gone, and nothing takes its place.
    hand.wait_for(state='detached', timeout=9000)
    page.wait_for_timeout(8000)
    assert not hand.count() and keys() == ['ocean-swim', 'ocean-pull', 'ocean-flow'], keys()
    tide.press('Home')
    assert tide.get_attribute('aria-valuetext') == 'Calm'
    tide.evaluate('el => el.blur()')

    page.evaluate("lullPage('sound')")
    page.wait_for_selector('dialog[data-page=sound] .ocean-back:focus')
    # The second activation arrives during the first transition.
    page.evaluate("""() => {
        const controls = document.querySelectorAll('dialog .ocean-five-nav button');
        controls[3].click();
        setTimeout(() => controls[4].click(), 60);
    }""")
    page.wait_for_selector('dialog[open][data-page=calm]:not([data-going])', timeout=4000)
    page.keyboard.press('Escape')
    page.wait_for_selector('dialog[open][data-page=sound]:not([data-going])', timeout=4000)
    page.keyboard.press('Escape')
    page.wait_for_selector('.lamp:focus', timeout=4000)
    assert not errors, errors
    print('Three moves, each until done once. Keyboard and interrupted page changes passed')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'),
                                     args=['--enable-unsafe-swiftshader'])
        check(browser.new_page(viewport=dict(width=375, height=667), has_touch=True, is_mobile=True),
              sys.argv[1].rstrip('/') if len(sys.argv) > 1 else 'http://localhost:5173')
        browser.close()
