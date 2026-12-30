// A chapter: five key points, the words, a dialogue or a text, and the way into the questions.
const LABEL = { trap: 'Trap', qc: 'Québec' };

function drawBlock(b) {
  if (b.t === 'p') return el('p', { class: 'say' }, rich(b.x));
  if (b.t === 'list') return el('ul', {}, b.x.map(x => el('li', {}, rich(x))));
  if (LABEL[b.t]) return el('div', { class: 'note ' + b.t }, el('b', {}, LABEL[b.t]), el('p', {}, rich(b.x)));
  if (b.t === 'ex') return el('ul', { class: 'examples' }, b.x.map(([fr, en]) => el('li', {}, speaker(shown(fr)), french(fr), el('span', { class: 'en' }, nice(en)))));
  const cell = (text, tag, i) => el(tag, (i === 0 && !/^\*/.test(text)) || /^[\d ]+$/.test(text) ? { class: 'first' } : {}, rich(text));
  const [head, ...rows] = b.t === 'table' ? b.x : [null, ...b.x];
  return el('div', { class: 'scroll' }, el('table', { class: b.t },
    head && el('thead', {}, el('tr', {}, head.map(c => el('th', { scope: 'col' }, rich(c))))),
    el('tbody', {}, rows.map(r => el('tr', {}, r.map((c, i) => cell(c, 'td', i)))))));
}

const word = w => {
  const [, article, rest] = (w.g && w.fr.match(/^(le |la |l'|les |un |une |des )(.+)$/)) || [];
  const fr = article ? `${w.g}{${article.trim()}}${article.endsWith("'") ? '' : ' '}${rest}` : w.fr;
  return el('li', {}, el('div', {}, french(fr), w.g && !/^(le|la) /.test(w.fr) && el('small', { title: w.g === 'm' ? 'masculine' : 'feminine' }, ' ' + w.g)), el('span', { class: 'en' }, rich(w.en)),
    w.ex && el('p', {}, french(w.ex), el('span', { class: 'en' }, nice(w.exen))));
};

// ---- dialogue or text ----
function drawText(t) {
  const lines = t.lines.map(l => {
    const under = el('div');
    return el('li', {}, t.kind === 'dialogue' && el('b', {}, l.name), el('div', {}, french(l.fr, { who: l.who }), el('span', { class: 'en' }, nice(l.en)), under),
      micButton(heard => fill(under, echo(shown(l.fr), heard)), 'Repeat it'));
  });
  const list = el('ol', { class: 'lines ' + t.kind }, lines);
  let playing = false;
  const all = button('Play it all', async () => {
    if (playing) { playing = false; Speak.stop(); return; }
    playing = true; all.textContent = 'Stop';
    for (const l of t.lines) { if (!playing) break; await Speak.play(shown(l.fr), l.who); if (playing) await new Promise(ok => setTimeout(ok, 260)); }
    playing = false; all.textContent = 'Play it all';
  }, { class: 'main' });
  const hide = button('Hide the text', () => { const on = list.classList.toggle('hidden-text'); hide.textContent = on ? 'Show the text' : 'Hide the text'; }, { class: 'side' });
  return el('section', { id: 'text' }, el('h2', {}, t.kind === 'dialogue' ? 'Listen' : 'Read'),
    el('h3', { lang: 'fr', class: 'fr' }, nice(t.title)), el('p', { class: 'say' }, nice(t.scene)),
    el('div', { class: 'row' }, all, hide), list, el('div', { class: 'checks' }, t.checks.map(drawCheck)));
}

// A question on the text: one try, then the reason
function drawCheck(c) {
  const why = el('p', { class: 'why', 'aria-live': 'polite' });
  const options = shuffle(c.a, c.q).map(a => button(el('span', {}, rich(a)), e => {
    options.forEach((o, i) => { o.disabled = true; if (o.dataset.right) o.classList.add('right'); });
    if (!e.currentTarget.dataset.right) e.currentTarget.classList.add('wrong');
    fill(why, rich(c.why));
  }, { 'data-right': a === c.a[0] ? '1' : null }));
  return el('div', { class: 'check' }, el('p', {}, rich(c.q)), el('div', {}, options), why);
}
// The same order every time for the same question
const shuffle = (list, seed) => list.map((x, i) => [hash(seed + i + x), x]).sort((a, b) => a[0] - b[0]).map(p => p[1]);
function hash(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; }

// ---- the page ----
function standing(id) {
  const c = Chapter.get(id), last = c.tries?.at(-1), prove = Chapter.proveOn(id);
  if (c.learned) return `Learned. You proved it on ${onDay(c.learned)}.`;
  if (prove) return prove <= today() ? `Passed on ${onDay(c.passed)}. Prove it again today and it counts as learned.` : `Passed on ${onDay(c.passed)}. Prove it again from ${onDay(prove)} and it counts as learned.`;
  if (c.run) return `You stopped at question ${c.run.r.length + 1} of 30.`;
  return last ? `Last time: ${last.right} of 30. You need ${PASS} to pass.` : '';
}

function drawLesson(c) {
  if (Chapter.state(c.id) === 'new') Chapter.put(c.id, { opened: today() });
  const prove = Chapter.proveOn(c.id), ready = prove && prove <= today(), run = Chapter.get(c.id).run;
  const go = (props = {}) => el('a', { class: 'main', href: `#${c.id}/${ready ? 'prove' : 'test'}`, ...props }, ready ? 'Prove it again' : run ? 'Carry on with the questions' : 'Start the 30 questions');
  const cover = button(document.body.classList.contains('cover') ? 'Show the English' : 'Hide the English', () => { const on = document.body.classList.toggle('cover'); cover.textContent = on ? 'Show the English' : 'Hide the English'; }, { class: 'side' });
  return [
    el('header', { class: 'open' },
      el('h1', {}, nice(c.title)), el('p', { class: 'title' }, french(c.fr)),
      el('p', { class: 'goal' }, nice(c.goal)),
      el('p', { class: 'say' }, rich(c.tef)),
      standing(c.id) && el('p', { class: 'standing' }, standing(c.id)),
      el('div', { class: 'row' }, go(), cover, el('span', { class: 'hint' }, 'Click anything in French to hear it. The voices are computer-made.'))),
    c.sections.map(s => el('section', { id: 'p' + s.point }, el('h2', {}, el('i', {}, s.point), nice(s.title)), s.blocks.map(drawBlock))),
    el('section', { id: 'words' }, el('h2', {}, plural(c.words.reduce((n, g) => n + g.items.length, 0), 'word')),
      el('p', { class: 'say' }, 'A bright line under the article is feminine, a dark one is masculine.'),
      c.words.map(g => el('div', { class: 'group' }, el('h3', {}, nice(g.group)), el('ul', { class: 'words' }, g.items.map(word))))),
    drawText(c.text),
    el('section', { id: 'questions' }, el('h2', {}, 'Questions'),
      el('p', { class: 'say' }, `Each of the five points is asked six ways: ${ANGLES.map(a => ANGLE[a].toLowerCase()).join(', ')}. You need ${PASS} of 30 to pass. What you miss comes back tomorrow, worded differently.`),
      el('div', { class: 'row' }, go()))
  ];
}
