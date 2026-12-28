"""Check actual mixer controls and audio commands in the running Vite app."""
import shutil
import sys
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--enable-unsafe-swiftshader'])
    p = browser.new_page(viewport=dict(width=375,height=667), has_touch=True, is_mobile=True)
    p.set_default_timeout(90000)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.add_init_script('performance.setResourceTimingBufferSize(4000)')
    p.goto(sys.argv[1].rstrip('/')+'/?ocean&mode=lullaby&lv=3')
    p.wait_for_function('!!window.lullWorld?.ride?.there')
    p.evaluate('lullWorld.stop()')
    p.touchscreen.tap(171,323)
    p.evaluate("""async () => {
        const load = path => import(performance.getEntriesByType('resource').find(r=>r.name.includes(path)).name)
        window.session = await load('/src/state/session.ts')
        window.store = (await load('/src/state/store.ts')).settings
        const player = (await load('/src/audio/player.ts')).player
        const apply = player.setTrims.bind(player)
        player.setTrims = (trims, mix) => {
            window.lastTrims = {...trims}
            window.lastMix = {...mix}
            return apply(trims, mix)
        }
    }""")
    p.wait_for_function("session.getSession().playing")
    for song in ['lullaby','ai-1mebrp6']:
        p.evaluate('song => session.selectMode(song)', song)
        p.wait_for_function("song => session.soundingModeId()===song", arg=song)
        p.evaluate("lullPage('mix')")
        rows = p.locator('section[aria-label="Who plays"] > ul > li')
        rows.first.wait_for()
        assert rows.count() == 4
        for i,(part,label) in enumerate(zip(['bass','pad','bells','arp'],['Strings','Clarinet','Piano','Flute'])):
            row = rows.nth(i)
            assert row.locator('.mix-name').first.inner_text().startswith(label)
            assert row.locator('.mix-name small').first.inner_text()
            row.locator('button.mix-name').first.tap()
            solo = row.get_by_role('button',name='Hear '+label+' alone')
            saved = p.evaluate('JSON.stringify(store.get().oceanMix)')
            solo.tap()
            p.wait_for_function("part => lastTrims?.[part]===1 && ['bass','pad','bells','arp'].every(k=> k===part || lastTrims[k]===0)",arg=part)
            if song == 'lullaby':
                assert p.evaluate('lastMix.recording') == 0
            else:
                assert p.evaluate('lastTrims.monitorPlayer') == i
            solo.tap()
            p.wait_for_function("!('monitorPlayer' in lastTrims) && lastMix.recording>0")
            assert saved == p.evaluate('JSON.stringify(store.get().oceanMix)')
            row.get_by_role('button',name='Turn '+label+' off').tap()
            p.wait_for_function("part => lastTrims[part]===0",arg=part)
            row.get_by_role('button',name='Bring '+label+' back').tap()
            p.wait_for_function("part => lastTrims[part]>0",arg=part)
        print(song,'all four rows, solo commands, mute and return passed',flush=True)
        p.evaluate('lullPage(null)')
        p.wait_for_timeout(500)
    assert not errors, errors
    browser.close()
