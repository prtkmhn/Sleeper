"""Check the preview separately from the personal swim. Optional WebGL portraits."""
import sys
import shutil
from playwright.sync_api import sync_playwright

origin = sys.argv[1].rstrip('/')
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--enable-unsafe-swiftshader'])
    page = b.new_page(viewport={'width': 375,'height':667},is_mobile=True,has_touch=True)
    page.set_default_timeout(150000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(origin+'/?studio')
    page.wait_for_selector('.studio h1')
    assert page.locator('.studio-places button').count() == 18
    assert page.locator('#score option').count() == 85
    assert page.locator('a[href*="inspect="]').count() == 4
    page.screenshot(path='/tmp/lull-studio.png')
    for w,h in [(320,568),(375,667),(390,844),(844,390)]:
        page.set_viewport_size(dict(width=w,height=h))
        assert page.evaluate('document.querySelector(".studio").scrollWidth<=innerWidth')
    page.get_by_role('button', name='Sky',exact=True).tap()
    assert page.locator('.studio-places button').count() == 4
    page.get_by_role('button', name='All',exact=True).tap()
    page.get_by_role('button', name='Ice Cave',exact=True).tap()
    assert page.locator('h1').inner_text() == 'Ice Cave'
    print('18 worlds, 85 scores, filters, 4 widths passed', flush=True)
    if '--models' in sys.argv:
        for sea,slot in [('lullaby',2),('focus',2),('ocean',1)]:
            page.set_viewport_size(dict(width=390,height=844))
            page.goto(f'{origin}/?ocean&mode={sea}&inspect={slot}&lv=3')
            page.get_by_text('Drag to rotate').wait_for()
            page.locator('canvas').screenshot(path=f'/tmp/{sea}-model.png')
            page.get_by_role('button',name='Face').tap()
            page.wait_for_timeout(500)
            page.locator('canvas').screenshot(path=f'/tmp/{sea}-face.png')
            print(sea, 'rendered', flush=True)
    assert not errors, errors
    b.close()
