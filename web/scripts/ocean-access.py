"""Layout and accessibility checks for the ocean in mobile Chromium.

Run next to ocean-touch.py against Vite. This covers each page including
its scrolled-out controls. Real VoiceOver gestures require a device.
"""
import shutil
import sys
from playwright.sync_api import sync_playwright

ORIGIN = sys.argv[1].rstrip('/') if len(sys.argv) > 1 else 'http://localhost:5173'
# width, height, root font in CSS px, unsafe top/right/bottom/left
SIZES = [
    (320, 568, 16, (0, 0, 0, 0)),
    (375, 667, 16, (0, 0, 0, 0)),
    (390, 844, 21, (47, 0, 34, 0)),
    (667, 375, 16, (0, 0, 0, 0)),
    (844, 390, 18, (0, 47, 21, 47)),
]

INSPECT = """(dialog, edges) => {
  const [top, right, bottom, left] = edges;
  const selector = 'button,[role=button],input,select,textarea,a[href],[role=slider],[role=tab],[role=switch]';
  const controls = [...dialog.querySelectorAll(selector)].filter(el =>
    el.checkVisibility({opacityProperty:true, visibilityProperty:true}) && !el.closest('[aria-hidden=true]'));
  const failures = [];
  const tag = e => (e.getAttribute('aria-label') || e.textContent || e.className).trim().slice(0,35);
  const rects = controls.map(el => el.getBoundingClientRect());
  const seen = [];
  const clips = e => {
    for (let a=e.parentElement; a && a!==dialog; a=a.parentElement) {
      if (/auto|scroll/.test(getComputedStyle(a).overflowY)) return a;
    }
    return null;
  };
  for (const [i,el] of controls.entries()) {
    const r = rects[i], label = tag(el);
    if (r.width < 43.95 || r.height < 43.95)
      failures.push([label,'small',r.width,r.height]);
    if (r.left < left-.6 || r.right > innerWidth-right+.6)
      failures.push([label,'horizontal',r.left,r.right]);
    if (el.closest('.ocean-foot') && r.bottom > innerHeight-bottom+.6)
      failures.push([label,'footer',r.bottom]);
    if (el.matches('.ocean-back,.ocean-gear') && r.top < top-.6)
      failures.push([label,'header',r.top]);
    // The name picker is visually hidden until it receives keyboard focus.
    if (getComputedStyle(el).clipPath !== 'none') continue;
    const viewport = clips(el)?.getBoundingClientRect();
    if (r.y < (viewport?.y ?? 0) || r.bottom > (viewport?.bottom ?? innerHeight)) continue;
    for (const j of seen) {
      const b=rects[j], other=controls[j];
      const dx=Math.min(b.right,r.right)-Math.max(b.left,r.left);
      const dy=Math.min(b.bottom,r.bottom)-Math.max(b.top,r.top);
      if (dx>1 && dy>1 && !el.contains(other) && !other.contains(el))
        failures.push([tag(other),label,'overlap',Math.round(dx),Math.round(dy)]);
    }
    seen.push(i);
  }
  return {count:controls.length,failures};
}"""


