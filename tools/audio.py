#!/usr/bin/env python3
"""Records everything French in the chapters, with computer voices and a France accent.

    pip install piper-tts sherpa-onnx num2words numpy     and ffmpeg
    python3 tools/audio.py --voices ~/voices              only what's missing is recorded
    python3 tools/audio.py --voices ~/voices --part 1/2   half of it, to run two at once

One or two words are said by siwis, a Piper voice. It reads a pronunciation and not letters, so what's
silent stays silent. Anything longer is said by four Supertonic voices, two women and two men. They
sound more natural, but they can trip over a word on its own.

~/voices holds four folders from github.com/k2-fsa/sherpa-onnx/releases (tts-models and asr-models):
vits-piper-fr_FR-siwis-medium, sherpa-onnx-supertonic-3-tts-int8-2026-05-11,
sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8 and sherpa-onnx-whisper-small.

The last two listen: they write down what they hear, and it's compared with the text by sound, not by
spelling. A recording neither understands is made again a few other ways, and the best one is kept.
What still looks odd is listed in audio/check.json. Very short words always do.
"""
import argparse, difflib, json, re, subprocess, sys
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

# Words siwis gets wrong, written the way they sound
SOUNDS = {
    'Vancouver': 'Vancouvère', 'Burnaby': 'Beurnabi', 'Kingston': 'Kingstonne', 'Roy': 'Roi', 'parking': 'parquigne',
    'chum': 'tchomme', 'fun': 'fonne', 'porc': 'port', 'fils': 'fisse', 'emme': 'aime', 'bruns': 'brun', 'Y': 'i',
    'quatre-vingt-onze': 'quatre-vingts onze', 'week-end': 'ouikènde',
}
# The Supertonic voices: 0 to 4 are women, 5 to 9 are men
CAST = {'F': 0, 'J': 2, 'M': 6}            # in a dialogue everyone keeps one voice
TURNS = {'F': (0, 2), 'M': (6, 5)}         # everywhere else they take turns


def in_words(s):
    return re.sub(r'\d+', lambda m: num2words(int(m[0]), lang='fr'), s)


def for_speech(s, respell=True):
    s = in_words(s).replace('…', ',').replace('’', "'")
    for word, sound in SOUNDS.items() if respell else ():
        s = re.sub(rf"(?<![\w-]){word}(?![\w-])", sound, s)
    s = re.sub(r'(^|\s)-', r'\1', s)
    s = re.sub(r'\s+,', ',', s).strip(' ,')
    return s if re.search(r'[.?!]$', s) else s + '.'


from piper import PiperVoice, SynthesisConfig
import sherpa_onnx


def folder(name):
    """Where a downloaded folder is, even if it was unpacked one level deeper."""
    return next(p for p in [VOICES / name, *VOICES.glob('*/' + name)] if p.is_dir())


siwis = PiperVoice.load(str(folder('vits-piper-fr_FR-siwis-medium') / 'fr_FR-siwis-medium.onnx'))
d = folder('sherpa-onnx-supertonic-3-tts-int8-2026-05-11')
supertonic = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(
    num_threads=1, supertonic=sherpa_onnx.OfflineTtsSupertonicModelConfig(
        **{k: str(d / f'{k}.int8.onnx') for k in ('duration_predictor', 'text_encoder', 'vector_estimator', 'vocoder')},
        tts_json=str(d / 'tts.json'), unicode_indexer=str(d / 'unicode_indexer.bin'), voice_style=str(d / 'voice.bin')))))
d = folder('sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8')
parakeet = sherpa_onnx.OfflineRecognizer.from_transducer(
    encoder=str(d / 'encoder.int8.onnx'), decoder=str(d / 'decoder.int8.onnx'), joiner=str(d / 'joiner.int8.onnx'),
    tokens=str(d / 'tokens.txt'), num_threads=1, model_type='nemo_transducer')
d = folder('sherpa-onnx-whisper-small')
whisper = sherpa_onnx.OfflineRecognizer.from_whisper(
    encoder=str(d / 'small-encoder.int8.onnx'), decoder=str(d / 'small-decoder.int8.onnx'),
    tokens=str(d / 'small-tokens.txt'), language='fr', task='transcribe', num_threads=1, tail_paddings=800)


# ---- speaking ----
def by_siwis(text, slow, noise):
    c = SynthesisConfig(length_scale=slow, noise_scale=noise, noise_w_scale=.6)
    return np.concatenate([p.audio_float_array for p in siwis.synthesize(for_speech(text), syn_config=c)]), siwis.config.sample_rate


def by_supertonic(text, who, speed):
    g = sherpa_onnx.GenerationConfig()
    g.sid, g.speed, g.num_steps, g.extra = who, speed, 8, {'lang': 'fr'}
    a = supertonic.generate(for_speech(text, respell=False), g)
    return np.array(a.samples), a.sample_rate


