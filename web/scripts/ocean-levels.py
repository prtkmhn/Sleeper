"""Exercise every ocean mixer fader in an isolated Chromium session."""
import shutil
import sys
from playwright.sync_api import sync_playwright

url = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:5173'
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'),
                                 args=['--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport=dict(width=390, height=844), is_mobile=True, has_touch=True)
    page.add_init_script('performance.setResourceTimingBufferSize(3000)')
    page.goto(url + '/?ocean&lv=3&mode=lullaby')
    page.wait_for_function('!!window.lullWorld && !!window.lullPage', timeout=120000)
    page.touchscreen.tap(178, 328)
    page.evaluate('lullWorld.stop()')
    page.wait_for_timeout(500)
    page.evaluate('lullPage("sound")')
    page.wait_for_selector('.sound-pair')
    page.evaluate("""async () => {
        // Use the running page's exact module URLs, including Vite revision.
        const active = path => performance.getEntriesByType('resource').find(r => r.name.includes(path)).name
        window.session = await import(active('/src/state/session.ts'))
        window.store = (await import(active('/src/state/store.ts'))).settings
        window.mixer = await import(active('/src/ui/ocean/sound/level.ts'))
    }""")
    count = page.evaluate("""() => {
        const ids = ['player-bass','player-pad','player-bells','player-arp','noise',
                     ...Object.keys(store.get().oceanMix.trims)]
        const levels = () => Object.fromEntries(ids.map(k => [k, mixer.levelOf(k)]))
        for (const [i, id] of ids.entries()) {
            const before = levels(), target = .34 + i * .02
            mixer.setLevel(id, target)
            const after = levels()
            for (const k of ids) {
                if (Math.abs(after[k] - (k === id ? target : before[k])) > .001)
                    throw Error(id + ' moved ' + k + ' to ' + after[k])
            }
        }
        const saved = JSON.stringify(store.get().oceanMix)
        session.selectMode("study")
        if (JSON.stringify(store.get().oceanMix) !== saved) throw Error("mix moved")
        return ids.length
    }""")
    assert count == 20
    page.wait_for_function("""JSON.stringify(JSON.parse(localStorage.getItem("lull.settings")).oceanMix)
                               === JSON.stringify(store.get().oceanMix)""")
    assert page.evaluate('[lullWorld.ride.at, session.getSession().modeId]') == ['lullaby', 'study']
    print(count, 'independent levels saved, still in Lullaby playing Study')
    browser.close()
