"""Exercise Lull's actual night page on the local dev server with Chromium."""
import shutil
import sys
from playwright.sync_api import sync_playwright


def check(page, origin):
    page.set_default_timeout(90000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script("""(() => {
      window.draws = 0;
      const gl = WebGL2RenderingContext.prototype;
      for (const k of ['drawElements','drawArrays','drawArraysInstanced','drawElementsInstanced']) {
        const f = gl[k];
        gl[k] = function(...args) { draws++; return Reflect.apply(f,this,args); };
      }
    })()""")
    page.goto(origin + '/?ocean&debug&measure&mode=lullaby&lv=3')
    page.wait_for_function("window.lullWorld?.ride?.there")
    page.touchscreen.tap(145, 310)
    page.wait_for_function("__lull.state === 'running' && document.querySelector('#ocean-meter')?.dataset.frames")
    page.evaluate("lullPage('night')")
    page.wait_for_function("document.documentElement.hasAttribute('data-still')")
    assert page.locator('#ocean-meter').is_hidden()
    before = page.evaluate('[draws,__lull.ctx.currentTime]')
    page.wait_for_timeout(5000)
    after = page.evaluate('[draws,__lull.ctx.currentTime]')
    print('Dark draws', after[0]-before[0], 'audio clock advance', round(after[1]-before[1], 2), flush=True)
    assert after[0] == before[0] and after[1] - before[1] > 3
    page.touchscreen.tap(153, 298)
    page.wait_for_function('n => draws > n', arg=after[0])
    page.wait_for_function("!document.documentElement.hasAttribute('data-still')")
    assert page.locator('#ocean-meter').is_visible()
    print('Woke on contact', flush=True)
    assert not errors, errors


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--enable-unsafe-swiftshader'])
        phone = browser.new_page(viewport={'width': 320, 'height': 568}, is_mobile=True, has_touch=True)
        check(phone, sys.argv[1].rstrip('/') if len(sys.argv) > 1 else 'http://localhost:5173')
        browser.close()
