"""Run the first minute against Vite with Chromium and Python Playwright.

Stop the expensive scene after the models load. Keep browser timers, page
transitions, keyboard handling and the real touch that begins a visit.
"""
import shutil
import sys
from playwright.sync_api import sync_playwright


def check(page, origin):
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.set_default_timeout(120000)
    page.goto(origin + '/?ocean&mode=lullaby&lv=3')
    page.wait_for_function('window.lullWorld?.ride?.there')
    page.evaluate("""() => {
        lullWorld.stop();
        lullWorld.ride.later(4,true);
    }""")
    page.wait_for_function("() => {const r=lullWorld.ride; r.later(.05,true); return r.settled}", polling=150)
    page.evaluate('lullWorld.ride.later(6)')
    page.screenshot()
    page.evaluate("""() => {
      window.hints = [];
      const start = performance.now();
      const read = () => {
        const hint = document.querySelector('.ocean-finger')?.dataset.how;
        if (hint && hints.at(-1)?.[1] !== hint) hints.push([performance.now()-start, hint]);
      };
      new MutationObserver(read).observe(document.querySelector('.ride.ocean'), {childList:true,subtree:true});
    }""")
    page.touchscreen.tap(160, 332)
    page.wait_for_function("hints.length === 3", timeout=60000)
    hints = page.evaluate('hints')
    assert [key for _, key in hints] == ['ocean-swim', 'ocean-pull', 'ocean-flow'], hints
    assert hints[-1][0] < 60000
    page.locator('.ocean-finger').wait_for(state='detached', timeout=9000)
    assert not page.locator('.ocean-line').inner_text().strip()
    tide = page.get_by_role('slider', name='Calm to Full')
    tide.press('End')
    assert tide.get_attribute('aria-valuetext') == 'Full'
    tide.press('Home')
    assert tide.get_attribute('aria-valuetext') == 'Calm'

    page.evaluate("lullPage('sound')")
    page.wait_for_selector('dialog[data-page=sound] .ocean-back:focus')
    # The second activation arrives during the first transition.
    page.evaluate("""() => {
        const controls = document.querySelectorAll('dialog .ocean-five-nav button');
        controls[3].click();
        setTimeout(() => controls[4].click(), 60);
    }""")
    page.wait_for_selector('dialog[open][data-page=calm]:not([data-going])', timeout=4000)
    page.keyboard.press('Escape')
    page.wait_for_selector('dialog[open][data-page=sound]:not([data-going])', timeout=4000)
    page.keyboard.press('Escape')
    page.wait_for_selector('.lamp:focus', timeout=4000)
    assert not errors, errors
    print('Hints in milliseconds', hints, 'Keyboard and interrupted page changes passed')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'),
                                     args=['--enable-unsafe-swiftshader'])
        check(browser.new_page(viewport=dict(width=375, height=667), has_touch=True, is_mobile=True),
              sys.argv[1].rstrip('/') if len(sys.argv) > 1 else 'http://localhost:5173')
        browser.close()
