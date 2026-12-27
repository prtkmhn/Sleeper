"""Measure retained memory on a production ocean over 30 real minutes.

Start a local production server first. Run with Python, Playwright and
Chromium. CSV goes to stdout. Page failures go to stderr. The temporary
browser profile contains no previous settings or songs.
"""
import csv
import shutil
import sys
import time
from playwright.sync_api import sync_playwright


def measure(page, origin):
    page.set_default_timeout(120000)
    page.on('pageerror', lambda e: print(e, file=sys.stderr, flush=True))
    page.goto(origin + '/?ocean&measure&debug&mode=lullaby', wait_until='domcontentloaded')
    page.wait_for_selector('.garden-touch', state='attached')
    page.touchscreen.tap(165, 262)
    page.wait_for_function("window.__lull?.state === 'running' && document.querySelector('#ocean-meter')?.dataset.frames")
    driver = page.context.new_cdp_session(page)
    start = time.monotonic()
    out = csv.writer(sys.stdout)
    out.writerow(['elapsed_s', 'heap_bytes', 'backing_bytes', 'models_bytes', 'dom_nodes',
                  'frames', 'fps', 'target', 'cpu_p95_ms', 'peak_draws', 'peak_triangles',
                  'audio_state', 'audio_stalled'])
    sys.stdout.flush()
    for minute in [0, 1, 2, 5, 10, 15, 20, 25, 30]:
        due = start + 60 * minute
        page.wait_for_timeout(max(0, (due - time.monotonic()) * 1000))
        driver.send('HeapProfiler.collectGarbage')
        memory = driver.send('Runtime.getHeapUsage')
        dom = driver.send('Memory.getDOMCounters')
        meter, state, stalled = page.evaluate("""() => [
          {...document.querySelector('#ocean-meter').dataset}, __lull.state, __lull.stalled
        ]""")
        out.writerow([round(time.monotonic() - start, 1), memory['usedSize'],
                      memory.get('backingStorageSize', ''), meter['modelBytes'], dom['nodes'],
                      meter['frames'], meter['fps'], meter['aim'], meter['cpu'], meter['draws'],
                      meter['triangles'], state, stalled])
        sys.stdout.flush()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'),
                                     args=['--enable-unsafe-swiftshader', '--enable-precise-memory-info'])
        phone = browser.new_page(viewport={'width': 320, 'height': 568}, is_mobile=True, has_touch=True)
        measure(phone, sys.argv[1].rstrip('/') if len(sys.argv) > 1 else 'http://127.0.0.1:4173')
        browser.close()
