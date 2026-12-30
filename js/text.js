// French text: showing it, comparing what you typed, and pointing at what's off.
// The marks come from the chapters: *French*, `letters`, m{le} f{la}, x{wrong form}, B~bé. See tools/build.py.

// What a piece of French looks like, without colour marks and spoken forms. It's also the name of its recording.
const shown = raw => raw.split(' ~~ ')[0]
  .replace(/(?<![mfx])\{([^{}~]+)~[^{}]+\}/g, '$1')
  .replace(/[mf]\{([^}]*)\}/g, '$1')
  .replace(/([^\s~]+)~([^\s~]+)/g, '$1').trim();

// Curly quotes and apostrophes, and the small space French puts before ? ! ; and :
const nice = s => s.replace(/"([^"]*)"/g, '“$1”').replace(/'/g, '’').replace(/ ([?!;])/g, '\u202f$1').replace(/ :/g, '\u00a0:').replace(/ \$/g, '\u00a0$');

// French on the page. It can be clicked and heard if there's a recording of it.
function french(raw, { who, still, tag = 'span', cls = '' } = {}) {
  const key = shown(raw), node = el(tag, { lang: 'fr', class: ('fr ' + cls).trim() });
  const text = raw.split(' ~~ ')[0].replace(/(?<![mfx])\{([^{}~]+)~[^{}]+\}/g, '$1').replace(/([^\s~{}]+)~([^\s~{}]+)/g, '$1');
  for (const part of text.split(/([mf]\{[^}]*\})/)) {
    const mark = part.match(/^([mf])\{([^}]*)\}$/);
    node.append(mark ? el('span', { class: mark[1], title: mark[1] === 'm' ? 'masculine' : 'feminine' }, nice(mark[2])) : nice(part));
  }
  if (!still && Speak.has(key, who)) {
    node.dataset.say = key;
    if (who) node.dataset.who = who;
    node.tabIndex = 0;
    node.setAttribute('role', 'button');
  }
  return node;
}

// A line of English with French in it
const rich = (text, opts = {}) => text.split(/(\*[^*]+\*|`[^`]+`|(?<![\w])x\{[^}]*\})/).filter(Boolean).map(part =>
  part[0] === '*' ? french(part.slice(1, -1), opts)
    : part[0] === '`' ? el('span', { lang: 'fr', class: 'fr letters' }, nice(part.slice(1, -1)))
      : /^x\{/.test(part) ? el('s', { lang: 'fr', class: 'fr' }, nice(part.slice(2, -1))) : nice(part));

const speaker = (key, who, label = 'Hear it') => Speak.has(key, who) && el('button', { type: 'button', class: 'hear', 'aria-label': label, title: label, 'data-say': key, 'data-who': who }, icon('sound'));

// ---- comparing ----
const tidy = s => s.toLowerCase().replace(/[’‘`´]/g, "'").replace(/œ/g, 'oe').replace(/[«»"“”]/g, '')
  .replace(/\s+/g, ' ').replace(/\s+([?!:;,.])/g, '$1').replace(/[.?!…\s]+$/, '').trim();
const bare = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const same = s => tidy(s).replace(/[.,;:!?…]/g, ' ').replace(/' /g, "'").replace(/\s+/g, ' ').trim();
const loose = s => bare(same(s)).replace(/-/g, ' ').replace(/\s+/g, ' ').trim();

function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

// {ok, small: 'accent' | 'hyphen' | '', best: the right answer closest to what was typed}
function compare(said, answers, strict) {
  const exact = answers.find(a => same(a) === same(said));
  if (exact) return { ok: true, small: '', best: exact };
  const near = answers.find(a => loose(a) === loose(said));
  if (near) return { ok: !strict, small: bare(same(near)) === bare(same(said)) ? 'accent' : 'hyphen', best: near };
  return { ok: false, small: '', best: [...answers].sort((a, b) => distance(same(a), same(said)) - distance(same(b), same(said)))[0] };
}

// What you typed, with the words that don't belong marked
function marked(said, right) {
  const words = said.trim().split(/\s+/), a = words.map(same), b = right.split(/\s+/).map(same);
  const best = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) best[i][j] = a[i] === b[j] ? best[i + 1][j + 1] + 1 : Math.max(best[i + 1][j], best[i][j + 1]);
  const out = [];
  for (let i = 0, j = 0; i < a.length; i++) {
    while (j < b.length && a[i] !== b[j] && best[i][j + 1] >= best[i + 1][j]) j++;
    const fits = j < b.length && a[i] === b[j];
    if (fits) j++;
    out.push(fits ? nice(words[i]) : el('mark', {}, nice(words[i])), ' ');
  }
  return el('span', { lang: 'fr', class: 'fr' }, out);
}

// Does a sentence of your own have what the question asked for? Checks with accents in them read the accents.
const hasIt = (said, need) => need.every(n => new RegExp(n).test(bare(n) === n ? bare(tidy(said)) : tidy(said)));
