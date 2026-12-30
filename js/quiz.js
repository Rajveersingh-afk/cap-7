// Asking questions: a chapter's thirty, the ones that come back, and proving a chapter a week later.
const DO = {
  recognize: 'Pick the right one', recall: 'Type it in French', transform: 'Change it as asked', fix: 'One thing is wrong. Type the whole sentence again, corrected',
  hear: 'Listen, then type what you hear', choose: 'Listen, then pick', use: 'Write your own', why: 'Now say what was wrong'
};
const TWIN = { a: 'à â', c: 'ç', e: 'é è ê ë', i: 'î ï', o: 'ô œ', u: 'ù û ü' };
const KEYS = ['é', 'è', 'ê', 'ë', 'à', 'â', 'ç', 'î', 'ï', 'ô', 'œ', 'ù', 'û'];

// Up arrow after a letter goes through its accents: e, é, è, ê, ë and back
function nextAccent(box) {
  const at = box.selectionStart, ch = box.value[at - 1];
  if (!ch) return;
  for (const [plain, more] of Object.entries(TWIN)) {
    const ring = [plain, ...more.split(' ')], i = ring.indexOf(ch.toLowerCase());
    if (i < 0) continue;
    let next = ring[(i + 1) % ring.length];
    if (ch !== ch.toLowerCase()) next = next.toUpperCase();
    box.setRangeText(next, at - 1, at, 'end');
    return;
  }
}
const typeKey = (box, k) => { box.focus(); box.setRangeText(k, box.selectionStart, box.selectionEnd, 'end'); };

