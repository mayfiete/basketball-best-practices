"""Makes the workout recording, its timings and the drill sheet from content/drills.json.

Setup, once:   pip install kokoro-onnx soundfile imageio-ffmpeg pymupdf
               and download kokoro-v1.0.onnx and voices-v1.0.bin from
               https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0
Run:           python tools/make-recording.py FOLDER_WITH_THE_TWO_MODEL_FILES

Everything runs on this computer. Spoken lines are kept in FOLDER/lines, so a second run is quick.
"""
import hashlib, json, math, re, subprocess, sys
from pathlib import Path
import imageio_ffmpeg, numpy as np, pymupdf, soundfile as sf

ROOT, MODEL = Path(__file__).resolve().parent.parent, Path(sys.argv[1])
SR, VOICE, LOUD = 24000, 'am_michael', .18
WORDS = {1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six'}
load = lambda f: json.loads((ROOT / 'content' / f).read_text('utf8'))
drills, rec = load('drills.json'), load('recording.json')
SPOKEN = {int(n): m['say'] for n, m in drills['moves'].items()}
(MODEL / 'lines').mkdir(exist_ok=True)
voice = None


def speak(text, speed=.95):
    """One spoken line, with the quiet at both ends cut off."""
    global voice
    f = MODEL / 'lines' / (hashlib.sha1(f'{VOICE}{speed}{text}'.encode()).hexdigest() + '.wav')
    if not f.exists():
        if voice is None:
            from kokoro_onnx import Kokoro
            voice = Kokoro(str(MODEL / 'kokoro-v1.0.onnx'), str(MODEL / 'voices-v1.0.bin'))
        s, _ = voice.create(text, voice=VOICE, speed=speed, lang='en-us')
        on = np.flatnonzero(np.abs(s) > .01)
        s = s[max(0, on[0] - 480):on[-1] + 1200]
        loud = s[np.abs(s) > .02]
        s = s * (LOUD / np.sqrt((loud ** 2).mean()))
        sf.write(f, np.clip(s, -.95, .95), SR)
    return sf.read(f, dtype='float32')[0]


whistle = sf.read(ROOT / 'tools/whistle.wav', dtype='float32')[0]
GO, STOP = whistle[:int(.6 * SR)], whistle[int(.6 * SR):]
placed, now = [], 0.


def put(sound, gap=0.):
    """Adds a sound at the current time, then waits `gap` seconds after it ends."""
    global now
    sound = speak(sound) if isinstance(sound, str) else sound
    placed.append((now, sound))
    now += len(sound) / SR + gap


def until(t):
    global now
    now = max(now, t)


def numbers(seq):
    return ', '.join(WORDS[n] for n in seq)


def reminder(block, s):
    if block['type'] == 'random':
        return ['As a reminder, ' + ', '.join(f'{WORDS[n]} is {SPOKEN[n]}' for n in (1, 2, 3)) + '.',
                ', '.join(f'{WORDS[n]} is {SPOKEN[n]}' for n in (4, 5, 6)).capitalize() + '.']
    if 'cones' in s:
        same = all(c == s['cones'][0] for c in s['cones'])
        seq, where = (s['cones'][0], ' at every cone') if same else (sum(s['cones'], []), '')
    else:
        seq, where = s.get('loop') or s['seq'], ''
    halves = [seq[:4], seq[4:]] if len(seq) == 8 else [seq]
    return [f"{'Then' if i else 'As a reminder, we are doing'} {numbers(h)}{where}, which is {', '.join(SPOKEN[n] for n in h)}." for i, h in enumerate(halves)]


def remind(block, s):
    for line in reminder(block, s):
        put(line, .5)


def six():
    """On its own the voice says "a zix", so this cuts the word out of "Number six." where its S begins."""
    s, h = speak('Number six.'), 240
    f = np.abs(np.fft.rfft(s[:len(s) // h * h].reshape(-1, h))) ** 2
    hiss = (f[:, 35:].sum(1) > .6 * f.sum(1)) & (f.sum(1) > .01)
    first = next(i for i in range(15, len(hiss)) if hiss[i:i + 4].all())
    s = s[first * h:].copy()
    s[:h] *= np.linspace(0, 1, h)
    return s


def call(seq, every):
    for n in seq:
        t = now
        put(six() if n == 6 else WORDS[n].capitalize() + '.')
        until(t + every)


def called(block, s):
    seq = s.get('seq') or [s['loop'][i % len(s['loop'])] for i in range(s['calls'])]
    size = len(s.get('loop', [0]))
    half = math.ceil(len(seq) / size / 2) * size
    put(s['say'], 1.3)
    put(GO, 1.)
    call(seq[:half], s['every'])
    remind(block, s)
    put(s.get('cue', 'Keep going.'), 1.2)
    call(seq[half:], s['every'])
    if s.get('own'):
        put('Now you keep it going.', s['own'])
    put(STOP, 2.3)


def trip(block, s, last):
    put(s['say'], 1.5)
    start = now
    put(GO)
    until(start + block['slot'] * .2)
    remind(block, s)
    until(start + block['slot'] * .6)
    if last:
        until(now + 2)
        put(STOP, 2.3)
    else:
        put('Get your rebound.')
        until(start + block['slot'] - len(speak(s['say'])) / SR)


def go(block, s):
    put(s['say'], .5)
    remind(block, s)
    put('Ready?', 1.5)
    call(s['seq'], s['every'])
    put(s['go'], 9)


def run(minutes):
    global now
    placed.clear()
    now, timings = .4, {}
    fill = lambda line: line.replace('{minutes}', str(minutes))
    for line in drills['intro']:
        put(fill(line), .6)
    now += 1.5
    for b in drills['blocks']:
        t = timings[b['id']] = [round(now, 1)]
        if b['type'] == 'break':
            start = now
            put(b['say']); until(start + 16)
            put(b['mid']); until(start + 31.5)
            put(b['end'], 3)
            continue
        put(b['say'], .8)
        for i, s in enumerate(b['sets']):
            if i:
                t.append(round(now, 1))
            if b['type'] == 'trips':
                trip(b, s, i == len(b['sets']) - 1)
            else:
                (go if b['type'] == 'go' else called)(b, s)
    end = round(now, 1)
    for line in drills['outro']:
        put(fill(line), .6)
    return timings, end


def sheet(out, old, minutes, timings):
    """The drill sheet keeps its design. Only the times, speeds and length on it change."""
    doc = pymupdf.open(ROOT / 'media' / old)
    page, clock = doc[0], lambda s: f'{int(s // 60)}:{int(s % 60):02}'
    spans = [s for b in page.get_text('dict')['blocks'] for l in b.get('lines', []) for s in l['spans']]
    speeds = iter(s['every'] for b in drills['blocks'] if b['type'] == 'random' for s in b['sets'])
    times = {b['title'].split(':')[0]: clock(timings[b['id']][0]) for b in drills['blocks']}
    todo = []
    for s in spans:
        x = s['text'].strip()
        if re.fullmatch(r'\d+-minute ball handling workout', x): new = f'{minutes}-minute ball handling workout'
        elif re.match(r'a call every', x): new = f'a call every {next(speeds):g} seconds'
        elif m := re.match(r'(\d+:\d\d)(\s+)(Break \d)(.*)', x): new = times[m[3]] + m[2] + m[3] + m[4]
        elif re.fullmatch(r'\d+:\d\d', x):
            row = min((q for q in spans if q['text'].startswith('Level')), key=lambda q: abs(q['origin'][1] - s['origin'][1]))
            new = times[row['text'].split(':')[0]]
        else: continue
        todo.append((s, new))
    for s, _ in todo:
        page.add_redact_annot(pymupdf.Rect(s['bbox']) + (0, 2, 0, -2), fill=False)
    page.apply_redactions(graphics=0)
    for s, new in todo:
        font = 'hebo' if 'Bold' in s['font'] else 'helv'
        left = 'Break' in new
        x = s['origin'][0] if left else s['bbox'][2] - pymupdf.get_text_length(new, font, s['size'])
        page.insert_text((x, s['origin'][1]), new, fontname=font, fontsize=s['size'], color=pymupdf.sRGB_to_pdf(s['color']))
    data = doc.tobytes(garbage=4, deflate=True)
    (ROOT / 'media' / out).write_bytes(data)


run(20)
minutes = round(now / 60)
timings, end = run(minutes)
length = math.ceil(now + .5)
audio = np.zeros(length * SR, 'float32')
for t, s in placed:
    i = int(t * SR)
    audio[i:i + len(s)] += s
name = f'build-your-bag-{minutes}-min.mp3'
subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-',
                '-ar', '44100', '-b:a', '64k', '-metadata', f"title={drills['title']}", str(ROOT / 'media' / name)], input=audio.tobytes(), check=True)
sheet(rec['sheet'], rec['sheet'], minutes, timings)
rec.update(audio=name, length=length, timings=timings, end=end)
text = json.dumps(rec, indent=2, ensure_ascii=False)
text = re.sub(r'\[[^\[\]]*\]', lambda m: '[' + ', '.join(m[0][1:-1].split()).replace(',,', ',') + ']', text)
(ROOT / 'content/recording.json').write_text(text + '\n', 'utf8', newline='\n')
print(f'{name}: {length // 60}:{length % 60:02}, {len(placed)} sounds')
