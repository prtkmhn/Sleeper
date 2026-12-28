"""Exercise the destination menu in Vite. Advance simulation between real taps.
Usage: python scripts/ocean-destination.py http://localhost:5173
"""
import shutil
import sys
from playwright.sync_api import sync_playwright


def check(browser, width, height):
    page = browser.new_page(viewport=dict(width=width, height=height), has_touch=True, is_mobile=True)
    page.set_default_timeout(150000)
    page.add_init_script('performance.setResourceTimingBufferSize(5000)')
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))

    def ready():
        page.wait_for_function('!!window.lullWorld?.ride?.there')
        page.evaluate('lullWorld.stop()')
        page.evaluate("""async () => {
          const read = path => import(performance.getEntriesByType('resource').find(e => e.name.includes(path)).name);
          window.music = await read('/src/state/session.ts');
          const updates = (await read('/src/world/pace.ts')).everyFrame;
          const ride = lullWorld.ride;
          window.advance = dt => {
            ride.later(dt, true);
            for (const tick of updates) tick(performance.now());
            return [ride.at, music.getSession().modeId];
          };
        }""")

    page.goto(sys.argv[1].rstrip('/') + '/?ocean&mode=focus&lv=3')
    ready()
    assert page.evaluate('advance(1)') == ['focus', 'focus']
    page.touchscreen.tap(width // 2, height // 2)
    page.wait_for_function('music.getSession().playing')
    page.evaluate("music.selectMode('rain')")
    page.wait_for_function("music.getSession().modeId==='rain'")
    for destination, title in [('study', 'Study'), ('ice', 'Ice Cave')]:
        page.keyboard.press('m')
        page.locator('.ocean-world').tap()
        page.evaluate('advance(2)')
        page.wait_for_selector('.sea-names')
        page.evaluate('advance(.1)')
        page.wait_for_timeout(350)
        labels = page.locator('.sea-names button')
        assert labels.count() == 18
        assert labels.evaluate_all("""buttons => buttons.every(b => {
          const r = b.getBoundingClientRect();
          return r.height >= 44 && r.width >= 44 && b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        })""")
        page.get_by_role('button', name=title, exact=True).tap()
        page.wait_for_function("id => advance(.2)[0]===id", arg=destination, polling=120)
        assert page.evaluate('advance(3)') == [destination, destination]
    page.evaluate("music.selectMode('lullaby')")
    page.wait_for_function("music.getSession().modeId==='lullaby'")
    assert page.evaluate('advance(2)') == ['ice', 'lullaby']
    page.reload()
    ready()
    assert page.evaluate('advance(1)') == ['ice', 'lullaby']
    assert not errors, errors
    print(width, height, 'Focus → Rain → Study → Ice Cave → Lullaby → reload passed', flush=True)
    page.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--enable-unsafe-swiftshader'])
    for size in [(375, 667), (390, 844)]:
        check(browser, *size)
    browser.close()
