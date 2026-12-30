"""Makes the spoken lines of the Voice page (public/voice) out of src/voice/words.json.

  python -I voice.py say <work> <model> <catalogue> <speaker>    speak each line with several seeds and keep the wavs in <work>
  python -I voice.py hear <work> <whisper>                       write down what a speech recogniser understands in each wav
  python -I voice.py pack <work>                                 choose the best, trim, level, encode, pack

Needs: ptts, faster-whisper, numpy, scipy, and ffmpeg. say and hear carry on where they stopped, so a line that failed
is made again by calling them with more seeds: SEEDS=6. Nobody has to listen for the words to be right; for the beauty, somebody has to.
"""
import hashlib, json, os, re, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from scipy.io import wavfile
from scipy.signal import lfilter, sosfilt, butter

WEB = Path(__file__).resolve().parent.parent
WORDS, OUT, INDEX = WEB / 'src/voice/words.json', WEB / 'public/voice', WEB / 'src/voice/lines.json'
# Our names, and the voice in gradium/phonon-voices.
SPEAKERS = {'anna': 'vjFyp2BcCyTlUmYb', 'theo': 'JOW0vchyswkQUMDS'}
RATE, LOUD, PEAK = 24000, -20.0, 10 ** (-3 / 20)
SEEDS = int(os.environ.get('SEEDS', 2))
ONLY = [s for s in os.environ.get('ONLY', '').split(',') if s]

def lines():
    for s in json.loads(WORDS.read_text()):
        if ONLY and s['id'] not in ONLY: continue
        for i, l in enumerate(s['lines']): yield s, i, l['t']

def name(who, text, seed): return f"{who}-{hashlib.sha1(text.encode()).hexdigest()[:12]}-{seed}"

def plain(t):
    t = re.sub(r"[^a-z0-9' ]", ' ', t.lower().replace('’', "'").replace('-', ' '))
    same = {'okay': 'ok', '10': 'ten', '000': 'thousand', '1': 'one', "i'm": 'i am', "it's": 'it is', "that's": 'that is', 'grey': 'gray', "there's": 'there is', 'towards': 'toward', 'anymore': 'any more', 'all right': 'alright'}
    t = ' '.join(t.split())
    for a, b in same.items(): t = re.sub(rf'\b{re.escape(a)}\b', b, t)
    # What sounds the same is the same: nobody can hear whether it was the sea or the letter.
    return [{'c': 'sea', 'too': 'to', 'two': 'to', 'flower': 'flour', "you're": 'your'}.get(w, w) for w in t.split()]

def errors(want, got):
    a, b = plain(want), plain(got)
    # Two words written as one are the same words: "seagrass", "sea grass".
    if ''.join(a) == ''.join(b): return 0
    d = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        prev, d[0] = d[0], i
        for j, y in enumerate(b, 1): prev, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, prev + (x != y))
    return d[-1]

def say(work, model, catalogue, who):
    import ptts
    ptts.set_num_threads(int(os.environ.get('THREADS', 2)))
    tts = ptts.TTS(model, lang='en', quant='q8', voice_catalog=catalogue)
    heard = json.loads((work / 'heard.json').read_text()) if (work / 'heard.json').exists() else {}
    for seed in range(1, SEEDS + 1):
        for _, _, text in lines():
            f = work / (name(who, text, seed) + '.wav')
            if f.exists(): continue
            # After FULL tries of everything only what was not understood yet.
            if seed > int(os.environ.get('FULL', 2)) and any(errors(text, heard.get(name(who, text, s), '')) == 0 for s in range(1, seed)): continue
            half = f.with_suffix('.part')
            tts.save(str(half), text, voice=SPEAKERS[who], seed=seed * 7919)
            half.rename(f)

def read(f):
    x = wavfile.read(f)[1]
    return x.astype(np.float64) / 32768 if x.dtype == np.int16 else x.astype(np.float64)

