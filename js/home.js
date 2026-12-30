// The first screen: where you're heading, what to do now, and how it's going.
function drawHome() {
  const h = heading(), due = Cards.due().length, chapters = Content.written();
  const prove = chapters.filter(c => { const d = Chapter.proveOn(c.id); return d && d <= today(); });
  const next = chapters.find(c => !['passed', 'learned'].includes(Chapter.state(c.id)));
  const first = Settings.get('hours') == null;

  const todo = [
    due && { what: plural(due, 'question') + ' to review', note: 'What you missed, worded differently', href: '#review', go: 'Start' },
    ...prove.map(c => ({ what: 'Prove ' + c.title, note: `Passed on ${onDay(Chapter.get(c.id).passed)}. A second pass makes it learned`, href: `#${c.id}/prove`, go: 'Start' })),
    next && { what: next.title, note: Chapter.get(next.id).run ? standing(next.id) : `${next.level}, chapter ${next.n}: ${next.goal}`, href: '#' + next.id, go: Chapter.state(next.id) === 'new' ? 'Open' : 'Carry on' }
  ].filter(Boolean);
  const coming = Cards.next();

  return [
    el('section', { class: 'cap' },
      el('h1', { lang: 'fr', class: 'fr' }, first || !h.lands ? 'Cap sur le B2.' : nice(`Cap sur le B2 : le ${inFrench(h.lands)}.`)),
      first ? firstQuestion() : el('p', { class: 'say' }, headline(h), ' ', button('Change the pace', openSettings, { class: 'link' }))),
    course(h),
    el('section', { class: 'now' }, el('h2', {}, 'Now'),
      todo.length ? el('ol', { class: 'todo' }, todo.map((t, i) => el('li', {}, el('div', {}, el('b', {}, t.what), el('p', {}, t.note)), el('a', { class: i ? 'side' : 'main', href: t.href, 'aria-label': t.go + ': ' + t.what }, t.go))))
        : el('p', { class: 'say' }, `You’re up to date.${coming ? ' The next questions come back on ' + onDay(coming) + '.' : ''} Tell Claude when you want the next chapters.`)),
    el('div', { class: 'pair' }, angles(), fortnight(h))
  ];
}

const headline = h => {
  const pace = h.real ? `At your pace of the last two weeks, ${hours(h.rate)} a day,` : `At ${hours(h.goal)} a day,`;
  const lands = h.lands ? `${pace} you reach B2 on ${longDay(h.lands)}.` : 'No study in the last two weeks, so there’s no date to give you.';
  if (!h.needs) return lands;
  return lands + (h.lands && h.lands <= h.until ? ` That’s in time for ${onDay(h.until)}.` : ` To be there by ${onDay(h.until)}, it takes ${hours(h.needs)} a day.`);
};

// Asked once, on the first visit
function firstQuestion() {
  const row = el('div', { class: 'chips' }, [1, 1.5, 2, 3, 3.5].map(n => button(String(n), () => { Settings.set({ hours: n }); show('today', true); }, { class: 'side' })));
  return el('div', {}, el('p', { class: 'say' }, 'How many hours a day will you really give it? Reaching B2 takes about 600, so this decides the date.'), row);
}

// All 44 chapters on one line. Half height is passed once, full height is learned.
function course(h) {
  const name = { new: 'not started', started: 'started', passed: 'passed once', learned: 'learned', later: 'not written yet' };
  return el('section', { class: 'course', 'aria-label': 'All chapters' },
    el('div', { class: 'legs' }, LEVELS.map(l => { const list = Content.levels[l] || []; return el('div', { class: 'leg', style: `flex:${list.length}` },
      el('div', { class: 'marks' }, list.map(c => {
        const s = c.id ? Chapter.state(c.id) : 'later', tip = `${l}, chapter ${c.n}: ${c.title} (${name[s]})`;
        return el(c.id ? 'a' : 'span', { class: s, href: c.id && '#' + c.id, 'data-tip': tip, 'aria-label': tip }, el('i'));
      })), el('span', {}, l)); })),
    el('div', { class: 'meter', role: 'img', 'aria-label': `${hours(h.banked)} of about ${TOTAL}` }, el('i', { style: `width:${clamp(h.banked / TOTAL * 100, 0, 100)}%` })),
    el('p', {}, `${hours(h.banked)} studied of about ${TOTAL}`));
}

// The six ways of asking, over the last month
function angles() {
  const sum = Days.angles(), any = ANGLES.some(a => sum[a][0]);
  return el('section', {}, el('h2', {}, 'Six angles, last 30 days'),
    any ? el('ul', { class: 'bars' }, ANGLES.map(a => {
      const [asked, right] = sum[a], share = asked ? Math.round(right / asked * 100) : 0;
      return el('li', {}, el('span', {}, ANGLE[a]), el('div', { class: 'track' }, el('i', { style: `width:${share}%` })), el('b', {}, asked ? share + '%' : '–'), el('small', {}, asked ? `of ${asked}` : ''));
    })) : el('p', { class: 'say' }, 'After your first questions, this shows which way of asking trips you up.'));
}

function fortnight(h) {
  const dates = Array.from({ length: 14 }, (_, i) => shift(today(), i - 13)), mins = dates.map(d => Math.round((Store.data.days[d]?.sec || 0) / 60));
  const top = Math.max(h.goal * 60, ...mins), week = mins.slice(-7).reduce((a, b) => a + b, 0) / 60;
  const long = m => m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` : m + ' min';
  return el('section', {}, el('h2', {}, 'Last 14 days'),
    mins.some(Boolean) ? [el('div', { class: 'days', role: 'img', 'aria-label': `${hours(week)} in the last seven days` },
      el('i', { class: 'goal', style: `bottom:${h.goal * 60 / top * 100}%` }, el('span', {}, hours(h.goal))),
      dates.map((d, i) => el('div', { 'data-tip': `${onDay(d, { weekday: 'long', month: 'long', day: 'numeric' })}: ${long(mins[i])}` }, el('i', { style: `height:${mins[i] / top * 100}%` })))),
    el('p', { class: 'say' }, `${hours(week)} in the last seven days.`)]
      : el('p', { class: 'say' }, 'Your time is counted while a chapter or a question is open and you’re doing something.'));
}

function openSettings() {
  openForm({
    title: 'Settings',
    body: [
      field('set-hours', 'Hours a day you’re aiming for', { type: 'number', min: .25, max: 12, step: .25, value: Settings.get('hours', 2) }, 'After a week, the date uses your real pace instead.'),
      field('set-until', 'When you want to be ready', { type: 'date', value: Settings.get('until', '2027-06-30') }),
      choice('aloud', 'Read each answer aloud', [['1', 'Yes'], ['0', 'No']], Settings.get('aloud', true) ? '1' : '0')
    ],
    save: () => {
      const n = +$('set-hours').value, until = $('set-until').value;
      if (!(n > 0 && n <= 12)) return 'Give a number of hours between 0.25 and 12.';
      if (!until) return 'Pick a date.';
      Settings.set({ hours: n, until, aloud: picked('aloud') === '1' });
      show(null, true);
    },
    extra: Store.account ? [button('Sign out here and in Dash', () => Store.signOut(), { class: 'link' })] : []
  });
}
