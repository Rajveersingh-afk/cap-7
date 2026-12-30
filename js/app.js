// Starting up, moving between screens, the chapter list and the accent switch.
const VERSION = 1; // raise it together with every ?v= in index.html when something changes

const Content = {
  levels: {}, open: {},
  async start() { this.levels = await (await fetch('content/index.json?v=' + VERSION)).json(); },
  async chapter(id) {
    if (!this.open[id]) {
      const answer = await fetch(`content/${id}.json?v=${VERSION}`);
      if (!answer.ok) throw new Error(id);
      const c = await answer.json();
      Speak.add(id.slice(0, 2), c.audio);
      this.open[id] = c;
    }
    return this.open[id];
  },
  written() { return LEVELS.flatMap(l => (this.levels[l] || []).filter(c => c.id).map(c => ({ ...c, level: l }))); },
  after(id) { const all = this.written(); return all[all.findIndex(c => c.id === id) + 1]; }
};

// ---- the bar at the top ----
function drawBar(at) {
  const tab = (href, text, on) => el('a', { href, 'aria-current': on ? 'page' : null }, text);
  fill($('tabs'), tab('#today', 'Today', at === 'today'), LEVELS.map(l => tab('#' + l.toLowerCase(), l, at.startsWith(l.toLowerCase()))), tab('#exam', 'Exam', at === 'exam'), tab('#french', 'Your French', at === 'french'));
  const pick = (text, on, act, label) => button(text, () => { act(); drawBar(at); }, { 'aria-pressed': on ? 'true' : 'false', 'aria-label': label });
  fill($('sound'),
    el('div', { class: 'switch', role: 'group', 'aria-label': 'Accent' }, Speak.accents().map(c => pick(ACCENTS[c][0], Speak.accent === c, () => Speak.setAccent(c), ACCENTS[c][0] + ' accent'))),
    el('div', { class: 'switch', role: 'group', 'aria-label': 'Speed' }, pick('Slow', Speak.slow, () => Speak.setSlow(true)), pick('Normal', !Speak.slow, () => Speak.setSlow(false))),
    el('button', { type: 'button', class: 'hear', 'aria-label': 'Settings', title: 'Settings', onclick: openSettings }, icon('set')));
}

// ---- the chapter list on the left ----
function drawSide(level, id) {
  const list = Content.levels[level] || [];
  return el('nav', { id: 'side', 'aria-label': level + ' chapters' }, el('ol', {}, list.map(c => {
    const state = c.id ? Chapter.state(c.id) : 'later', here = c.id === id && !!id;
    return el('li', { class: state + (here ? ' here' : '') }, c.id ? el('a', { href: '#' + c.id, 'aria-current': here ? 'page' : null }, el('span', {}, c.n), c.title, (state === 'passed' || state === 'learned') && icon(state === 'learned' ? 'check' : 'half')) : el('span', {}, el('span', {}, c.n), c.title),
      here && el('ul', {}, [...c.points.map((p, i) => ['p' + (i + 1), p]), ['words', 'Words'], ['text', 'Dialogue or text'], ['questions', 'Questions']].map(([to, name]) => el('li', {}, el('a', { href: `#${id}/${to}` }, nice(name))))));
  })));
}

const LATER = {
  A2: 'A2 is the past, the future and everyday paperwork. Tell Claude what to change in A1, and it comes next.',
  B1: 'B1 is opinions, stories and work. From here on, your writing and speaking get marked against the exam’s own criteria.',
  B2: 'B2 is where NCLC 7 is won: argument, nuance and speed.'
};
const drawPlan = level => [el('header', { class: 'open' }, el('h1', {}, level), el('p', { class: 'goal' }, 'Not written yet. ' + LATER[level])),
  el('ol', { class: 'plan' }, (Content.levels[level] || []).map(c => el('li', {}, nice(c.title))))];