const Quiz = (() => {
  let set = null; // {items, at, r, kind: 'test' | 'prove' | 'review', chapter, v}

  const item = (c, point, angle, v) => ({ id: `${c.id}.${point}.${angle}`, c, point, angle, v, q: c.questions[point][angle].find(q => q.v === v) });

  // Angle by angle, so the six ways stay apart, with the points in a new order each time
  function test(c, prove) {
    const run = Chapter.get(c.id).run, tries = Chapter.get(c.id).tries?.length || 0;
    const going = run && !!run.prove === !!prove, v = going ? run.v : tries % 2 ? 'b' : 'a';
    const items = ANGLES.flatMap(a => shuffle(['1', '2', '3', '4', '5'], c.id + a + v).map(p => item(c, p, a, v)));
    set = { kind: prove ? 'prove' : 'test', chapter: c, items, v, r: going ? run.r : '', at: going ? run.r.length : 0 };
  }
  async function review() {
    const ids = Cards.due().sort((a, b) => hash(a + today()) - hash(b + today())).slice(0, 40);
    const items = [];
    for (const id of ids) {
      const [chapter, point, angle] = id.split('.'), c = await Content.chapter(chapter).catch(() => null);
      if (c?.questions[point]?.[angle]) items.push(item(c, point, angle, Store.data.cards[id].v || 'a'));
    }
    set = { kind: 'review', items, r: '', at: 0, late: Cards.due().length - items.length };
  }

  // ---- one question ----
  function strip() {
    const { items, r, at, kind } = set;
    if (kind === 'review') return el('div', { class: 'strip plain', role: 'img', 'aria-label': `Question ${at + 1} of ${items.length}` }, el('div', { class: 'ticks' }, items.map((_, i) => el('i', { class: i < at ? (r[i] === '1' ? 'yes' : 'no') : i === at ? 'now' : '' }))));
    return el('div', { class: 'strip', role: 'img', 'aria-label': `Question ${at + 1} of 30, ${ANGLE[items[at].angle]}` }, ANGLES.map((a, n) => el('div', { class: items[at].angle === a ? 'on' : '' },
      el('div', { class: 'ticks' }, [0, 1, 2, 3, 4].map(k => { const i = n * 5 + k; return el('i', { class: i < at ? (r[i] === '1' ? 'yes' : 'no') : i === at ? 'now' : '' }); })), el('span', {}, ANGLE[a]))));
  }

  function ask() {
    const it = set.items[set.at], { q, angle } = it, picks = angle === 'recognize' || (angle === 'hear' && q.q);
    const body = el('div', { class: 'ask' }), told = el('div', { class: 'told', 'aria-live': 'polite' });
    const what = text => el('p', { class: 'do' }, text);
    let next = null;
    set.key = e => {
      if (e.key === 'Enter' && next) { e.preventDefault(); next(); }
      else if (e.key === 'ArrowDown' && angle === 'hear') { e.preventDefault(); body.querySelector('.listen')?.click(); }
      else if (/^[1-4]$/.test(e.key) && !e.target.matches?.('input:not([disabled])')) body.querySelectorAll('.options button:not(:disabled)')[e.key - 1]?.click();
    };

    // The answer, why, and on to the next one
    function tell(ok, { said, best, small, note, mine } = {}) {
      const say = angle === 'recognize' ? french1(q.a[0]) : angle === 'hear' ? q.s : angle === 'use' ? q.m : best || q.a[0];
      const verdict = el('p', { class: 'verdict ' + (ok ? 'yes' : 'no') }, icon(ok ? 'check' : 'miss'), ok ? small ? `Right, but watch the ${small}s.` : mine ? 'That has what it needs.' : 'Right.' : 'Not quite.');
      const showSaid = said && (!ok || small) && !mine && el('p', { class: 'said' }, el('small', {}, 'You wrote'), marked(said, best));
      const right = say && el('p', { class: 'answer' }, speaker(shown(say)), mine && el('small', {}, 'One way to say it'), angle === 'recognize' ? rich(q.a[0]) : french(say));
      // One letter off can be a slip of the finger. Anything more goes to Claude to judge.
      const slip = said && best && distance(same(said), same(shown(best))) === 1;
      const plea = said && !ok && !mine && best && button(slip ? 'That was a typo' : 'Mine is right too', () => {
        ok = true; plea.remove(); fill(verdict, icon('check'), slip ? 'Counted as right.' : 'Counted. Claude will check it when you ask for marks.');
        verdict.className = 'verdict yes';
        if (!slip) keepWork(it, said, { kind: 'check', right: shown(best) });
        told.querySelector('.main').focus({ preventScroll: true });
      }, { class: 'link' });
      fill(told, verdict, note, showSaid, right, q.why && el('p', { class: 'why' }, rich(q.why)), el('div', { class: 'row' }, button(set.at + 1 < set.items.length ? 'Next' : 'Finish', () => next(), { class: 'main' }), plea));
      next = () => { next = null; done(it, ok, said); };
      told.querySelector('.main').focus({ preventScroll: true });
      told.scrollIntoView({ block: 'nearest' });
      if (say && angle !== 'hear' && Settings.get('aloud', true)) Speak.play(shown(say));
    }

    const listen = el('button', { type: 'button', class: 'listen', 'aria-label': 'Play it' }, icon('sound'));
    let plays = 0;
    listen.onclick = async () => {
      const once = set.kind === 'prove';
      if (once && plays) return toast('Once only this time, like the real test.');
      plays++; listen.classList.toggle('spent', once);
      // A browser can refuse to play before you've clicked anything. That one doesn't count.
      if (await Speak.play(q.s) === false) { plays--; listen.classList.remove('spent'); }
    };

    const box = el('input', { type: 'text', lang: 'fr', class: 'fr', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', 'aria-label': 'Your answer', maxlength: 400 });
    box.onkeydown = e => { if (e.key === 'ArrowUp') { e.preventDefault(); nextAccent(box); } };
    const typing = (label, use) => {
      const slip = el('p', { class: 'slip', role: 'status' });
      const form = el('form', { onsubmit: e => {
        e.preventDefault(); e.stopPropagation();
        if (box.disabled) return;
        if (!same(box.value)) { slip.textContent = 'Type something first, even a guess.'; return; }
        use(box.value.trim(), slip);
      } }, box, el('div', { class: 'keys' }, KEYS.map(k => button(k, () => typeKey(box, k), { tabindex: '-1', lang: 'fr' })),
        angle === 'use' && micButton(text => { box.value = text; box.dataset.spoken = '1'; box.focus(); })), slip,
      el('div', { class: 'row' }, el('button', { class: 'main' }, label), button('I don’t know', () => { close(); angle === 'use' ? tell(false, { mine: true }) : tell(false, { best: q.a[0] }); }, { class: 'link' })));
      const close = () => { box.disabled = true; form.classList.add('closed'); };
      form.close = close;
      return form;
    };
    const options = (list, right, then) => el('div', { class: 'options' }, shuffle(list, it.id + it.v).map((a, i) => button([el('kbd', {}, i + 1), el('span', {}, rich(a, { still: true }))], e => {
      const all = e.currentTarget.parentNode.children;
      for (const b of all) { b.disabled = true; if (b.dataset.right) b.classList.add('right'); }
      const ok = !!e.currentTarget.dataset.right;
      if (!ok) e.currentTarget.classList.add('wrong');
      then(ok, a);
    }, { 'data-right': a === right ? '1' : null })));

    if (picks) {
      fill(body, what(DO[angle === 'hear' ? 'choose' : 'recognize']), angle === 'hear' && listen, el('p', { class: 'prompt' }, rich(q.q)), options(q.a, q.a[0], ok => tell(ok)));
    } else if (angle === 'fix') {
      const form = typing('Check', said => {
        const got = compare(said, q.a, q.strict);
        form.close();
        if (!got.ok) return tell(false, { said, best: got.best, note: el('p', { class: 'reason' }, rich(q.r[0])) });
        document.querySelector('.help').textContent = 'Press 1 to 3 to pick';
        body.append(what(DO.why), options(q.r, q.r[0], ok => tell(ok, { best: got.best, small: got.small, said: ok ? said : undefined })));
        body.lastChild.scrollIntoView({ block: 'nearest' });
      });
      const [, sentence, hint] = q.q.match(/^(.*?)(?: \(([^)]*)\))?$/);
      fill(body, what(DO.fix), el('p', { class: 'prompt big' }, french(sentence, { still: true })), hint && el('p', { class: 'hint' }, hint), form);
    } else if (angle === 'use') {
      const form = typing('Check', (said, slip) => {
        const good = hasIt(said, q.need);
        if (!good && !box.dataset.tried) { box.dataset.tried = '1'; slip.textContent = 'That doesn’t have everything the question asks for. Change it, or check it again as it is.'; return; }
        form.close();
        keepWork(it, said, { kind: 'use', model: q.m, ...(box.dataset.spoken && { spoken: true }) });
        tell(good, { said, mine: true });
      });
      fill(body, what(DO.use), el('p', { class: 'prompt' }, rich(q.q)), form);
    } else {
      const answers = q.a;
      const form = typing('Check', said => { const got = compare(said, answers, q.strict); form.close(); tell(got.ok, { said, ...got }); });
      fill(body, what(DO[angle]), angle === 'hear' ? listen : el('p', { class: 'prompt' }, rich(q.q)), form);
    }

    const name = set.kind === 'review' ? it.c.title : set.chapter.title;
    fill($('main'), el('div', { class: 'quiz' },
      el('div', { class: 'top' }, el('span', {}, set.kind === 'prove' ? 'Prove it: ' + name : name), el('span', {}, `${set.at + 1} of ${set.items.length}`), el('a', { href: set.kind === 'review' ? '#today' : '#' + set.chapter.id, class: 'link' }, 'Stop here')),
      strip(), body, told, el('p', { class: 'help' }, picks ? `Press 1 to ${q.a.length} to pick` : 'Enter to check, ↑ for accents', angle === 'hear' && ', ↓ to play it again')));
    scrollTo(0, 0);
    if (!picks) box.focus({ preventScroll: true });
    if (angle === 'hear') listen.click();
  }
  const french1 = s => s.match(/\*([^*]+)\*/)?.[1];
  const keepWork = (it, said, more) => Store.put('work', Date.now().toString(36) + it.point, { at: new Date().toISOString(), on: today(), chapter: it.c.id, point: +it.point, angle: it.angle, ask: it.q.q || it.q.s, said: said.slice(0, 600), ...more });

  function done(it, ok, said) {
    Speak.stop();
    set.r += ok ? '1' : '0'; set.at++;
    Days.answered(it.angle, ok);
    Cards.answer(it.id, ok, it.v, said, set.kind === 'review');
    if (set.kind !== 'review') Chapter.put(set.chapter.id, { run: { v: set.v, r: set.r, ...(set.kind === 'prove' && { prove: true }) } });
    set.at < set.items.length ? ask() : finish();
  }

  // ---- the end of a set ----
  function finish() {
    const { kind, items, r, chapter } = set, right = [...r].filter(x => x === '1').length, missed = items.length - right;
    set.key = null;
    const back = missed ? `${missed === 1 ? 'The one you missed comes' : `The ${missed} you missed come`} back tomorrow, worded differently.` : 'Nothing to bring back.';
    const dash = el('p', { class: 'say' });
    Days.finishedSet(items.length).then(ok => { dash.textContent = ok ? 'French is ticked in Dash for today.' : ''; });
    Clock.keep();
    if (kind === 'review') {
      const more = Cards.due().length;
      fill($('main'), el('div', { class: 'quiz end' }, el('h1', {}, `${right} of ${items.length}`), el('p', { class: 'say' }, right === items.length ? 'All of them. Each one now waits longer before it comes back.' : `What you got right waits longer now. ${back}`), dash,
        el('div', { class: 'row' }, more ? button(`Do ${Math.min(more, 40)} more`, () => show('review', true), { class: 'main' }) : el('a', { class: 'main', href: '#today' }, 'Done'))));
      return;
    }
    const { ok } = Chapter.finish(chapter.id, set.v, r, kind === 'prove'), next = Content.after(chapter.id);
    const cell = (p, a) => { const i = items.findIndex(x => x.point === String(p) && x.angle === a), yes = r[i] === '1'; return el('td', {}, el('i', { class: yes ? 'yes' : 'no', title: yes ? 'Right' : 'Missed' }, el('span', { class: 'sr' }, yes ? 'right' : 'missed'))); };
    const weak = chapter.sections.filter(s => items.filter((x, i) => x.point === String(s.point) && r[i] === '0').length >= 2);
    fill($('main'), el('div', { class: 'quiz end' },
      el('h1', {}, kind === 'prove' ? ok ? 'Learned' : 'Not yet' : ok ? 'Passed' : `${right} of 30`),
      el('p', { class: 'say' }, kind === 'prove' ? ok ? `${right} of 30, a week later. This chapter is yours.` : `${right} of 30, and you need ${PASS}. Try again from tomorrow.`
        : ok ? `${right} of 30. Prove it again from ${onDay(shift(Chapter.get(chapter.id).passed, PROVE))} and it counts as learned.` : `You need ${PASS} to pass. ${weak.length ? 'Go over the points below, then try again with new questions.' : 'Try again with new questions.'}`, ' ', back), dash,
      el('div', { class: 'scroll' }, el('table', { class: 'grid six' }, el('thead', {}, el('tr', {}, el('td'), ANGLES.map(a => el('th', { scope: 'col' }, ANGLE[a])))),
        el('tbody', {}, chapter.sections.map(s => el('tr', {}, el('th', { scope: 'row' }, el('a', { href: `#${chapter.id}/p${s.point}` }, nice(s.title))), ANGLES.map(a => cell(s.point, a))))))),
      el('div', { class: 'row' }, ok && next ? el('a', { class: 'main', href: '#' + next.id }, 'Next: ' + next.title) : !ok && kind === 'test' ? button('Try again', () => show(chapter.id + '/test', true), { class: 'main' }) : el('a', { class: 'main', href: '#today' }, 'Done'), el('a', { class: 'link', href: '#' + chapter.id }, 'Back to the chapter'))));
    scrollTo(0, 0);
  }

  document.addEventListener('keydown', e => {
    if (!set?.key || e.repeat || $('form').open || !document.querySelector('.quiz')) return;
    if (e.key === 'Escape') location.hash = set.kind === 'review' ? 'today' : set.chapter.id;
    else if (!(e.key === 'Enter' && e.target.matches?.('a, .link, .hear, .mic, .keys button'))) set.key(e);
  });

  return {
    async start(kind, c) { if (kind === 'review') await review(); else test(c, kind === 'prove'); if (set.items.length) ask(); else location.hash = 'today'; },
    leave() { set = null; Speak.stop(); }
  };
})();
