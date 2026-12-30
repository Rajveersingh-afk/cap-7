#!/usr/bin/env python3
"""Turns chapters/*.txt into content/*.json and checks every question on the way.

    python3 tools/build.py            build everything and list what is wrong
    python3 tools/build.py a1-03      only that chapter

How a chapter is written (see any file in chapters/):

    # A1 3 | English title | French title
    goal ...                      what you can do afterwards
    tef ...                       where it shows up in the exam

    == 1 Name of the key point    five of these, each asked six ways below
    A paragraph. *French* can be clicked and heard, `-ent` is letters only,
    m{le} and f{la} colour the gender. *B~bé* shows B and says bé, *W~double_vé* works
    for two words, {14 h~quatorze heures} for a longer bit, and a whole line can end
    in ~~ and how it's said. x{plus bon} is a wrong form: struck out, never spoken.
    | a | table |                 the first row is the heading (|| a row | with none)
    > French sentence = English
    - a list item
    ! a trap        ~ what's different in Québec

    === words
    # A group
    la rue = street | Ma rue est calme. = My street is quiet.
    l'eau (f) = water

    === dialogue | Title | what is going on       (or: === notice | ...)
    F Marie: Bonjour. = Hello.                    F or J a woman, M a man
    ? Question | right | wrong | wrong | wrong
    w why

    === questions
    1 recognize                   a is asked first, b is its reworded twin
    a Question | right | wrong | wrong | wrong
    1 recall / 1 transform
    a prompt = answer / another right answer
    1 fix
    a wrong sentence = right sentence | why | not why | not why
    1 hear
    a spoken text                 type what you hear, or:
    a spoken text ?? question | right | wrong | wrong
    1 use
    a prompt = a model answer :: what must be in it && and also this
                                  (regex, or <num>, <day>, <month>; without accents, both count)
    w why                         after any of them. "a!" means accents must be right
"""
import hashlib, json, re, sys, unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
# Short names for the checks on free answers
SHORT = {
    '<num>': r'\b(un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingts?|trente|quarante|cinquante|soixante|cents?|mille)\b',
    '<day>': r'(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)',
    '<month>': r'(janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)',
}
ANGLES = ['recognize', 'recall', 'transform', 'fix', 'hear', 'use']
MANY = ('table', 'grid', 'ex', 'list')  # lines that belong together
wrong = []


def bare(s):
    """French as it's said and compared: no colour marks, and the spoken half of a~b."""
    s = re.sub(r'(?<![mfx])\{([^{}~]+)~([^{}]+)\}', r'\2', s.split(' ~~ ')[-1])
    s = re.sub(r'[mf]\{([^}]*)\}', r'\1', s)
    return re.sub(r'([^\s~]+)~([^\s~]+)', lambda m: m[2].replace('_', ' '), s).strip()


def shown(s):
    s = re.sub(r'(?<![mfx])\{([^{}~]+)~([^{}]+)\}', r'\1', s.split(' ~~ ')[0])
    return re.sub(r'([^\s~]+)~([^\s~]+)', r'\1', re.sub(r'[mf]\{([^}]*)\}', r'\1', s)).strip()


def plain(s):
    return ''.join(c for c in unicodedata.normalize('NFD', s) if unicodedata.category(c) != 'Mn')


def norm(s):
    s = s.lower().replace('’', "'").replace('œ', 'oe')
    s = re.sub(r'[«»"“”]', '', s)
    s = re.sub(r"\s+([?!:;,.])", r'\1', re.sub(r'\s+', ' ', s))
    return re.sub(r'[.?!…\s]+$', '', s).strip()


def french(s):
    """Every bit of *French* in a line of English."""
    return re.findall(r'\*([^*]+)\*', s)


