"""Film an ocean tour against Vite with Chromium and ffmpeg.

python scripts/ocean-tour.py http://localhost:5173 /tmp/lull-tour
Use an empty output directory. The silent MP4, frames and shot log
stay outside the app. This advances a fixed clock between samples. It
cannot be used to measure playback speed, battery or audio performance.
"""
import argparse
import csv
import shutil
import subprocess
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

SKIES = {'wake', 'skipping', 'move', 'ocean'}


def arrive(page, place):
    page.evaluate("""id => {
      if (ride.at !== id) { lullWorld.reach(1, true); ride.visit(id); }
    }""", place)
    page.wait_for_function("""id => {
      ride.later(ride.at === id ? .06 : 2, true);
      return ride.at === id && ride.there && ride.settled;
    }""", arg=place, polling=140)
    page.evaluate('ride.later(6, true)')
    page.wait_for_function("id => session().modeId === id", arg=place, timeout=20000)


def read_names(page):
    return page.evaluate("""() => {
      const names = document.querySelector('.animal-names');
      const thread = document.querySelector('.tide-thread[data-show]');
      if (!names || names.style.opacity !== '1') return 0;
      const area = e => ({ ...e.getBoundingClientRect().toJSON(), text:e.textContent });
      const active = [...names.children].filter(e=>e.style.opacity==='1').map(area);
      const obstacles = thread ? [area(thread)] : [];
      for (const a of active) {
        for (const b of obstacles) {
          if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top)
            throw Error('Name collision ' + JSON.stringify([a, b]));
        }
        obstacles.push(a);
      }
      return active.length;
    }""")


def tour(page, args, writer):
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: print(m.text[:160], flush=True) if m.type == 'error' else None)
    page.set_default_timeout(150000)
    page.add_init_script("performance.setResourceTimingBufferSize(5000)")
    page.goto(args.origin.rstrip('/') + '/?ocean&lv=' + str(args.quality) + '&mode=lullaby')
    page.wait_for_function('window.lullWorld?.ride?.there')
    page.evaluate('lullWorld.stop()')
    page.touchscreen.tap(args.width // 2, page.viewport_size['height'] // 2)
    if args.clean:
        # Keep the simulation, lighting, gestures and music changes intact.
        # Only suppress the HTML over the picture for the camera.
        page.add_style_tag(content='.ride.ocean { opacity: 0 !important }')
    places = page.evaluate("""async () => {
      const mod = path => import(performance.getEntriesByType('resource').find(r => r.name.includes(path)).name);
      window.session = (await mod('/src/state/session.ts')).getSession;
      window.ui = (await mod('/src/world/pace.ts')).everyFrame;
      window.simTime = performance.now();
      window.ride = lullWorld.ride;
      ride.later(4, true);
      return (await mod('/src/core/stage.ts')).OCEAN_SONGS;
    }""")
    assert len(places) == len(set(places)) == 18
    route = ['lullaby'] + [place for place in places if place != 'lullaby']
    if args.chapter:
        if args.chapter not in places:
            raise ValueError('Unknown ocean ' + args.chapter)
        route = [args.chapter]
    elif args.entrances:
        route = ['nature', 'odyssey', 'fire', 'ice']
    elif args.sample:
        route = ['lullaby', 'focus', 'ocean', 'study']
    frame = 0
    names = 0
    started = time.monotonic()
    for place in route:
        arrive(page, place)
        for i in range(args.seconds * args.fps):
            data = page.evaluate("""dt => {
              ride.later(dt);
              simTime += dt * 1000;
              for (const update of ui) update(simTime);
              const s = session();
              return [ride.at, s.modeId, ride.mine, ride.place.sky, ...ride.place.friends];
            }""", 1 / args.fps)
            assert data[0] == data[1] == place, data
            assert data[3] == (place in SKIES), data
            assert data[2] == ('albatross' if place in SKIES else 'babyHumpback'), data
            assert len(data) == 8 and len(set(data[4:])) == 4, data
            if place in SKIES:
                assert data[4:] == ['swan', 'goose', 'crane', 'tern'], data
            if not args.clean:
                names += read_names(page)
            page.screenshot(path=str(args.dest / f'{frame:04}.jpg'), quality=96)
            writer.writerow([frame, round(frame / args.fps, 3), *data])
            frame += 1
            assert not errors, errors
        print(place, frame, 'frames,', round(time.monotonic() - started, 1), 's elapsed', flush=True)
    if not args.clean:
        assert names > 0, 'no animal names checked'
        print(names, 'name placements checked')
    return route


def encode(args, route):
    # Keep chapter boundaries aligned to the frame log, including in a player
    # that does not support chapters. Do not invent in-between positions.
    metadata = args.dest / 'chapters.txt'
    with metadata.open('w') as f:
        print(';FFMETADATA1', file=f)
        for i, world in enumerate(route):
            print('[CHAPTER]', 'TIMEBASE=1/1000', 'START=' + str(i*args.seconds*1000),
                  'END=' + str((i+1)*args.seconds*1000), 'title=' + world.title(), sep='\n', file=f)
    subprocess.run(['ffmpeg', '-v', 'error', '-framerate', str(args.fps), '-i', str(args.dest/'%04d.jpg'),
                    '-i', str(metadata), '-map_metadata', '1', '-map_chapters', '1',
                    '-an', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-crf', '15', '-r', '24',
                    '-movflags', '+faststart', str(args.dest.with_suffix('.mp4'))], check=True)


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('origin')
    cli.add_argument('dest', type=Path)
    cli.add_argument('--quality', type=int, default=1, choices=range(4))
    cli.add_argument('--fps', type=int, default=8, choices=[4, 6, 8, 12, 24])
    cli.add_argument('--clean', action='store_true', help='Film the scene without HTML controls')
    cli.add_argument('--width', type=int, default=360)
    cli.add_argument('--seconds', type=int, default=5)
    shots = cli.add_mutually_exclusive_group()
    shots.add_argument('--sample', action='store_true')
    shots.add_argument('--entrances', action='store_true', help='Repeat the deep arch and ice arrivals')
    shots.add_argument('--chapter', help='Capture a single place from the map')

    args = cli.parse_args()
    if args.seconds <= 0 or args.width < 2 or args.width % 2:
        cli.error('Use a positive duration and an even width')
    args.dest.mkdir(parents=True, exist_ok=False)
    with sync_playwright() as pw, (args.dest / 'scenes.csv').open('w', buffering=1) as log:
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'),
                                     args=['--enable-unsafe-swiftshader'])
        page = browser.new_page(viewport=dict(width=args.width, height=round(args.width * 8/9)*2), is_mobile=True, has_touch=True)
        writer = csv.writer(log)
        writer.writerow(['frame', 'film_s', 'world', 'song', 'mount', 'sky', 'strings', 'clarinet', 'piano', 'flute'])
        route = tour(page, args, writer)
        browser.close()
    encode(args, route)
