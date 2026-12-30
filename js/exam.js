// What the TEF Canada is made of, the scores you need, and the outside mock tests that check where you are.
// Checked on December 30, 2026 against the official sample papers and canada.ca.
const SKILLS = {
  listening: { name: 'Listening', full: 360, steps: [145, 181, 217, 249, 280, 298, 316] },
  reading: { name: 'Reading', full: 300, steps: [121, 151, 181, 207, 233, 248, 263] },
  writing: { name: 'Writing', full: 450, steps: [181, 226, 271, 310, 349, 371, 393] },
  speaking: { name: 'Speaking', full: 450, steps: [181, 226, 271, 310, 349, 371, 393] }
};
const nclc = (skill, score) => { const i = SKILLS[skill].steps.filter(s => score >= s).length; return i ? 3 + i : null; };

const PARTS = [
  ['Reading', '40 questions, 60 minutes', [
    ['1 to 7', 'Everyday documents: a notice, a leaflet, a short email', 'Say what it’s for or what it stresses'],
    ['8 to 17', 'Sentences and short texts with a gap', 'Pick the word that fits the grammar and the meaning'],
    ['18 to 22', 'Several short texts, and a graph with comments', 'Find the one that matches, fast'],
    ['23 to 32', 'Work and official documents', 'Find details, the purpose, the writer’s position'],
    ['33 to 40', 'Press articles', 'Main ideas, details and tone']]],
  ['Listening', '40 questions, 40 minutes, each recording once', [
    ['1 to 4', 'Conversations between two people', 'Match each one to a drawing'],
    ['5 to 20', 'Announcements, voicemails and street interviews', 'The purpose, a detail, or who is for and against'],
    ['21 to 30', 'Radio: a comment, interviews, a report', 'The main point and some details'],
    ['31 to 40', 'All kinds of longer recordings', 'Facts, worries and opinions']]],
  ['Writing', '60 minutes', [
    ['Section A', 'The start of a news story, 25 minutes', 'Finish it in 80 words or more, in paragraphs'],
    ['Section B', 'A statement from a newspaper, 35 minutes', 'A letter of 200 words or more, with three arguments']]],
  ['Speaking', '15 minutes', [
    ['Section A', 'An ad, 5 minutes', 'Phone and ask about ten questions, all in vous'],
    ['Section B', 'Another ad, 10 minutes', 'Tell a friend about it and win them over, all in tu']]]
];

const MOCKS = [
  ['Now, and just before the exam', 'Official sample papers', 'https://www.lefrancaisdesaffaires.fr/en/candidate/test-evaluation-francais/tef-canada/preparation/', 'Free. All four skills, with the recordings. From the people who write the exam.'],
  ['End of A2', 'Canada Exam Prep', 'https://canadaexamprep.com/tools/tef-canada-listening', 'Free, no account. 40 listening questions, plus reading, writing and speaking sets with no marking.'],
  ['Middle of B1', 'TEF Practice', 'https://tefpractice.ca/practice-test', 'The first reading, listening and writing mocks are free.'],
  ['End of B1', 'Ciel Language Academy', 'https://ciel-language.academy/mock-tests/tef/', 'Free, no account, one skill at a time.'],
  ['During B2', 'Mocko', 'https://mocko.ai/tef', 'One free mock of all four skills. Needs an account, no card.'],
  ['During B2', 'Toronto French Academy', 'https://frenchforpr.com/tef-canada/mock-test/', 'A free mock test. Five more in exchange for your contact details.'],
  ['Last six weeks', 'PrepMyTEF', 'https://www.alliancefrancaise.ca/en/language/exams/tef-canada/', 'Three mocks and 2,200 exercises. $80 through Alliance Française Vancouver, or $70 with your exam.']
];
const outside = (href, text) => el('a', { href, target: '_blank', rel: 'noopener' }, text);

