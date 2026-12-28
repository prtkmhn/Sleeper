"""Measure simulated companion centres via Vite and Chromium. No claim of pixel visibility or audio quality."""
from pathlib import Path
import csv
import sys
import shutil
from playwright.sync_api import sync_playwright

# Separate seeded LullEngine run (scripts/live-voices.ts 15). No per-part data for stereo masters.
with (Path(__file__).resolve().parents[1]/'src/studio/openings.csv').open() as source:
    starts = {r['song']:r for r in csv.DictReader(source)}

with sync_playwright() as pw, open(sys.argv[2], 'w') as report:
    b = pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--enable-unsafe-swiftshader'])
    p = b.new_page(viewport={'width':375,'height':667},has_touch=True,is_mobile=True)
    p.set_default_timeout(120000)
    p.add_init_script('performance.setResourceTimingBufferSize(4000)')
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.goto(sys.argv[1].rstrip('/')+'/?ocean&mode=lullaby&lv=3')
    p.wait_for_function('!!window.lullWorld?.ride?.there')
    p.evaluate('lullWorld.stop()')
    seas, songs = p.evaluate("""async () => {
      const load = path => import(performance.getEntriesByType('resource').find(r=>r.name.includes(path)).name);
      window.ride = lullWorld.ride;
      const { OCEAN_SONGS } = await load('/src/core/stage.ts');
      const { worldSongs } = await load('/src/core/worlds.ts');
      window.session = await load('/src/state/session.ts');
      return [OCEAN_SONGS,[...OCEAN_SONGS,...worldSongs().flatMap(g=>g.songs.map(s=>s.id))]]
    }""")
    assert len(set(seas))==18 and len(set(songs))==103
    out = csv.writer(report)
    out.writerow(['world','song','voice','samples','loaded','present','in_frame','off_camera','muted','live_score_starts_15s'])
    route = ['lullaby']+[s for s in seas if s!='lullaby']
    for sea in route:
        p.evaluate('id=>{if(ride.at!==id)ride.visit(id)}',sea)
        p.wait_for_function('id=>{ride.later(.2,true);return ride.at===id}',arg=sea,polling=10)
        early = p.evaluate('''() => Array.from({length:12},()=>{
          ride.later(.5,true);return ride.inspectPlayers().filter(f=>f.count).length
        })''')
        p.wait_for_function('()=>{ride.later(.05,true);return ride.there && ride.settled}',polling=15)
        batch = songs[:1] if '--quick' in sys.argv else songs
        present, inside, missing, peak = 0, 0, 0, 0
        for song in batch:
            result = p.evaluate("""async song=>{
              session.selectMode(song);
              for(let k=0;k<100 && ride.place.song!==song;k++)await new Promise(r=>setTimeout(r,10));
              if(ride.place.song!==song) throw Error('scene song '+ride.place.song+' expected '+song);
              if(session.soundingModeId()!==song) throw Error('song '+song);
              const totals = ride.inspectPlayers().map(f=>[f.name,0,0,0,0,0,0]);
              for(let j=0;j<30;j++){
                ride.later(.5,true);
                ride.inspectPlayers().forEach((f,i)=>{
                  const r=totals[i];
                  r[1]++;r[2]+=+f.ready;r[3]+=+(f.count>0);r[4]+=+(f.ready&&f.inside>0);
                  r[5]+=+(f.count>0&&!f.inside);r[6]+=+f.muted
                })
              }
              return [ride.at, totals]
            }""",song)
            assert result[0]==sea and len(result[1])==4
            for row in result[1]:
                out.writerow([sea,song,*row,starts[song][row[0]] if song in starts else 'unknown'])
                present+=row[3]
                inside+=row[4]
                missing+=int(row[4]==0)
                peak+=row[1]
        report.flush()
        print(sea, 'arrival', ''.join(map(str,early)), 'present %.1f%% in frame %.1f%% absent windows %d'%(100*present/peak,100*inside/peak,missing),flush=True)
    assert not errors,errors
    b.close()

# Check after writing the whole report so a failure preserves every row.
with open(sys.argv[2]) as source:
    rows = list(csv.DictReader(source))
assert len(rows) == len(route) * len(batch) * 4
assert len({(r['world'],r['song'],r['voice']) for r in rows}) == len(rows)
failures = [r for r in rows if int(r['muted']) == 0 and (
    r['loaded'] != r['samples'] or r['present'] != r['samples'] or int(r['in_frame']) == 0)]
assert not failures, (len(failures), failures[:5])
