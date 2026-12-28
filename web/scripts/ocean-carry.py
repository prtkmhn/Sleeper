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
    p.evaluate("""async () => {
        const load = path => import(performance.getEntriesByType('resource').find(r=>r.name.includes(path)).name)
        const ticks = (await load('/src/world/pace.ts')).everyFrame
        const ride = lullWorld.ride
        window.advance = (dt,draw=false) => {ride.later(dt,!draw);for(const tick of ticks)tick(performance.now());return ride.at}
        window.pick = () => ride.labels.find(a => a.id.startsWith("player-") && Math.abs(a.x)<.87 && Math.abs(a.y)<.5 && ride.pick(a.x,a.y).who===a.who)
    }""")
    for _ in range(50):
        p.evaluate('advance(.4)')
        target = p.evaluate('pick()')
        if target: break
    assert target,'no pickable player'
    print('target',target,flush=True)
    p.evaluate('advance(.001,true)')
    key = target['id'][7:]
    x,y = round((1+target['x'])*187.5), round((1-target['y'])*333.5)
    c = p.context.new_cdp_session(p)
    def touch(kind,dy=0):
        c.send('Input.dispatchTouchEvent',dict(type='touch'+kind,touchPoints=[] if kind in ('End','Cancel') else [dict(x=x,y=y+dy)]))
    touch('Start')
    for dy in range(5,46,5): touch('Move',-dy)
    touch('End')
    p.wait_for_timeout(400)
    snapshot = p.evaluate("store.get().oceanMix")
    print('trims',snapshot['trims'],flush=True)
    parts = ['bass','pad','bells','arp']
    level = snapshot['trims'][key]
    assert level > 1 and all(snapshot['trims'].get(k,1)==1 for k in parts if k!=key)
    touch('Start')
    p.wait_for_timeout(1150)
    assert p.evaluate('lastMix.recording') == 0
    touch('Cancel')
    p.wait_for_timeout(350)
    assert p.evaluate('lastMix.recording') > 0
    assert p.evaluate("store.get().oceanMix") == snapshot
    p.evaluate('lullPage("mix")')
    slider = p.get_by_role('slider', name=target['name'], exact=True)
    assert int(slider.input_value())==round(level*50)
    p.get_by_role('button',name='Keep it',exact=True).tap()
    p.evaluate("session.selectMode('ai-1mebrp6')")
    p.wait_for_function("session.soundingModeId()==='ai-1mebrp6'")
    p.evaluate("lullPage('ready')")
    p.wait_for_timeout(600)
    saved = p.get_by_role('button', name='My mix', exact=True)
    assert saved.count() == 1
    p.get_by_role('button',name='Start over',exact=True).tap()
    assert p.evaluate('store.get().oceanMix.trims').get(key,1) == 1
    saved.tap()
    assert p.evaluate('store.get().oceanMix') == snapshot
    p.evaluate('lullPage(null)')
    p.wait_for_timeout(500)
    p.evaluate("lullWorld.ride.visit('ice')")
    p.wait_for_function("advance(.2)==='ice'",polling=100)
    assert p.evaluate("advance(3)") == 'ice'
    assert p.evaluate('store.get().oceanMix') == snapshot
    p.wait_for_timeout(400)
    p.reload()
    p.wait_for_function('!!window.lullWorld?.ride?.there')
    p.evaluate('lullWorld.stop()')
    assert p.evaluate('lullWorld.ride.at') == 'ice'
    p.evaluate("lullPage('mix')")
    assert int(slider.input_value()) == round(level*50)
    assert p.evaluate("JSON.parse(localStorage.getItem('lull.settings')).oceanMix") == snapshot
    assert not errors, errors
    print('Drag, solo cancellation, fine controls, cross-song restore, Ice Cave and reload passed')
    browser.close()