def even(x, sr):
    """No silence at the ends, and about the same loudness every time."""
    x = np.asarray(x, np.float32)
    loud = np.where(np.abs(x) > .02 * np.abs(x).max())[0]
    x = x[max(0, loud[0] - int(.04 * sr)):loud[-1] + int(.12 * sr)]
    voiced = x[np.abs(x) > .05 * np.abs(x).max()]
    return x * min(.95 / float(np.abs(x).max()), .22 / float(np.sqrt((voiced ** 2).mean())))


# ---- listening ----
def written_down(listener, x, sr):
    n = int(len(x) * 16000 / sr)
    y = np.interp(np.linspace(0, len(x) - 1, n), np.arange(len(x)), x).astype(np.float32)
    s = listener.create_stream()
    s.accept_waveform(16000, np.concatenate([np.zeros(8000, np.float32), y, np.zeros(8000, np.float32)]))
    listener.decode_stream(s)
    return s.result.text.strip()


SHORTHAND = [(r'(\d+),(\d\d) ?\$', r'\1 dollars \2'), (r'\$(\d+),(\d\d)', r'\1 dollars \2'), (r'(\d[\d ]*) ?\$', r'\1 dollars'),
             (r'(\d+) ?h ?(\d+)', r'\1 heures \2'), (r'(\d+) ?h\b', r'\1 heures'), (r'(\d) (\d{3})\b', r'\1\2'),
             (r'\bkg\b', 'kilos'), (r'%', ' pour cent'), (r'\b1er\b', 'premier')]
ALIKE = [('ɛ̃', '1'), ('œ̃', '1'), ('ɑ̃', '2'), ('ɔ̃', '3'), ('e', 'ɛ'), ('o', 'ɔ'), ('ø', 'œ'), ('ə', 'œ'), ('ɑ', 'a')]


def sound(text):
    """How a text sounds, in rough phonetic letters."""
    for a, b in SHORTHAND:
        text = re.sub(a, b, text)
    if not text.strip():
        return ''
    s = re.sub(r'[ˈˌ.,?!:;\s\-ːˑ«»"“”‿]', '', ''.join(''.join(p) for p in siwis.phonemize(for_speech(text))))
    for a, b in ALIKE:
        s = s.replace(a, b)
    return s


def understood(text, x, sr):
    """From 0 to 1, how well the better of the two listeners got it, and what they wrote."""
    want, best = sound(text), (0, '')
    for listener in (parakeet, whisper):
        got = written_down(listener, x, sr)
        best = max(best, (difflib.SequenceMatcher(None, want, sound(got), autojunk=False).ratio(), got))
        if best[0] > .97:
            break
    return best


# ---- the work ----
todo = {}
for path in sorted((ROOT / 'chapters').glob('*-*.txt')):
    if opt.only and path.stem not in opt.only.split(','):
        continue
    for key, item in build.Chapter(path).said.items():
        todo.setdefault((path.stem[:2], item['file']), {**item, 'cast': re.match(r'[FJM]\|', key)})
part, parts = map(int, opt.part.split('/'))
report = ROOT / 'audio' / f'check{"" if parts == 1 else part}.json'
report.parent.mkdir(exist_ok=True)
odd = json.loads(report.read_text()) if report.exists() else {}
missing = [k for k in sorted(todo) if not (ROOT / 'audio' / k[0] / f'{k[1]}.mp3').exists()]
missing = [k for i, k in enumerate(missing) if i % parts == part - 1] if parts > 1 else missing
for done, (level, name) in enumerate(missing, 1):
    item = todo[(level, name)]
    text = item['text']
    if len(text.split()) < 3:
        tries = [(by_siwis, slow, noise) for slow, noise in ((1.22, .5), (1.35, .3), (1.15, .667), (1.45, .4), (1.3, .6), (1.22, .2))]
    else:
        first, second = TURNS['M' if item['voice'] == 'M' else 'F'][::-1 if int(name, 16) >> 1 & 1 else 1]
        if item['cast']:
            first = second = CAST[item['voice']]
        tries = [(by_supertonic, first, 1.0), (by_supertonic, first, .9), (by_supertonic, second, 1.0), (by_siwis, 1.12, .5)]
        if item['cast']:
            tries = tries[:3]
    best = None
    for how, *settings in tries:
        x, sr = how(text, *settings)
        x = even(x, sr)
        score, got = understood(text, x, sr)
        if best is None or score > best[0] + .01:
            best = (score, got, x, sr)
        if score > .97:
            break
    score, got, x, sr = best
    out = ROOT / 'audio' / level / f'{name}.mp3'
    out.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-', '-ar', '24000', '-c:a', 'libmp3lame', '-b:a', '48k', str(out)],
                   input=np.asarray(x, np.float32).tobytes(), check=True)
    odd.pop(name, None)
    if score < .9:
        odd[name] = {'text': text, 'heard': got, 'voice': item['voice'], 'score': round(score, 2)}
    if done % 50 == 0:
        print(done, 'of', len(missing), flush=True)
        report.write_text(json.dumps(odd, ensure_ascii=False, indent=1))
report.write_text(json.dumps(odd, ensure_ascii=False, indent=1))
print('recorded', len(missing), '| unclear', len(odd))
