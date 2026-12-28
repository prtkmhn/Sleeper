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
    p.evaluate("lullPage('sound')")
    group = p.get_by_role('group',name='Balance',exact=True)
    group.wait_for()
    p.wait_for_timeout(500)
    p.set_default_timeout(10000)
    names = ['Music','Animals','Nature','Noise']
    for w,h in [(375,667),(390,844),(320,568),(667,375),(844,390)]:
        p.set_viewport_size(dict(width=w,height=h))
        p.wait_for_timeout(350)
        assert group.locator('input').evaluate_all("els=>els.map(e=>e.getAttribute('aria-label'))") == names
        p.screenshot(path=f'/tmp/sound-{w}.png')
        for i,name in enumerate(names):
            slider = group.get_by_role('slider',name=name,exact=True)
            before = group.locator('input').evaluate_all("els=>els.map(e=>Number(e.value))")
            target = .68 if before[i] < 50 else .32
            box = slider.bounding_box()
            slider.tap(position=dict(x=box['width']*target,y=22))
            after = group.locator('input').evaluate_all("els=>els.map(e=>Number(e.value))")
            assert abs(after[i]-100*target)<6 and before[i]!=after[i],(w,name,before,after)
            assert all(before[k]==after[k] for k in range(4) if k!=i)
            number = group.get_by_role('button',name='Fine-tune '+name)
            number.tap()
            group.get_by_role('button',name='Raise '+name+' by one percent').tap()
            assert int(slider.input_value())==after[i]+1
            group.get_by_role('button',name='Lower '+name+' by one percent').tap()
            assert int(slider.input_value())==after[i]
            number.tap()
            slider.press('ArrowRight')
            assert int(slider.input_value())==after[i]+1
            persisted = p.evaluate('store.get().oceanMix.mix') if i!=3 else None
            value = persisted[['recording','animals','ambience'][i]] / 2 if i!=3 else p.evaluate('store.get().hush')
            assert abs(value*100-after[i]-1)<.01
        p.get_by_role('button',name='Restore original mix').tap()
        assert p.evaluate('store.get().hush') == 0
        print(w,h,'touch, 1% adjustment, keyboard, stored levels, reset passed',flush=True)
    p.set_viewport_size(dict(width=375,height=667))
    p.get_by_role('button',name='Mix by animal').tap()
    p.locator('.sound-cast').wait_for()
    p.locator('.ocean-back').tap()
    group.wait_for()
    p.get_by_role('button',name='Every slider').tap()
    piano = p.get_by_role('slider',name='Piano',exact=True)
    piano.press('ArrowLeft')
    assert piano.input_value()=='49'
    p.locator('button.mix-name').filter(has_text='Piano').tap()
    p.get_by_role('button',name='Turn Piano off').tap()
    assert piano.input_value()=='0'
    p.get_by_role('button',name='Bring Piano back').tap()
    assert piano.input_value()=='49'
    assert not errors,errors
    print('animal view, fine controls, mute and exact return passed')
    browser.close()