function drawExam() {
  const log = Object.entries(Store.data.mocks).sort((a, b) => b[1].on.localeCompare(a[1].on));
  const best = s => { const n = log.filter(([, m]) => m.skill === s && m.of === SKILLS[s].full).map(([, m]) => m.score); return n.length ? Math.max(...n) : null; };
  return [
    el('header', { class: 'open' }, el('h1', {}, 'The exam'),
      el('p', { class: 'goal' }, 'NCLC 7 in all four skills opens the French draws in Express Entry. With one skill below 7 you’re out of them, whatever the others say.')),
    el('section', {}, el('h2', {}, 'The scores you need'),
      el('div', { class: 'scroll' }, el('table', { class: 'table' }, el('thead', {}, el('tr', {}, ['Skill', 'For NCLC 7', 'Out of', 'Your best mock'].map(t => el('th', { scope: 'col' }, t)))),
        el('tbody', {}, Object.entries(SKILLS).map(([id, s]) => el('tr', {}, el('td', {}, s.name), el('td', {}, el('b', {}, s.steps[3])), el('td', {}, s.full), el('td', {}, best(id) == null ? '–' : `${best(id)}, NCLC ${nclc(id, best(id)) ?? 'below 4'}`)))))),
      el('p', { class: 'say' }, 'Your results sheet shows two scores. Express Entry wants the column called ', el('span', { lang: 'fr', class: 'fr' }, 'Équivalence ancien score'), ', not the one out of 699. ',
        outside('https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/express-entry/documents/language-requirements/language-testing.html', 'The table on canada.ca'))),
    el('section', {}, el('h2', {}, 'The thirteen parts'),
      PARTS.map(([name, how, rows]) => el('div', { class: 'group' }, el('h3', {}, name, el('small', {}, how)),
        el('div', { class: 'scroll' }, el('table', { class: 'table parts' }, el('tbody', {}, rows.map(r => el('tr', {}, r.map((c, i) => el('td', { class: i ? '' : 'first' }, c)))))))))),
    el('section', {}, el('h2', {}, 'Mock tests, and when to take them'),
      el('p', { class: 'say' }, 'Each one is a checkpoint. Taking it early only tells you what you already know.'),
      el('ul', { class: 'mocks' }, MOCKS.map(([when, name, href, note]) => el('li', {}, el('span', {}, when), el('div', {}, outside(href, name), el('p', {}, note)))))),
    el('section', {}, el('h2', {}, 'Your scores'),
      log.length ? el('div', { class: 'scroll' }, el('table', { class: 'table' }, el('thead', {}, el('tr', {}, ['Date', 'Test', 'Skill', 'Score', 'NCLC', ''].map(t => el('th', { scope: 'col' }, t)))),
        el('tbody', {}, log.map(([id, m]) => el('tr', {}, el('td', {}, onDay(m.on)), el('td', {}, m.name), el('td', {}, SKILLS[m.skill].name), el('td', {}, `${m.score} of ${m.of}`),
          el('td', {}, m.of === SKILLS[m.skill].full ? nclc(m.skill, m.score) ?? 'below 4' : '–'), el('td', {}, button('Remove', () => { Store.put('mocks', id, null); show(null, true); toast('Score removed.', 'Put it back', () => { Store.put('mocks', id, m); show(null, true); }); }, { class: 'link' })))))))
        : el('p', { class: 'say' }, 'Nothing here yet. Log every mock, including the bad ones.'),
      el('div', { class: 'row' }, button('Log a score', logScore, { class: 'main' }))),
    el('section', {}, el('h2', {}, 'Seats in Vancouver'),
      el('p', { class: 'say' }, 'Alliance Française opens two months of dates at a time, and they sell out. The exam costs $390 and can’t be refunded. On December 30, 2026, March and April seats were due to open on January 4, 2027 at 3:00 pm. '),
      el('p', { class: 'say' }, outside('https://www.alliancefrancaise.ca/en/language/exams/tef-canada/', 'See the dates')))
  ];
}

function logScore() {
  openForm({
    title: 'Log a score', action: 'Save the score',
    body: [
      field('mock-name', 'Which test', { list: 'mock-names', required: true }), el('datalist', { id: 'mock-names' }, [...new Set(MOCKS.map(m => m[1]))].map(n => el('option', { value: n }))),
      field('mock-on', 'Date', { type: 'date', value: today(), max: today() }),
      field('mock-skill', 'Skill', { options: Object.entries(SKILLS).map(([k, s]) => [k, s.name]) }),
      el('div', { class: 'two' }, field('mock-score', 'Score', { type: 'number', min: 0, step: 1 }), field('mock-of', 'Out of', { type: 'number', min: 1, step: 1, value: 40 })),
      el('p', { class: 'hint' }, 'Right answers are out of 40. For an NCLC level, enter TEF points: out of 360 for listening, 300 for reading, 450 for writing and speaking.')
    ],
    save: () => {
      const name = $('mock-name').value.trim(), on = $('mock-on').value, skill = $('mock-skill').value, score = +$('mock-score').value, of = +$('mock-of').value;
      if (!name) return 'Say which test it was.';
      if (!on) return 'Pick a date.';
      if ($('mock-score').value === '' || !(of > 0) || score < 0 || score > of) return 'The score has to be between 0 and the total.';
      Store.put('mocks', Date.now().toString(36), { name: name.slice(0, 80), on, skill, score, of });
      show(null, true);
    }
  });
}
