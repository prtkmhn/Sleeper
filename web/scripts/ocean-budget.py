"""Count actual WebGL submissions on ten pictures a minute in each ocean.

Run against the dev server, e.g. python scripts/ocean-budget.py http://localhost:5173.
Optional remaining arguments restrict the set of worlds. This samples scene
geometry, not frame times. All draws still reach WebGL. A strip with restart
indices is charged conservatively as if each restart were another vertex.
"""
import csv
import shutil
import sys
import time
from playwright.sync_api import sync_playwright

COUNT = """(() => {
  const gl = WebGL2RenderingContext.prototype;
  window.sceneCount = null;
  for (const key of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']) {
    const original = gl[key], elements = key.includes('Elements'), many = key.includes('Instanced');
    gl[key] = function(...args) {
      if (sceneCount) {
        const count = args[elements ? 1 : 2], instances = many ? args[elements ? 4 : 3] : 1;
        sceneCount.draws++;
        const faces = args[0] === 4 ? Math.floor(count/3) :
          args[0] === 5 || args[0] === 6 ? Math.max(0,count-2) : 0;
        sceneCount.triangles += faces * instances;
      }
      return Reflect.apply(original,this,args);
    }
  }
})()"""


def check(page, origin, subset):
    page.set_default_timeout(180000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script(COUNT)
    page.goto(origin + '/?ocean&lv=1&mode=' + (subset[0] if subset else 'focus'))
    page.wait_for_function('window.lullWorld?.ride?.there')
    places = page.evaluate("""async () => {
      lullWorld.stop();
      window.ride = lullWorld.ride;
      ride.later(4,true);
      return (await import('/src/core/stage.ts')).OCEAN_SONGS;
    }""")
    assert len(places) == 18
    output = csv.writer(sys.stdout)
    output.writerow(['world', 'simulated_s', 'draws', 'triangles'])
    worst = 0
    for place in subset or places:
        assert place in places
        page.evaluate("""id => {
          if(ride.at !== id){lullWorld.reach(1,true); ride.visit(id)}
        }""", place)
        start = time.monotonic()
        while True:
            done = page.evaluate("""id => {
              ride.later(ride.at === id ? .06 : 2, true);
              return ride.at === id && ride.there && ride.settled
            }""", place)
            if done:
                break
            if time.monotonic() - start > 160:
                raise TimeoutError('Not settled in ' + place)
            page.wait_for_timeout(150)
        page.evaluate('ride.later(6,true)')
        for seconds in range(0, 60, 6):
            count = page.evaluate("""s => {
              if(s) ride.later(6,true);
              sceneCount = {draws:0, triangles:0};
              ride.later(.001);
              const n = sceneCount;
              sceneCount = null;
              return n;
            }""", seconds)
            output.writerow([place, seconds, count['draws'], count['triangles']])
            sys.stdout.flush()
            assert count['draws'] > 0 and count['triangles'] > 0
            worst += int(count['draws'] > 62 or count['triangles'] > 136000)
        assert not errors, errors
    print(worst, 'sampled pictures outside the requested budget', file=sys.stderr)


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--enable-unsafe-swiftshader'])
        phone = browser.new_page(viewport={'width': 320, 'height': 568}, is_mobile=True, has_touch=True)
        check(phone, sys.argv[1].rstrip('/') if len(sys.argv) > 1 else 'http://localhost:5173', sys.argv[2:])
        browser.close()
