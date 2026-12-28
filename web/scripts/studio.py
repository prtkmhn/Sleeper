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
    page.on('console', lambda msg: print(msg.text[:150], flush=True) if msg.type=='error' else None)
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
    for i, (button, source) in enumerate([('Softened','shelter'),('Piano focus','ice-focus')]):
        audio = page.locator('audio').nth(i)
        audio.evaluate("el => el.play()")
        page.wait_for_function("i => document.querySelectorAll('audio')[i].currentTime > .3",arg=i)
        audio.evaluate('el => el.currentTime = 10')
        page.get_by_role('button', name=button, exact=True).tap()
        page.wait_for_function("""i => {
            const players = [...document.querySelectorAll('audio')];
            return players[i].currentTime > 10.1 && players.every((el,n)=>el.paused === (n!==i));
        }""",arg=i,timeout=12000)
        assert audio.evaluate('el => el.currentSrc').endswith(source+'.m4a')
    print('Comparison playback, position and exclusion passed', flush=True)
    if '--models' in sys.argv:
        for sea,slot in [('lullaby',2),('focus',2),('ocean',1)]:
            page.set_viewport_size(dict(width=390,height=844))
            page.goto(f'{origin}/?ocean&mode={sea}&inspect={slot}&lv=3')
            page.get_by_text('Drag to rotate').wait_for()
            page.locator('canvas').screenshot(path=f'/tmp/{sea}-model.png')
            assert page.locator('canvas').evaluate('(el)=>{const r=el.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===el}')
            page.get_by_role('button',name='Face').tap()
            page.wait_for_timeout(500)
            page.locator('canvas').screenshot(path=f'/tmp/{sea}-face.png')
            print(sea, 'rendered', flush=True)
    assert not errors, errors
    b.close()
