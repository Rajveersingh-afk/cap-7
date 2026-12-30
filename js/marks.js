// Everything you wrote or said yourself, and what Claude made of it.
// A row in the list "work" gets its marks in data.mark: {ok, fixed, note, on}. README.md says how to mark.
function drawMarks() {
  const work = Object.entries(Store.data.work).sort((a, b) => b[1].at.localeCompare(a[1].at)), waiting = work.filter(([, w]) => !w.mark).length;
  return [
    el('header', { class: 'open' }, el('h1', {}, 'Your French'),
      el('p', { class: 'goal' }, 'Every sentence of your own lands here, with the answers you said were right too.'),
      work.length > 0 && el('p', { class: 'say' }, waiting ? `${plural(waiting, 'sentence')} waiting. Say “mark my French” to Claude, and the corrections show up on this page.` : 'All marked.')),
    work.length ? el('ol', { class: 'work' }, work.slice(0, 200).map(([id, w]) => el('li', {},
      el('p', { class: 'asked' }, rich(w.ask || ''), el('small', {}, ` ${onDay(w.on)}${w.spoken ? ', spoken' : ''}`)),
      el('p', { lang: 'fr', class: 'fr mine' }, nice(w.said)),
      w.mark ? el('div', { class: 'mark ' + (w.mark.ok ? 'yes' : 'no') }, el('p', { class: 'verdict ' + (w.mark.ok ? 'yes' : 'no') }, icon(w.mark.ok ? 'check' : 'miss'), w.mark.ok ? 'Good French.' : 'Better this way:'),
        w.mark.fixed && !w.mark.ok && el('p', { lang: 'fr', class: 'fr' }, nice(w.mark.fixed)), w.mark.note && el('p', { class: 'why' }, rich(w.mark.note)))
        : el('p', { class: 'hint' }, w.kind === 'check' ? 'You said this was right too. Waiting for Claude.' : 'Waiting for marks.'))))
      : el('p', { class: 'say' }, 'Nothing yet. The last five questions of each chapter ask for sentences of your own.')
  ];
}