def check_map(page):
    page.evaluate("""async () => {
      const url = performance.getEntriesByType('resource').find(e => e.name.includes('/src/world/pace.ts')).name;
      const {everyFrame} = await import(url);
      window.refreshMap = () => everyFrame.forEach(draw => draw(performance.now()));
      lullWorld.ride.later(5,true);
      lullWorld.reach(1,true);
      lullWorld.ride.later(3);
      refreshMap();
    }""")
    page.wait_for_timeout(800)
    for w, h in [(320, 568), (667, 375), (844, 390), (390, 844)]:
        page.set_viewport_size(dict(width=w, height=h))
        page.wait_for_timeout(650)
        page.evaluate('lullWorld.ride.later(.05); refreshMap()')
        page.wait_for_timeout(520)
        page.evaluate('refreshMap()')
        count, errors = page.evaluate("""() => {
          const buttons = [...document.querySelectorAll('.sea-names button')];
          const rects = buttons.map(b => b.getBoundingClientRect()), issues = [];
          for (const [i,r] of rects.entries()) {
            const name = buttons[i].innerText;
            if (r.width<43.95 || r.height<43.95 || r.left<0 || r.top<0 || r.right>innerWidth || r.bottom>innerHeight)
              issues.push([name, 'outside']);
            const hit = document.elementFromPoint(r.x+r.width/2, r.y+r.height/2);
            if (!buttons[i].contains(hit)) issues.push([name, 'covered']);
            for (const [j,t] of rects.slice(0,i).entries()) {
              if (Math.min(t.right,r.right)-Math.max(t.left,r.left)>1 &&
                  Math.min(t.bottom,r.bottom)-Math.max(t.top,r.top)>1)
                issues.push([name, buttons[j].innerText, 'overlap']);
            }
          }
          return [buttons.length, issues];
        }""")
        assert count == 18 and not errors, (w, count, errors)
    print('18 map targets in four layouts passed', flush=True)
    page.evaluate('lullWorld.reach(0,true); lullWorld.ride.later(2); refreshMap(); lullPage("music")')
    for w, h in [(667, 375), (375, 667), (320, 568)]:
        page.set_viewport_size(dict(width=w, height=h))
        page.wait_for_timeout(770)
        count, errors = page.evaluate("""async () => {
          const {titleSize} = await import('/src/ui/ocean/music/wheel.ts');
          const span = document.querySelector('.music-track [data-by="0"] span');
          const names = [...document.querySelector('.music-by-name').options].map(x=>x.text);
          const errors = [], old = span.textContent, size = span.style.fontSize;
          for (const name of names) {
            span.style.fontSize = titleSize(name, false);
            span.textContent = name;
            if (span.scrollHeight > span.parentElement.clientHeight+1 ||
                span.scrollWidth > span.parentElement.clientWidth+1) errors.push(name);
          }
          span.textContent = old;
          span.style.fontSize = size;
          return [names.length, errors];
        }""")
        assert count >= 103 and not errors, (w, count, errors)
    print(count, 'song titles in three layouts passed', flush=True)


def check(page):
    page.set_default_timeout(120000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.add_init_script('performance.setResourceTimingBufferSize(2400)')
    page.goto(ORIGIN + '/?ocean&mode=focus&lv=3')
    page.wait_for_function('window.lullWorld?.ride?.there && !!window.lullPage')
    page.touchscreen.tap(160, 330)
    page.evaluate('lullWorld.stop()')
    check_map(page)
    ids = page.evaluate("async () => Object.keys((await import('/src/ui/ocean/pages.ts')).OCEAN_PAGES)")
    cdp = page.context.new_cdp_session(page)
    cdp.send('Accessibility.enable')
    for w, h, root, edges in SIZES:
        page.set_viewport_size(dict(width=w, height=h))
        page.evaluate("px => document.documentElement.style.fontSize = px + 'px'", root)
        cdp.send('Emulation.setSafeAreaInsetsOverride', {
            'insets': dict(zip(('top', 'right', 'bottom', 'left'), edges))
        })
        total = 0
        for name in ids:
            page.evaluate('id => lullPage(id)', name)
            dialog = page.locator(f'dialog[open][data-page="{name}"]:not([data-going])')
            dialog.wait_for()
            page.evaluate('document.fonts.ready.then(() => true)')
            page.wait_for_timeout(155)
            report = dialog.evaluate(INSPECT, edges)
            total += report['count']
            assert report['count'] > 0, name
            for issue in report['failures']:
                errors.append((w, name, issue))
                print(errors[-1], flush=True)
            if w == 375:
                nodes = cdp.send('Accessibility.getFullAXTree')['nodes']
                roles = {'dialog', 'button', 'slider', 'combobox', 'textbox', 'switch', 'link'}
                for n in nodes:
                    role = n.get('role', {}).get('value')
                    if role in roles and not n['ignored'] and not n.get('name', {}).get('value'):
                        errors.append((name, 'unnamed', role))
        print(w, h, len(ids), 'pages,', total, 'controls', flush=True)
    assert not errors, (len(errors), errors[:12])


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'),
                                     args=['--enable-unsafe-swiftshader'])
        check(browser.new_page(viewport=dict(width=375, height=667), is_mobile=True,
                               has_touch=True, reduced_motion='reduce'))
        browser.close()