// ---- moving around ----
let at = '', drawn = 0;
async function show(to, again) {
  const hash = to ?? (location.hash.slice(1) || 'today');
  if (to != null && location.hash.slice(1) !== to) { location.hash = to; if (!again) return; }
  const [page, part] = hash.split('/'), main = $('main'), mine = ++drawn;
  const quiz = ['test', 'prove'].includes(part) || page === 'review';
  if (!quiz) Quiz.leave();
  Speak.stop();
  drawBar(page);
  document.body.classList.toggle('focus', quiz);
  document.body.classList.remove('waiting');
  if (page === 'review') return Quiz.start('review');
  if (/^[ab][12]-\d\d$/.test(page)) {
    let c;
    try { c = await Content.chapter(page); } catch { if (mine === drawn) fill(main, el('p', { class: 'say' }, 'That chapter didn’t load. Check your connection and open it again.')); return; }
    if (mine !== drawn) return;
    if (quiz) return Quiz.start(part, c);
    const same = at === page && !again && document.querySelector('.lesson');
    if (!same) {
      fill(main, el('div', { class: 'lesson' }, drawSide(c.level, c.id), el('article', {}, drawLesson(c))));
      document.title = c.title + ', Cap 7';
    }
    at = page;
    const goal = part && document.getElementById(part);
    if (goal) goal.scrollIntoView(); else if (!same) scrollTo(0, 0);
    return;
  }
  at = page; document.title = 'Cap 7';
  const level = LEVELS.find(l => l.toLowerCase() === page);
  if (level) {
    const list = Content.levels[level].filter(c => c.id), next = list.find(c => !['passed', 'learned'].includes(Chapter.state(c.id))) || list[0];
    if (next) { location.replace('#' + next.id); return; }
    fill(main, el('div', { class: 'page' }, drawPlan(level)));
  } else fill(main, el('div', { class: 'page' }, page === 'exam' ? drawExam() : page === 'french' ? drawMarks() : drawHome()));
  if (!again) scrollTo(0, 0);
}
addEventListener('hashchange', () => show());

// ---- signing in ----
const signedIn = place => new Promise(done => {
  const wrong = el('p', { class: 'slip', role: 'alert' }), go = el('button', { class: 'main' }, 'Sign in');
  document.body.classList.add('locked'); document.body.classList.remove('waiting');
  fill($('main'), el('form', { id: 'login', onsubmit: async e => {
    e.preventDefault(); go.disabled = true; wrong.textContent = '';
    try { await place.signIn($('login-email').value.trim(), $('login-password').value); document.body.classList.remove('locked'); done(); }
    catch (error) {
      wrong.textContent = error?.status === 400 ? 'That email and password don’t match.' : error?.status === 429 ? 'Too many tries. Wait a minute and try again.' : 'Could not sign in. Check your connection and try again.';
      go.disabled = false;
    }
  } }, el('h1', { lang: 'fr', class: 'fr' }, 'Cap 7'), el('p', { class: 'say' }, 'Use the same email and password as Dash. If you’re signed in to Dash in this browser, you won’t be asked again.'),
  field('login-email', 'Email', { type: 'email', autocomplete: 'username', required: true }),
  field('login-password', 'Password', { type: 'password', autocomplete: 'current-password', required: true }), wrong, go));
});

(async () => {
  try {
    const [place] = await Promise.all([Store.start(), Content.start()]);
    if (place.signIn) await signedIn(place);
  } catch {
    document.body.classList.remove('waiting');
    fill($('main'), el('p', { class: 'say lost' }, 'Your account couldn’t be reached. Check your connection and reopen the page.'));
    return;
  }
  // Fresh news from the account redraws the page, except in the middle of a question or a form.
  Store.onChange(() => { if (!document.body.classList.contains('focus') && !form && !document.querySelector('.lesson')) show(null, true); });
  let warned = false;
  Store.onStatus(ok => { if (!ok && !warned) toast('Not saved to your account yet. It’s kept in this browser and sent when you’re back online.'); warned = !ok; });
  window.speechSynthesis?.addEventListener?.('voiceschanged', () => drawBar(location.hash.slice(1).split('/')[0] || 'today'));
  Clock.start();
  show();
})();
