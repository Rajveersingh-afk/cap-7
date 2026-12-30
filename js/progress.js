// What you've done, what comes back and when, and where it's all heading.
const ANGLES = ['recognize', 'recall', 'transform', 'fix', 'hear', 'use'];
const ANGLE = { recognize: 'Recognize', recall: 'Recall', transform: 'Transform', fix: 'Fix', hear: 'Hear', use: 'Use' };
const GAPS = [1, 3, 7, 16, 35];   // days before a missed question comes back, each time you get it right
const PASS = 24;                  // right answers out of 30
const PROVE = 7;                  // days between passing a chapter and proving it
const SET = 10;                   // questions that make a finished set count as a day of French
const TOTAL = 600;                // hours from near zero to B2: the middle of the usual 550 to 650
const LEVELS = ['A1', 'A2', 'B1', 'B2'];

const Settings = {
  get: (k, other) => Store.data.settings.main?.[k] ?? other,
  set: some => Store.put('settings', 'main', { ...Store.data.settings.main, ...some })
};

// ---- questions that come back ----
const Cards = {
  due: () => Object.entries(Store.data.cards).filter(([id, c]) => c.due && c.due <= today() && /^\w+-\d+\.\d\.\w+$/.test(id)).map(([id]) => id),
  next: () => Object.values(Store.data.cards).map(c => c.due).filter(d => d > today()).sort()[0],
  // One answer. A miss starts the count again from tomorrow. Next time it's the other wording.
  answer(id, ok, v, said, reviewing) {
    const old = Store.data.cards[id];
    if (ok && !(old?.due && reviewing)) return;
    const step = ok ? old.step + 1 : 0;
    Store.put('cards', id, {
      step, due: step < GAPS.length ? shift(today(), GAPS[step]) : null, v: v === 'a' ? 'b' : 'a',
      wrong: (old?.wrong || 0) + (ok ? 0 : 1), ...(ok ? old?.said && { said: old.said } : said && { said: said.slice(0, 300) })
    });
  }
};

// ---- chapters ----
const Chapter = {
  get: id => Store.data.chapters[id] || {},
  put: (id, some) => Store.put('chapters', id, { ...Store.data.chapters[id], ...some }),
  // new, started, passed (once) or learned (twice, a week apart)
  state(id) { const c = this.get(id); return c.learned ? 'learned' : c.passed ? 'passed' : c.run || c.tries?.length || c.opened ? 'started' : 'new'; },
  proveOn(id) { const c = this.get(id); return c.passed && !c.learned ? c.proveOn || shift(c.passed, PROVE) : null; },
  finish(id, v, results, again) {
    const c = this.get(id), right = [...results].filter(r => r === '1').length, ok = right >= PASS, now = today();
    const some = { run: null, tries: [...(c.tries || []), { on: now, v, r: results, right, ...(again && { again: true }) }].slice(-12) };
    if (again) Object.assign(some, ok ? { learned: now } : { proveOn: shift(now, 1) });
    else if (ok && !c.passed) some.passed = now;
    this.put(id, some);
    return { right, ok };
  }
};

// ---- days ----
const Days = {
  get: (date = today()) => Store.data.days[date] || { date, sec: 0, n: 0, ok: 0, by: {} },
  put: (some, date = today()) => Store.put('days', date, { ...Days.get(date), ...some }),
  answered(angle, ok) {
    const d = Days.get(), [n, good] = d.by?.[angle] || [0, 0];
    Days.put({ n: (d.n || 0) + 1, ok: (d.ok || 0) + (ok ? 1 : 0), by: { ...d.by, [angle]: [n + 1, good + (ok ? 1 : 0)] } });
  },
  hours: () => Object.values(Store.data.days).reduce((s, d) => s + (d.sec || 0), 0) / 3600,
  // How each kind of question has gone lately: {recognize: [asked, right], ...}
  angles(days = 30) {
    const from = shift(today(), -days), sum = Object.fromEntries(ANGLES.map(a => [a, [0, 0]]));
    for (const [date, d] of Object.entries(Store.data.days)) if (date > from) for (const a in d.by || {}) if (sum[a]) { sum[a][0] += d.by[a][0]; sum[a][1] += d.by[a][1]; }
    return sum;
  },
  // A finished set of ten or more is a day of French, here and in Dash
  async finishedSet(questions) {
    if (questions < SET) return false;
    if (Days.get().dash) return true;
    const ok = await Store.tickDash(today());
    Days.put({ done: true, ...(ok && { dash: true }) });
    return ok;
  }
};

// Where today's pace leads. After a week it's your real pace, before that it's the one you're aiming for.
function heading() {
  const now = today(), dates = Object.keys(Store.data.days).filter(d => Store.data.days[d].sec > 60).sort();
  const since = dates.length ? between(dates[0], now) + 1 : 0, span = Math.min(14, since), goal = Settings.get('hours', 2), until = Settings.get('until', '2027-06-30');
  let recent = 0;
  for (let i = 0; i < span; i++) recent += (Store.data.days[shift(now, -i)]?.sec || 0) / 3600;
  const banked = Days.hours(), left = Math.max(0, TOTAL - banked), real = since >= 7, rate = real ? recent / span : goal;
  return {
    banked, left, goal, until, real, rate, lands: rate > .05 ? shift(now, Math.ceil(left / rate)) : null,
    needs: until > now ? left / between(now, until) : null
  };
}

// ---- the clock ----
// Counts while the page is open in front of you and you've done something in the last minute.
const Clock = (() => {
  let last = Date.now(), loose = 0;
  const stir = () => { last = Date.now(); };
  for (const e of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchmove']) addEventListener(e, stir, { passive: true });
  const keep = () => { if (loose) { const s = loose; loose = 0; Days.put({ sec: (Days.get().sec || 0) + s }); } };
  return {
    start() {
      setInterval(() => {
        if (Speak.busy || Mic.on) stir();
        if (document.visibilityState === 'visible' && Date.now() - last < 60000) loose += 5;
        if (loose >= 60) keep();
      }, 5000);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') keep(); });
      addEventListener('pagehide', keep);
    }, keep
  };
})();
