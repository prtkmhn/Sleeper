"""Run against a production build on localhost over HTTP with Playwright and Chromium."""
import shutil
import sys
from playwright.sync_api import sync_playwright


def check(browser, origin):
    context = browser.new_context(viewport={'width': 320, 'height': 568}, is_mobile=True, has_touch=True)
    # Open a same-origin, script-free document before registering the
    # worker. It can inspect storage after the player has been closed.
    storage = context.new_page()
    storage.goto(origin + '/beds/beds.json')
    page = context.new_page()
    cdp = context.new_cdp_session(page)
    cdp.send('Network.setCacheDisabled', {'cacheDisabled': True})
    page.set_default_timeout(90000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))

    def visit(place):
        page.goto(f'{origin}/?ocean&debug&lv=3&mode={place}', wait_until='domcontentloaded')
        page.wait_for_selector('.garden-touch', state='attached')
        page.touchscreen.tap(160, 280)
        page.wait_for_function("window.__lull?.state === 'running' && window.__lull.ready")
        page.wait_for_selector('.garden-gl.on', state='attached')
        page.wait_for_function("performance.getEntriesByName('carrier-ready').length")

    def playing():
        page.wait_for_function("window.__lull.beds.status.piece")
        status = page.evaluate("window.__lull.beds.status")
        print(status['song'], status['piece'], 'online' if page.evaluate('navigator.onLine') else 'offline', flush=True)
        assert status['song'] == 'lullaby'
        return status['piece']

    visit('lullaby')
    playing()
    page.evaluate('navigator.serviceWorker.ready.then(() => true)')
    page.wait_for_function("!!navigator.serviceWorker.controller")
    page.wait_for_function("async () => (await (await caches.open('lull-songs')).keys()).length > 0")
    context.set_offline(True)
    # Close the active downloader first. Its HTTP cache is disabled
    # so the test measures the worker's saved files in isolation.
    page.close()
    assert not storage.evaluate('navigator.onLine')
    # Simulate a disconnect halfway through a first visit, retaining just
    # one piece in this temporary, isolated browser profile.
    kept = storage.evaluate("""async () => {
      const c = await caches.open('lull-songs'), [first, ...rest] = await c.keys();
      await Promise.all(rest.map(k => c.delete(k)));
      return first.url;
    }""")
    storage.close()
    page = context.new_page()
    page.set_default_timeout(90000)
    page.on('pageerror', lambda e: errors.append(str(e)))
    visit('lullaby')
    piece = playing()
    remaining = page.evaluate("async () => (await (await caches.open('lull-songs')).keys()).map(k => k.url)")
    assert remaining == [kept], (remaining, kept)
    assert piece in kept, (piece, kept)
    hits = page.evaluate("performance.getEntriesByName('model-cache-hit').length")
    print(hits, 'model cache hits', flush=True)
    assert hits >= 1
    visit('rain')
    page.wait_for_function('window.__lull.beds.missingOffline')
    page.get_by_text('This recording needs a connection.', exact=True).wait_for(state='visible')
    print('Missing recording explained', flush=True)
    assert not errors, errors
    context.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--enable-unsafe-swiftshader'])
        check(browser, sys.argv[1].rstrip('/') if len(sys.argv) > 1 else 'http://127.0.0.1:4173')
        browser.close()