def hear(work, model):
    from faster_whisper import WhisperModel
    ear = WhisperModel(model, device='cpu', compute_type='int8', cpu_threads=int(os.environ.get('THREADS', 2)))
    kept = work / 'heard.json'
    heard = json.loads(kept.read_text()) if kept.exists() else {}
    texts = {hashlib.sha1(t.encode()).hexdigest()[:12]: t for _, _, t in lines()}
    for n, f in enumerate(sorted(work.glob('*.wav'))):
        if f.stem in heard: continue
        x = read(f)
        # The recogniser listens at 16 kHz.
        t = np.arange(int(len(x) * 2 / 3)) * 1.5
        y = np.interp(t, np.arange(len(x)), sosfilt(butter(6, 7600, fs=RATE, output='sos'), x)).astype(np.float32)
        # Quickly first; with more care only when something seems wrong.
        for beam in (1, 5):
            heard[f.stem] = ' '.join(p.text for p in ear.transcribe(y, language='en', beam_size=beam, condition_on_previous_text=False)[0]).strip()
            if errors(texts.get(f.stem.split('-')[1], ''), heard[f.stem]) == 0: break
        if n % 20 == 0: kept.write_text(json.dumps(heard, indent=0))
    kept.write_text(json.dumps(heard, indent=0))

def weigh(x):
    """The K weighting of ITU-R BS.1770, worked out for our rate."""
    import math
    f0, g, q = 1681.974450955533, 3.999843853973347, .7071752369554196
    k, vh = math.tan(math.pi * f0 / RATE), 10 ** (g / 20)
    vb = vh ** .4996667741545416; a0 = 1 + k / q + k * k
    x = lfilter([(vh + vb * k / q + k * k) / a0, 2 * (k * k - vh) / a0, (vh - vb * k / q + k * k) / a0], [1, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0], x)
    f0, q = 38.13547087602444, .5003270373238773; k = math.tan(math.pi * f0 / RATE); a0 = 1 + k / q + k * k
    return lfilter([1, -2, 1], [1, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0], x)

def loudness(x):
    y, n, hop = weigh(x), int(.4 * RATE), int(.1 * RATE)
    if len(y) < n: y = np.pad(y, (0, n - len(y)))
    p = np.array([np.mean(y[i:i + n] ** 2) for i in range(0, len(y) - n + 1, hop)]) + 1e-12
    db = lambda v: -0.691 + 10 * np.log10(v)
    p = p[db(p) > -70] if np.any(db(p) > -70) else p
    p = p[db(p) > db(p.mean()) - 10]
    return float(db(p.mean()))

def envelope(x, ms=10):
    n = int(RATE * ms / 1000); m = len(x) // n
    return 20 * np.log10(np.sqrt(np.mean(x[:m * n].reshape(m, n) ** 2, 1)) + 1e-7), n

def trim(x):
    """Off with the silence at both ends, but never into a soft first or last sound. Returns also how loudly it broke off at its very end."""
    e, n = envelope(x); top = np.percentile(e, 95); on = np.where(e > top - 42)[0]
    a, b = max(0, on[0] * n - int(.05 * RATE)), min(len(x), (on[-1] + 1) * n + int(.14 * RATE))
    cut = e[-3:].max() - top
    y = x[a:b].copy(); i, o = int(.012 * RATE), int(.09 * RATE)
    y[:i] *= np.linspace(0, 1, i); y[-o:] *= np.cos(np.linspace(0, np.pi / 2, o)) ** 2
    return y, float(cut)

def soften(x):
    """No rumble, and a top end as from the next pillow, not from a radio studio: 3.5 dB less above about 6 kHz."""
    x = sosfilt(butter(2, 70, 'high', fs=RATE, output='sos'), x)
    low = sosfilt(butter(1, 6000, fs=RATE, output='sos'), x)
    return low + (x - low) * 10 ** (-3.5 / 20)

def level(x):
    x = x * 10 ** ((LOUD - loudness(x)) / 20)
    # Rare peaks are rounded, not clipped.
    k = PEAK * .7; over = np.abs(x) > k
    x[over] = np.sign(x[over]) * (k + (PEAK - k) * np.tanh((np.abs(x[over]) - k) / (PEAK - k)))
    return x

