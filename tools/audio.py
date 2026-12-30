#!/usr/bin/env python3
"""Records everything French in the chapters, in two or three computer voices with a France accent.

    pip install piper-tts sherpa-onnx num2words numpy     and ffmpeg
    python3 tools/audio.py --voices ~/voices              only what's missing is recorded
    python3 tools/audio.py --voices ~/voices --part 1/2   half of it, to run two at once

~/voices holds three folders from github.com/k2-fsa/sherpa-onnx/releases: vits-piper-fr_FR-siwis-medium,
vits-piper-fr_FR-upmc-medium (tts-models) and sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8 (asr-models).
Each recording is transcribed again to check it. One that isn't understood is redone, slower or a
little different, and the best one is kept. What still looks odd is listed in audio/check.json.
"""
import argparse, difflib, hashlib, json, re, subprocess, sys, unicodedata
from pathlib import Path
import numpy as np
from num2words import num2words

sys.path.insert(0, str(Path(__file__).parent))
import build

ROOT = build.ROOT
arg = argparse.ArgumentParser()
arg.add_argument('--voices', required=True)
arg.add_argument('--part', default='1/1')
arg.add_argument('--only', default='')
opt = arg.parse_args()
VOICES = Path(opt.voices).expanduser()


# Words the voices get wrong, written the way they sound
SOUNDS = {
    'Vancouver': 'Vancouvère', 'Burnaby': 'Beurnabi', 'Kingston': 'Kingstonne', 'Roy': 'Roi', 'parking': 'parquigne',
    'chum': 'tchomme', 'fun': 'fonne', 'porc': 'port', 'fils': 'fisse', 'emme': 'aime', 'bruns': 'brun', 'Y': 'i',
    'quatre-vingt-onze': 'quatre-vingts onze', 'week-end': 'ouikènde',
}


def in_words(s):
    return re.sub(r'\d+', lambda m: num2words(int(m[0]), lang='fr'), s)


def for_speech(s):
    s = in_words(s).replace('…', ',').replace('’', "'")
    for word, sound in SOUNDS.items():
        s = re.sub(rf"(?<![\w-]){word}(?![\w-])", sound, s)
    s = re.sub(r'(^|\s)-', r'\1', s)
    s = re.sub(r'\s+,', ',', s).strip(' ,')
    return s if re.search(r'[.?!]$', s) else s + '.'


def heard_as(s):
    """Only what the ear can check: no accents, silent plurals or punctuation."""
    s = in_words(s.lower().replace('$', ' dollars ').replace('’', "'").replace('œ', 'oe'))
    s = re.sub(r'(\w+) h\b', r'\1 heures', s)
    s = ''.join(c for c in unicodedata.normalize('NFD', s) if unicodedata.category(c) != 'Mn')
    return ' '.join(re.sub(r'(ent|es|s|x|t)$', '', w) or w for w in re.findall(r'[a-z]+', s))


from piper import PiperVoice, SynthesisConfig
import sherpa_onnx


def voice(folder, name):
    p = VOICES / folder / name
    return PiperVoice.load(str(p), config_path=str(p) + '.json')


siwis = voice('vits-piper-fr_FR-siwis-medium', 'fr_FR-siwis-medium.onnx')
upmc = voice('vits-piper-fr_FR-upmc-medium', 'fr_FR-upmc-medium.onnx')
WHO = {'F': (siwis, None), 'J': (upmc, 0), 'M': (upmc, 1)}
ear = VOICES / 'sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8'
listener = sherpa_onnx.OfflineRecognizer.from_transducer(
    encoder=str(ear / 'encoder.int8.onnx'), decoder=str(ear / 'decoder.int8.onnx'),
    joiner=str(ear / 'joiner.int8.onnx'), tokens=str(ear / 'tokens.txt'), num_threads=1, model_type='nemo_transducer')


def record(text, who, slow, noise):
    v, speaker = WHO[who]
    c = SynthesisConfig(speaker_id=speaker, length_scale=slow, noise_scale=noise, noise_w_scale=.6)
    x = np.concatenate([p.audio_float_array for p in v.synthesize(text, syn_config=c)]).astype(np.float32)
    loud = np.where(np.abs(x) > .012)[0]
    sr = v.config.sample_rate
    if len(loud):
        x = x[max(0, loud[0] - int(.04 * sr)):loud[-1] + int(.12 * sr)]
    return x * (.89 / max(.05, float(np.abs(x).max()))), sr


def transcribe(x, sr):
    n = int(len(x) * 16000 / sr)
    y = np.interp(np.linspace(0, len(x) - 1, n), np.arange(len(x)), x).astype(np.float32)
    y = np.concatenate([np.zeros(6400, np.float32), y, np.zeros(9600, np.float32)])
    s = listener.create_stream()
    s.accept_waveform(16000, y)
    listener.decode_stream(s)
    return s.result.text.strip()


todo = {}
for path in sorted((ROOT / 'chapters').glob('*-*.txt')):
    if opt.only and path.stem not in opt.only.split(','):
        continue
    c = build.Chapter(path)
    for item in c.said.values():
        todo.setdefault((path.stem[:2], item['file']), item)
part, parts = map(int, opt.part.split('/'))
keys = [k for i, k in enumerate(sorted(todo)) if i % parts == part - 1]
report = ROOT / 'audio' / f'check{"" if parts == 1 else part}.json'
report.parent.mkdir(exist_ok=True)
odd = json.loads(report.read_text()) if report.exists() else {}
made = 0
for level, name in keys:
    out = ROOT / 'audio' / level / f'{name}.mp3'
    if out.exists():
        continue
    out.parent.mkdir(parents=True, exist_ok=True)
    item = todo[(level, name)]
    text, want = for_speech(item['text']), heard_as(item['text'])
    short = len(item['text'].split()) < 3
    best = None
    for slow, noise in ((1.22, .5), (1.35, .3), (1.15, .667)) if short else ((1.08, .55), (1.16, .35), (1.0, .667), (1.22, .6)):
        x, sr = record(text, item['voice'], slow, noise)
        got = transcribe(x, sr)
        score = difflib.SequenceMatcher(None, want.replace(' ', ''), heard_as(got).replace(' ', '')).ratio()
        if best is None or score > best[0] + .001:
            best = (score, x, sr, got)
        if score > (.88 if short else .97):  # single words are hard to recognize, for the listener too
            break
    score, x, sr, got = best
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '48k', str(out)],
                   input=x.tobytes(), check=True)
    if score < .8:
        odd[name] = {'text': item['text'], 'heard': got, 'voice': item['voice'], 'score': round(score, 2)}
    made += 1
    if made % 100 == 0:
        print(made, 'of', len(keys), flush=True)
        report.write_text(json.dumps(odd, ensure_ascii=False, indent=1))
report.write_text(json.dumps(odd, ensure_ascii=False, indent=1))
print('recorded', made, '| unclear', len(odd))
