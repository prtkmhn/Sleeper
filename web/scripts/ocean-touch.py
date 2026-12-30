"""Run against npm run dev with Python Playwright and Chromium.
Example: python scripts/ocean-touch.py http://localhost:3000
"""
import shutil
import sys
from playwright.sync_api import sync_playwright

url = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:5173'
errors = []


def check(browser, width, height):
    page = browser.new_page(viewport=dict(width=width, height=height),
                            has_touch=True, is_mobile=True, reduced_motion='reduce')
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(url + '/?ocean&lv=3&mode=lullaby')
    page.wait_for_function('!!window.lullWorld && !!window.lullPage', timeout=90000)
    page.touchscreen.tap(width / 2, height / 2)
    # Hold the background still for reproducible hit testing on software WebGL.
    page.evaluate('lullWorld.stop()')
    ids = page.evaluate("async () => Object.keys((await import('/src/ui/ocean/pages.ts')).OCEAN_PAGES)")
    dialog = page.locator('dialog.pages[data-ocean][open]')

    def wait(name):
        page.wait_for_selector(f'dialog.pages[data-ocean][open][data-page="{name}"]:not([data-going])')
        page.evaluate('document.fonts.ready.then(() => true)')
        page.wait_for_timeout(180)

    def show(name):
        page.evaluate('name => lullPage(name)', name)
        wait(name)

    show('music')
    back = dialog.get_by_role('button', name='Back', exact=True)
    if back.evaluate("b => getComputedStyle(b).outlineStyle !== 'none'"):
        errors.append('Back outlined after touch')
    page.keyboard.press('Tab')
    page.keyboard.press('Shift+Tab')
    if not back.evaluate("b => b.matches(':focus-visible') && getComputedStyle(b).outlineStyle !== 'none'"):
        errors.append('Back lost keyboard focus indicator')
    for label, name in [('All music', 'all'), ('More songs', 'worlds')]:
        dialog.get_by_role('button', name=label, exact=True).tap(timeout=5000)
        wait(name)
        if name == 'worlds':
            # Every group and every song of both catalogues, and Yours above them.
            groups, rows = page.evaluate("""async () => {
              const read = path => import(performance.getEntriesByType('resource').find(e => e.name.includes(path))?.name ?? path)
              const all = [...(await read('/src/core/guests.ts')).guestSongs(), ...(await read('/src/ui/ocean/music/more-songs.ts')).worldSongs()]
              return [all.length, all.reduce((n, w) => n + w.songs.length, 0)]
            }""")
            assert groups >= 11 and rows >= 104, (groups, rows)
            assert dialog.locator('section.song-world').count() == groups + 1
            assert dialog.locator('section.song-world:not([aria-label=Yours]) li.song-row').count() == rows
        back.tap()
        wait('music')

    # Observe native touch targeting, then stop activation (some buttons delete data).
    page.evaluate("""() => {
      for (const type of ['touchstart', 'pointerdown', 'click']) {
        window.addEventListener(type, e => {
          if (type === 'touchstart' && e.isTrusted) window.hit = e.target.closest('button')
          e.stopImmediatePropagation()
          if (type !== 'pointerdown') e.preventDefault()
        }, {capture:true, passive:false})
      }
    }""")
    count = 0
    for name in ids:
        show(name)
        buttons = dialog.locator('button')
        # Intersect each button with its scrollport, including clipped rows.
        targets = buttons.evaluate_all("""buttons => buttons.flatMap((b,i) => {
          if (!b.checkVisibility({opacityProperty:true, visibilityProperty:true})) return []
          let {left:l, right:r, top:t, bottom:d} = b.getBoundingClientRect()
          for (let a=b.parentElement; a; a=a.parentElement) {
            const rect=a.getBoundingClientRect(), css=getComputedStyle(a)
            if (css.overflowY !== 'visible') { t=Math.max(t,rect.top); d=Math.min(d,rect.bottom) }
            if (css.overflowX !== 'visible') { l=Math.max(l,rect.left); r=Math.min(r,rect.right) }
          }
          l=Math.max(0,l); t=Math.max(0,t); r=Math.min(innerWidth,r); d=Math.min(innerHeight,d)
          if (r-l<1 || d-t<1) return []
          return [[i,(l+r)/2,(t+d)/2,b.getAttribute('aria-label') || b.innerText.slice(0,30)]]
        })""")
        assert targets, name
        for i, x, y, label in targets:
            page.evaluate('window.hit = null')
            page.touchscreen.tap(x, y)
            result = buttons.nth(i).evaluate("""(b,[x,y]) => {
              const top=document.elementFromPoint(x,y)
              return b === window.hit && b.contains(top) ? null : top?.outerHTML.slice(0,95) || 'outside'
            }""", [x, y])
            if result:
                errors.append((width, name, label, round(x), round(y), result))
                print(errors[-1], flush=True)
            count += 1
    print(width, height, len(ids), 'pages,', count, 'touches', flush=True)
    page.context.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--enable-unsafe-swiftshader'])
    for size in [(390, 844), (375, 667)]:
        check(browser, *size)
    browser.close()
assert not errors, errors