class Chapter:
    def __init__(self, path):
        self.id, self.said = path.stem, {}
        self.lines = path.read_text(encoding='utf-8').split('\n')
        self.out = {'id': self.id, 'sections': [], 'words': [], 'questions': {}}
        self.read()
        self.check()
        self.out['audio'] = {k: v['file'] for k, v in self.said.items()}

    def bad(self, what):
        wrong.append(f'{self.id}: {what}')

    # ---- sound ----
    def say(self, text, who=None):
        """Remembers that this needs a recording. Sentences take turns between the two voices."""
        spoken = bare(text)
        if not re.search(r'\w', spoken) or spoken.endswith("'"):
            return
        voice = who or ('M' if len(spoken.split()) > 2 and int(hashlib.sha1(spoken.encode()).hexdigest(), 16) % 2 else 'F')
        key = (who + '|' if who else '') + shown(text)
        self.said[key] = {'text': spoken, 'voice': voice, 'file': hashlib.sha1(f'{voice}|{spoken}'.encode()).hexdigest()[:12]}

    def hear_all(self, s, gaps=True):
        for f in french(s):
            if gaps or '…' not in f:  # a sentence with a hole in it can't be read out
                self.say(f)

    # ---- reading ----
    def read(self):
        part, block = 'top', None
        for no, raw in enumerate(self.lines, 1):
            line = raw.rstrip()
            try:
                if line.startswith('=== '):
                    part, *rest = [p.strip() for p in line[4:].split('|')]
                    self.point = self.angle = self.last = None
                    if part in ('dialogue', 'notice'):
                        self.out['text'] = {'kind': part, 'title': rest[0], 'scene': rest[1], 'lines': [], 'checks': []}
                elif line.startswith('== '):
                    part, n, title = 'lesson', *line[3:].split(' ', 1)
                    self.out['sections'].append({'point': int(n), 'title': title, 'blocks': []})
                    block = None
                elif not line.strip():
                    block = None
                else:
                    block = getattr(self, 'in_' + ('text' if part in ('dialogue', 'notice') else part))(line, block)
            except (ValueError, IndexError, KeyError, TypeError) as e:
                self.bad(f'line {no} could not be read ({e!r}): {line}')

    def in_top(self, line, _):
        if line.startswith('# '):
            where, self.out['title'], self.out['fr'] = [p.strip() for p in line[2:].split('|')]
            self.out['level'], n = where.split()
            self.out['n'] = int(n)
            self.say(self.out['fr'])
        else:
            key, value = line.split(' ', 1)
            self.out[key] = value
            self.hear_all(value)

    def in_lesson(self, line, block):
        blocks = self.out['sections'][-1]['blocks']

        def add(kind, item):
            if block and block['t'] == kind and kind in MANY:
                block['x'].append(item)
                return block
            blocks.append({'t': kind, 'x': [item] if kind in MANY else item})
            return blocks[-1]
        if line.startswith('|'):
            kind = 'grid' if line.startswith('||') else 'table'
            cells = [c.strip() for c in re.sub(r'^\|+|\|$', '', line.strip()).split('|')]
            for c in cells:
                self.hear_all(c)
            return add(kind, cells)
        if line.startswith('> '):
            fr, en = line[2:].split(' = ')
            self.say(fr)
            return add('ex', [fr.split(' ~~ ')[0].strip(), en.strip()])
        self.hear_all(line)
        for mark, kind in (('- ', 'list'), ('! ', 'trap'), ('~ ', 'qc')):
            if line.startswith(mark):
                return add(kind, line[2:])
        if block and block['t'] == 'p':
            block['x'] += ' ' + line
            return block
        return add('p', line)

    def in_words(self, line, _):
        if line.startswith('# '):
            self.out['words'].append({'group': line[2:], 'items': []})
            return
        word, *ex = line.split(' | ')
        fr, en = word.split(' = ')
        tag = re.search(r' \((m|f|m pl|f pl|pl)\)$', fr)
        fr = fr[:tag.start()] if tag else fr
        gender = tag[1][0] if tag else 'm' if re.match(r'(le|un|du) ', fr) else 'f' if re.match(r'(la|une) ', fr) else ''
        if re.match(r"l'|les ", fr) and not tag:
            self.bad(f'word without its gender: {fr}')
        item = {'fr': fr, 'en': en}
        if gender in ('m', 'f'):
            item['g'] = gender
        self.say(fr)
        self.hear_all(en)
        if ex:
            item['ex'], item['exen'] = ex[0].split(' = ')
            self.say(item['ex'])
        self.out['words'][-1]['items'].append(item)

    def in_text(self, line, _):
        text = self.out['text']
        if line.startswith('? '):
            q, *options = [p.strip() for p in line[2:].split(' | ')]
            text['checks'].append({'q': q, 'a': options})
        elif line.startswith('w '):
            text['checks'][-1]['why'] = line[2:]
            self.hear_all(line)
        else:
            head, rest = line.split(': ', 1) if re.match(r'[FMJ]( [^:]+)?: ', line) else (line[0], line[2:])
            who, _, name = head.partition(' ')
            fr, en = rest.split(' = ')
            text['lines'].append({'who': who, 'name': name, 'fr': fr.split(' ~~ ')[0], 'en': en})
            self.say(fr, who)

    def in_questions(self, line, _):
        head = re.match(r'([1-5]) (\w+)$', line)
        if head:
            self.point, self.angle = head[1], head[2]
            assert self.angle in ANGLES, line
            self.out['questions'].setdefault(self.point, {})[self.angle] = []
            return
        if line.startswith('w '):
            self.last['why'] = line[2:]
            self.hear_all(line)
            return
        mark = re.match(r'([ab])(!?) ', line)
        q = {'v': mark[1]}
        if mark[2]:
            q['strict'] = 1
        body = line[mark.end():]
        if self.angle == 'recognize':
            q['q'], *q['a'] = [p.strip() for p in body.split(' | ')]
            self.hear_all(q['q'], gaps=False)
            self.hear_all(q['a'][0])
        elif self.angle in ('recall', 'transform'):
            q['q'], answers = body.split(' = ')
            q['a'] = [a.strip() for a in answers.split(' / ')]
            self.hear_all(q['q'])
            self.say(q['a'][0])
        elif self.angle == 'fix':
            sentences, *q['r'] = [p.strip() for p in body.split(' | ')]
            q['q'], answers = sentences.split(' = ')
            q['a'] = [a.strip() for a in answers.split(' / ')]
            self.say(q['a'][0])
        elif self.angle == 'hear':
            spoken, _, ask = body.partition(' ?? ')
            if ask:
                q['s'] = spoken.strip()
                q['q'], *q['a'] = [p.strip() for p in ask.split(' | ')]
                if not q['q'].endswith(('?', '.', ':')):
                    q['q'] += '?'
            else:
                q['a'] = [a.strip() for a in spoken.split(' / ')]
                q['s'] = q['a'][0]
            self.say(q['s'])
        else:
            q['q'], rest = body.split(' = ')
            q['m'], checks = rest.split(' :: ')
            for short, full in SHORT.items():
                checks = checks.replace(short, full)
            q['need'] = [c.strip() for c in checks.split(' && ')]
            self.hear_all(q['q'])
            self.say(q['m'])
        self.last = q
        self.out['questions'][self.point][self.angle].append(q)

    # ---- checking ----
    def check(self):
        o = self.out
        if [s['point'] for s in o['sections']] != [1, 2, 3, 4, 5]:
            self.bad('needs key points 1 to 5')
        words = [w['fr'] for g in o['words'] for w in g['items']]
        if not 40 <= len(words) <= 64:
            self.bad(f'{len(words)} words')
        for w in {w for w in words if words.count(w) > 1}:
            self.bad(f'word listed twice: {w}')
        for t in [b for s in o['sections'] for b in s['blocks'] if b['t'] in ('table', 'grid')]:
            if len({len(r) for r in t['x']}) != 1:
                self.bad(f'table rows of different lengths: {t["x"][0]}')
        for c in o.get('text', {}).get('checks', []):
            if len(set(c['a'])) != 4 or 'why' not in c:
                self.bad(f'reading check needs 4 options and a why: {c["q"]}')
        if len(o.get('text', {}).get('checks', [])) < 3:
            self.bad('needs 3 checks on the text')
        for p in '12345':
            for angle in ANGLES:
                qs = o['questions'].get(p, {}).get(angle, [])
                at = f'{p} {angle}'
                if [q['v'] for q in qs] != ['a', 'b']:
                    self.bad(f'{at}: needs a and b')
                    continue
                if norm(json.dumps({**qs[0], 'v': ''})) == norm(json.dumps({**qs[1], 'v': ''})):
                    self.bad(f'{at}: a and b are the same')
                for q in qs:
                    self.check_one(f'{at} {q["v"]}', angle, q)

    def check_one(self, at, angle, q):
        if 'why' not in q and angle != 'use':
            self.bad(f'{at}: no explanation')
        for key in ('q', 'why', 's', 'm'):
            if q.get(key, '').count('*') % 2:
                self.bad(f'{at}: stray * in {key}')
        if angle == 'recognize' or (angle == 'hear' and 'q' in q):
            if len({norm(shown(a)) for a in q['a']}) != len(q['a']) or len(q['a']) < (4 if angle == 'recognize' else 3):
                self.bad(f'{at}: options {q["a"]}')
        if angle in ('recall', 'transform'):
            if any(norm(a) == norm(f) for a in q['a'] for f in french(q['q'])) and not q.get('strict'):
                self.bad(f'{at}: the answer is in the question')
            if len({norm(a) for a in q['a']}) != len(q['a']):
                self.bad(f'{at}: same answer twice')
        if angle == 'fix':
            same = [a for a in q['a'] if (norm(a) if q.get('strict') else plain(norm(a))) == (norm(q['q']) if q.get('strict') else plain(norm(q['q'])))]
            if same:
                self.bad(f'{at}: right and wrong are the same: {q["q"]}')
            if len(set(q['r'])) != 3:
                self.bad(f'{at}: needs 3 reasons')
        if angle == 'use':
            for need in q['need']:
                try:
                    hay = norm(q['m'])
                    # ASCII, because that's how the browser reads \\w and \\b
                    if not re.search(need, hay if plain(need) != need else plain(hay), re.ASCII):
                        self.bad(f'{at}: the model does not pass its own check "{need}": {q["m"]}')
                    if re.search(need, ''):
                        self.bad(f'{at}: the check passes on nothing: {need}')
                except re.error as e:
                    self.bad(f'{at}: check {need} ({e})')