def pack(work):
    heard = json.loads((work / 'heard.json').read_text()); OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob('*.voice'): old.unlink()
    index, report = {}, []
    for who in SPEAKERS:
        takes = {}
        for s, i, text in lines():
            for f in work.glob(name(who, text, '*') + '.wav'):
                if f.stem not in heard: continue
                y, cut = trim(read(f)); takes.setdefault((s['id'], i), []).append((text, f.stem, y, cut, errors(text, heard[f.stem]), heard[f.stem]))
        # How long a line of so many letters should take, from all of them.
        have = [(len(t[0]), len(t[2]) / RATE) for v in takes.values() for t in v if not t[4]]
        slope, base = np.polyfit([h[0] for h in have], [h[1] for h in have], 1)
        for s in json.loads(WORDS.read_text()):
            if ONLY and s['id'] not in ONLY: continue
            blob, table = b'', []
            def one(i):
                odd = lambda t: abs(np.log((len(t[2]) / RATE) / (base + slope * len(t[0]))))
                # The right words first, then no broken-off end, then the most usual length, a slow one before a quick one.
                best = min(takes[(s['id'], i)], key=lambda t: (t[4], t[3] > -25, odd(t) * (1 if len(t[2]) / RATE > base + slope * len(t[0]) else 1.5)))
                y = level(soften(best[2])); done = work / 'm4a' / (best[1] + '.m4a'); done.parent.mkdir(exist_ok=True)
                if not done.exists():
                    with tempfile.TemporaryDirectory() as d:
                        wavfile.write(d + '/a.wav', RATE, (y * 32767).astype(np.int16))
                        subprocess.run(['ffmpeg', '-v', 'error', '-i', d + '/a.wav', '-c:a', 'aac', '-b:a', '48k', '-movflags', '+faststart', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', d + '/a.m4a'], check=True)
                        done.write_bytes(Path(d + '/a.m4a').read_bytes())
                return best, y, done.read_bytes(), odd(best)
            with ThreadPoolExecutor(6) as pool: ready = list(pool.map(one, range(len(s['lines']))))
            for i, (best, y, raw, off) in enumerate(ready):
                table.append([len(raw), round(len(y) / RATE, 2)]); blob += raw
                report.append(dict(who=who, set=s['id'], line=i, text=best[0], heard=best[5], errors=best[4], words=len(plain(best[0])), seconds=round(len(y) / RATE, 2), odd=round(float(off), 2), cut=round(best[3], 1), lufs=round(loudness(y), 2), peak=round(20 * np.log10(np.abs(y).max()), 2), takes=len(takes[(s['id'], i)]), take=best[1]))
            (OUT / f"{who}-{s['id']}.voice").write_bytes(blob)
            index[f"{who}-{s['id']}"] = dict(v=hashlib.sha1(blob).hexdigest()[:8], lines=table)
    INDEX.write_text(json.dumps(index, separators=(',', ':')) + '\n')
    (work / 'report.json').write_text(json.dumps(report, indent=1, ensure_ascii=False))
    for r in report:
        if r['errors'] or r['odd'] > .35 or r['cut'] > -25: print(r['who'], r['set'], r['line'], 'errors', r['errors'], 'odd', r['odd'], 'cut', r['cut'], '|', r['text'], '|', r['heard'])
    e, w = sum(r['errors'] for r in report), sum(r['words'] for r in report); l = [r['lufs'] for r in report]
    print(f"{len(report)} lines, {w} words, {e} not understood ({100 - 100 * e / w:.2f} % right), {sum(r['seconds'] for r in report):.0f} s, loudness {min(l):.1f} .. {max(l):.1f}, peak {max(r['peak'] for r in report):.1f} dB, {sum(f.stat().st_size for f in OUT.glob('*.voice')) / 1e6:.1f} MB")

if __name__ == '__main__':
    what, work = sys.argv[1], Path(sys.argv[2]); work.mkdir(parents=True, exist_ok=True)
    {'say': say, 'hear': hear, 'pack': pack}[what](work, *sys.argv[3:])
