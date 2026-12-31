#!/usr/bin/env python3
"""Whole songs by real artists, made ready for the player (src/audio/reel.ts).

    python3 scripts/real-songs.py list.json folder-with-the-songs

list.json: [{"src": "a.mp3", "id": "r-...", "name": "...", "by": "...", "home": "rain", "license": "CC BY 4.0", "url": "https://..."}]
Every song keeps all of its music: only the silence at both ends goes, and its loudness is evened to the others. It is cut
into files of about forty seconds that share half a second with the next one, so a phone never holds a whole song.
Needs ffmpeg and numpy. Writes public/real/<home>/ and src/core/real.json."""
import json, math, pathlib, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np

SR, SEAM, LEAD, LONG, LOUD = 44100, .5, .3, 40, -20
root = pathlib.Path(__file__).resolve().parent.parent
QUIET = 'silenceremove=start_periods=1:start_threshold=-52dB:start_silence=0.05'


def run(args, data=None):
    p = subprocess.run(args, input=data, capture_output=True)
    if p.returncode:
        sys.exit(p.stderr.decode()[-600:])
    return p


def whole(src):
    said = run(['ffmpeg', '-hide_banner', '-nostats', '-i', src, '-af', 'ebur128', '-f', 'null', '-']).stderr.decode()
    gain = LOUD - float(re.findall(r'I:\s+(-?[\d.]+) LUFS', said)[-1])
    af = f'{QUIET},areverse,{QUIET},afade=t=in:d=2,areverse,afade=t=in:d=0.1,volume={gain:.2f}dB,alimiter=limit=0.89:attack=3:release=120:level=false'
    raw = run(['ffmpeg', '-v', 'error', '-i', src, '-vn', '-af', af, '-ar', str(SR), '-ac', '2', '-f', 'f32le', '-']).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2)


def notes(x):
    """The strongest notes of every two seconds, 0 = C, for whatever sounds beside the song."""
    n, out = 2 * SR, []
    f = np.fft.rfftfreq(n, 1 / SR)
    use = (f > 65) & (f < 2100)
    pitch = np.round(12 * np.log2(f[use] / 261.6256)).astype(int) % 12
    m = x.mean(1)
    for i in range(math.ceil(len(m) / n)):
        part = np.zeros(n)
        got = m[i * n:(i + 1) * n]
        part[:len(got)] = got
        power = np.bincount(pitch, np.abs(np.fft.rfft(part * np.hanning(n)))[use] ** 2, 12)
        order = [int(k) for k in np.argsort(-power)[:5] if power[k] > power.max() * .06]
        out.append(order or [0])
    return out


def cut(song, folder):
    x = whole(str(folder / song['src']))
    total = len(x) / SR
    count = max(1, round(total / LONG))
    long = (total + SEAM * (count - 1)) / count
    out = root / 'public/real' / song['home']
    out.mkdir(parents=True, exist_ok=True)
    pieces = []
    for i in range(count):
        at = round(i * (long - SEAM) * SR)
        to = len(x) if i == count - 1 else at + round(long * SR)
        lead, tail = min(at, round(LEAD * SR)), min(len(x) - to, round(LEAD * SR))
        part = x[at - lead:to + tail]
        name = f"{song['id'][2:]}-{i + 1}.m4a"
        run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'aac', '-b:a', '112k', '-movflags', '+faststart', str(out / name)], part.tobytes())
        pieces.append(dict(file=f"../real/{song['home']}/{name}", start=lead / SR, end=(lead + to - at) / SR, notes=notes(part)))
    keep = {k: song[k] for k in ('id', 'name', 'by', 'home', 'license', 'url')}
    print(f"{song['name']}: {total:.0f} s in {count} files")
    return dict(keep, seconds=round(total, 1), pieces=pieces)


songs = json.load(open(sys.argv[1]))
with ThreadPoolExecutor(4) as pool:
    done = list(pool.map(lambda s: cut(s, pathlib.Path(sys.argv[2])), songs))
(root / 'src/core/real.json').write_text(json.dumps(done, ensure_ascii=False, separators=(',', ':')) + '\n')
