#!/usr/bin/env python3
"""Cut Flynn's typing out of the film: "REQUEST ACCESS TO CLU PROGRAM / CODE 6 PASSWORD TO
MEMORY 0222", at 3:50 to 4:01. Each character has a short beep (1570 Hz and its odd overtones);
under them are the clicks of the keys. Both are in the 5.1 mix's centre channel, and those cut
here have nothing else over them (Flynn speaks from 3:55 to 3:58).

  TRON_FILM=/path/to/film.m4v python3 tools/assets/extract-access-typing.py
All samples keep the film's balance: one gain for all of them.
"""
import array, json, os, pathlib, subprocess, wave
films = sorted((pathlib.Path.home() / 'Movies/TRON movie').glob('*.m4v'))
film = pathlib.Path(os.environ.get('TRON_FILM') or films[0])
output = pathlib.Path('public/assets/audio')
RATE = 48000
# Seconds into the film, and length.
BEEPS = [(239.725, .050), (240.010, .050), (240.332, .050), (240.662, .056), (240.985, .070)]
CLICKS = [(230.430, .070), (231.105, .070), (231.393, .070), (232.997, .024), (233.500, .070), (238.687, .046)]
# The room's hum lies between and under these bands.
TONES = [(1570, 260), (4710, 260), (7850, 260), (11000, 300)]
beep = f'asplit={len(TONES)}' + ''.join(f'[a{i}]' for i in range(len(TONES))) + ';' + ''.join(
    f'[a{i}]bandpass=f={f}:width_type=h:w={w},bandpass=f={f}:width_type=h:w={w}[b{i}];' for i, (f, w) in enumerate(TONES)) + \
    ''.join(f'[b{i}]' for i in range(len(TONES))) + f'amix=inputs={len(TONES)}:normalize=0'
click = 'highpass=f=700,highpass=f=700,lowpass=f=9000'
PAD = .1   # the filters settle before the cut

def cut(start, length, filters):
    raw = subprocess.run(
        ['ffmpeg', '-v', 'error', '-ss', str(start - PAD), '-t', str(length + 2 * PAD), '-i', str(film),
        '-filter_complex', f'[0:a:0]pan=mono|c0=FC,aresample={RATE},{filters}[o]', '-map', '[o]', '-f', 'f32le', '-'], check=True, capture_output=True).stdout
    x = array.array('f', raw); a = round(PAD * RATE); n = round(length * RATE); x = x[a:a + n]
    rise, fall = .002 * RATE, .014 * RATE
    return [v * min(1, i / rise) * min(1, (len(x) - 1 - i) / fall) for i, v in enumerate(x)]

samples = {f'access-beep-{i+1}': (s, d, cut(s, d, beep)) for i, (s, d) in enumerate(BEEPS)}
samples |= {f'access-click-{i+1}': (s, d, cut(s, d, click)) for i, (s, d) in enumerate(CLICKS)}
gain = .8 / max(abs(v) for _, _, x in samples.values() for v in x)
manifest = {'source': film.name, 'attribution': 'TRON (1982), Walt Disney Productions; user-supplied film.',
    'useConstraints': 'Film soundtrack excerpts; no redistribution license supplied.', 'channel': '5.1 front center',
    'beepFilters': beep, 'clickFilters': click, 'gain': round(gain, 2), 'clips': []}
for name, (start, length, x) in samples.items():
    pcm = array.array('h', (round(v * gain * 32767) for v in x))
    with wave.open(str(output / f'{name}.wav'), 'wb') as f:
        f.setnchannels(1); f.setsampwidth(2); f.setframerate(RATE); f.writeframes(pcm.tobytes())
    peak = max(abs(v) for v in x) * gain
    manifest['clips'].append({'file': f'{name}.wav', 'startSeconds': start, 'seconds': length, 'peak': round(peak, 3)})
    print(name, start, length, 'peak', round(peak, 3))
(output / 'access-typing-source.json').write_text(json.dumps(manifest, indent=2) + '\n')