def main():
    only = sys.argv[1:]
    done = []
    for path in sorted((ROOT / 'chapters').glob('*-*.txt')):
        if only and path.stem not in only:
            continue
        c = Chapter(path)
        done.append(c)
        (ROOT / 'content').mkdir(exist_ok=True)
        (ROOT / 'content' / f'{c.id}.json').write_text(json.dumps(c.out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
        qs = sum(len(v) for p in c.out['questions'].values() for v in p.values())
        print(f"{c.id}  {len(c.out['sections'])} points  {sum(len(g['items']) for g in c.out['words'])} words  {qs} questions  {len(c.said)} recordings")
    if not only:
        index()
    print('\n'.join(wrong) or 'Nothing wrong.')
    return done


def index():
    """The list of chapters. What isn't written yet comes from chapters/plan.txt."""
    levels = {}
    for path in sorted((ROOT / 'content').glob('*-*.json')):
        c = json.loads(path.read_text(encoding='utf-8'))
        levels.setdefault(c['level'], []).append({k: c[k] for k in ('id', 'n', 'title', 'fr', 'goal')} | {'points': [s['title'] for s in c['sections']]})
    plan = ROOT / 'chapters' / 'plan.txt'
    if plan.exists():
        level = None
        for line in plan.read_text(encoding='utf-8').split('\n'):
            if line.startswith('# '):
                level = levels.setdefault(line[2:].strip(), [])
                n = 0
            elif line.strip():
                n += 1
                if n > len(level):
                    level.append({'n': n, 'title': line.strip()})
    (ROOT / 'content' / 'index.json').write_text(json.dumps(levels, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')


if __name__ == '__main__':
    main()
    sys.exit(bool(wrong))
